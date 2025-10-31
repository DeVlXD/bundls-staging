import { authenticate } from "../shopify.server";
import db from "../db.server"; // Your database if you're tracking discounts

export const action = async ({ request }) => {
  try {
    const { payload, shop, session } = await authenticate.webhook(request);
    
    console.log("🗑️ Code discount deleted:", payload);
    
    const deletedDiscountId = `gid://shopify/DiscountCodeNode/${payload.id}`;
    
    // Clean up metafields for this deleted discount
    await cleanupMetafieldsForDeletedDiscount(session.accessToken, shop, deletedDiscountId);
    
    return new Response("OK", { status: 200 });
  } catch (error) {
    console.error("❌ Error processing discount deletion webhook:", error);
    return new Response("Error", { status: 500 });
  }
};