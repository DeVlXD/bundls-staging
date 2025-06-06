import { json } from "@remix-run/node";
import shopify from "../shopify.server"
import { handleOrderAnalytics } from "../utils/handleOrderAnalytics";

export const action = async ({ request }) => {
  const { topic, shop, body } = await shopify.processWebhookRequest(request);

  if (topic === "ORDERS_CREATE") {
    const order = JSON.parse(body);
    await handleOrderAnalytics(order, shop);
  }

  return json({ success: true });
};
