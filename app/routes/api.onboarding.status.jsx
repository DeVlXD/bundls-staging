import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  try {
    const { admin, session } = await authenticate.admin(request);
    
    // Query for onboarding completion metafield
    const response = await admin.graphql(`
      query {
        currentAppInstallation {
          metafield(namespace: "onboarding", key: "completed") {
            value
          }
        }
      }
    `);
    
    const data = await response.json();
    console.log('Status check response:', JSON.stringify(data, null, 2));
    
    const metafieldValue = data.data?.currentAppInstallation?.metafield?.value;
    
    return json({ 
      onboardingCompleted: metafieldValue === 'true' 
    });
  } catch (error) {
    console.error('Error checking onboarding status:', error);
    // Return false on error to show onboarding (safer)
    return json({ onboardingCompleted: false });
  }
};