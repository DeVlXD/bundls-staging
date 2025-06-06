import crypto from "crypto";

/**
 * Verifies the HMAC signature of a Shopify webhook request.
 * @param {Request} request - The incoming Remix `request` object
 * @returns {Promise<{ valid: boolean, rawBody: string }>}
 */
export async function verifyShopifyWebhook(request) {
  try {
    const hmacHeader = request.headers.get("x-shopify-hmac-sha256");
    const reqClone = request.clone();
    const rawBody = await reqClone.text();

    const SHOPIFY_SECRET = process.env.SHOPIFY_API_SECRET;

    if (!SHOPIFY_SECRET) {
      console.error("❌ Missing SHOPIFY_API_SECRET in environment!");
      return { valid: false, rawBody };
    }

    const generatedHmac = crypto
      .createHmac("sha256", SHOPIFY_SECRET)
      .update(rawBody, "utf8")
      .digest("base64");

    const valid =
      hmacHeader &&
      crypto.timingSafeEqual(
        Buffer.from(hmacHeader, "utf8"),
        Buffer.from(generatedHmac, "utf8")
      );

    return { valid, rawBody };
  } catch (err) {
    console.error("🔥 verifyShopifyWebhook error:", err);
    return { valid: false, rawBody: "" };
  }
}
