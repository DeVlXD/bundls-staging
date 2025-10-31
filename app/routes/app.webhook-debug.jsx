// Create this file: app/routes/app.webhook-debug.jsx
// This route helps debug webhook setup

import { json } from "@remix-run/node";
import { useLoaderData, useFetcher } from "@remix-run/react";
import { Card, Page, Text, Button, BlockStack, InlineStack, Badge } from "@shopify/polaris";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  
  try {
    // Get available webhook topics
    const topicsResponse = await admin.graphql(`
      query GetAllWebhookTopics {
        __type(name: "WebhookSubscriptionTopic") {
          enumValues {
            name
            description
          }
        }
      }
    `);
    
    const topicsData = await topicsResponse.json();
    const allTopics = topicsData.data?.__type?.enumValues || [];
    
    // Filter for discount-related topics
    const discountTopics = allTopics.filter(topic => 
      topic.name.toLowerCase().includes('discount')
    );
    
    // Get current webhooks
    const webhooksResponse = await admin.graphql(`
      query GetCurrentWebhooks {
        webhookSubscriptions(first: 100) {
          edges {
            node {
              id
              callbackUrl
              topic
              createdAt
              updatedAt
            }
          }
        }
      }
    `);
    
    const webhooksData = await webhooksResponse.json();
    const currentWebhooks = webhooksData.data?.webhookSubscriptions?.edges || [];
    
    return json({
      allTopics: allTopics.slice(0, 20), // Limit for display
      discountTopics,
      currentWebhooks: currentWebhooks.map(edge => edge.node),
      appUrl: process.env.SHOPIFY_APP_URL
    });
    
  } catch (error) {
    return json({ 
      error: error.message,
      allTopics: [],
      discountTopics: [],
      currentWebhooks: [],
      appUrl: process.env.SHOPIFY_APP_URL
    });
  }
};

export const action = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const action = formData.get("action");
  const topic = formData.get("topic");
  
  if (action === "register-single-webhook" && topic) {
    try {
      const webhookResponse = await admin.graphql(`
        mutation RegisterSingleWebhook($topic: WebhookSubscriptionTopic!, $webhookSubscription: WebhookSubscriptionInput!) {
          webhookSubscriptionCreate(topic: $topic, webhookSubscription: $webhookSubscription) {
            webhookSubscription {
              id
              callbackUrl
              topic
            }
            userErrors {
              field
              message
            }
          }
        }
      `, {
        variables: {
          topic: topic,
          webhookSubscription: {
            callbackUrl: `${process.env.SHOPIFY_APP_URL}/webhooks/discounts/delete`,
            format: "JSON"
          }
        }
      });
      
      const result = await webhookResponse.json();
      
      if (result.data?.webhookSubscriptionCreate?.userErrors?.length > 0) {
        return json({
          success: false,
          message: `Failed to register ${topic}`,
          error: result.data.webhookSubscriptionCreate.userErrors[0].message
        });
      } else {
        return json({
          success: true,
          message: `Successfully registered webhook for ${topic}`,
          webhook: result.data?.webhookSubscriptionCreate?.webhookSubscription
        });
      }
      
    } catch (error) {
      return json({
        success: false,
        error: error.message
      });
    }
  }
  
  if (action === "delete-webhook") {
    const webhookId = formData.get("webhookId");
    try {
      const deleteResponse = await admin.graphql(`
        mutation DeleteWebhook($id: ID!) {
          webhookSubscriptionDelete(id: $id) {
            deletedWebhookSubscriptionId
            userErrors {
              field
              message
            }
          }
        }
      `, {
        variables: { id: webhookId }
      });
      
      const result = await deleteResponse.json();
      
      if (result.data?.webhookSubscriptionDelete?.userErrors?.length > 0) {
        return json({
          success: false,
          error: result.data.webhookSubscriptionDelete.userErrors[0].message
        });
      } else {
        return json({
          success: true,
          message: "Webhook deleted successfully"
        });
      }
      
    } catch (error) {
      return json({
        success: false,
        error: error.message
      });
    }
  }
  
  return json({ success: false, error: "Invalid action" });
};

export default function WebhookDebug() {
  const { allTopics, discountTopics, currentWebhooks, appUrl, error } = useLoaderData();
  const fetcher = useFetcher();
  
  const handleRegisterWebhook = (topic) => {
    fetcher.submit(
      { action: "register-single-webhook", topic },
      { method: "post" }
    );
  };
  
  const handleDeleteWebhook = (webhookId) => {
    fetcher.submit(
      { action: "delete-webhook", webhookId },
      { method: "post" }
    );
  };
  
  return (
    <Page 
      title="🔧 Webhook Debug & Setup"
      backAction={{ content: "Back", url: "/app/auto-cleanup-status" }}
    >
      <BlockStack gap="500">
        
        {/* Environment Check */}
        <Card>
          <BlockStack gap="300">
            <Text variant="headingSm" as="h3">🌍 Environment Check</Text>
            <Text as="p" variant="bodySm">
              <strong>App URL:</strong> {appUrl || "❌ Not set (check SHOPIFY_APP_URL in .env)"}
            </Text>
            <Text as="p" variant="bodySm">
              <strong>Webhook Endpoint:</strong> {appUrl ? `${appUrl}/webhooks/discounts/delete` : "❌ Cannot determine"}
            </Text>
            {!appUrl && (
              <Text as="p" variant="bodySm" tone="critical">
                ⚠️ SHOPIFY_APP_URL environment variable is not set. Webhook registration will fail.
              </Text>
            )}
          </BlockStack>
        </Card>

        {/* Action Results */}
        {fetcher.data && (
          <Card>
            <BlockStack gap="300">
              <Text variant="headingSm" as="h3">
                {fetcher.data.success ? "✅ Success" : "❌ Error"}
              </Text>
              <Text as="p">{fetcher.data.message || fetcher.data.error}</Text>
              {fetcher.data.webhook && (
                <Text as="p" variant="bodySm">
                  Webhook ID: {fetcher.data.webhook.id}
                </Text>
              )}
            </BlockStack>
          </Card>
        )}
        
        {/* Discount-Related Topics */}
        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h2">🎯 Discount Webhook Topics</Text>
            
            {error && (
              <Text as="p" tone="critical">Error: {error}</Text>
            )}
            
            {discountTopics.length > 0 ? (
              <BlockStack gap="300">
                <Text as="p" variant="bodyMd">
                  These are the available webhook topics related to discounts:
                </Text>
                {discountTopics.map(topic => (
                  <div key={topic.name}>
                    <InlineStack gap="300" alignment="center">
                      <div style={{ minWidth: "200px" }}>
                        <Text as="p" variant="bodySm" fontWeight="semibold">
                          {topic.name}
                        </Text>
                        <Text as="p" variant="bodySm" tone="subdued">
                          {topic.description || "No description"}
                        </Text>
                      </div>
                      <Button
                        size="slim"
                        onClick={() => handleRegisterWebhook(topic.name)}
                        disabled={fetcher.state === "submitting"}
                      >
                        Register
                      </Button>
                    </InlineStack>
                  </div>
                ))}
              </BlockStack>
            ) : (
              <Text as="p" variant="bodySm" tone="subdued">
                No discount-related webhook topics found. This might indicate an issue with the GraphQL query.
              </Text>
            )}
          </BlockStack>
        </Card>
        
        {/* Current Webhooks */}
        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h2">📋 Currently Registered Webhooks</Text>
            
            {currentWebhooks.length > 0 ? (
              <BlockStack gap="300">
                {currentWebhooks.map(webhook => (
                  <div key={webhook.id}>
                    <InlineStack gap="300" alignment="center">
                      <div style={{ flex: 1 }}>
                        <Text as="p" variant="bodySm" fontWeight="semibold">
                          {webhook.topic}
                        </Text>
                        <Text as="p" variant="bodySm" tone="subdued">
                          {webhook.callbackUrl}
                        </Text>
                        <Text as="p" variant="bodySm" tone="subdued">
                          Created: {new Date(webhook.createdAt).toLocaleDateString()}
                        </Text>
                      </div>
                      <Badge tone={webhook.topic.toLowerCase().includes('discount') ? "success" : "info"}>
                        {webhook.topic.toLowerCase().includes('discount') ? "Discount" : "Other"}
                      </Badge>
                      <Button
                        size="slim"
                        variant="tertiary"
                        tone="critical"
                        onClick={() => handleDeleteWebhook(webhook.id)}
                        disabled={fetcher.state === "submitting"}
                      >
                        Delete
                      </Button>
                    </InlineStack>
                  </div>
                ))}
              </BlockStack>
            ) : (
              <Text as="p" variant="bodySm" tone="subdued">
                No webhooks are currently registered.
              </Text>
            )}
          </BlockStack>
        </Card>
        
        {/* All Available Topics (for reference) */}
        <Card>
          <BlockStack gap="400">
            <details>
              <summary style={{ cursor: 'pointer', fontWeight: 'bold' }}>
                📚 All Available Webhook Topics ({allTopics.length} shown)
              </summary>
              <BlockStack gap="200" style={{ marginTop: '12px' }}>
                {allTopics.map(topic => (
                  <Text key={topic.name} as="p" variant="bodySm">
                    <strong>{topic.name}</strong>
                    {topic.description && ` - ${topic.description}`}
                  </Text>
                ))}
                {allTopics.length === 20 && (
                  <Text as="p" variant="bodySm" tone="subdued">
                    ... and more (showing first 20)
                  </Text>
                )}
              </BlockStack>
            </details>
          </BlockStack>
        </Card>
        
        {/* Instructions */}
        <Card>
          <BlockStack gap="300">
            <Text variant="headingSm" as="h3">📖 Instructions</Text>
            <BlockStack gap="200">
              <Text as="p" variant="bodySm">
                1. <strong>Check Environment:</strong> Make sure SHOPIFY_APP_URL is set correctly
              </Text>
              <Text as="p" variant="bodySm">
                2. <strong>Register Webhooks:</strong> Try registering the discount-related topics above
              </Text>
              <Text as="p" variant="bodySm">
                3. <strong>Test:</strong> Create and delete a test discount to see if webhook is triggered
              </Text>
              <Text as="p" variant="bodySm">
                4. <strong>Check Logs:</strong> Look at your app logs for webhook processing messages
              </Text>
            </BlockStack>
          </BlockStack>
        </Card>
        
      </BlockStack>
    </Page>
  );
}