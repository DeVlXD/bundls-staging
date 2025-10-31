import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { resetTrialForTesting } from "../utils/trialUtils";

export async function action({ request }) {
  const { session } = await authenticate.admin(request);
  
  // SECURITY: Only allow specific test stores
  const allowedTestShops = [
    'their-store-name.myshopify.com' // Replace with actual store domain
  ];
  
  if (!allowedTestShops.includes(session.shop)) {
    return json({ 
      success: false, 
      error: 'This action is only allowed for test stores' 
    }, { status: 403 });
  }
  
  const result = await resetTrialForTesting(session);
  return json(result);
}

export async function loader({ request }) {
  const { session } = await authenticate.admin(request);
  
  return json({ 
    shop: session.shop,
    message: 'Send POST request to reset trial' 
  });
}