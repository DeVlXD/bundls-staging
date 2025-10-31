import { json } from "@remix-run/node";
import { useLoaderData, useNavigate, Form, useActionData } from "@remix-run/react";
import { useNavigation } from "@remix-run/react";

import {
  Layout,
  Page,
  Text,
  Card,
  BlockStack,
  TextField,
  InlineStack,
  InlineError,
  Divider,
  Button,
  Toast,
  Spinner,
  Frame,
  Checkbox,
  ResourceList,
  ResourceItem,
  Thumbnail,
  Icon,
  Box,
  Badge,
  Banner,
  Modal
} from "@shopify/polaris";
import { ProductIcon, PlusIcon, DeleteIcon, AlertCircleIcon } from "@shopify/polaris-icons";
import { useState, useEffect, useCallback } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { Redirect } from "@shopify/app-bridge/actions";

import shopify from "../shopify.server";
import { getActivePlan } from "../utils/getPlan";
import { PLAN_LIMITS } from "../utils/planLimits";
import { getActiveAppDiscountCount } from "../utils/getActiveDiscountCount";
import { EditPageDateSection } from './components/SimpleDateTimeInput';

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

// Migration helper function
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
    tiers: [{
      minQuantity: 2,
      maxQuantity: null,
      percentage: 10
    }],
    appliesTo: "all",
    selectedProducts: []
  };
}

// Shop metafield update function
async function updateShopMetafields(admin, discountId, configuration, title) {
  console.log("🎯 Updating shop-level metafields...");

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

    // Find and update the existing discount entry
    const discountIndex = existingDiscounts.findIndex(d => d.discountId === discountId);

    const metafieldValue = {
      tiers: configuration.tiers,
      appliesTo: configuration.appliesTo || "all",
      selectedProducts: configuration.selectedProducts || [],
      discountId: discountId,
      discountTitle: title,
      updatedAt: new Date().toISOString(),
      // Backward compatibility
      quantity: configuration.tiers[0]?.minQuantity || 1,
      percentage: configuration.tiers[0]?.percentage || 0,
    };

    if (discountIndex >= 0) {
      // Update existing entry
      existingDiscounts[discountIndex] = metafieldValue;
    } else {
      // Add new entry (shouldn't happen in edit, but just in case)
      existingDiscounts.push(metafieldValue);
    }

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
      console.error("❌ Error updating shop metafield:", shopResult.data.metafieldsSet.userErrors);
      throw new Error(`Shop metafield error: ${shopResult.data.metafieldsSet.userErrors[0].message}`);
    } else {
      console.log("✅ Shop metafield updated successfully");
    }

  } catch (error) {
    console.error("❌ Error updating shop metafields:", error);
    throw error;
  }
}

export const loader = async ({ params, request }) => {
  const { admin } = await shopify.authenticate.admin(request);
  const discountNodeId = `gid://shopify/DiscountNode/${params.id}`;

  const query = `
    query GetDiscount($id: ID!) {
      discountNode(id: $id) {
        id
        metafield(namespace: "$app:volume-discount", key: "function-configuration") {
          value
        }
        discount {
          __typename
          ... on DiscountAutomaticApp {
            title
            startsAt
            endsAt
            combinesWith {
              orderDiscounts
              productDiscounts
              shippingDiscounts
            }
          }
          ... on DiscountCodeApp {
            title
            startsAt
            endsAt
            combinesWith {
              orderDiscounts
              productDiscounts
              shippingDiscounts
            }
            codes(first: 1) {
              nodes {
                code
                id
              }
            }
          }
        }
      }
    }
  `;

  const response = await admin.graphql(query, {
    variables: { id: discountNodeId },
  });

  const jsonData = await response.json();
  const node = jsonData?.data?.discountNode;

  if (!node) throw new Response("Discount not found", { status: 404 });

  let config = {};
  try {
    config = JSON.parse(node.metafield?.value || "{}");
  } catch (err) {
    console.error("Failed to parse metafield config", err);
  }

  // Migrate old configuration to new tier system
  const migratedConfig = migrateOldConfiguration(config);

  const discount = node.discount;

  const discountData = {
    id: node.id,
    type: discount.__typename,
    title: discount.title,
    tiers: migratedConfig.tiers,
    appliesTo: migratedConfig.appliesTo,
    selectedProducts: migratedConfig.selectedProducts,
    // Legacy fields for backward compatibility
    quantity: migratedConfig.tiers[0]?.minQuantity || 1,
    percentage: migratedConfig.tiers[0]?.percentage || 10,
    appliesOncePerCustomer: true,
    usageLimit: 100,
    startsAt: discount.startsAt ?? "",
    endsAt: discount.endsAt ?? "",
    code:
      discount.__typename === "DiscountCodeApp"
        ? discount.codes?.nodes?.[0]?.code || ""
        : null,
    combinesWith: discount.combinesWith,
  };

  // Get current plan info for display
  const currentPlan = await getActivePlan(request);
  const activeCount = await getActiveAppDiscountCount(admin);

  return json({
    discount: discountData,
    currentPlan: currentPlan.name || currentPlan,
    activeCount
  });
};

export const action = async ({ request, params }) => {
  const formData = await request.formData();
  const data = Object.fromEntries(formData.entries());

  // Get current plan for limit checking
  const planData = await getActivePlan(request);
  const planName = planData.name || planData;
  const limits = PLAN_LIMITS[planName] || PLAN_LIMITS["Free"];

  const selectedProducts = JSON.parse(data.selectedProducts || "[]");
  const appliesTo = data.appliesTo || "all";

  // Check product limits for specific products
  if (appliesTo === "specific" && selectedProducts.length > 0) {
    if (limits.maxProducts !== Infinity && selectedProducts.length > limits.maxProducts) {
      const isFreePlan = planName === "Free";
      const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
      const upgradeMessage = isFreePlan
        ? "Upgrade to Pro plan to unlock more products and advanced features."
        : "Upgrade to Premium plan for unlimited products and enterprise features.";

      return json({
        errors: `Product limit exceeded: You've selected ${selectedProducts.length} products, but you can only apply discounts to up to ${limits.maxProducts} products on the ${planName} plan. ${upgradeMessage}`,
        success: false,
        upgradeRequired: true,
        suggestedPlan,
      }, { status: 403 });
    }
  }

  const startsAt = data.startsAt ? new Date(data.startsAt).toISOString() : new Date().toISOString();
  const endsAt = data.endsAt ? new Date(data.endsAt).toISOString() : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const { admin } = await shopify.authenticate.admin(request);
  const discountNodeId = `gid://shopify/DiscountNode/${params.id}`;

  const tiers = JSON.parse(data.tiers || "[]");

  const config = {
    tiers: tiers,
    appliesTo: appliesTo,
    selectedProducts: selectedProducts,
    // Backward compatibility
    quantity: tiers[0]?.minQuantity || 1,
    percentage: tiers[0]?.percentage || 10,
  };

  try {
    // Update config metafield
    const metafieldResponse = await admin.graphql(
      `
      mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
          }
          userErrors {
            field
            message
          }
        }
      }
      `,
      {
        variables: {
          metafields: [
            {
              ownerId: discountNodeId,
              namespace: "$app:volume-discount",
              key: "function-configuration",
              type: "json",
              value: JSON.stringify(config),
            },
          ],
        },
      }
    );

    const metafieldJson = await metafieldResponse.json();
    if (metafieldJson.data?.metafieldsSet?.userErrors?.length > 0) {
      throw new Error(metafieldJson.data.metafieldsSet.userErrors[0].message);
    }

    const discountId = data.discountId;
    const type = data.discountType;

    const updateMutation = type === "DiscountAutomaticApp"
      ? `
        mutation UpdateAutomaticDiscount($id: ID!, $title: String!, $startsAt: DateTime!, $endsAt: DateTime!) {
          discountAutomaticAppUpdate(id: $id, automaticAppDiscount: {
            title: $title,
            startsAt: $startsAt,
            endsAt: $endsAt
          }) {
            automaticAppDiscount {
              title
            }
            userErrors {
              field
              message
            }
          }
        }
      `
      : `
        mutation UpdateCodeDiscount($id: ID!, $title: String!, $startsAt: DateTime!, $endsAt: DateTime!) {
          discountCodeAppUpdate(id: $id, codeAppDiscount: {
            title: $title,
            startsAt: $startsAt,
            endsAt: $endsAt
          }) {
            codeAppDiscount {
              title
            }
            userErrors {
              field
              message
            }
          }
        }
      `;

    const discountResponse = await admin.graphql(updateMutation, {
      variables: {
        id: discountId,
        title: data.title,
        startsAt,
        endsAt,
      },
    });

    const discountJson = await discountResponse.json();
    const key = type === "DiscountAutomaticApp" ? "discountAutomaticAppUpdate" : "discountCodeAppUpdate";
    if (discountJson.data?.[key]?.userErrors?.length > 0) {
      throw new Error(discountJson.data[key].userErrors[0].message);
    }

    if (type === "DiscountCodeApp" && data.code) {
      const codeResponse = await admin.graphql(
        `
        mutation DiscountCodeUpdate($discountId: ID!, $code: String!) {
          discountCodeUpdate(codeDiscountId: $discountId, code: $code) {
            codeDiscountNode {
              id
            }
            userErrors {
              field
              message
            }
          }
        }
        `,
        {
          variables: {
            discountId: discountId,
            code: data.code,
          },
        }
      );

      const codeJson = await codeResponse.json();
      if (codeJson.data?.discountCodeUpdate?.userErrors?.length > 0) {
        throw new Error(codeJson.data.discountCodeUpdate.userErrors[0].message);
      }
    }

    // Update shop metafields with new tier configuration
    try {
      await updateShopMetafields(admin, discountId, config, data.title);
    } catch (metafieldError) {
      console.error("❌ Error updating shop metafields:", metafieldError);
      // Don't fail the discount update if shop metafield update fails
    }

    return json({
      success: true,
      message: "Discount successfully updated"
    });

  } catch (error) {
    console.error("Error updating discount:", error);

    return json({
      success: false,
      errors: error.message || "Failed to update discount"
    }, { status: 500 });
  }
};

export default function VolumeDiscountEditor() {
  const { discount, currentPlan, activeCount } = useLoaderData();
  const actionData = useActionData();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const [toastInfo, setToastInfo] = useState(null);
  const [activeToast, setActiveToast] = useState(false);

  const app = useAppBridge();
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [modalMessage, setModalMessage] = useState("");
  const [suggestedPlan, setSuggestedPlan] = useState("");

  const returnToDiscounts = () => open("shopify://admin/discounts", "_top");

  const goToPricing = () => {
    const redirect = Redirect.create(app);
    const host = new URLSearchParams(window.location.search).get("host");
    const path = `/app/pricing${host ? `?host=${host}` : ""}`;
    redirect.dispatch(Redirect.Action.APP, path);
  };

  // Get current plan limits for display
  const limits = PLAN_LIMITS[currentPlan] || PLAN_LIMITS["Free"];
  const maxCampaigns = limits.maxActiveCampaigns;
  const campaignLimitText = maxCampaigns === Infinity ? "Unlimited" : maxCampaigns;
  const productLimitText = limits.maxProducts === Infinity ? "Unlimited products" : `Up to ${limits.maxProducts} products`;

  useEffect(() => {
    // 1. Handle server-side errors for the upgrade modal
    if (actionData?.errors && actionData?.upgradeRequired) {
      setModalMessage(actionData.errors);
      setSuggestedPlan(actionData.suggestedPlan || "Pro");
      setShowLimitModal(true);
      return; // Stop here if there's an error
    }

    // 2. Handle successful save using the pattern from your WORKING file
    if (actionData?.success === true) {
      // Show the success toast
      setActiveToast(true);

      // Set a timer to redirect using the method from your new.jsx file
      const timer = setTimeout(() => {
        // THIS is the redirect method that works in your environment.
        window.open("shopify://admin/discounts", "_top");
      }, 1500); // 1.5-second delay

      // Cleanup timer if the component unmounts
      return () => clearTimeout(timer);
    }
  }, [actionData]);

  const toastMarkup = activeToast ? (
    <Toast
      content={actionData?.message || "Success!"}
      onDismiss={() => setActiveToast(false)}
    />
  ) : null;


  const [title, setTitle] = useState(discount.title);
  const [tiers, setTiers] = useState(discount.tiers || []);
  const [code, setCode] = useState(discount.code ?? "");
  const [startsAt, setStartsAt] = useState(discount.startsAt?.slice(0, 16));
  const [endsAt, setEndsAt] = useState(discount.endsAt?.slice(0, 16));
  const [errors, setErrors] = useState({});

  // Product selection state
  const [selectedProducts, setSelectedProducts] = useState(discount.selectedProducts || []);
  const [applyToAllProducts, setApplyToAllProducts] = useState(
    discount.appliesTo === "all" || !discount.selectedProducts || discount.selectedProducts.length === 0
  );

  // Product picker function
  const handleProductSelection = useCallback(() => {
    if (window.shopify && window.shopify.resourcePicker) {
      window.shopify.resourcePicker({
        type: 'product',
        multiple: true,
        action: 'select'
      }).then((products) => {
        if (products && products.length > 0) {
          // Check product limits before adding
          if (limits.maxProducts !== Infinity && products.length > limits.maxProducts) {
            const isFreePlan = currentPlan === "Free";
            const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
            setModalMessage(`Product limit exceeded: You've selected ${products.length} products, but you can only apply discounts to up to ${limits.maxProducts} products on the ${currentPlan} plan. Upgrade to ${suggestedPlan} for ${isFreePlan ? "more" : "unlimited"} products.`);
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
  }, [currentPlan, limits.maxProducts]);

  const removeProduct = useCallback((productId) => {
    setSelectedProducts(prev => prev.filter(product => product.id !== productId));
  }, []);

  const handleApplyToAllChange = useCallback((value) => {
    setApplyToAllProducts(value);
    if (value) {
      setSelectedProducts([]);
    }
  }, []);

  const validate = () => {
    const errs = {};
    if (!title) errs.title = "Title is required";
    if (!tiers || tiers.length === 0) errs.tiers = "At least one tier is required";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (event) => {
    if (!validate()) {
      event.preventDefault(); // Prevent form submission if validation fails
      return false;
    }
    return true;
  };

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

      <Page title="Edit Volume Discount">
        <Form method="post" onSubmit={handleSubmit}>

          <input type="hidden" name="discountId" value={discount.id} />
          <input type="hidden" name="discountType" value={discount.type} />
          <input type="hidden" name="tiers" value={JSON.stringify(tiers)} />
          <input type="hidden" name="appliesTo" value={applyToAllProducts ? "all" : "specific"} />
          <input type="hidden" name="selectedProducts" value={JSON.stringify(applyToAllProducts ? [] : selectedProducts)} />
          <Layout>
            {/* Plan Usage Banner */}
            <Layout.Section>
              <Banner tone="info">
                <InlineStack gap="200" align="space-between">
                  <Text as="p">
                    <strong>Current Plan:</strong> {currentPlan} •
                    <strong> Campaigns:</strong> {activeCount} / {campaignLimitText}
                  </Text>
                  <Badge tone="info">Editing</Badge>
                </InlineStack>
              </Banner>
            </Layout.Section>

            <Layout.Section>
              <Card title="Discount Info" sectioned>
                <BlockStack gap="300">
                  <TextField
                    label="Title"
                    value={title}
                    onChange={setTitle}
                    error={errors.title}
                    name="title"
                  />
                  {discount.type === "DiscountCodeApp" && (
                    <Box
                      padding="400"
                      background="bg-surface-caution"
                      borderRadius="200"
                      borderWidth="025"
                      borderColor="border-caution"
                    >
                      <BlockStack gap="300">
                        <InlineStack gap="200" blockAlign="center">
                          <div style={{ display: 'flex', alignItems: 'center' }}>
                            <Icon source={AlertCircleIcon} tone="caution" />
                          </div>
                          <Text variant="headingSm" as="h3" fontWeight="semibold">
                            Discount Code Locked
                          </Text>
                        </InlineStack>

                        <TextField
                          label="Discount Code"
                          value={code}
                          onChange={() => { }}
                          disabled={true}
                          tone="warning"
                        />

                        <Box
                          padding="300"
                          background="bg-surface-warning"
                          borderRadius="200"
                          borderWidth="025"
                          borderColor="border-warning"
                        >
                          <InlineStack gap="200" blockAlign="start">
                            <div style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              paddingTop: '2px',
                              flexShrink: 0
                            }}>
                              <Icon source={AlertCircleIcon} tone="warning" />
                            </div>
                            <BlockStack gap="100">
                              <Text variant="bodySm" fontWeight="semibold">
                                Why can't I edit the code?
                              </Text>
                              <Text variant="bodySm" tone="subdued">
                                For security reasons, discount codes cannot be edited once created. To use a different code, you'll need to create a new discount.
                              </Text>
                            </BlockStack>
                          </InlineStack>
                        </Box>
                      </BlockStack>
                    </Box>
                  )}
                </BlockStack>
              </Card>
            </Layout.Section>

            <Layout.Section>
              <Card title="Applies to" sectioned>
                <BlockStack gap="400">
                  <Checkbox
                    label="All products"
                    checked={applyToAllProducts}
                    onChange={handleApplyToAllChange}
                    disabled={isSubmitting}
                  />

                  {!applyToAllProducts && (
                    <BlockStack gap="200">
                      <InlineStack gap="200">
                        <Button
                          onClick={handleProductSelection}
                          disabled={isSubmitting}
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
                                      disabled={isSubmitting}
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
            </Layout.Section>

            <Layout.Section>
              <MultiTierConfiguration
                value={tiers}
                onChange={setTiers}
                disabled={isSubmitting}
              />
              {errors.tiers && (
                <InlineError message={errors.tiers} fieldID="tiers" />
              )}
            </Layout.Section>

            <Layout.Section>
              <EditPageDateSection
                startsAt={startsAt}
                setStartsAt={setStartsAt}
                endsAt={endsAt}
                setEndsAt={setEndsAt}
              />
            </Layout.Section>

            <Layout.Section>
              <Card title="Combinations" sectioned>
                <BlockStack gap="300">
                  <Text>Combines With:</Text>
                  <ul>
                    {discount.combinesWith.orderDiscounts && <li>Order Discounts</li>}
                    {discount.combinesWith.productDiscounts && <li>Product Discounts</li>}
                    {discount.combinesWith.shippingDiscounts && <li>Shipping Discounts</li>}
                  </ul>
                </BlockStack>
              </Card>
            </Layout.Section>

            <Layout.Section>
              <div style={{ marginBottom: "32px" }}>
                <InlineStack gap="300">
                  {/* The `submit` prop works with Remix's <Form> */}
                  <Button submit variant="primary" loading={isSubmitting}>
                    {isSubmitting ? <Spinner accessibilityLabel="Saving discount" size="small" /> : "Save Discount"}
                  </Button>
                  <Button onClick={returnToDiscounts}>
                    Cancel
                  </Button>
                </InlineStack>
              </div>
            </Layout.Section>
          </Layout>
        </Form>
      </Page>
    </Frame>
  );
}