// Bakes the exchange rules into a plain page of their own, dist/chinh-sach-doi-tra/index.html: Google
// Merchant Center asks for a return policy link, and its checker must read the rules without running
// the app. The wording comes from src/features/storefront/policies.ts: edit it there only.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runnerImport } from "vite";

const SITE_URL = "https://kngstudio.shop";
const DIST_DIR = "dist";
const SLUG = "chinh-sach-doi-tra";

const { module: policies } = await runnerImport("./src/features/storefront/policies.ts", {
  configFile: false,
  logLevel: "error",
});
const { module: shop } = await runnerImport("./src/config/shop.ts", { configFile: false, logLevel: "error" });

const section = policies.POLICY_SECTIONS.find(({ id }) => id === "returns");
if (!section?.items?.length) throw new Error("Return policy page: no \"returns\" section in policies.ts.");
const { contacts } = shop.shopConfig;

const pageDir = path.join(DIST_DIR, SLUG);
mkdirSync(pageDir, { recursive: true });
writeFileSync(path.join(pageDir, "index.html"), renderPage(section.items));
console.log(`Wrote the return policy page: ${SITE_URL}/${SLUG}`);

function renderPage(items) {
  const title = "Chính sách đổi hàng";
  const description = "Chính sách đổi hàng của KNG.studio: điều kiện, thời hạn và phí vận chuyển khi đổi sản phẩm.";
  const url = `${SITE_URL}/${SLUG}`;
  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light only" />
    <title>${title} | KNG.studio</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="KNG.studio" />
    <meta property="og:title" content="${title} | KNG.studio" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${SITE_URL}/og-image.jpg" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
    <style>
      body { margin: 0; background: #fff; color: #111; font: 16px/1.65 "Helvetica Neue", Arial, system-ui, sans-serif; }
      main { max-width: 640px; margin: 0 auto; padding: 32px 20px 64px; }
      h1 { margin: 28px 0 16px; font-size: 26px; line-height: 1.3; }
      h2 { margin: 32px 0 8px; font-size: 18px; }
      ul { margin: 0; padding-left: 20px; }
      li { margin-bottom: 10px; }
      a { color: inherit; text-underline-offset: 3px; }
      .shop { font-weight: 700; text-decoration: none; }
    </style>
  </head>
  <body>
    <main>
      <a class="shop" href="/">KNG.studio</a>
      <h1>${title}</h1>
      <ul>
${items.map((item) => `        <li>${escapeHtml(item)}</li>`).join("\n")}
      </ul>
      <h2>Liên hệ đổi hàng</h2>
      <p>
        Nhắn KNG.studio qua <a href="${escapeHtml(contacts.messenger)}">Messenger</a> hoặc
        <a href="${escapeHtml(contacts.instagramMessage)}">Instagram</a>.
      </p>
    </main>
  </body>
</html>
`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
