// Create: app/routes/test.cleanup.jsx
// Single test file with all latest fixes

import { json } from "@remix-run/node";
import { useActionData, useNavigation, useSubmit } from "@remix-run/react";
import { Page, Card, Button, BlockStack, Text, Banner } from "@shopify/polaris";
import { useState, useCallback } from "react";
import shopify from "../shopify.server";

// Import the cleanup function
import { cleanupMetafieldsForDeletedDiscount } from "../utils/metafieldCleanup.server";

export const action = async ({ request }) => {
  const { admin } = await shopify.authenticate.admin(request);
  const formData = await request.formData();
  const discountId = formData.get("discountId");
  
  if (!discountId) {
    return json({ error: "No discount ID provided" });
  }
  
  try {
    console.log("🧪 Testing cleanup for discount ID:", discountId);
    await cleanupMetafieldsForDeletedDiscount(admin, discountId);
    return json({ success: true, message: `Cleanup completed for ${discountId}` });
  } catch (error) {
    console.error("❌ Test cleanup error:", error);
    return json({ error: error.message });
  }
};

export default function TestCleanup() {
  const actionData = useActionData();
  const navigation = useNavigation();
  const submit = useSubmit();
  const isLoading = navigation.state === "submitting";
  
  const [discountId, setDiscountId] = useState("gid://shopify/DiscountAutomaticNode/1252866359447");
  
  const handleSubmit = useCallback(() => {
    if (!discountId.trim()) {
      alert("Please enter a discount ID");
      return;
    }
    
    const formData = new FormData();
    formData.append("discountId", discountId);
    submit(formData, { method: "post" });
  }, [discountId, submit]);
  
  // Quick test buttons for your known discount IDs
  const testDiscountIds = [
    "gid://shopify/DiscountAutomaticNode/1252866359447",
    "gid://shopify/DiscountAutomaticNode/1252863541399"
  ];
  
  const handleQuickTest = useCallback((id) => {
    const formData = new FormData();
    formData.append("discountId", id);
    submit(formData, { method: "post" });
  }, [submit]);
  
  return (
    <Page title="Test Metafield Cleanup">
      <Card>
        <BlockStack gap="400">
          <Text variant="headingMd">Test Manual Cleanup</Text>
          
          <BlockStack gap="300">
            <Text>Enter discount ID manually:</Text>
            <input
              type="text"
              value={discountId}
              onChange={(e) => setDiscountId(e.target.value)}
              placeholder="gid://shopify/DiscountAutomaticNode/..."
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                fontSize: '14px'
              }}
              disabled={isLoading}
            />
            
            <Button 
              onClick={handleSubmit}
              variant="primary" 
              loading={isLoading}
              disabled={isLoading || !discountId.trim()}
            >
              {isLoading ? "Testing..." : "Test Cleanup"}
            </Button>
          </BlockStack>
          
          <Text variant="headingSm">Or test with known IDs from your logs:</Text>
          <BlockStack gap="200">
            {testDiscountIds.map((id, index) => (
              <Button
                key={index}
                onClick={() => handleQuickTest(id)}
                disabled={isLoading}
                variant="secondary"
              >
                Test: {id.split('/').pop()} (#{index + 1})
              </Button>
            ))}
          </BlockStack>
          
          {actionData?.success && (
            <Banner tone="success">
              <Text>{actionData.message}</Text>
            </Banner>
          )}
          
          {actionData?.error && (
            <Banner tone="critical">
              <Text>Error: {actionData.error}</Text>
            </Banner>
          )}
          
          <Banner tone="info">
            <Text variant="bodySm">
              This will test the cleanup function directly. Watch your terminal for detailed logs during the cleanup process.
            </Text>
          </Banner>
        </BlockStack>
      </Card>
    </Page>
  );
}