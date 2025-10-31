// app/routes/app.webhook-test.jsx

import { useState } from "react";
import { json } from "@remix-run/node";
import { Form, useActionData, useNavigation } from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  Button,
  TextField,
  BlockStack,
  Banner,
  Text,
} from "@shopify/polaris";

export const action = async ({ request }) => {
  const formData = await request.formData();
  const testType = formData.get("testType");

  let url = "";

  try {
    let response;

    if (testType === "direct") {
      // Test the webhook endpoint directly (will fail authentication but should reach the route)
      url = "https://paradise-converted-catalyst-precisely.trycloudflare.com/webhooks/discounts/update";
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Mock some basic headers (won't pass HMAC validation)
          "X-Shopify-Topic": "discounts/update",
          "X-Shopify-Shop-Domain": "revynox.myshopify.com",
        },
        body: JSON.stringify({
          admin_graphql_api_id: "gid://shopify/DiscountNode/test123",
          title: "Test Discount",
        }),
      });
    } else if (testType === "tunnel") {
      // Test if tunnel is responsive at all
      url = "https://paradise-converted-catalyst-precisely.trycloudflare.com";
      response = await fetch(url, {
        method: "GET",
      });
    } else if (testType === "localhost") {
      // Test localhost directly
      url = "http://localhost:3000/webhooks/discounts/update";
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          admin_graphql_api_id: "gid://shopify/DiscountNode/test123",
          title: "Test Discount",
        }),
      });
    }

    if (!response) {
      throw new Error("No response received from fetch request");
    }

    const responseText = await response.text();

    return json({
      success: true,
      status: response.status,
      statusText: response.statusText,
      url,
      responseText: responseText.slice(0, 500), // Limit response text
    });

  } catch (error) {
    return json({
      success: false,
      error: error.message,
      url,
    });
  }
};

export default function WebhookTest() {
  const actionData = useActionData();
  const navigation = useNavigation();
  const isLoading = navigation.state === "submitting";

  return (
    <Page title="Webhook Testing">
      <Layout>
        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <Text variant="headingMd" as="h2">
                Debug Webhook Connectivity
              </Text>
              
              <Text as="p" variant="bodySm" tone="subdued">
                Test different endpoints to debug the webhook issue:
              </Text>

              <Form method="post">
                <BlockStack gap="300">
                  <Button
                    submit
                    name="testType"
                    value="tunnel"
                    disabled={isLoading}
                    variant="primary"
                  >
                    Test Tunnel (GET Request)
                  </Button>
                  
                  <Button
                    submit
                    name="testType"
                    value="direct"
                    disabled={isLoading}
                  >
                    Test Webhook Endpoint (POST)
                  </Button>
                  
                  <Button
                    submit
                    name="testType"
                    value="localhost"
                    disabled={isLoading}
                  >
                    Test Localhost Direct
                  </Button>
                </BlockStack>
              </Form>

              {actionData && (
                <Card>
                  <BlockStack gap="300">
                    <Text variant="headingSm" as="h3">
                      Test Results
                    </Text>
                    
                    {actionData.success ? (
                      <Banner tone={actionData.status === 200 ? "success" : "warning"}>
                        <BlockStack gap="200">
                          <Text>URL: {actionData.url}</Text>
                          <Text>Status: {actionData.status} {actionData.statusText}</Text>
                          {actionData.responseText && (
                            <Text>Response: {actionData.responseText}</Text>
                          )}
                        </BlockStack>
                      </Banner>
                    ) : (
                      <Banner tone="critical">
                        <BlockStack gap="200">
                          <Text>URL: {actionData.url}</Text>
                          <Text>Error: {actionData.error}</Text>
                        </BlockStack>
                      </Banner>
                    )}
                  </BlockStack>
                </Card>
              )}

              <Card background="surface-neutral">
                <BlockStack gap="200">
                  <Text variant="headingSm" as="h3">
                    What each test does:
                  </Text>
                  <Text as="p" variant="bodySm">
                    <strong>Tunnel Test:</strong> Checks if the Cloudflare tunnel is responsive
                  </Text>
                  <Text as="p" variant="bodySm">
                    <strong>Webhook Test:</strong> Tests the webhook endpoint (will fail auth but should reach the route)
                  </Text>
                  <Text as="p" variant="bodySm">
                    <strong>Localhost Test:</strong> Tests your local server directly
                  </Text>
                </BlockStack>
              </Card>
            </BlockStack>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}