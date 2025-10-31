import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { Page, Card, Text, Banner, BlockStack } from "@shopify/polaris";
import shopify from "../shopify.server";
import { cleanupMetafieldsForDeletedDiscount } from "../utils/metafieldCleanup.server";

export const loader = async ({ request }) => {
  const { admin } = await shopify.authenticate.admin(request);
  
  // Test with the known discount ID from your logs
  const testDiscountId = "gid://shopify/DiscountAutomaticNode/1252866359447";
  
  try {
    console.log("🚀 Auto-testing cleanup for:", testDiscountId);
    await cleanupMetafieldsForDeletedDiscount(admin, testDiscountId);
    return json({ 
      success: true, 
      message: `Cleanup completed for ${testDiscountId}`,
      discountId: testDiscountId
    });
  } catch (error) {
    console.error("❌ Auto-test error:", error);
    return json({ 
      error: error.message,
      discountId: testDiscountId
    });
  }
};

export default function CleanupNow() {
  const data = useLoaderData();
  
  return (
    <Page title="Auto Cleanup Test">
      <Card>
        <BlockStack gap="400">
          <Text variant="headingMd">Automatic Cleanup Test</Text>
          
          {data.success ? (
            <Banner tone="success">
              <Text>{data.message}</Text>
            </Banner>
          ) : (
            <Banner tone="critical">
              <Text>Error: {data.error}</Text>
            </Banner>
          )}
          
          <Text variant="bodySm">
            Tested with discount ID: {data.discountId}
          </Text>
          
          <Text variant="bodySm" tone="subdued">
            Check your terminal logs for detailed cleanup process information.
          </Text>
        </BlockStack>
      </Card>
    </Page>
  );
}