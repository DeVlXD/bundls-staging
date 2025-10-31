import { authenticate } from "../shopify.server";
import db from "../db.server";

export const action = async ({ request }) => {
  const { topic, shop, session, admin, payload } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);
  
  if (!admin) {
    throw new Response();
  }

  // Handle the discount deletion
  // The payload will contain information about the deleted discount
  const deletedDiscountId = payload?.admin_graphql_api_id;
  
  if (deletedDiscountId) {
    console.log(`Automatic discount deleted: ${deletedDiscountId}`);
    
    // Clean up any related data in your database or metafields
    // For example, remove from shop metafields if you're tracking discounts there
    try {
      // Add your cleanup logic here
      // Example: Remove from your shop's "all-discounts" metafield array
    } catch (error) {
      console.error("Error cleaning up deleted discount:", error);
    }
  }

  return new Response();
};