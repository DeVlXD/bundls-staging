// FINAL CORRECTED CODE for app/routes/webhooks.jsx

import { authenticate } from "../shopify.server";
import { json } from "@remix-run/node";
import prisma from "../db.server";

export const action = async ({ request }) => {
  // The topic is always lowercase with a slash
  const topic = request.headers.get("x-shopify-topic");
  console.log(`--- WEBHOOK RECEIVED --- Topic: ${topic}`);

  const { admin, payload, session } = await authenticate.webhook(request);

  if (!admin) {
    // This can happen if the webhook is for a shop that has uninstalled the app
    console.log("Could not authenticate webhook: No admin context.");
    return json({ success: true });
  }

  switch (topic) {
    case "app/uninstalled": // Correct topic for uninstalls
      if (session) {
        console.log("App was uninstalled. Deleting session data...");
        await prisma.session.deleteMany({ where: { shop: session.shop } });
      }
      break;

    case "discounts/update": // <-- THIS IS THE CORRECTED LINE
      console.log("✅ Handling 'discounts/update' webhook...");
      await handleDiscountUpdate(admin, payload);
      break;

    case "customers/data_request":
    case "customers/redact":
    case "shop/redact":
      console.log(`Received GDPR webhook: ${topic}. Acknowledging.`);
      break;

    default:
      console.log(`Acknowledging unhandled webhook topic: ${topic}.`);
      break;
  }

  return json({ success: true });
};

// --- HELPER FUNCTION FOR DISCOUNT UPDATE LOGIC ---
async function handleDiscountUpdate(admin, payload) {
  const discountId = payload.admin_graphql_api_id;
  if (!discountId) {
    console.warn("⚠️ [DiscountUpdate] No discount ID in payload. Exiting.");
    return;
  }

  console.log(`🎯 [DiscountUpdate] Processing: "${payload.title}" (${discountId})`);

  try {
    const response = await admin.graphql(`
      query GetUpdatedDiscount($id: ID!) {
        discountNode(id: $id) {
          id
          metafield(namespace: "$app:volume-discount", key: "function-configuration") {
            value
          }
        }
      }
    `, { variables: { id: discountId } });
    
    const data = await response.json();

    if (data.errors) {
      console.error("❌ [DiscountUpdate] GraphQL Error:", data.errors);
      return;
    }

    console.log("✅ Successfully executed admin.graphql call within webhook.");
    // You can now add your metafield syncing logic back here.

  } catch (error) {
    console.error("❌ Error executing GraphQL in handleDiscountUpdate:", error);
  }
}