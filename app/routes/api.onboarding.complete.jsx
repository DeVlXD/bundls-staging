import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";

export const action = async ({ request }) => {
  try {
    const { admin, session } = await authenticate.admin(request);
    
    console.log('Session ID:', session.id);
    console.log('Shop:', session.shop);
    
    // First, get the actual App Installation ID
    const appInstallationResponse = await admin.graphql(`
      query {
        currentAppInstallation {
          id
        }
      }
    `);
    
    const appData = await appInstallationResponse.json();
    console.log('App Installation Response:', JSON.stringify(appData, null, 2));
    
    if (!appData.data?.currentAppInstallation?.id) {
      throw new Error('Could not get App Installation ID');
    }
    
    const appInstallationId = appData.data.currentAppInstallation.id;
    console.log('App Installation ID:', appInstallationId);
    
    // Now create the metafield with the correct ID
    const response = await admin.graphql(`
      mutation metafieldsSet($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
            namespace
            key
            value
          }
          userErrors {
            field
            message
          }
        }
      }
    `, {
      variables: {
        metafields: [
          {
            namespace: "onboarding",
            key: "completed",
            type: "single_line_text_field",
            value: "true",
            ownerId: appInstallationId // Use the queried ID
          }
        ]
      }
    });
    
    const data = await response.json();
    console.log('GraphQL response:', JSON.stringify(data, null, 2));
    
    if (data.data?.metafieldsSet?.userErrors?.length > 0) {
      console.error('GraphQL user errors:', data.data.metafieldsSet.userErrors);
      return json({ error: data.data.metafieldsSet.userErrors[0].message }, { status: 400 });
    }
    
    return json({ 
      success: true,
      metafield: data.data?.metafieldsSet?.metafields?.[0]
    });
  } catch (error) {
    console.error('Complete API error:', error);
    return json({ 
      error: error.message || 'Failed to complete onboarding' 
    }, { status: 500 });
  }
};