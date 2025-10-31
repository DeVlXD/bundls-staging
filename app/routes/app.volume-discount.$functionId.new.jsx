import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { json } from "@remix-run/node";
import { useForm, useField } from "@shopify/react-form";
import { CurrencyCode } from "@shopify/react-i18n";
import { useNavigate } from '@remix-run/react';

import { getActivePlan } from "../utils/getPlan";
import { PLAN_LIMITS } from "../utils/planLimits";
import { getActiveAppDiscountCount } from "../utils/getActiveDiscountCount";
import { trackDiscountCreation, trackDiscountError } from "../utils/analytics.server";
import { NewPageDateSection } from './components/SimpleDateTimeInput';

import {
  Form,
  useActionData,
  useNavigation,
  useSubmit,
  useLoaderData,
} from "@remix-run/react";
import {
  ActiveDatesCard,
  CombinationCard,
  DiscountClass,
  DiscountMethod,
  MethodCard,
  DiscountStatus,
  RequirementType,
  SummaryCard,
  UsageLimitsCard,
} from "@shopify/discount-app-components";
import {
  Banner,
  Card,
  Text,
  Layout,
  Page,
  PageActions,
  TextField,
  BlockStack,
  Box,
  Frame,
  Toast,
  Loading,
  Button,
  InlineStack,
  Icon,
  ResourceList,
  ResourceItem,
  Thumbnail,
  Checkbox,
  Divider,
  Badge,
  ChoiceList,
} from "@shopify/polaris";

import { useAppBridge } from "@shopify/app-bridge-react";
import { Redirect } from "@shopify/app-bridge/actions";
import { Modal } from "@shopify/polaris";
import {
  ProductIcon, PlusIcon, DeleteIcon, CheckCircleIcon,
  ClockIcon,
  ArrowRightIcon,
  XIcon,
  AlertCircleIcon,
  ViewIcon
} from "@shopify/polaris-icons";

import shopify from "../shopify.server";

// Multi-Tier Configuration Component with percentage warning
function MultiTierConfiguration({ value = [], onChange, disabled = false }) {
  const [tiers, setTiers] = useState(() => {
    if (value.length === 0) {
      return [
        { id: 1, minQuantity: 2, maxQuantity: 4, percentage: 10 },
        { id: 2, minQuantity: 5, maxQuantity: 9, percentage: 15 },
        { id: 3, minQuantity: 10, maxQuantity: null, percentage: 20 }
      ];
    }
    return value.map((tier, index) => ({
      ...tier,
      id: tier.id || index + 1
    }));
  });

  const [nextId, setNextId] = useState(() => Math.max(...tiers.map(t => t.id || 0)) + 1);
  const [validationErrors, setValidationErrors] = useState([]);
  const [percentageWarnings, setPercentageWarnings] = useState([]);

  const validateTiers = useCallback((tierList) => {
    const errors = [];
    const warnings = [];
    const sortedTiers = [...tierList].sort((a, b) => a.minQuantity - b.minQuantity);

    sortedTiers.forEach((tier, index) => {
      const { minQuantity, maxQuantity, percentage } = tier;

      if (!minQuantity || minQuantity < 1) {
        errors.push(`Tier ${index + 1}: Minimum quantity must be at least 1`);
      }

      if (maxQuantity && maxQuantity < minQuantity) {
        errors.push(`Tier ${index + 1}: Maximum quantity must be greater than minimum quantity`);
      }

      if (!percentage || percentage < 0 || percentage > 100) {
        errors.push(`Tier ${index + 1}: Discount percentage must be between 0 and 100`);
      }

      if (index < sortedTiers.length - 1) {
        const nextTier = sortedTiers[index + 1];
        if (maxQuantity && maxQuantity >= nextTier.minQuantity) {
          errors.push(`Tier ${index + 1} and ${index + 2}: Quantity ranges overlap`);
        }
      }

      // Check if percentage is decreasing (warning, not error)
      if (index > 0 && percentage) {
        const previousTier = sortedTiers[index - 1];
        if (previousTier.percentage && percentage < previousTier.percentage) {
          warnings.push({
            tierIndex: index + 1,
            message: `Tier ${index + 1} has a lower discount (${percentage}%) than Tier ${index} (${previousTier.percentage}%). Are you sure this is correct?`
          });
        }
      }
    });

    return { errors, warnings };
  }, []);

  const updateTiers = useCallback((newTiers) => {
    setTiers(newTiers);
    const { errors, warnings } = validateTiers(newTiers);
    setValidationErrors(errors);
    setPercentageWarnings(warnings);

    if (errors.length === 0) {
      onChange(newTiers.map(tier => ({
        minQuantity: tier.minQuantity,
        maxQuantity: tier.maxQuantity,
        percentage: tier.percentage
      })));
    }
  }, [onChange, validateTiers]);

  const addTier = useCallback(() => {
    const lastTier = tiers[tiers.length - 1];

    let newMinQuantity = 1;
    let newMaxQuantity = 5;

    if (lastTier) {
      if (lastTier.maxQuantity === null) {
        newMinQuantity = lastTier.minQuantity + 5;
        newMaxQuantity = newMinQuantity + 4;
      } else {
        newMinQuantity = lastTier.maxQuantity + 1;
        newMaxQuantity = newMinQuantity + 4;
      }
    }

    let newPercentage = 10;
    if (lastTier && lastTier.percentage) {
      newPercentage = Math.min(lastTier.percentage + 5, 100);
    }

    const newTier = {
      id: nextId,
      minQuantity: newMinQuantity,
      maxQuantity: newMaxQuantity,
      percentage: newPercentage
    };

    setNextId(nextId + 1);
    updateTiers([...tiers, newTier]);
  }, [tiers, nextId, updateTiers]);

  const removeTier = useCallback((tierId) => {
    const newTiers = tiers.filter(tier => tier.id !== tierId);
    const removedTierIndex = tiers.findIndex(t => t.id === tierId);

    if (removedTierIndex > 0 && newTiers.length > removedTierIndex) {
      for (let i = removedTierIndex; i < newTiers.length; i++) {
        const prevTier = newTiers[i - 1];
        if (prevTier && prevTier.percentage) {
          newTiers[i] = {
            ...newTiers[i],
            percentage: Math.min(prevTier.percentage + 5, 100)
          };
        }
      }
    }

    updateTiers(newTiers);
  }, [tiers, updateTiers]);

  const updateTierField = useCallback((tierId, field, value) => {
    const newTiers = tiers.map(tier => {
      if (tier.id === tierId) {
        let processedValue = value;

        if (field === 'minQuantity' || field === 'maxQuantity' || field === 'percentage') {
          if (field === 'maxQuantity' && value === null) {
            processedValue = null;
          } else if (value !== null) {
            processedValue = value === '' ? '' : parseInt(value) || 0;
          }
        }

        return { ...tier, [field]: processedValue };
      }
      return tier;
    });

    updateTiers(newTiers);
  }, [tiers, updateTiers]);

  const setUnlimitedQuantity = useCallback((tierId) => {
    updateTierField(tierId, 'maxQuantity', null);
  }, [updateTierField]);

  return (
    <Card>
      <BlockStack gap="500">
        <InlineStack alignment="space-between" blockAlignment="start" gap={"200"}>
          <BlockStack gap="200">
            <Text variant="headingMd" as="h2">
              Volume Discount Tiers
            </Text>
            <Text as="p" variant="bodySm" tone="subdued">
              Create quantity ranges with increasing discounts. Customers automatically get the best deal.
            </Text>
          </BlockStack>
          <div style={{ alignSelf: 'flex-end' }}>
            <Button
              onClick={addTier}
              disabled={disabled || tiers.length >= 8}
              icon={PlusIcon}
              variant="primary"
            >
              Add Tier
            </Button>
          </div>
        </InlineStack>

        {validationErrors.length > 0 && (
          <Banner tone="critical">
            <BlockStack gap="200">
              <Text as="p">Please fix the following issues:</Text>
              <ul style={{ paddingLeft: '20px' }}>
                {validationErrors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            </BlockStack>
          </Banner>
        )}

        {percentageWarnings.length > 0 && (
          <Banner tone="warning" title="Discount Percentage Warning">
            <BlockStack gap="200">
              <ul style={{ margin: 0, paddingLeft: '20px' }}>
                {percentageWarnings.map((warning, index) => (
                  <li key={index}>{warning.message}</li>
                ))}
              </ul>
              <Text as="p" variant="bodySm" tone="subdued">
                Typically, discounts should increase with quantity. You can proceed if this is intentional.
              </Text>
            </BlockStack>
          </Banner>
        )}

        <BlockStack gap="400">
          {tiers.map((tier, index) => {
            const tierColors = ['info', 'success', 'warning', 'critical', 'attention', 'info-strong', 'success-strong', 'warning-strong'];
            const tierColor = tierColors[index % tierColors.length];

            // Check if this tier has a warning
            const hasWarning = percentageWarnings.some(w => w.tierIndex === index + 1);

            return (
              <Card key={tier.id} background="surface-subdued">
                <Box position="relative">
                  {tiers.length > 1 && (
                    <Box position="absolute" insetBlockStart="300" insetInlineEnd="300">
                      <Button
                        onClick={() => removeTier(tier.id)}
                        disabled={disabled}
                        icon={DeleteIcon}
                        variant="plain"
                        tone="critical"
                        size="small"
                      />
                    </Box>
                  )}

                  <BlockStack gap="400">
                    <InlineStack gap="200" alignment="start">
                      <Badge tone={tierColor}>Tier {index + 1}</Badge>
                      {hasWarning && (
                        <Badge tone="warning" icon={AlertCircleIcon}>Lower discount</Badge>
                      )}
                      {tier.minQuantity && tier.percentage && (
                        <Text variant="bodyMd" fontWeight="semibold" tone="subdued">
                          {tier.minQuantity}{tier.maxQuantity ? `–${tier.maxQuantity}` : '+'} items → {tier.percentage}% off
                        </Text>
                      )}
                    </InlineStack>

                    <InlineStack gap="400" alignment="fill">
                      <Box minWidth="200px">
                        <Text variant="labelMd" as="label" color="subdued">
                          Quantity Range
                        </Text>
                        <Box paddingBlockStart="100">
                          <InlineStack gap="200" alignment="center">
                            <TextField
                              value={tier.minQuantity?.toString() || ''}
                              onChange={(value) => updateTierField(tier.id, 'minQuantity', value)}
                              disabled={disabled}
                              type="number"
                              min={1}
                              placeholder="Min"
                              autoComplete="off"
                            />
                            <Text as="span" variant="bodySm" tone="subdued">to</Text>
                            <TextField
                              value={tier.maxQuantity === null ? '' : tier.maxQuantity?.toString() || ''}
                              onChange={(value) => updateTierField(tier.id, 'maxQuantity', value)}
                              disabled={disabled}
                              type="number"
                              min={tier.minQuantity || 1}
                              placeholder={tier.maxQuantity === null ? "Unlimited" : "Max"}
                              autoComplete="off"
                            />
                          </InlineStack>
                        </Box>
                      </Box>

                      <Box minWidth="140px">
                        <Text variant="labelMd" as="label" color="subdued">
                          Discount
                        </Text>
                        <Box paddingBlockStart="100">
                          <TextField
                            value={tier.percentage?.toString() || ''}
                            onChange={(value) => updateTierField(tier.id, 'percentage', value)}
                            disabled={disabled}
                            type="number"
                            min={0}
                            max={100}
                            suffix="%"
                            autoComplete="off"
                            tone={hasWarning ? "warning" : undefined}
                          />
                        </Box>
                      </Box>
                    </InlineStack>

                    <InlineStack alignment="end">
                      <Button
                        onClick={() => setUnlimitedQuantity(tier.id)}
                        disabled={disabled || tier.maxQuantity === null}
                        variant="plain"
                        size="slim"
                      >
                        {tier.maxQuantity === null ? 'Unlimited ✓' : 'Set Unlimited'}
                      </Button>
                    </InlineStack>
                  </BlockStack>
                </Box>
              </Card>
            );
          })}
        </BlockStack>

        {tiers.length < 8 && (
          <Box paddingBlockStart="500">
            <InlineStack alignment="center">
              <Button
                onClick={addTier}
                disabled={disabled}
                variant="plain"
                icon={PlusIcon}
              >
                Add Another Tier
              </Button>
            </InlineStack>
          </Box>
        )}
      </BlockStack>
    </Card>
  );
}

// Migration helper function (unchanged)
function migrateOldConfiguration(config) {
  if (config.tiers && Array.isArray(config.tiers)) {
    return config;
  }

  if (config.quantity && config.percentage) {
    return {
      tiers: [{
        minQuantity: config.quantity,
        maxQuantity: null,
        percentage: config.percentage
      }],
      appliesTo: config.selectedProducts?.length > 0 ? "specific" : "all",
      selectedProducts: config.selectedProducts || []
    };
  }

  return {
    tiers: [],
    appliesTo: "all",
    selectedProducts: []
  };
}

// 🚀 UPDATED: Shop-only metafield creation function
async function createShopMetafields(admin, session, discountId, configuration, title) {
  console.log("🎯 Creating shop-level metafields only...");

  const metafieldValue = {
    tiers: configuration.tiers,
    appliesTo: configuration.appliesTo || "all",
    selectedProducts: configuration.selectedProducts || [],
    discountId: discountId,
    discountTitle: title,
    createdAt: new Date().toISOString(),
    // Backward compatibility
    quantity: configuration.tiers[0]?.minQuantity || 1,
    percentage: configuration.tiers[0]?.percentage || 0,
  };

  try {
    // Get shop ID
    const shopResponse = await admin.graphql(`
      query GetShop {
        shop {
          id
          name
        }
      }
    `);

    const shopData = await shopResponse.json();
    const shop = shopData.data?.shop;

    if (!shop) {
      throw new Error("Could not get shop information");
    }

    // Get existing shop-level discounts
    const existingResponse = await admin.graphql(`
      query GetExistingShopDiscounts($namespace: String!, $key: String!) {
        shop {
          metafield(namespace: $namespace, key: $key) {
            value
          }
        }
      }
    `, {
      variables: {
        namespace: "$app:volume-discount",
        key: "all-discounts"
      }
    });

    const existingData = await existingResponse.json();
    let existingDiscounts = [];

    try {
      const existingValue = existingData.data?.shop?.metafield?.value;
      if (existingValue) {
        existingDiscounts = JSON.parse(existingValue);
        if (!Array.isArray(existingDiscounts)) {
          existingDiscounts = [];
        }
      }
    } catch (e) {
      console.warn("⚠️ Could not parse existing shop discounts, starting fresh");
      existingDiscounts = [];
    }

    // Add new discount to the array
    existingDiscounts.push(metafieldValue);

    // Store updated array in shop metafield
    const shopMetafieldResponse = await admin.graphql(`
      mutation SetShopMetafield($input: MetafieldsSetInput!) {
        metafieldsSet(metafields: [$input]) {
          metafields {
            id
            namespace
            key
          }
          userErrors {
            field
            message
            code
          }
        }
      }
    `, {
      variables: {
        input: {
          ownerId: shop.id,
          namespace: "$app:volume-discount",
          key: "all-discounts",
          type: "json",
          value: JSON.stringify(existingDiscounts)
        }
      }
    });

    const shopResult = await shopMetafieldResponse.json();

    if (shopResult.data?.metafieldsSet?.userErrors?.length > 0) {
      console.error("❌ Error setting shop metafield:", shopResult.data.metafieldsSet.userErrors);
      throw new Error(`Shop metafield error: ${shopResult.data.metafieldsSet.userErrors[0].message}`);
    } else {
      console.log("✅ Shop metafield updated successfully");
    }

    console.log("🎯 Shop-only metafields creation completed");

  } catch (error) {
    console.error("❌ Error creating shop metafields:", error);
    throw error;
  }
}

export const loader = async ({ request }) => {
  // Get current plan for UI display
  const planData = await getActivePlan(request);
  const { admin } = await shopify.authenticate.admin(request);
  const activeCount = await getActiveAppDiscountCount(admin);

  return json({
    plan: planData, // Return full plan object
    activeCount
  });
};

export const action = async ({ params, request }) => {
  const { functionId } = params;
  const { admin, session } = await shopify.authenticate.admin(request);
  const formData = await request.formData();

  const {
    title,
    method,
    code,
    combinesWith,
    usageLimit,
    appliesOncePerCustomer,
    startsAt,
    endsAt,
    configuration,
  } = JSON.parse(formData.get("discount"));

  console.log('🔍 Action received configuration:', configuration);
  console.log('🔍 Configuration tiers:', configuration.tiers);

  const planData = await getActivePlan(request);
  const planTier = planData.tier;
  const activeCount = await getActiveAppDiscountCount(admin);

  // Get plan limits
  const limits = PLAN_LIMITS[planTier] || PLAN_LIMITS["Free"];
  const maxCampaigns = limits.maxActiveCampaigns;
  const maxProducts = limits.maxProducts;

  // Check campaign limit
  if (maxCampaigns !== Infinity && activeCount >= maxCampaigns) {
    const isFreePlan = planTier === "Free";
    const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
    const upgradeMessage = isFreePlan
      ? "Upgrade to Pro plan to unlock more campaigns and advanced features."
      : "Upgrade to Premium plan for unlimited campaigns and enterprise features.";

    await trackDiscountError({
      shopId: session.shop,
      errorType: "Campaign Limit Reached",
      errorMessage: `Only ${maxCampaigns} active discounts allowed on the ${planTier} plan`,
      discountType: "volume",
      metadata: { plan: planTier, activeCount, maxCampaigns }
    });

    return json(
      {
        errors: [
          {
            message: `Campaign limit reached: You can only have ${maxCampaigns} active campaigns on the ${planTier} plan. ${upgradeMessage}`,
            field: ["discount"],
            upgradeRequired: true,
            suggestedPlan,
          },
        ],
      },
      { status: 403 }
    );
  }

  // Check product limits for specific products
  if (configuration.appliesTo === "specific" && configuration.selectedProducts?.length > 0) {
    if (maxProducts !== Infinity && configuration.selectedProducts.length > maxProducts) {
      const isFreePlan = planTier === "Free";
      const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
      const upgradeMessage = isFreePlan
        ? "Upgrade to Pro plan to unlock more products and advanced features."
        : "Upgrade to Premium plan for unlimited products and enterprise features.";

      return json({
        errors: [
          {
            message: `Product limit exceeded: You've selected ${configuration.selectedProducts.length} products, but you can only apply discounts to up to ${maxProducts} products on the ${planTier} plan. ${upgradeMessage}`,
            field: ["selectedProducts"],
            upgradeRequired: true,
            suggestedPlan,
          },
        ],
      }, { status: 403 });
    }
  }

  // Validate tiers - check for valid tiers, not just empty array
  const validTiers = configuration.tiers?.filter(tier =>
    tier.minQuantity &&
    tier.percentage &&
    tier.minQuantity > 0 &&
    tier.percentage > 0
  ) || [];

  if (validTiers.length === 0) {
    return json({
      errors: [{
        message: "At least one valid discount tier is required. Each tier must have a minimum quantity and percentage.",
        field: ["configuration", "tiers"],
      }],
    }, { status: 400 });
  }

  const baseDiscount = {
    functionId,
    title,
    combinesWith,
    startsAt: new Date(startsAt),
    endsAt: endsAt && new Date(endsAt),
  };

  // Create the metafield value with new structure (for Shopify Functions)
  const functionMetafieldValue = {
    tiers: configuration.tiers,
    appliesTo: configuration.appliesTo || "all",
    selectedProducts: configuration.selectedProducts || [],
    // Backward compatibility
    quantity: configuration.tiers[0]?.minQuantity || 1,
    percentage: configuration.tiers[0]?.percentage || 0,
  };

  const discountMetafields = [
    {
      namespace: "$app:volume-discount",
      key: "function-configuration",
      type: "json",
      value: JSON.stringify(functionMetafieldValue),
    },
  ];

  if (method === DiscountMethod.Code) {
    const baseCodeDiscount = {
      ...baseDiscount,
      title: code,
      code,
      usageLimit,
      appliesOncePerCustomer,
    };

    const response = await admin.graphql(`
      mutation CreateCodeDiscount($discount: DiscountCodeAppInput!) {
        discountCreate: discountCodeAppCreate(codeAppDiscount: $discount) {
          codeAppDiscount {
            discountId
          }
          userErrors {
            code
            message
            field
          }
        }
      }
    `, {
      variables: {
        discount: {
          ...baseCodeDiscount,
          metafields: discountMetafields,
        }
      }
    });

    const responseJson = await response.json();
    console.log("📦 Discount mutation result:", JSON.stringify(responseJson, null, 2));

    const errors = responseJson?.data?.discountCreate?.userErrors || [];
    const discount = responseJson?.data?.discountCreate?.codeAppDiscount;

    if (discount?.discountId) {
      try {
        // 🎯 Create hybrid metafields for theme access
        await createShopMetafields(admin, session, discount.discountId, configuration, title);

        await trackDiscountCreation({
          shopId: session.shop,
          discountId: discount.discountId,
          discountType: "volume",
          discountCode: code,
          discountTitle: title,
          configuration: {
            tiers: configuration.tiers,
            appliesTo: configuration.appliesTo,
            selectedProducts: configuration.selectedProducts || []
          },
          session
        });
      } catch (metafieldError) {
        console.error("❌ Error creating hybrid metafields:", metafieldError);
        // Don't fail the discount creation if metafields fail
      }
    } else if (errors?.length > 0) {
      await trackDiscountError({
        shopId: session.shop,
        errorType: "Volume Creation Failed",
        errorMessage: errors.map(e => e.message).join(", "),
        discountType: "volume",
        metadata: { errors, configuration }
      });
    }

    if (errors?.length > 0) {
      return json({ errors }, { status: 400 });
    }

    return json({
      errors: [],
      discount: { ...discount, functionId },
      success: true
    });
  } else {
    // Automatic discount
    const response = await admin.graphql(
      `#graphql
          mutation CreateAutomaticDiscount($discount: DiscountAutomaticAppInput!) {
            discountCreate: discountAutomaticAppCreate(automaticAppDiscount: $discount) {
              automaticAppDiscount {
                discountId
              }
              userErrors {
                code
                message
                field
              }
            }
          }`,
      {
        variables: {
          discount: {
            ...baseDiscount,
            metafields: discountMetafields,
          },
        },
      },
    );

    const responseJson = await response.json();
    const errors = responseJson.data.discountCreate?.userErrors || [];
    const discount = responseJson.data.discountCreate?.automaticAppDiscount;

    if (discount?.discountId) {
      try {
        // 🎯 Create hybrid metafields for theme access
        await createShopMetafields(admin, session, discount.discountId, configuration, title);

        await trackDiscountCreation({
          shopId: session.shop,
          discountId: discount.discountId,
          discountType: "volume",
          discountCode: null,
          discountTitle: title,
          configuration: {
            tiers: configuration.tiers,
            appliesTo: configuration.appliesTo,
            selectedProducts: configuration.selectedProducts || []
          },
          session
        });
      } catch (metafieldError) {
        console.error("❌ Error creating hybrid metafields:", metafieldError);
        // Don't fail the discount creation if metafields fail
      }
    } else if (errors?.length > 0) {
      await trackDiscountError({
        shopId: session.shop,
        errorType: "Volume Automatic Creation Failed",
        errorMessage: errors.map(e => e.message).join(", "),
        discountType: "volume",
        metadata: { errors, configuration }
      });
    }

    if (errors?.length > 0) {
      return json({ errors }, { status: 400 });
    }

    return json({
      errors: [],
      discount: { ...discount, functionId },
      success: true
    });
  }
};

// Confetti Component
function Confetti() {
  const [particles, setParticles] = useState([]);

  useEffect(() => {
    // Create confetti particles
    const newParticles = [];
    for (let i = 0; i < 50; i++) {
      newParticles.push({
        id: i,
        x: Math.random() * 100,
        y: Math.random() * 100,
        rotation: Math.random() * 360,
        color: ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD'][Math.floor(Math.random() * 6)],
        delay: Math.random() * 3,
        duration: 3 + Math.random() * 2
      });
    }
    setParticles(newParticles);

    // Add keyframes to document if not already added
    if (!document.querySelector('#confetti-keyframes')) {
      const style = document.createElement('style');
      style.id = 'confetti-keyframes';
      style.textContent = `
        @keyframes confettiFall {
          0% {
            opacity: 1;
            transform: translateY(-100px) rotate(0deg);
          }
          100% {
            opacity: 0;
            transform: translateY(100vh) rotate(720deg);
          }
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  return (
    <div style={{
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      pointerEvents: 'none',
      overflow: 'hidden',
      zIndex: 1
    }}>
      {particles.map((particle) => (
        <div
          key={particle.id}
          style={{
            position: 'absolute',
            left: `${particle.x}%`,
            top: `${particle.y}%`,
            width: '8px',
            height: '8px',
            backgroundColor: particle.color,
            transform: `rotate(${particle.rotation}deg)`,
            animation: `confettiFall ${particle.duration}s ${particle.delay}s ease-out forwards`,
            opacity: 0
          }}
        />
      ))}
    </div>
  );
}

// Timer Option Card Component with reliable image loading
function TimerOptionCard({
  title,
  subtitle,
  description,
  buttonText,
  buttonColor = "success",
  onSelect,
  isLoading,
  timerType
}) {
  // Generate HTML preview based on timer type
  // Generate HTML preview based on timer type
  const renderPreview = () => {
    if (timerType === 'product') {
      return (
        <div style={{
          width: '100%',
          height: '200px',
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          borderRadius: '12px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'white',
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{
            fontSize: '18px',
            fontWeight: '600',
            marginBottom: '8px',
            textAlign: 'center'
          }}>
            Limited Time Offer!
          </div>
          <div style={{
            fontSize: '14px',
            marginBottom: '16px',
            opacity: '0.9'
          }}>
            Sale ends in:
          </div>
          <div style={{
            fontSize: '32px',
            fontWeight: '700',
            fontFamily: 'monospace',
            letterSpacing: '2px',
            textAlign: 'center'
          }}>
            02:14:35:22
          </div>
          <div style={{
            display: 'flex',
            gap: '12px',
            fontSize: '12px',
            fontWeight: '500',
            marginTop: '8px',
            opacity: '0.8'
          }}>
            <span>DAYS</span>
            <span>HRS</span>
            <span>MINS</span>
            <span>SECS</span>
          </div>
          <div style={{
            position: 'absolute',
            bottom: '12px',
            right: '12px',
            background: 'rgba(255,255,255,0.2)',
            padding: '4px 8px',
            borderRadius: '4px',
            fontSize: '10px',
            fontWeight: '600'
          }}>
            Popular
          </div>
        </div>
      );
    } else {
      return (
        <div style={{
          width: '100%',
          height: '200px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f8f9fa',
          borderRadius: '12px'
        }}>
          {/* Just the top bar timer */}
          <div style={{
            background: 'linear-gradient(90deg, #dc3545 0%, #c82333 100%)',
            color: 'white',
            padding: '12px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '14px',
            fontWeight: '600',
            borderRadius: '6px',
            width: '90%',
            maxWidth: '350px',
            boxShadow: '0 2px 8px rgba(220, 53, 69, 0.3)'
          }}>
            <span>Flash Sale! 50% off!</span>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <span style={{ fontFamily: 'monospace' }}>23:14:35</span>
              <button style={{
                background: 'rgba(255,255,255,0.2)',
                border: 'none',
                color: 'white',
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                fontSize: '12px'
              }}>×</button>
            </div>
          </div>
        </div>
      );
    }
  };

  return (
    <Card>
      <Box padding="500">
        <BlockStack gap="400">
          {/* HTML Preview */}
          <Box
            minHeight="200px"
            borderRadius="300"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            {renderPreview()}
          </Box>

          {/* Content */}
          <BlockStack gap="200">
            <Text variant="headingMd" as="h3">
              {title}
            </Text>
            <Text variant="bodySm" tone="subdued">
              {subtitle}
            </Text>
            <Text variant="bodyMd" as="p">
              {description}
            </Text>
          </BlockStack>

          {/* Action Button */}
          <Button
            variant="primary"
            tone={buttonColor}
            fullWidth
            onClick={onSelect}
            loading={isLoading}
          >
            {buttonText}
          </Button>
        </BlockStack>
      </Box>
    </Card>
  );
}

// Main Modal Component with working placeholder images
export function DiscountSuccessModal({
  isOpen,
  onClose,
  discountData,
  onAddTimer,
  onSkip
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTimer, setSelectedTimer] = useState(null);

  const handleTimerSelection = async (timerType) => {
    setSelectedTimer(timerType);
    setIsLoading(true);
    try {
      // Navigate to specific timer creation routes
      if (timerType === 'product') {
        await onAddTimer(discountData, 'product', '/app/new-product-page-timer');
      } else if (timerType === 'flash') {
        await onAddTimer(discountData, 'flash', '/app/new-countdown-bar-timer');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    onSkip?.();
    onClose();
  };

  const handleSkip = () => {
    onSkip?.();
    onClose();
  };

  return (
    <Modal
      open={isOpen}
      onClose={handleClose}
      title=""
      size="large"
    >
      <div style={{ position: 'relative' }}>
        {/* Confetti Background */}
        <Confetti />

        <Modal.Section>
          <Box paddingBlockEnd="400" style={{ position: 'relative', zIndex: 2 }}>
            <BlockStack gap="600" align="center">
              {/* Celebration Header with BIGGER emoji */}
              <BlockStack gap="200" align="center">
                <div style={{
                  fontSize: '3rem',
                  lineHeight: '1',
                  textAlign: 'center',
                  marginBottom: '1rem'
                }}>
                  🎉
                </div>
                <Text as="h2" variant="headingXl" alignment="center">
                  Discount Created Successfully!
                </Text>
                <Text as="p" variant="bodyLg" tone="subdued" alignment="center">
                  Now add urgency to boost sales by 30%. Choose your timer type:
                </Text>
              </BlockStack>

              {/* Timer Options with working placeholder images */}
              <div style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center'
              }}>
                <div style={{ display: 'flex', gap: '2rem', justifyContent: 'center' }}>
                  <div style={{ minWidth: '300px', maxWidth: '400px' }}>
                    <TimerOptionCard
                      title="Product Page Timer"
                      subtitle="Individual product urgency"
                      description="Beautiful countdown blocks that appear on specific product pages to create urgency for individual items."
                      buttonText="Create Product Timer"
                      buttonColor="success"
                      onSelect={() => handleTimerSelection('product')}
                      isLoading={isLoading && selectedTimer === 'product'}
                      timerType="product"
                    />
                  </div>

                  <div style={{ minWidth: '300px', maxWidth: '400px' }}>
                    <TimerOptionCard
                      title="Flash Sale Timer"
                      subtitle="Store-wide banner"
                      description="Eye-catching banner that appears across your entire store to promote time-sensitive offers and sales."
                      buttonText="Create Flash Timer"
                      buttonColor="success"
                      onSelect={() => handleTimerSelection('flash')}
                      isLoading={isLoading && selectedTimer === 'flash'}
                      timerType="flash"
                    />
                  </div>
                </div>
              </div>

              {/* Recommendation - ONE LINE, CENTERED */}
              <Box
                padding="400"
                background="bg-surface-warning-subdued"
                borderRadius="300"
                width="100%"
                maxWidth="600px"
                style={{ textAlign: 'center' }}
              >
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.75rem',
                  textAlign: 'center',
                  width: '100%'
                }}>
                  <span style={{ fontSize: '1rem' }}>💡</span>
                  <span style={{
                    fontSize: '0.9rem',
                    fontWeight: '600',
                    textAlign: 'center',
                    display: 'block'
                  }}>
                    Product Page: Individual product urgency | Flash Timer: Store-wide visibility
                  </span>
                </div>
              </Box>

              {/* Skip Option - WHITE BUTTON, MINIMAL WIDTH */}
              <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
                <Button
                  variant="primary"
                  onClick={handleSkip}
                  disabled={isLoading}
                  size="slim"
                >
                  Skip - I'll Add Timers Later
                </Button>
              </div>
            </BlockStack>
          </Box>
        </Modal.Section>
      </div>
    </Modal>
  );
}

export default function VolumeNew() {
  const { plan, activeCount } = useLoaderData();
  const submitForm = useSubmit();
  const actionData = useActionData();
  const navigation = useNavigation();
  const todaysDate = useMemo(() => new Date(), []);

  const app = useAppBridge();
  const navigate = useNavigate();
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [applyToAllProducts, setApplyToAllProducts] = useState(true);

  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [createdDiscountData, setCreatedDiscountData] = useState(null);

  const goToPricing = () => {
    navigate("/app/pricing");
  };

  const handleProductSelection = useCallback(() => {
    if (window.shopify && window.shopify.resourcePicker) {
      window.shopify.resourcePicker({
        type: 'product',
        multiple: true,
        action: 'select'
      }).then((products) => {
        if (products && products.length > 0) {
          // Check product limits before adding
          const limits = PLAN_LIMITS[plan.tier] || PLAN_LIMITS["Free"];
          const maxProducts = limits.maxProducts;

          if (maxProducts !== Infinity && products.length > maxProducts) {
            const isFreePlan = plan.tier === "Free" && plan.source !== 'trial';
            const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
            setModalMessage(`Product limit exceeded: You've selected ${products.length} products, but you can only apply discounts to up to ${maxProducts} products on the ${plan.tier} plan. Upgrade to ${suggestedPlan} for ${isFreePlan ? "more" : "unlimited"} products.`);
            setSuggestedPlan(suggestedPlan);
            setShowLimitModal(true);
            return;
          }

          const formattedProducts = products.map(product => ({
            id: product.id,
            title: product.title,
            handle: product.handle,
            images: product.images || [],
          }));
          setSelectedProducts(formattedProducts);
          setApplyToAllProducts(false);
        }
      }).catch((error) => {
        console.error("Error selecting products:", error);
      });
    } else {
      const productIds = prompt("Enter product IDs separated by commas (e.g., gid://shopify/Product/123,gid://shopify/Product/456):");

      if (productIds && productIds.trim()) {
        const ids = productIds.split(',').map(id => id.trim());

        const mockProducts = ids.map((id, index) => ({
          id: id,
          title: `Product ${index + 1}`,
          handle: `product-${index + 1}`,
          images: [],
        }));

        setSelectedProducts(mockProducts);
        setApplyToAllProducts(false);
      }
    }
  }, [plan.tier]);

  const removeProduct = useCallback((productId) => {
    setSelectedProducts(prev => prev.filter(product => product.id !== productId));
  }, []);

  const handleApplyToAllChange = useCallback((value) => {
    setApplyToAllProducts(value);
    if (value) {
      setSelectedProducts([]);
    }
  }, []);

  const isLoading = navigation.state === "submitting";
  const currencyCode = CurrencyCode.Cad;
  const submitErrors = actionData?.errors || [];
  const returnToDiscounts = () => open("shopify://admin/discounts", "_top");

  const [toastActive, setToastActive] = useState(false);
  const toggleToastActive = useCallback(() => setToastActive((active) => !active), []);

  const [showLimitModal, setShowLimitModal] = useState(false);
  const [modalMessage, setModalMessage] = useState("");
  const [suggestedPlan, setSuggestedPlan] = useState("");

  // Get current plan limits for display
  const limits = PLAN_LIMITS[plan.tier] || PLAN_LIMITS["Free"];
  const maxCampaigns = limits.maxActiveCampaigns;
  const campaignLimitText = maxCampaigns === Infinity ? "Unlimited" : maxCampaigns;
  const campaignLimitReached = (maxCampaigns !== Infinity && activeCount >= maxCampaigns) && plan.source !== 'trial';
  const productLimitText = limits.maxProducts === Infinity ? "Unlimited products" : `Up to ${limits.maxProducts} products`;

  const toastMarkup = toastActive ? (
    <Toast content="Volume discount created successfully!" onDismiss={toggleToastActive} />
  ) : null;

  const {
    fields: {
      discountTitle,
      discountCode,
      discountMethod,
      combinesWith,
      requirementType,
      requirementSubtotal,
      requirementQuantity,
      usageLimit,
      appliesOncePerCustomer,
      usageLimitType,
      startDate,
      endDate,
      configuration,
    },
    submit,
  } = useForm({
    fields: {
      discountTitle: useField(""),
      discountMethod: useField(DiscountMethod.Code),
      discountCode: useField(""),
      combinesWith: useField({
        orderDiscounts: false,
        productDiscounts: true,
        shippingDiscounts: false,
      }),
      requirementType: useField(RequirementType.None),
      requirementSubtotal: useField("0"),
      requirementQuantity: useField("0"),
      usageLimit: useField(null),
      appliesOncePerCustomer: useField(false),
      usageLimitType: useField("unlimited"),
      startDate: useField(todaysDate),
      endDate: useField(null),
      configuration: {
        tiers: useField([
          { minQuantity: 2, maxQuantity: 4, percentage: 10 },
          { minQuantity: 5, maxQuantity: 9, percentage: 15 },
          { minQuantity: 10, maxQuantity: null, percentage: 20 }
        ]),
      },
    },
    onSubmit: async (form) => {
      // Get current tiers from the MultiTierConfiguration component state
      const currentTiers = configuration.tiers.value.length > 0
        ? configuration.tiers.value
        : [
          { minQuantity: 2, maxQuantity: 4, percentage: 10 },
          { minQuantity: 5, maxQuantity: 9, percentage: 15 },
          { minQuantity: 10, maxQuantity: null, percentage: 20 }
        ];

      console.log('🎯 Submitting with tiers:', currentTiers);

      // Update the submit logic to handle the new usage limit type
      let finalUsageLimit = null;
      let finalAppliesOncePerCustomer = false;

      if (form.usageLimitType === "limited") {
        finalUsageLimit = form.usageLimit == null ? null : parseInt(form.usageLimit);
      } else if (form.usageLimitType === "once_per_customer") {
        finalAppliesOncePerCustomer = true;
      }

      const discount = {
        title: form.discountTitle,
        method: form.discountMethod,
        code: form.discountCode,
        combinesWith: form.combinesWith,
        usageLimit: finalUsageLimit,
        appliesOncePerCustomer: finalAppliesOncePerCustomer,
        startsAt: form.startDate,
        endsAt: form.endDate,
        configuration: {
          tiers: currentTiers,
          appliesTo: applyToAllProducts ? "all" : "specific",
          selectedProducts: applyToAllProducts ? [] : selectedProducts,
        },
      };

      submitForm({ discount: JSON.stringify(discount) }, { method: "post" });
      return { status: "success" };
    },
  });

  useEffect(() => {
    console.log('🎯 ActionData changed:', actionData);

    if (actionData?.discount && (!actionData?.errors || actionData.errors.length === 0)) {
      console.log('✅ Success detected, showing modal');

      // Store discount data and show modal
      setCreatedDiscountData({
        title: discountTitle.value,
        discountId: actionData.discount.discountId,
        method: discountMethod.value,
        code: discountCode.value,
      });
      setShowSuccessModal(true);
    }

    // Handle limit errors
    if (actionData?.errors?.length > 0) {
      console.log('❌ Errors detected:', actionData.errors);
      const limitError = actionData.errors.find(err => err.upgradeRequired);
      if (limitError) {
        setModalMessage(limitError.message);
        setSuggestedPlan(limitError.suggestedPlan || "Pro");
        setShowLimitModal(true);
      }
    }
  }, [actionData, discountTitle.value, discountMethod.value, discountCode.value]);

  const handleAddTimer = async (discountData, timerType, route) => {
    // Navigate to the specific timer route
    if (route) {
      navigate(route);
    } else {
      // Fallback to generic timers page
      navigate('/app/timers');
    }
  };

  const handleSkipTimer = () => {
    setToastActive(true);
    setTimeout(() => {
      window.open("shopify://admin/discounts", "_top");
    }, 1500);
  };

  const errorBanner =
    submitErrors.length > 0 ? (
      <Layout.Section>
        <Banner tone="critical">
          <p>There were some issues with your form submission:</p>
          <ul>
            {submitErrors.map(({ message, field }, index) => {
              return (
                <li key={`${message}${index}`}>
                  {field.join(".")} {message}
                </li>
              );
            })}
          </ul>
        </Banner>
      </Layout.Section>
    ) : null;

  // Custom Usage Limits Card component
  function CustomVolumeUsageLimitsCard({ usageLimitType, usageLimit, disabled = false }) {
    return (
      <Card>
        <BlockStack gap="400">
          <Text variant="headingMd" as="h2">
            Maximum discount uses
          </Text>

          <ChoiceList
            title=""
            allowMultiple={false}
            choices={[
              {
                label: "Limit to one use per customer",
                value: "once_per_customer",
                helpText: "Each customer can only use this discount once",
              },
              {
                label: "Limit number of times this discount can be used in total",
                value: "limited",
              },
              {
                label: "Unlimited",
                value: "unlimited",
                helpText: "Discount can be used unlimited times",
              },
            ]}
            selected={[usageLimitType.value]}
            onChange={(selected) => {
              usageLimitType.onChange(selected[0]);
              // Reset other fields when changing type
              if (selected[0] !== "limited") {
                usageLimit.onChange(null);
              }
            }}
            disabled={disabled}
          />

          {usageLimitType.value === "limited" && (
            <Box paddingInlineStart="600">
              <TextField
                label="Usage limit"
                type="number"
                min="1"
                {...usageLimit}
                helpText="Total number of times this discount can be used across all customers"
                autoComplete="off"
                disabled={disabled}
              />
            </Box>
          )}
        </BlockStack>
      </Card>
    );
  }

  return (
    <Frame>
      {toastMarkup}
      <Modal
        open={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        title="Upgrade Required"
        primaryAction={{
          content: `Upgrade to ${suggestedPlan}`,
          onAction: goToPricing,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setShowLimitModal(false),
          },
        ]}
      >
        <Modal.Section>
          <Text as="p">{modalMessage}</Text>
        </Modal.Section>
      </Modal>

      <Page>
        <ui-title-bar title="Create volume discount">
          <button variant="breadcrumb" onClick={returnToDiscounts}>
            Discounts
          </button>
          <button
            variant="primary"
            onClick={submit}
            disabled={isLoading}
          >
            {isLoading ? "Saving..." : "Save discount"}
          </button>
        </ui-title-bar>
        <Layout>
          {/* Trial and Plan Status Banners */}
          {plan?.source === 'trial' && plan?.justStarted && (
            <Layout.Section>
              <Banner tone="success" title="Welcome to your 28-day free trial!">
                All premium features unlocked! Create unlimited discount campaigns and use all advanced features.
                Trial ends in {plan.daysRemaining || 28} days.
              </Banner>
            </Layout.Section>
          )}

          {plan?.source === 'trial' && !plan?.justStarted && plan?.daysRemaining && (
            <Layout.Section>
              <Banner tone={plan.daysRemaining <= 7 ? "critical" : "success"}>
                <InlineStack gap="200" align="space-between">
                  <Text as="p">
                    <strong>Free Trial:</strong> {plan.daysRemaining} days remaining •
                    <strong>All features unlocked!</strong> Campaigns: {activeCount} (unlimited)
                  </Text>
                  <Button onClick={goToPricing} variant="primary" size="slim">
                    Upgrade Now
                  </Button>
                </InlineStack>
              </Banner>
            </Layout.Section>
          )}

          {plan?.source === 'subscription' && (
            <Layout.Section>
              <Banner tone="info">
                <InlineStack gap="200" align="space-between">
                  <Text as="p">
                    <strong>Current Plan:</strong> {plan.name} •
                    <strong>Campaigns:</strong> {activeCount} / {campaignLimitText}
                  </Text>
                </InlineStack>
              </Banner>
            </Layout.Section>
          )}

          {plan?.source === 'free' && plan?.trialExpired && (
            <Layout.Section>
              <Banner tone="critical">
                <InlineStack gap="200" align="space-between">
                  <div>
                    <Text as="p">
                      <strong>Trial Expired:</strong> Your 28-day free trial has ended •
                      <strong>Campaigns:</strong> {activeCount} / {campaignLimitText}
                    </Text>
                    <Text as="p" tone="subdued" variant="bodySm">
                      Upgrade to continue using premium features and unlimited campaigns.
                    </Text>
                  </div>
                  <Button onClick={goToPricing} variant="primary" size="slim">
                    Upgrade Plan
                  </Button>
                </InlineStack>
              </Banner>
            </Layout.Section>
          )}

          {plan?.source === 'free' && !plan?.trialExpired && (
            <Layout.Section>
              <Banner tone="warning">
                <InlineStack gap="200" align="space-between">
                  <Text as="p">
                    <strong>Free Plan:</strong> Limited features •
                    <strong>Campaigns:</strong> {activeCount} / {campaignLimitText}
                  </Text>
                </InlineStack>
              </Banner>
            </Layout.Section>
          )}

          {errorBanner}
          <Layout.Section>
            <Form method="post">
              <BlockStack align="space-around" gap="200">
                <MethodCard
                  title="Volume"
                  discountTitle={discountTitle}
                  discountClass={DiscountClass.Product}
                  discountCode={discountCode}
                  discountMethod={discountMethod}
                />

                <Card>
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">
                      Applies to
                    </Text>

                    <Checkbox
                      label="All products"
                      checked={applyToAllProducts}
                      onChange={handleApplyToAllChange}
                      disabled={isLoading}
                    />

                    {!applyToAllProducts && (
                      <BlockStack gap="200">
                        <InlineStack gap="200">
                          <Button
                            onClick={handleProductSelection}
                            disabled={isLoading}
                            icon={<Icon source={ProductIcon} />}
                          >
                            Select products
                          </Button>
                          {selectedProducts.length > 0 && (
                            <Box
                              padding="300"
                              background="bg-surface-info-subdued"
                              borderRadius="200"
                              borderWidth="025"
                              borderColor="border-info"
                            >
                              <InlineStack gap="200" blockAlign="center">
                                <Icon source={ProductIcon} tone="info" />
                                <Text as="p" variant="bodySm" fontWeight="semibold">
                                  {selectedProducts.length} product{selectedProducts.length !== 1 ? 's' : ''} selected
                                </Text>
                                <Badge tone="info">{productLimitText}</Badge>
                              </InlineStack>
                            </Box>
                          )}
                        </InlineStack>

                        {selectedProducts.length > 0 && (
                          <Card>
                            <ResourceList
                              resourceName={{ singular: 'product', plural: 'products' }}
                              items={selectedProducts}
                              renderItem={(product) => {
                                const { id, title, images } = product;
                                const media = images && images.length > 0
                                  ? <Thumbnail source={images[0].originalSrc} alt={title} size="small" />
                                  : <Thumbnail source="" alt={title} size="small" />;

                                return (
                                  <ResourceItem
                                    id={id}
                                    media={media}
                                    accessibilityLabel={`View details for ${title}`}
                                  >
                                    <InlineStack gap="400" alignment="space-between">
                                      <Text variant="bodyMd" fontWeight="bold" as="h3">
                                        {title}
                                      </Text>
                                      <Button
                                        variant="plain"
                                        onClick={() => removeProduct(id)}
                                        disabled={isLoading}
                                      >
                                        Remove
                                      </Button>
                                    </InlineStack>
                                  </ResourceItem>
                                );
                              }}
                            />
                          </Card>
                        )}
                      </BlockStack>
                    )}
                  </BlockStack>
                </Card>

                <Box paddingBlockEnd="300">
                  <MultiTierConfiguration
                    value={configuration.tiers.value}
                    onChange={configuration.tiers.onChange}
                    disabled={isLoading}
                  />
                </Box>

                {discountMethod.value === DiscountMethod.Code && (
                  <CustomVolumeUsageLimitsCard
                    usageLimitType={usageLimitType}
                    usageLimit={usageLimit}
                    disabled={isLoading}
                  />
                )}
                <CombinationCard
                  combinableDiscountTypes={combinesWith}
                  discountClass={DiscountClass.Product}
                  discountDescriptor={"Discount"}
                  disabled={isLoading}
                />
                <NewPageDateSection
                  startDate={startDate}
                  endDate={endDate}
                />
              </BlockStack>
            </Form>
          </Layout.Section>
          <Layout.Section variant="oneThird">
            <SummaryCard
              header={{
                discountMethod: discountMethod.value,
                discountDescriptor:
                  discountMethod.value === DiscountMethod.Automatic
                    ? discountTitle.value
                    : discountCode.value,
                appDiscountType: "Volume",
                isEditing: false,
              }}
              performance={{
                status: DiscountStatus.Scheduled,
                usageCount: 0,
                isEditing: false,
              }}
              minimumRequirements={{
                requirementType: requirementType.value,
                subtotal: requirementSubtotal.value,
                quantity: requirementQuantity.value,
                currencyCode: currencyCode,
              }}
              usageLimits={{
                oncePerCustomer: usageLimitType.value === "once_per_customer",
                totalUsageLimit: usageLimitType.value === "limited" ? usageLimit.value : null,
              }}
              activeDates={{
                startDate: startDate.value,
                endDate: endDate.value,
              }}
            />
          </Layout.Section>
          <Layout.Section>
            <PageActions
              primaryAction={{
                content: isLoading ? "Saving..." : "Save discount",
                onAction: submit,
                loading: isLoading,
                disabled: isLoading || campaignLimitReached,
              }}
              secondaryActions={[
                {
                  content: "Create Timers",
                  onAction: () => navigate('/app/timers'),
                },
                {
                  content: "Discard",
                  onAction: returnToDiscounts,
                  disabled: isLoading,
                },
              ]}
            />
          </Layout.Section>
        </Layout>
      </Page>
      {isLoading && <Loading />}
      <DiscountSuccessModal
        isOpen={showSuccessModal}
        onClose={() => setShowSuccessModal(false)}
        discountData={createdDiscountData}
        onAddTimer={handleAddTimer}
        onSkip={handleSkipTimer}
      />
    </Frame>
  );
}