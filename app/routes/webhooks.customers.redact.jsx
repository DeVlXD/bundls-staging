import { json } from "@remix-run/node";
import { verifyShopifyWebhook } from "../utils/verifyShopifyWebhook";

export const action = async ({ request }) => {
  const { valid } = await verifyShopifyWebhook(request);
  if (!valid) return json({ message: "Invalid HMAC signature" }, { status: 401 });

  // Handle customer redaction logic here (delete customer data if stored)
  return json({ message: "customers/redact processed" });
};