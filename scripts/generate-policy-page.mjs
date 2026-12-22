// Bakes the exchange rules page, dist/chinh-sach-doi-tra/index.html: the storefront shell with the page's
// own tags and the rules already in the HTML. Google Merchant Center reads the return policy from this
// link, so it must not depend on running the app; the app then takes over with the full layout.
// The wording comes from src/features/storefront/policies.ts: edit it there only.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { runnerImport } from "vite";
import { renderProductPreviewHtml, SITE_URL } from "../lib/productPreview.mjs";

const DIST_DIR = "dist";
const ROOT_TAG = '<div id="root"></div>';

const load = async (file) => (await runnerImport(file, { configFile: false, logLevel: "error" })).module;
const [{ RETURNS_POLICY_PAGE: page, RETURNS_POLICY_SECTION: section }, { ReturnsPolicyPage }] = await Promise.all([
  load("./src/features/storefront/policies.ts"),
  load("./src/features/storefront/components/ReturnsPolicyPage.tsx"),
]);
if (!section?.items?.length) throw new Error('Return policy page: no "returns" section in policies.ts.');

const url = `${SITE_URL}/${page.slug}`;
const title = `${page.title} | KNG.studio`;
const baseHtml = readFileSync(path.join(DIST_DIR, "index.html"), "utf8");
if (!baseHtml.includes(ROOT_TAG)) throw new Error("Return policy page: no empty #root in dist/index.html.");

const content = renderToStaticMarkup(
  createElement("main", { className: "page-shell storefront" }, createElement(ReturnsPolicyPage)),
);
const html = renderProductPreviewHtml(baseHtml, {
  title,
  description: page.description,
  url,
  image: { url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, type: "image/jpeg" },
  imageAlt: "KNG.studio - đồ ngủ muslin, ở nhà cũng xinh",
  schema: { "@context": "https://schema.org", "@type": "WebPage", name: page.title, description: page.description, url },
})
  .replace('property="og:type" content="product"', 'property="og:type" content="website"')
  .replace(ROOT_TAG, () => `<div id="root">${content}</div>`);

const pageDir = path.join(DIST_DIR, page.slug);
mkdirSync(pageDir, { recursive: true });
writeFileSync(path.join(pageDir, "index.html"), html);
console.log(`Wrote the return policy page: ${url}`);
