// Add this to a route or your app setup to check registered webhooks
// For example, create app/routes/debug.webhooks.jsx

import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  try {
    const { admin } = await authenticate.admin(request);
    
    // Check registered webhooks
    const webhooks = await admin.rest.resources.Webhook.all({
      session: admin.session,
    });
    
    console.log("📡 Currently registered webhooks:");
    webhooks.data.forEach(webhook => {
      console.log(`  - ${webhook.topic} -> ${webhook.address}`);
    });
    
    return json({ 
      webhooks: webhooks.data.map(w => ({
        id: w.id,
        topic: w.topic,
        address: w.address,
        created_at: w.created_at,
        updated_at: w.updated_at
      }))
    });
    
  } catch (error) {
    console.error("❌ Error fetching webhooks:", error);
    return json({ error: error.message }, { status: 500 });
  }
};

// Usage: Visit https://your-app.com/debug/webhooks