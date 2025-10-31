import {
  Page,
  Box,
  Button,
  Card,
  Text,
  Grid,
  Divider,
  BlockStack,
  ExceptionList,
  ButtonGroup,
  Badge,
  InlineStack
} from "@shopify/polaris";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { useState } from "react";
import { authenticate } from "../shopify.server";
import { getActivePlan } from "../utils/getPlan";
import { PLAN_DATA } from "../planConstants";

import {
  CheckIcon
} from '@shopify/polaris-icons'

export async function loader({ request }) {
  const planData = await getActivePlan(request);
  const { billing } = await authenticate.admin(request);
  
  return json({ billing, plan: planData });
}

export default function PricingPage() {
  const data = useLoaderData();
  const [billingInterval, setBillingInterval] = useState("monthly");

  // Add safety check for plan data
  const plan = data?.plan || { tier: "Free", interval: null };

  const getUpgradeUrl = (tier, interval) => {
    const params = new URLSearchParams({
      plan: tier,
      interval: interval
    });
    const url = `/app/upgrade?${params.toString()}`;
    return url;
  };

  const getSavingsPercentage = (monthly, annual) => {
    if (monthly === 0) return 0;
    const yearlyCost = monthly * 12;
    const savings = ((yearlyCost - annual) / yearlyCost) * 100;
    return Math.round(savings);
  };

  const isCurrentPlan = (tier, interval) => {
    return plan.tier === tier && plan.interval?.toLowerCase() === interval;
  };

  const renderCalloutCard = () => {
    if (plan.source === 'trial') {
      return (
        <Card sectioned>
          <BlockStack gap="400">
            <Box>
              <Text as="h2" variant="headingMd">Free Trial Active</Text>
            </Box>
            <Box>
              <Text as="p" variant="bodyMd">
                You're currently enjoying a <strong>28-day free trial</strong> with <strong>{plan.daysRemaining} days remaining</strong>.
                All premium features are unlocked! Upgrade before your trial ends to continue using advanced features.
              </Text>
            </Box>
            <Box>
              <Text as="p" variant="bodySm" tone="subdued">
                Trial ends on: {new Date(plan.trialEndDate).toLocaleDateString()}
              </Text>
            </Box>
          </BlockStack>
        </Card>
      );
    }
  
    if (plan.source === 'subscription') {
      return (
        <Card sectioned>
          <BlockStack gap="400">
            <Box>
              <Text as="h2" variant="headingMd">Current Plan</Text>
            </Box>
            <Box>
              <Text as="p" variant="bodyMd">
                You're currently on the <strong>{plan.tier}</strong> plan
                {plan.interval && ` (${plan.interval} billing)`}.
                All features are unlocked.
              </Text>
            </Box>
            <Box>
              <Button url="/app/subscription" external={false}>
                Manage Subscription
              </Button>
            </Box>
          </BlockStack>
        </Card>
      );
    }
  
    // Free plan (trial expired)
    return (
      <Card sectioned>
        <BlockStack gap="400">
          <Box>
            <Text as="h2" variant="headingMd">Free Plan</Text>
          </Box>
          <Box>
            <Text as="p" variant="bodyMd">
              You're currently on the <strong>Free</strong> plan with limited features.
              Your trial has ended. Upgrade to unlock all premium features.
            </Text>
          </Box>
        </BlockStack>
      </Card>
    );
  };

  return (
    <Page>
      <ui-title-bar title="Pricing" />
      
      <div style={{ margin: "2rem 0" }}>
        <Box paddingBlockStart="100" paddingBlockEnd="400">
          <BlockStack gap="400" align="center">
            <Text as="h2" variant="headingXl" alignment="center">
              Simple, Transparent Pricing
            </Text>
            <Text as="p" variant="bodyLg" alignment="center" tone="subdued">
              Choose the plan that works best for your business
            </Text>
          </BlockStack>
        </Box>

        {renderCalloutCard()}

        <Box paddingBlockStart="600" />
        
        <Box paddingBlockEnd="600">
          <InlineStack align="center" gap="400">
            <ButtonGroup segmented>
              <Button 
                pressed={billingInterval === "monthly"}
                onClick={() => setBillingInterval("monthly")}
              >
                Monthly
              </Button>
              <Button 
                pressed={billingInterval === "annual"}
                onClick={() => setBillingInterval("annual")}
              >
                Annual
              </Button>
            </ButtonGroup>
            {billingInterval === "annual" && (
              <Badge tone="success" size="medium">Save up to 17%</Badge>
            )}
          </InlineStack>
        </Box>
      </div>

      {/* Centered grid with better spacing for 2 plans */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        margin: '0 auto',
        maxWidth: '900px'
      }}>
        <Grid>
          {Object.entries(PLAN_DATA).map(([tier, data]) => {
            const currentPrice = billingInterval === "monthly" ? data.monthlyPrice : data.annualPrice;
            const isCurrentUserPlan = isCurrentPlan(tier, billingInterval);
            const savings = getSavingsPercentage(data.monthlyPrice, data.annualPrice);
            const isPro = tier === "Pro";
            
            return (
              <Grid.Cell key={tier} columnSpan={{xs: 6, sm: 6, md: 6, lg: 6, xl: 6}}>
                <Card 
                  background={isCurrentUserPlan ? "bg-surface-success" : "bg-surface"}
                  sectioned
                >
                  <Box padding="500">
                    <BlockStack gap="400">
                      {/* Plan Header */}
                      <Box>
                        <InlineStack align="space-between" blockAlign="start">
                          <BlockStack gap="100">
                            <InlineStack gap="200" align="start">
                              <Text as="h3" variant="headingLg">
                                {data.title}
                              </Text>
                              {isCurrentUserPlan && (
                                <Badge tone="success" size="small">Current</Badge>
                              )}
                              {isPro && !isCurrentUserPlan && (
                                <Badge tone="info" size="small">Most Popular</Badge>
                              )}
                            </InlineStack>
                            <Text as="p" variant="bodyMd" tone="subdued">
                              {data.description}
                            </Text>
                          </BlockStack>
                        </InlineStack>
                      </Box>

                      {/* Pricing */}
                      <Box>
                        {currentPrice > 0 ? (
                          <BlockStack gap="100">
                            <InlineStack align="baseline" gap="100">
                              <Text as="p" variant="heading2xl" fontWeight="bold">
                                ${currentPrice}
                              </Text>
                              <Text as="span" variant="bodyMd" tone="subdued">
                                /{billingInterval === "monthly" ? "month" : "year"}
                              </Text>
                            </InlineStack>
                            {billingInterval === "annual" && savings > 0 && (
                              <Text as="p" variant="bodySm" tone="success">
                                Save {savings}% with annual billing. (save $29)
                              </Text>
                            )}
                          </BlockStack>
                        ) : (
                          <Text as="p" variant="heading2xl" fontWeight="bold">
                            Free
                          </Text>
                        )}
                      </Box>

                      <Divider />

                      {/* Features */}
                      <BlockStack gap="200">
                        <Text as="h4" variant="headingSm">
                          What's included:
                        </Text>
                        <BlockStack gap="150">
                          {data.features.map((feature, index) => (
                            <ExceptionList
                              key={index}
                              items={[
                                {
                                  icon: CheckIcon,
                                  description: feature,
                                },
                              ]}
                            />
                          ))}
                        </BlockStack>
                      </BlockStack>

                      <Divider />

                      {/* CTA Button */}
                      <Box>
                        {tier === "Free" ? (
                          isCurrentUserPlan ? (
                            <Button fullWidth disabled>
                              Current Plan
                            </Button>
                          ) : (
                            <Button fullWidth variant="secondary">
                              Downgrade to Free
                            </Button>
                          )
                        ) : isCurrentUserPlan ? (
                          <Button fullWidth disabled>
                            Current Plan
                          </Button>
                        ) : (
                          <Button 
                            primary 
                            fullWidth
                            size="large"
                            url={getUpgradeUrl(tier, billingInterval)}
                            external={false}
                          >
                            {plan.tier === "Free" ? `Start ${tier} Plan` : `Switch to ${tier}`}
                          </Button>
                        )}
                      </Box>
                    </BlockStack>
                  </Box>
                </Card>
              </Grid.Cell>
            );
          })}
        </Grid>
      </div>

      {/* Additional info section */}
      <Box paddingBlockStart="800">
        <Card sectioned>
          <BlockStack gap="400" align="center">
            <Text as="h3" variant="headingMd" alignment="center">
              Questions about pricing?
            </Text>
            <Text as="p" variant="bodyMd" alignment="center" tone="subdued">
              All plans include 24/7 support and a 30-day money-back guarantee.
              No setup fees or hidden costs.
            </Text>
            <Button variant="secondary" url="https://revynox.com/bundls-support/" external>
              Contact Support
            </Button>
          </BlockStack>
        </Card>
      </Box>
    </Page>
  );
}