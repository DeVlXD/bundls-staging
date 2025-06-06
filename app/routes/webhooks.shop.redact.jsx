import { json } from "@remix-run/node";
import { verifyShopifyWebhook } from "../utils/verifyShopifyWebhook";

export const action = async ({ request }) => {
  const { valid } = await verifyShopifyWebhook(request);

  if (!valid) {
    return json({ message: "Invalid HMAC signature" }, { status: 401 });
  }

  console.log("✅ SHOP_REDACT webhook received and verified.");
  // TODO: Handle shop data deletion here

  return json({ success: true });
}