import { useEffect } from "react";
import { useFetcher } from "@remix-run/react";
import {
  Page,
  Layout,
  Text,
  Card,
  Button,
  BlockStack,
  Box,
  List,
  Link,
  InlineStack,
  Icon,
  Banner,
  EmptyState,
} from "@shopify/polaris";
import { TitleBar, useAppBridge } from "@shopify/app-bridge-react";
import { json } from "@remix-run/node";

import { authenticate } from "../shopify.server";
// import your logo asset
import appLogo from "/app-logo.jpeg";

export const loader = async ({ request }) => {
  await authenticate.admin(request);
  return json({});
};

export default function Index() {
  const fetcher = useFetcher();
  const shopify = useAppBridge();

  // Navigate to Shopify discounts page
  const navigateToShopifyDiscounts = () => {
    open("shopify://admin/discounts", "_top");
  };

  return (
    <Page>
      <TitleBar title="Bundls: Easy BOGO & Volume Discounts" />
      <BlockStack gap="500">
        {/* Welcome Banner */}
        <Layout>
          <Layout.Section>
            <Banner title="Welcome to Bundls App" status="info">
              <p>
                Create and manage powerful volume and BOGO discounts to boost your sales.
                Get started by setting up your first discount.
              </p>
            </Banner>
          </Layout.Section>
        </Layout>

        {/* Main Content */}
        <Layout>
          <Layout.Section>
            <Card>
              <BlockStack gap="500">
                <BlockStack gap="200">
                  <Text as="h2" variant="headingMd">
                    Boost Your Store's Sales with Bundls
                  </Text>
                  <Text variant="bodyMd" as="p">
                    Bundls provides easy-to-use tools for creating volume-based and BOGO (Buy One Get One)
                    discounts to help you increase average order value and conversion rates.
                    Customize discount rules to fit your business needs and watch your sales grow.
                  </Text>
                </BlockStack>

                <BlockStack gap="500">
                  {/* Volume Discounts Section */}
                  <InlineStack gap="500" blockAlign="center">
                    <Box
                      background="bg-surface-secondary"
                      borderRadius="300"
                      padding="500"
                      minWidth="60px"
                      minHeight="60px"
                      borderWidth="025"
                      borderColor="border"
                    >
                      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
                        <Text as="span" fontWeight="bold" variant="headingLg">V</Text>
                      </div>
                    </Box>
                    <BlockStack gap="200" maxWidth="700px">
                      <Text as="h3" variant="headingMd">
                        Volume Discounts
                      </Text>
                      <Text as="p" variant="bodyMd">
                        Encourage customers to buy more with quantity-based discounts.
                        Offer percentage or fixed discounts when customers purchase multiple items.
                      </Text>
                    </BlockStack>
                  </InlineStack>

                  {/* BOGO Discounts Section */}
                  <InlineStack gap="500" blockAlign="center">
                    <Box
                      background="bg-surface-secondary"
                      borderRadius="300"
                      padding="500"
                      minWidth="60px"
                      minHeight="60px"
                      borderWidth="025"
                      borderColor="border"
                    >
                      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
                        <Text as="span" fontWeight="bold" variant="headingLg">B</Text>
                      </div>
                    </Box>
                    <BlockStack gap="200" maxWidth="700px">
                      <Text as="h3" variant="headingMd">
                        BOGO Discounts
                      </Text>
                      <Text as="p" variant="bodyMd">
                        Create Buy One Get One offers to move inventory faster.
                        Set up flexible BOGO promotions like "Buy 2, Get 1 Free" or
                        "Buy 2, Get 50% off" to drive more sales.
                      </Text>
                    </BlockStack>
                  </InlineStack>
                </BlockStack>
              </BlockStack>
            </Card>
          </Layout.Section>

          <Layout.Section variant="oneThird">
            <BlockStack gap="500">
              <Card>
                <BlockStack gap="200">
                  <Text as="h2" variant="headingMd">
                    App Features
                  </Text>
                  <List>
                    <List.Item>
                      Customizable volume discounts based on quantity
                    </List.Item>
                    <List.Item>
                      Flexible BOGO promotions
                    </List.Item>
                    <List.Item>
                      Beautiful discount app blocks for your store theme
                    </List.Item>
                    <List.Item>
                      Easy to configure and manage
                    </List.Item>
                    <List.Item>
                      Compatible with all Shopify themes
                    </List.Item>
                  </List>
                </BlockStack>
              </Card>

              <Card>
                <BlockStack gap="200">
                  <Text as="h2" variant="headingMd">
                    Getting Started
                  </Text>
                  <List ordered>
                    <List.Item>Choose a discount type (Volume or BOGO)</List.Item>
                    <List.Item>Configure your discount rules and conditions</List.Item>
                    <List.Item>Add app blocks to your theme to display discounts</List.Item>
                    <List.Item>Publish and watch your sales grow!</List.Item>
                  </List>
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>

        {/* No Discounts Created Yet State */}
        <Layout>
          <Layout.Section>
            <Card>
              <BlockStack gap="200">
                <EmptyState
                  gap="200"
                  heading="Create your first discount bundle"
                  action={{
                    content: 'Create Discount',
                    onAction: navigateToShopifyDiscounts,
                  }}
                  image={
                    <img
                      src={appLogo}
                      alt="App Logo"
                      style={{
                        width: '150px',
                        height: '150px',
                        borderRadius: '50%',
                        marginBottom: '3rem'
                      }}
                    />
                  }
                >
                  <p>
                    You haven't created any discounts yet. Start by creating a volume or BOGO discount bundle to boost your sales.
                  </p>
                </EmptyState>
              </BlockStack>
            </Card>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
