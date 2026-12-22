import { shopConfig } from "../../../config/shop";
import { RETURNS_POLICY_PAGE, RETURNS_POLICY_SECTION } from "../policies";

/**
 * The exchange rules on their own page ("/chinh-sach-doi-tra", the link given to Google Merchant Center).
 * Also rendered to static HTML by scripts/generate-policy-page.mjs, so keep it free of browser-only code.
 */
export function ReturnsPolicyPage() {
  return (
    <article className="returns-policy-page">
      <h2>{RETURNS_POLICY_PAGE.title}</h2>
      <ul>
        {RETURNS_POLICY_SECTION?.items?.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h3>Liên hệ đổi hàng</h3>
      <p>
        Nhắn {shopConfig.brand} qua <a href={shopConfig.contacts.messenger}>Messenger</a> hoặc{" "}
        <a href={shopConfig.contacts.instagramMessage}>Instagram</a>.
      </p>
    </article>
  );
}
