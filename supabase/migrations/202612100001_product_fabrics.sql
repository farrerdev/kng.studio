-- Fabrics. `fabrics` is the shop's list of fabrics, declared once with what the storefront says about
-- them ("Vải xô muslin là gì?": an intro and a list of qualities). Each product type ticks the fabrics
-- it is sewn in, with a price for each ([{"id": "xo-muslin", "price": "290.000đ"}], the first is the
-- default), and each product picks one of its type's fabrics. Titles become
-- "Tay ngắn quần dài - Cổ sen - Vải xô muslin". `product_types.price` stays the first fabric's price.

create table if not exists public.fabrics (
  id text primary key,
  name text not null default '',
  intro text not null default '',
  items text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.fabrics enable row level security;

drop policy if exists "Public can read fabrics" on public.fabrics;
create policy "Public can read fabrics"
  on public.fabrics for select
  using (true);

drop policy if exists "Authenticated admin can manage fabrics" on public.fabrics;
create policy "Authenticated admin can manage fabrics"
  on public.fabrics for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

insert into public.fabrics (id, name, intro, items, sort_order) values
  (
    'xo-muslin',
    'Vải xô muslin',
    'Đây là vải 100% cotton, dệt 2 lớp, với các đặc điểm:',
    array[
      'Thoáng khí và siêu nhẹ: cấu trúc dệt thưa giúp không khí lưu thông dễ dàng, mang lại cảm giác mát mẻ.',
      'Thấm hút tốt: hút ẩm nhanh, rất phù hợp với khí hậu nhiệt đới.',
      'Mềm mại: êm dịu với làn da và mềm hơn sau mỗi lần giặt.',
      'Lành tính: dịu nhẹ, không gây kích ứng, là lựa chọn phổ biến cho trẻ sơ sinh và da nhạy cảm.'
    ],
    0
  ),
  (
    'xo-cotton',
    'Vải xô cotton',
    'Cũng là vải 100% cotton dệt kiểu xô, nhưng mặt vải phẳng và đanh hơn xô muslin:',
    array[
      'Phẳng, ít nhăn: mặc lên gọn gàng, giữ form tốt.',
      'Thoáng mát, thấm hút tốt: dễ chịu cả những ngày nóng.',
      'Mềm, lành tính: êm với da và mềm dần sau mỗi lần giặt.'
    ],
    1
  )
on conflict (id) do nothing;

-- An earlier draft of this file put one fabric on the whole type: undo it if it was run.
alter table public.product_types drop constraint if exists product_types_material_check;
alter table public.product_types drop column if exists material;

alter table public.product_types
  add column if not exists fabrics jsonb not null default '[]'::jsonb;

alter table public.products
  add column if not exists fabric_id text;

-- Everything sewn so far is xô muslin, at the type's current price.
update public.product_types
set fabrics = jsonb_build_array(jsonb_build_object('id', 'xo-muslin', 'price', price))
where fabrics = '[]'::jsonb;

update public.products
set fabric_id = 'xo-muslin'
where fabric_id is null;

create or replace function public.patch_catalog_product_type(
  p_product_type_id text,
  p_patch jsonb default '{}'::jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Authentication required';
  end if;

  if nullif(p_product_type_id, '') is null then
    raise exception 'Product type id is required';
  end if;

  if exists (select 1 from public.product_types where id = p_product_type_id) then
    update public.product_types
    set
      name = case when p_patch ? 'name' then coalesce(p_patch ->> 'name', '') else name end,
      price = case when p_patch ? 'price' then coalesce(p_patch ->> 'price', '') else price end,
      fabrics = case when p_patch ? 'fabrics' then coalesce(p_patch -> 'fabrics', '[]'::jsonb) else fabrics end,
      cover_image_src = case when p_patch ? 'cover_image_src' then coalesce(p_patch ->> 'cover_image_src', '') else cover_image_src end,
      cover_image_alt = case when p_patch ? 'cover_image_alt' then coalesce(p_patch ->> 'cover_image_alt', '') else cover_image_alt end,
      size_chart_image_src = case when p_patch ? 'size_chart_image_src' then coalesce(p_patch ->> 'size_chart_image_src', '') else size_chart_image_src end,
      size_chart_image_alt = case when p_patch ? 'size_chart_image_alt' then coalesce(p_patch ->> 'size_chart_image_alt', '') else size_chart_image_alt end,
      sort_order = case when p_patch ? 'sort_order' then (p_patch ->> 'sort_order')::integer else sort_order end,
      updated_at = now()
    where id = p_product_type_id and p_patch <> '{}'::jsonb;
  else
    if not (
      p_patch ?& array[
        'name', 'price', 'cover_image_src', 'cover_image_alt',
        'size_chart_image_src', 'size_chart_image_alt', 'sort_order'
      ]
    ) then
      raise exception 'New product type data is incomplete';
    end if;

    insert into public.product_types (
      id, name, price, fabrics, cover_image_src, cover_image_alt,
      size_chart_image_src, size_chart_image_alt, sort_order
    ) values (
      p_product_type_id,
      p_patch ->> 'name',
      p_patch ->> 'price',
      coalesce(p_patch -> 'fabrics', '[]'::jsonb),
      p_patch ->> 'cover_image_src',
      p_patch ->> 'cover_image_alt',
      p_patch ->> 'size_chart_image_src',
      p_patch ->> 'size_chart_image_alt',
      (p_patch ->> 'sort_order')::integer
    );
  end if;
end;
$$;

revoke all on function public.patch_catalog_product_type(text, jsonb) from public;
grant execute on function public.patch_catalog_product_type(text, jsonb) to authenticated;

-- Same function as 202611100001, now also reading and writing `fabric_id` (optional in the patch).
create or replace function public.patch_catalog_product(
  p_product_id text,
  p_product_patch jsonb default '{}'::jsonb,
  p_pattern_changes jsonb default '[]'::jsonb,
  p_pattern_ids_to_delete text[] default '{}'::text[],
  p_image_changes jsonb default '[]'::jsonb,
  p_image_ids_to_delete text[] default '{}'::text[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_change jsonb;
  v_fields jsonb;
  v_id text;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Authentication required';
  end if;

  if nullif(p_product_id, '') is null then
    raise exception 'Product id is required';
  end if;

  if p_product_patch ? 'product_type_id' and not exists (
    select 1 from public.product_types where id = p_product_patch ->> 'product_type_id'
  ) then
    raise exception 'Product type does not exist';
  end if;

  if exists (select 1 from public.products where id = p_product_id) then
    update public.products
    set
      product_type_id = case when p_product_patch ? 'product_type_id' then p_product_patch ->> 'product_type_id' else product_type_id end,
      name = case when p_product_patch ? 'name' then coalesce(p_product_patch ->> 'name', '') else name end,
      price = case when p_product_patch ? 'price' then coalesce(p_product_patch ->> 'price', '') else price end,
      fit = case when p_product_patch ? 'fit' then coalesce(p_product_patch ->> 'fit', '') else fit end,
      material = case when p_product_patch ? 'material' then coalesce(p_product_patch ->> 'material', '') else material end,
      shopee_url = case when p_product_patch ? 'shopee_url' then coalesce(p_product_patch ->> 'shopee_url', '') else shopee_url end,
      discount = case when p_product_patch ? 'discount' then greatest(coalesce((p_product_patch ->> 'discount')::integer, 0), 0) else discount end,
      fabric_id = case when p_product_patch ? 'fabric_id' then nullif(p_product_patch ->> 'fabric_id', '') else fabric_id end,
      size_chart_image_src = case when p_product_patch ? 'size_chart_image_src' then coalesce(p_product_patch ->> 'size_chart_image_src', '') else size_chart_image_src end,
      size_chart_image_alt = case when p_product_patch ? 'size_chart_image_alt' then coalesce(p_product_patch ->> 'size_chart_image_alt', '') else size_chart_image_alt end,
      sort_order = case when p_product_patch ? 'sort_order' then (p_product_patch ->> 'sort_order')::integer else sort_order end,
      active = case when p_product_patch ? 'active' then (p_product_patch ->> 'active')::boolean else active end,
      updated_at = now()
    where id = p_product_id and p_product_patch <> '{}'::jsonb;
  else
    if not (
      p_product_patch ?& array[
        'product_type_id', 'name', 'price', 'fit', 'material', 'shopee_url',
        'size_chart_image_src', 'size_chart_image_alt', 'sort_order', 'active'
      ]
    ) then
      raise exception 'New product data is incomplete';
    end if;

    insert into public.products (
      id, product_type_id, name, price, fit, material, shopee_url, discount, fabric_id,
      size_chart_image_src, size_chart_image_alt, sort_order, active
    ) values (
      p_product_id,
      p_product_patch ->> 'product_type_id',
      p_product_patch ->> 'name',
      p_product_patch ->> 'price',
      p_product_patch ->> 'fit',
      p_product_patch ->> 'material',
      p_product_patch ->> 'shopee_url',
      greatest(coalesce((p_product_patch ->> 'discount')::integer, 0), 0),
      nullif(p_product_patch ->> 'fabric_id', ''),
      p_product_patch ->> 'size_chart_image_src',
      p_product_patch ->> 'size_chart_image_alt',
      (p_product_patch ->> 'sort_order')::integer,
      (p_product_patch ->> 'active')::boolean
    );
  end if;

  for v_change in select value from jsonb_array_elements(coalesce(p_pattern_changes, '[]'::jsonb))
  loop
    v_id := nullif(v_change ->> 'id', '');
    v_fields := coalesce(v_change -> 'changes', '{}'::jsonb);
    if v_id is null then raise exception 'Pattern id is required'; end if;

    if exists (select 1 from public.product_patterns where id = v_id and product_id <> p_product_id) then
      raise exception 'Pattern id belongs to another product';
    end if;

    if exists (select 1 from public.product_patterns where id = v_id) then
      update public.product_patterns
      set
        name = case when v_fields ? 'name' then coalesce(v_fields ->> 'name', '') else name end,
        accent = case when v_fields ? 'accent' then coalesce(v_fields ->> 'accent', '#c8b69a') else accent end,
        image_src = case when v_fields ? 'image_src' then coalesce(v_fields ->> 'image_src', '') else image_src end,
        image_alt = case when v_fields ? 'image_alt' then coalesce(v_fields ->> 'image_alt', '') else image_alt end,
        available_sizes = case when v_fields ? 'available_sizes' then array(select jsonb_array_elements_text(v_fields -> 'available_sizes')) else available_sizes end,
        sort_order = case when v_fields ? 'sort_order' then (v_fields ->> 'sort_order')::integer else sort_order end,
        updated_at = now()
      where id = v_id and product_id = p_product_id and v_fields <> '{}'::jsonb;
    else
      if not (v_fields ?& array['name', 'accent', 'image_src', 'image_alt', 'available_sizes', 'sort_order']) then
        raise exception 'New pattern data is incomplete';
      end if;
      insert into public.product_patterns (
        id, product_id, name, accent, image_src, image_alt, available_sizes, sort_order
      ) values (
        v_id, p_product_id, v_fields ->> 'name', v_fields ->> 'accent',
        v_fields ->> 'image_src', v_fields ->> 'image_alt',
        array(select jsonb_array_elements_text(v_fields -> 'available_sizes')),
        (v_fields ->> 'sort_order')::integer
      );
    end if;
  end loop;

  delete from public.product_patterns
  where product_id = p_product_id and id = any(coalesce(p_pattern_ids_to_delete, '{}'::text[]));

  for v_change in select value from jsonb_array_elements(coalesce(p_image_changes, '[]'::jsonb))
  loop
    v_id := nullif(v_change ->> 'id', '');
    v_fields := coalesce(v_change -> 'changes', '{}'::jsonb);
    if v_id is null then raise exception 'Image id is required'; end if;

    if exists (select 1 from public.product_images where id = v_id and product_id <> p_product_id) then
      raise exception 'Image id belongs to another product';
    end if;

    if exists (select 1 from public.product_images where id = v_id) then
      update public.product_images
      set
        src = case when v_fields ? 'src' then coalesce(v_fields ->> 'src', '') else src end,
        alt = case when v_fields ? 'alt' then coalesce(v_fields ->> 'alt', '') else alt end,
        sort_order = case when v_fields ? 'sort_order' then (v_fields ->> 'sort_order')::integer else sort_order end,
        updated_at = now()
      where id = v_id and product_id = p_product_id and v_fields <> '{}'::jsonb;
    else
      if not (v_fields ?& array['src', 'alt', 'sort_order']) then
        raise exception 'New image data is incomplete';
      end if;
      insert into public.product_images (id, product_id, src, alt, sort_order)
      values (v_id, p_product_id, v_fields ->> 'src', v_fields ->> 'alt', (v_fields ->> 'sort_order')::integer);
    end if;
  end loop;

  delete from public.product_images
  where product_id = p_product_id and id = any(coalesce(p_image_ids_to_delete, '{}'::text[]));
end;
$$;

revoke all on function public.patch_catalog_product(text, jsonb, jsonb, text[], jsonb, text[]) from public;
grant execute on function public.patch_catalog_product(text, jsonb, jsonb, text[], jsonb, text[]) to authenticated;
