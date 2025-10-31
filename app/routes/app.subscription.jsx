// app/routes/app.subscription.jsx
import { redirect } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData, Form } from "@remix-run/react";
import {
  Page,
  Card,
  Button,
  Text,
  BlockStack,
  Box,
  Divider,
  Banner
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { getActivePlan } from "../utils/getPlan";

export async function loader({ request }) {
  const planData = await getActivePlan(request);
  
  if (planData.tier === "Free") {
    return redirect("/app/pricing");
  }
  
  return json({ plan: planData });
}

export async function action({ request }) {
  const { billing, session } = await authenticate.admin(request);
  const { shop } = session;
  const myShop = shop.replace(/\.myshopify\.com$/, "");
  
  const formData = await request.formData();
  const action = formData.get("action");
  
  if (action === "cancel") {
    try {
      // Get current subscription
      const planData = await getActivePlan(request);
      
      if (planData.id) {
        // Cancel the subscription
        await billing.cancel({
          subscriptionId: planData.id,
          isTest: true,
        });
        
        return redirect("/app/pricing?cancelled=true");
      }
    } catch (error) {
      console.error("Error cancelling subscription:", error);
      return json({ error: "Failed to cancel subscription" }, { status: 500 });
    }
  }
  
  return redirect("/app/subscription");
}

export default function SubscriptionPage() {
  const { plan } = useLoaderData();
  
  return (
    <Page>
      <ui-title-bar title="Subscription Management" />
      
      <Card sectioned>
        <BlockStack gap="400">
          <Box>
            <Text as="h2" variant="headingMd">
              Current Subscription
            </Text>
          </Box>
          
          <Box>
            <Text as="p" variant="bodyLg">
              <strong>Plan:</strong> {plan.tier}
            </Text>
            {plan.interval && (
              <Text as="p" variant="bodyLg">
                <strong>Billing:</strong> {plan.interval}
              </Text>
            )}
          </Box>
          
          <Divider />
          
          <Box>
            <Text as="h3" variant="headingSm">
              Manage Your Subscription
            </Text>
          </Box>
          
          <Banner tone="info">
            <Text as="p">
              Want to change your plan? Visit the pricing page to upgrade or downgrade.
            </Text>
          </Banner>
          
          <BlockStack gap="200">
            <Button url="/app/pricing">
              Change Plan
            </Button>
            
            <Form method="post">
              <input type="hidden" name="action" value="cancel" />
              <Button 
                tone="critical" 
                variant="plain"
                submit
                onClick={() => {
                  return confirm("Are you sure you want to cancel your subscription? You will lose access to premium features.");
                }}
              >
                Cancel Subscription
              </Button>
            </Form>
          </BlockStack>
        </BlockStack>
      </Card>
    </Page>
  );
}