import { useEffect, useState } from "react";
import { useFetcher, useLoaderData } from "@remix-run/react";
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
  Badge,
  Divider,
} from "@shopify/polaris";
import { TitleBar, useAppBridge } from "@shopify/app-bridge-react";
import { json } from "@remix-run/node";
import {
  ArrowRightIcon,
  StarIcon,
  GiftCardIcon,
  ViewIcon,
  PlusIcon,
  ChartVerticalIcon,
  AlertCircleIcon,
} from "@shopify/polaris-icons";

import { authenticate } from "../shopify.server";
import { getActivePlan } from "../utils/getPlan";
import { getDiscountAnalytics, getErrorAnalytics } from "../utils/analytics.server";
// import your logo asset
import appLogo from "/app-logo.jpg";
import bogoIcon from "/bogoIcon.svg";
import volumeIcon from "/volumeIcon.svg";

import OnboardingSetup from "./app.onboarding";

export const loader = async ({ request }) => {
  const { session, admin } = await authenticate.admin(request);
  const { shop } = session;

  // Check onboarding status first
  let onboardingCompleted = false;
  try {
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
    onboardingCompleted = data.data.currentAppInstallation.metafield?.value === 'true';
  } catch (error) {
    console.error('Error checking onboarding status:', error);
    // Default to false to show onboarding on error
  }

  const currentPlan = await getActivePlan(request);

  // Fetch real analytics data
  const analytics = await getDiscountAnalytics(shop, { dateRange: 'last30' });
  const errorLogs = await getErrorAnalytics(shop, 'last30');

  // Process analytics data
  const totalDiscounts = analytics.length;
  const volumeDiscounts = analytics.filter(a => a.discountType.toLowerCase() === 'volume');
  const bogoDiscounts = analytics.filter(a => a.discountType.toLowerCase() === 'bogo');

  // Calculate metrics
  const totalRevenue = analytics.reduce((sum, a) => sum + (a.cartValue || 0), 0);
  const averageOrderValue = analytics.length > 0 ? totalRevenue / analytics.length : 0;
  const totalErrors = errorLogs.length;
  const successRate = totalDiscounts > 0 ? ((totalDiscounts / (totalDiscounts + totalErrors)) * 100) : 100;

  // Get unique discount codes
  const uniqueDiscounts = new Set(analytics.map(a => a.discountId)).size;

  const analyticsData = {
    totalDiscounts,
    totalRevenue,
    averageOrderValue,
    successRate,
    uniqueDiscounts,
    volumeCount: volumeDiscounts.length,
    bogoCount: bogoDiscounts.length,
    totalErrors,
  };

  return json({ currentPlan, analyticsData, onboardingCompleted, shop: session.shop });
};

export default function Index() {
  const fetcher = useFetcher();
  const shopify = useAppBridge();
  const { currentPlan, analyticsData, onboardingCompleted: initialOnboardingCompleted } = useLoaderData();
  const { shop } = useLoaderData();

  // Add onboarding state
  const [showOnboarding, setShowOnboarding] = useState(!initialOnboardingCompleted);

  // Check if user has a paid plan
  const isPaidPlan = currentPlan !== "Free";

  // Handle onboarding completion
  const handleOnboardingComplete = async () => {
    try {
      const response = await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (response.ok) {
        setShowOnboarding(false);
      } else {
        console.error('Failed to complete onboarding');
        setShowOnboarding(false); // Still hide onboarding
      }
    } catch (error) {
      console.error('Error completing onboarding:', error);
      setShowOnboarding(false); // Still hide onboarding
    }
  };

  // Show onboarding if not completed
  if (showOnboarding) {
    return <OnboardingSetup onComplete={handleOnboardingComplete} />;
  }

  // Navigate to Shopify discounts page
  const navigateToShopifyDiscounts = () => {
    open("shopify://admin/discounts", "_top");
  };

  return (
    <Page>
      <TitleBar title="Bundls: Easy BOGO & Volume Discounts" />

      {/* Hero Section */}
      <Box paddingBlockEnd="600">
        <Card padding={0}>
          <Box
            background="bg-fill-brand"
            padding="600"
            borderRadius="300"
          >
            <InlineStack align="space-between" blockAlign="center">
              <BlockStack gap="300">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <h1 style={{
                    fontSize: '28px',
                    fontWeight: 600,
                    color: 'white',
                    margin: 0,
                  }}>
                    Welcome to Bundls
                  </h1>
                  {isPaidPlan && (
                    <span style={{
                      backgroundColor: '#b4f5c1',
                      color: '#1a1a1a',
                      fontSize: '12px',
                      padding: '2px 8px',
                      borderRadius: '12px',
                      fontWeight: 600,
                      lineHeight: 1,
                    }}>
                      Pro
                    </span>
                  )}
                </div>


                <Text as="p" variant="bodyLg" tone="text-inverse">
                  Supercharge your sales with intelligent discount strategies
                </Text>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <Button
                    variant="primary"
                    tone="critical"
                    size="large"
                    icon={PlusIcon}
                    onClick={navigateToShopifyDiscounts}
                  >
                    Create Discount
                  </Button>
                  <Button
                    variant="primary"
                    size="large"
                    onClick={navigateToShopifyDiscounts}
                  >
                    View Discounts
                  </Button>
                  <Button variant="secondary" size="large" url="/app/analytics">
                    View Analytics
                  </Button>
                </div>
              </BlockStack>

              <Box minWidth="120px">
                <img
                  src={appLogo}
                  alt="Bundls Logo"
                  style={{
                    width: '100px',
                    height: '100px',
                    borderRadius: '50%',
                    border: '3px solid rgba(255,255,255,0.2)',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.1)'
                  }}
                />
              </Box>
            </InlineStack>
          </Box>
        </Card>
      </Box>

      <BlockStack gap="600">
        {/* Stats Overview - Now with Real Data */}
        <div style={{ width: '100%', margin: '0', padding: '0' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '1rem', width: '100%' }}>
            {/* Total Discount Events - Red */}
            <div style={{
              backgroundColor: 'rgba(255, 99, 99, 0.15)',
              borderRadius: '12px',
              border: '1px solid rgba(255, 99, 99, 0.3)',
              padding: '20px'
            }}>
              <BlockStack gap="200">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h3" variant="headingSm" tone="subdued">
                    Total Discount Events
                  </Text>
                  <div style={{
                    backgroundColor: 'rgba(255, 99, 99, 0.3)',
                    borderRadius: '50%',
                    padding: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <Icon source={ViewIcon} tone="base" />
                  </div>
                </InlineStack>
                <Text as="p" variant="heading2xl" fontWeight="bold">
                  {analyticsData.totalDiscounts}
                </Text>
                <Text as="p" variant="bodySm" tone={analyticsData.totalDiscounts > 0 ? "success" : "subdued"}>
                  {analyticsData.totalDiscounts > 0
                    ? `${analyticsData.volumeCount} volume, ${analyticsData.bogoCount} BOGO`
                    : "Ready to create your first discount"
                  }
                </Text>
              </BlockStack>
            </div>

            {/* Total Revenue - Yellow */}
            <div style={{
              backgroundColor: 'rgba(255, 235, 59, 0.15)',
              borderRadius: '12px',
              border: '1px solid rgba(255, 235, 59, 0.4)',
              padding: '20px'
            }}>
              <BlockStack gap="200">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h3" variant="headingSm" tone="subdued">
                    Total Revenue
                  </Text>
                  <div style={{
                    backgroundColor: 'rgba(255, 235, 59, 0.3)',
                    borderRadius: '50%',
                    padding: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <Icon source={StarIcon} tone="base" />
                  </div>
                </InlineStack>
                <Text as="p" variant="heading2xl" fontWeight="bold">
                  ${analyticsData.totalRevenue.toFixed(0)}
                </Text>
                <Text as="p" variant="bodySm" tone="subdued">
                  From discount campaigns
                </Text>
              </BlockStack>
            </div>

            {/* Average Order Value - Blue */}
            <div style={{
              backgroundColor: 'rgba(66, 153, 225, 0.15)',
              borderRadius: '12px',
              border: '1px solid rgba(66, 153, 225, 0.3)',
              padding: '20px'
            }}>
              <BlockStack gap="200">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h3" variant="headingSm" tone="subdued">
                    Avg Order Value
                  </Text>
                  <div style={{
                    backgroundColor: 'rgba(66, 153, 225, 0.3)',
                    borderRadius: '50%',
                    padding: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <Icon source={GiftCardIcon} tone="base" />
                  </div>
                </InlineStack>
                <Text as="p" variant="heading2xl" fontWeight="bold">
                  ${analyticsData.averageOrderValue.toFixed(0)}
                </Text>
                <Text as="p" variant="bodySm" tone="subdued">
                  Per discount transaction
                </Text>
              </BlockStack>
            </div>

            {/* Success Rate - Green */}
            <div style={{
              backgroundColor: 'rgba(72, 187, 120, 0.15)',
              borderRadius: '12px',
              border: '1px solid rgba(72, 187, 120, 0.3)',
              padding: '20px'
            }}>
              <BlockStack gap="200">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h3" variant="headingSm" tone="subdued">
                    Success Rate
                  </Text>
                  <div style={{
                    backgroundColor: 'rgba(72, 187, 120, 0.3)',
                    borderRadius: '50%',
                    padding: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <Icon source={analyticsData.successRate >= 90 ? ChartVerticalIcon : AlertCircleIcon} tone="base" />
                  </div>
                </InlineStack>
                <Text as="p" variant="heading2xl" fontWeight="bold">
                  {analyticsData.successRate.toFixed(1)}%
                </Text>
                <Text as="p" variant="bodySm" tone={analyticsData.successRate >= 90 ? "success" : "warning"}>
                  {analyticsData.totalErrors > 0
                    ? `${analyticsData.totalErrors} errors tracked`
                    : "No errors detected"
                  }
                </Text>
              </BlockStack>
            </div>
          </div>
        </div>

        {/* Show analytics banner if there's data */}
        {analyticsData.totalDiscounts > 0 && (
          <Banner tone="success">
            <InlineStack align="space-between" blockAlign="center">
              <div>
                <Text as="p" variant="bodyMd" fontWeight="semibold">
                  Great progress! You have {analyticsData.uniqueDiscounts} unique discount{analyticsData.uniqueDiscounts !== 1 ? 's' : ''} generating revenue.
                </Text>
                <Text as="p" variant="bodySm" tone="subdued">
                  View detailed analytics to optimize your discount strategies.
                </Text>
              </div>
              <Button variant="primary" url="/app/analytics">
                View Full Analytics
              </Button>
            </InlineStack>
          </Banner>
        )}

        {/* Main Content */}
        <Layout>
          <Layout.Section>
            <BlockStack gap="500">
              {/* Discount Types */}
              <Card>
                <Box padding="500">
                  <BlockStack gap="500">
                    <BlockStack gap="200">
                      <Text as="h2" variant="headingLg">
                        Choose Your Discount Strategy
                      </Text>
                      <Text variant="bodyMd" tone="subdued">
                        Select the perfect discount type to maximize your sales potential
                      </Text>
                    </BlockStack>

                    <InlineStack gap="500">
                      {/* Volume Discounts Card */}
                      <Card>
                        <Box
                          padding="500"
                          borderRadius="300"
                          background="bg-surface-secondary"
                        >
                          <BlockStack gap="400">
                            <Box
                              background="bg-fill-success-secondary"
                              borderRadius="200"
                              padding="300"
                              width="fit-content"
                            >
                              <img
                                src={volumeIcon}
                                alt="Volume Discount Icon"
                                style={{
                                  width: '50px',
                                  height: '50px',
                                  borderRadius: '50%'
                                }}
                              />
                            </Box>

                            <BlockStack gap="200">
                              <InlineStack align="start" blockAlign="center">
                                <Text as="h3" variant="headingMd">
                                  Volume Discounts
                                </Text>
                                <Badge tone="info" size="small">
                                  {analyticsData.volumeCount > 0 ? `${analyticsData.volumeCount} active` : 'Popular'}
                                </Badge>
                              </InlineStack>
                              <Text as="p" variant="bodyMd" tone="subdued">
                                Boost average order value with quantity-based pricing tiers. Perfect for wholesale and bulk purchases.
                              </Text>
                            </BlockStack>

                            <Box paddingBlockStart="200">
                              <Button
                                variant="primary"
                                tone="success"
                                fullWidth
                                icon={ArrowRightIcon}
                                onClick={navigateToShopifyDiscounts}
                              >
                                Create Volume Discount
                              </Button>
                            </Box>
                          </BlockStack>
                        </Box>
                      </Card>

                      {/* BOGO Discounts Card */}
                      <Card>
                        <Box
                          padding="500"
                          borderRadius="300"
                          background="bg-surface-secondary"
                        >
                          <BlockStack gap="400">
                            <Box
                              background="bg-fill-success-secondary"
                              borderRadius="200"
                              padding="300"
                              width="fit-content"
                            >
                              <img
                                src={bogoIcon}
                                alt="BOGO Discount Icon"
                                style={{
                                  width: '50px',
                                  height: '50px',
                                  borderRadius: '50%'
                                }}
                              />
                            </Box>

                            <BlockStack gap="200">
                              <InlineStack align="start" blockAlign="center">
                                <Text as="h3" variant="headingMd">
                                  BOGO Discounts
                                </Text>
                                <Badge tone="success" size="small">
                                  {analyticsData.bogoCount > 0 ? `${analyticsData.bogoCount} active` : 'Hot'}
                                </Badge>
                              </InlineStack>
                              <Text as="p" variant="bodyMd" tone="subdued">
                                Drive impulse purchases with irresistible buy-one-get-one offers that customers can't resist.
                              </Text>
                            </BlockStack>

                            <Box paddingBlockStart="200">
                              <Button
                                variant="primary"
                                tone="success"
                                fullWidth
                                icon={ArrowRightIcon}
                                onClick={navigateToShopifyDiscounts}
                              >
                                Create BOGO Discount
                              </Button>
                            </Box>
                          </BlockStack>
                        </Box>
                      </Card>
                    </InlineStack>
                  </BlockStack>
                </Box>
              </Card>

              {/* Empty State with Modern Design */}
              <Card>
                <Box padding="600">
                  <BlockStack gap="500" align="center">
                    <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
                      <Box
                        background="bg-fill-info-secondary"
                        borderRadius="full"
                        padding="500"
                        width="fit-content"
                      >
                        <Icon source={GiftCardIcon} tone="info" />
                      </Box>
                    </div>

                    <BlockStack gap="300" align="center">
                      <Text as="h2" variant="headingLg" alignment="center">
                        {analyticsData.totalDiscounts > 0
                          ? "Expand Your Discount Strategy"
                          : "Ready to Launch Your First Campaign?"
                        }
                      </Text>
                      <Text as="p" variant="bodyLg" tone="subdued" alignment="center">
                        {analyticsData.totalDiscounts > 0
                          ? `You're off to a great start! Create more discount campaigns to maximize your ${analyticsData.totalRevenue > 0 ? '$' + analyticsData.totalRevenue.toFixed(0) : ''} revenue potential.`
                          : "Join thousands of merchants who've increased their sales by 35% on average with smart bundling strategies."
                        }
                      </Text>
                    </BlockStack>

                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', alignItems: 'center' }}>
                      <Button
                        variant="primary"
                        size="large"
                        icon={PlusIcon}
                        onClick={navigateToShopifyDiscounts}
                      >
                        {analyticsData.totalDiscounts > 0 ? "Create Another Discount" : "Create Discount Bundle"}
                      </Button>
                      <Button variant="secondary" size="large" url="/app/analytics">
                        {analyticsData.totalDiscounts > 0 ? "View Analytics" : "Watch Demo"}
                      </Button>
                      <Button variant="secondary" size="large" url="/app/analytics">
                        {analyticsData.totalDiscounts > 0 ? "View Analytics" : "Watch Demo"}
                      </Button>
                    </div>

                    <Box paddingBlockStart="400">
                      <InlineStack gap="400" align="center">
                        <Text as="span" variant="bodySm" tone="subdued">
                          ⚡ Quick setup
                        </Text>
                        <Text as="span" variant="bodySm" tone="subdued">
                          📈 Instant results
                        </Text>
                        <Text as="span" variant="bodySm" tone="subdued">
                          🎯 Smart targeting
                        </Text>
                      </InlineStack>
                    </Box>
                  </BlockStack>
                </Box>
              </Card>
            </BlockStack>
          </Layout.Section>

          {/* Sidebar */}
          <Layout.Section variant="oneThird">
            <BlockStack gap="500">
              {/* Analytics Summary Card - New */}
              {analyticsData.totalDiscounts > 0 && (
                <Card>
                  <Box padding="500">
                    <BlockStack gap="400">
                      <BlockStack gap="200">
                        <InlineStack gap="200" blockAlign="center">
                          <Text as="h2" variant="headingMd">
                            Your Performance
                          </Text>
                          <Badge tone="success" size="small">Live Data</Badge>
                        </InlineStack>
                        <Text variant="bodySm" tone="subdued">
                          Last 30 days analytics summary
                        </Text>
                      </BlockStack>

                      <BlockStack gap="300">
                        <InlineStack gap="300" blockAlign="center">
                          <Text as="span" variant="bodyMd">📊</Text>
                          <Text as="p" variant="bodyMd">
                            {analyticsData.uniqueDiscounts} unique discount campaigns
                          </Text>
                        </InlineStack>
                        <InlineStack gap="300" blockAlign="center">
                          <Text as="span" variant="bodyMd">💰</Text>
                          <Text as="p" variant="bodyMd">
                            ${analyticsData.totalRevenue.toFixed(0)} total revenue tracked
                          </Text>
                        </InlineStack>
                        <InlineStack gap="300" blockAlign="center">
                          <Text as="span" variant="bodyMd">📈</Text>
                          <Text as="p" variant="bodyMd">
                            ${analyticsData.averageOrderValue.toFixed(0)} average order value
                          </Text>
                        </InlineStack>
                        <InlineStack gap="300" blockAlign="center">
                          <Text as="span" variant="bodyMd">✅</Text>
                          <Text as="p" variant="bodyMd">
                            {analyticsData.successRate.toFixed(1)}% success rate
                          </Text>
                        </InlineStack>
                      </BlockStack>

                      <Button variant="primary" fullWidth url="/app/analytics">
                        View Detailed Analytics
                      </Button>
                    </BlockStack>
                  </Box>
                </Card>
              )}

              {/* Features Card */}
              <Card>
                <Box padding="500">
                  <BlockStack gap="400">
                    <BlockStack gap="200">
                      <InlineStack gap="200" blockAlign="center">
                        <Text as="h2" variant="headingMd">
                          Why Choose Bundls?
                        </Text>
                        <Badge tone="success" size="small">Premium</Badge>
                      </InlineStack>
                      <Text variant="bodySm" tone="subdued">
                        Powerful features designed for growth
                      </Text>
                    </BlockStack>

                    <BlockStack gap="300">
                      <InlineStack gap="300" blockAlign="center">
                        <Text as="span" variant="bodyMd">🎯</Text>
                        <Text as="p" variant="bodyMd">
                          Smart quantity-based pricing
                        </Text>
                      </InlineStack>
                      <InlineStack gap="300" blockAlign="center">
                        <Text as="span" variant="bodyMd">⚡</Text>
                        <Text as="p" variant="bodyMd">
                          Lightning-fast setup process
                        </Text>
                      </InlineStack>
                      <InlineStack gap="300" blockAlign="center">
                        <Text as="span" variant="bodyMd">🎨</Text>
                        <Text as="p" variant="bodyMd">
                          Beautiful storefront displays
                        </Text>
                      </InlineStack>
                      <InlineStack gap="300" blockAlign="center">
                        <Text as="span" variant="bodyMd">📊</Text>
                        <Text as="p" variant="bodyMd">
                          Real-time analytics dashboard
                        </Text>
                      </InlineStack>
                      <InlineStack gap="300" blockAlign="center">
                        <Text as="span" variant="bodyMd">🔧</Text>
                        <Text as="p" variant="bodyMd">
                          Works with any Shopify theme
                        </Text>
                      </InlineStack>
                    </BlockStack>
                  </BlockStack>
                </Box>
              </Card>

              {/* Quick Start Guide */}
              <Card>
                <Box padding="500">
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Quick Start Guide
                    </Text>

                    <BlockStack gap="300">
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <div style={{
                          background: 'var(--p-color-bg-fill-brand)',
                          borderRadius: '50%',
                          minWidth: '24px',
                          minHeight: '24px',
                          width: '24px',
                          height: '24px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <Text as="span" variant="bodySm" fontWeight="bold" tone="text-inverse">
                            1
                          </Text>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd" fontWeight="semibold">
                              Choose Your Strategy
                            </Text>
                            <Text as="p" variant="bodySm" tone="subdued">
                              Select volume or BOGO discounts
                            </Text>
                          </BlockStack>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <div style={{
                          background: 'var(--p-color-bg-fill-brand)',
                          borderRadius: '50%',
                          minWidth: '24px',
                          minHeight: '24px',
                          width: '24px',
                          height: '24px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <Text as="span" variant="bodySm" fontWeight="bold" tone="text-inverse">
                            2
                          </Text>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd" fontWeight="semibold">
                              Configure Rules
                            </Text>
                            <Text as="p" variant="bodySm" tone="subdued">
                              Set quantities, discounts & conditions
                            </Text>
                          </BlockStack>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <div style={{
                          background: 'var(--p-color-bg-fill-brand)',
                          borderRadius: '50%',
                          minWidth: '24px',
                          minHeight: '24px',
                          width: '24px',
                          height: '24px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <Text as="span" variant="bodySm" fontWeight="bold" tone="text-inverse">
                            3
                          </Text>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd" fontWeight="semibold">
                              Customize Display
                            </Text>
                            <Text as="p" variant="bodySm" tone="subdued">
                              Add beautiful app blocks to your theme
                            </Text>
                          </BlockStack>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <div style={{
                          background: 'var(--p-color-bg-fill-success)',
                          borderRadius: '50%',
                          minWidth: '24px',
                          minHeight: '24px',
                          width: '24px',
                          height: '24px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <Text as="span" variant="bodySm" fontWeight="bold" tone="text-inverse">
                            ✓
                          </Text>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd" fontWeight="semibold">
                              Launch & Profit
                            </Text>
                            <Text as="p" variant="bodySm" tone="subdued">
                              Watch your sales grow instantly
                            </Text>
                          </BlockStack>
                        </div>
                      </div>
                    </BlockStack>
                  </BlockStack>
                </Box>
              </Card>

              {/* Support Card */}
              <Card>
                <Box
                  padding="500"
                  background="bg-fill-success-secondary"
                  borderRadius="300"
                >
                  <BlockStack gap="300" align="center">
                    <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
                      <Text as="span" variant="headingXl">💬</Text>
                    </div>
                    <BlockStack gap="200" align="center">
                      <Text as="h3" variant="headingMd" alignment="center">
                        Need deployment help with your first campaign?
                      </Text>
                      <Text as="p" variant="bodyMd" tone="subdued" alignment="center">
                        Our support team is here to help you succeed
                      </Text>
                    </BlockStack>
                    <Button variant="primary" size="medium" fullWidth url="https://revynox.com/bundls-support/" external>
                      Contact Support
                    </Button>
                  </BlockStack>
                </Box>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}