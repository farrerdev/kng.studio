# kng.studio

Mock customer catalog for KNG.studio homewear products.

## Run locally

```bash
npm install
npm run dev
```

Customer catalog runs at `/`. Admin runs at `/admin`.

## Supabase setup

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL editor.
3. Create an admin user in Supabase Auth.
4. Copy `.env.example` to `.env.local` and set:

```bash
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

5. Start the app and log in at `/admin`.

Images are uploaded to the public `catalog-images` bucket. If Supabase env vars are missing, the customer site falls back to local mock data and `/admin` shows setup instructions. Once Supabase is configured, an empty database stays empty until products are added in `/admin`.

## Build

For existing databases, run `supabase/migrations/202609280001_add_product_shopee_url.sql`
in the Supabase SQL editor before deploying the Shopee link feature. Manage the optional
link under each product's **Thông tin → Link sản phẩm Shopee** field in `/admin`.

For per-product discounts, run `supabase/migrations/202611100001_add_product_discount.sql` in the
Supabase SQL editor. Until then the **Giảm giá riêng** field in `/admin` does not save. The amount
is taken off the product type's price for that product only.

For product recommendations ranked by recent interactions, run
`supabase/migrations/202611050001_storefront_product_popularity.sql` in the Supabase SQL editor.
Until then the storefront falls back to ranking without popularity.

For the fabric planner (**Tính vải** in the `/admin` side menu), run
`supabase/migrations/202612070001_fabric_planner.sql` in the Supabase SQL editor. It adds metres per set
for each product type, the product names used in the sewing message, and the sewing batches. Until then
the planner keeps its data in the browser only.

```bash
npm run build
```

## Deploy

Deploy the repository to Vercel as a Vite project. The production build command is `npm run build` and the output directory is `dist`. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel project environment variables.

## Update shop links

Edit `src/config/shop.ts` and replace the placeholder Instagram/Facebook URLs with the real messaging links.
