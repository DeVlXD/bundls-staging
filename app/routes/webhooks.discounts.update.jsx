// app/routes/webhooks.discounts.update.tsx
import { authenticate } from "../shopify.server";

export const action = async ({ request }) => {
  try {
    const { topic, shop, session, admin, payload } = await authenticate.webhook(request);

    if (!admin) {
      console.log("Webhook authentication failed");
      throw new Response("Unauthorized", { status: 401 });
    }

    console.log(`✅ Discount updated webhook received!`);
    console.log(`📍 Shop: ${shop}`);
    console.log(`🏷️  Topic: ${topic}`);
    console.log(`📦 Payload:`, JSON.stringify(payload, null, 2));

    // Your custom logic here
    // For example:
    // - Update your database
    // - Send notifications
    // - Sync with external systems
    // - Update cache

    return new Response("OK", { status: 200 });
  } catch (error) {
    console.error("Error processing discount update webhook:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
};