import { json, redirect } from "@remix-run/node";
import { useLoaderData, useSubmit, Form, useNavigation, useActionData, useNavigate } from "@remix-run/react";
import {
  Layout,
  Page,
  Card,
  TextField,
  BlockStack,
  InlineStack,
  Button,
  Toast,
  Frame,
  ChoiceList,
  Select,
  Banner,
  Text,
  Badge,
  Modal,
  Tabs,
  Divider,
  Icon,
  ProgressBar,
  CalloutCard,
  Box,
  EmptyState
} from "@shopify/polaris";
import {
  ProductIcon,
  XIcon,
  StarIcon,
  ClockIcon,
} from "@shopify/polaris-icons";
import { useEffect, useState, useCallback } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { Redirect } from "@shopify/app-bridge/actions";

import shopify from "../shopify.server";
import { getActivePlan } from "../utils/getPlan";
import { PLAN_LIMITS } from "../utils/planLimits";
import { getActiveAppDiscountCount } from "../utils/getActiveDiscountCount";
import { EditPageDateSection } from './components/SimpleDateTimeInput';

export const loader = async ({ request, params }) => {
  const { admin, session } = await shopify.authenticate.admin(request);
  const nodeId = `gid://shopify/DiscountNode/${params.id}`;

  const [discountRes, collectionsRes] = await Promise.all([
    admin.graphql(`
      query GetDiscount($id: ID!) {
        discountNode(id: $id) {
          id
          metafield(namespace: "$app:bogo-discount", key: "function-configuration") {
            value
          }
          discount {
            __typename
            ... on DiscountCodeApp {
              title
              startsAt
              endsAt
              usageLimit
              appliesOncePerCustomer
              codes(first: 1) { nodes { code id } }
              combinesWith {
                orderDiscounts
                productDiscounts
                shippingDiscounts
              }
            }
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
          }
        }
      }
    `, { variables: { id: nodeId } }),

    admin.graphql(`
      query {
        collections(first: 50) {
          nodes { id title }
        }
      }
    `)
  ]);

  const discountJson = await discountRes.json();
  const collectionsJson = await collectionsRes.json();

  // Add this error checking:
  if (discountJson.errors) {
    console.error('GraphQL errors:', discountJson.errors);
    throw new Response("Failed to fetch discount data", { status: 500 });
  }

  const node = discountJson.data.discountNode;
  if (!node) throw new Response("BOGO Discount not found", { status: 404 });

  const discount = node.discount;
  let config = {};
  try {
    config = JSON.parse(node.metafield?.value || "{}");
  } catch (e) {
    console.warn('Failed to parse discount configuration:', e);
    config = {
      discountType: "BOGO",
      buyQuantity: 1,
      getQuantity: 1,
      appliesTo: "all",
      collectionId: null
    };
  }

  // NEW: Fetch product details if this discount applies to specific products
  let selectedProductsData = [];
  let selectedBuyProductsData = [];

  if (config.appliesTo === "products" && config.productIds?.length > 0) {
    try {
      const productsQuery = await admin.graphql(`
        query getProducts($ids: [ID!]!) {
          nodes(ids: $ids) {
            ... on Product {
              id
              title
              handle
              images(first: 1) {
                nodes {
                  originalSrc
                  url
                }
              }
            }
          }
        }
      `, { variables: { ids: config.productIds } });

      const productsRes = await productsQuery.json();
      selectedProductsData = productsRes.data?.nodes || [];
    } catch (e) {
      console.warn('Failed to fetch product details:', e);
    }
  }

  // Fetch "buy" products for BXGY if they exist
  if (config.discountType === "BXGY" && config.getBuyProductIds?.length > 0) {
    try {
      const buyProductsQuery = await admin.graphql(`
        query getProducts($ids: [ID!]!) {
          nodes(ids: $ids) {
            ... on Product {
              id
              title
              handle
              images(first: 1) {
                nodes {
                  originalSrc
                  url
                }
              }
            }
          }
        }
      `, { variables: { ids: config.getBuyProductIds } });

      const buyProductsRes = await buyProductsQuery.json();
      selectedBuyProductsData = buyProductsRes.data?.nodes || [];
    } catch (e) {
      console.warn('Failed to fetch buy product details:', e);
    }
  }

  // Get current plan info
  const currentPlan = await getActivePlan(request);
  const activeCount = await getActiveAppDiscountCount(admin);

  return json({
    id: node.id,
    type: discount.__typename,
    title: discount.title,
    startsAt: discount.startsAt,
    endsAt: discount.endsAt,
    code: discount.__typename === "DiscountCodeApp" ? discount.codes?.nodes?.[0]?.code : null,
    combinesWith: discount.combinesWith,
    usageLimit: discount.usageLimit ?? null,
    appliesOncePerCustomer: discount.appliesOncePerCustomer ?? false,
    config,
    collections: collectionsJson.data.collections.nodes,
    plan: currentPlan,
    activeCount,
    shop: session.shop,
    // NEW: Add the fetched product data
    selectedProductsData,
    selectedBuyProductsData
  });
};

export const action = async ({ request, params }) => {
  const { admin } = await shopify.authenticate.admin(request);
  const formData = await request.formData();

  // Handle update logic similar to create page
  const planData = await getActivePlan(request);
  const planTier = planData.tier;
  const limits = PLAN_LIMITS[planTier] || PLAN_LIMITS["Free"];

  const appliesTo = formData.get("appliesTo");
  const collectionId = formData.get("collectionId");

  // Check product limits if applying to a collection
  if (appliesTo === "collection" && collectionId) {
    const query = await admin.graphql(
      `
        query getVariants($id: ID!) {
          collection(id: $id) {
            products(first: 250) {
              nodes { id }
            }
          }
        }
      `,
      { variables: { id: collectionId } }
    );

    const res = await query.json();
    const products = res?.data?.collection?.products?.nodes || [];

    if (limits.maxProducts !== Infinity && products.length > limits.maxProducts) {
      const isFreePlan = planTier === "Free";
      const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
      const upgradeMessage = isFreePlan
        ? "Upgrade to Pro plan to unlock more products and advanced features."
        : "Upgrade to Premium plan for unlimited products and enterprise features.";

      return json({
        errors: [
          {
            message: `Product limit exceeded: This collection has ${products.length} products, but you can only apply discounts to up to ${limits.maxProducts} products on the ${planTier} plan. ${upgradeMessage}`,
            field: ["collectionId"],
            upgradeRequired: true,
            suggestedPlan,
          },
        ],
      }, { status: 403 });
    }
  }


  // Parse form data
  const usageLimitType = formData.get("usageLimitType");
  let finalUsageLimit = null;
  let finalAppliesOncePerCustomer = false;

  if (usageLimitType === "limited") {
    const usageLimitValue = formData.get("usageLimit");
    finalUsageLimit = usageLimitValue ? parseInt(usageLimitValue) : null;
  } else if (usageLimitType === "once_per_customer") {
    finalAppliesOncePerCustomer = true;
  }

  const startsAtRaw = formData.get("startsAt");
  const endsAtRaw = formData.get("endsAt");

  const updated = {
    id: formData.get("discountId"),
    title: formData.get("title"),
    startsAt: startsAtRaw ? new Date(startsAtRaw).toISOString() : new Date().toISOString(),
    endsAt: endsAtRaw ? new Date(endsAtRaw).toISOString() : null,
  };

  const type = formData.get("discountType");
  if (type === "DiscountCodeApp") {
    updated.usageLimit = finalUsageLimit;
    updated.appliesOncePerCustomer = finalAppliesOncePerCustomer;
  }

  // Update configuration
  const config = {
    discountType: formData.get("configDiscountType") || "BOGO",
    buyQuantity: parseInt(formData.get("buyQuantity")) || 1,
    getQuantity: parseInt(formData.get("getQuantity")) || 1,
    appliesTo,
    collectionId: collectionId || null
  };

  // Handle product-based discounts
  if (appliesTo === "products") {
    const productIds = formData.get("productIds");
    const getBuyProductIds = formData.get("getBuyProductIds");

    const parsedProductIds = productIds ? JSON.parse(productIds) : [];
    const parsedGetBuyProductIds = getBuyProductIds ? JSON.parse(getBuyProductIds) : [];

    if (limits.maxProducts !== Infinity && parsedProductIds.length > limits.maxProducts) {
      const isFreePlan = planTier === "Free";
      const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
      const upgradeMessage = isFreePlan
        ? "Upgrade to Pro plan to unlock more products and advanced features."
        : "Upgrade to Premium plan for unlimited products and enterprise features.";

      return json({
        errors: [
          {
            message: `Product limit exceeded: You selected ${parsedProductIds.length} products, but you can only apply discounts to up to ${limits.maxProducts} products on the ${planTier} plan. ${upgradeMessage}`,
            field: ["productIds"],
            upgradeRequired: true,
            suggestedPlan,
          },
        ],
      }, { status: 403 });
    }

    // Fetch variant IDs for selected products
    const query = await admin.graphql(
      `
      query getProductVariants($ids: [ID!]!) {
        nodes(ids: $ids) {
          ... on Product {
            id
            variants(first: 50) {
              nodes {
                id
              }
            }
          }
        }
      }
    `,
      { variables: { ids: parsedProductIds } }
    );

    const res = await query.json();
    const products = res?.data?.nodes || [];
    const variantIds = products.flatMap((p) => p.variants?.nodes?.map((v) => v.id) || []);

    config.productIds = parsedProductIds;
    config.variantIds = variantIds;

    // Handle BXGY buy products
    if (config.discountType === "BXGY" && parsedGetBuyProductIds.length > 0) {
      const buyQuery = await admin.graphql(
        `
        query getProductVariants($ids: [ID!]!) {
          nodes(ids: $ids) {
            ... on Product {
              id
              variants(first: 50) {
                nodes {
                  id
                }
              }
            }
          }
        }
      `,
        { variables: { ids: parsedGetBuyProductIds } }
      );

      const buyRes = await buyQuery.json();
      const buyProducts = buyRes?.data?.nodes || [];
      const getBuyVariantIds = buyProducts.flatMap((p) => p.variants?.nodes?.map((v) => v.id) || []);

      config.getBuyProductIds = parsedGetBuyProductIds;
      config.getBuyVariantIds = getBuyVariantIds;
    }
  }

  await admin.graphql(`
    mutation SetMetafield($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id }
        userErrors { field message }
      }
    }
  `, {
    variables: {
      metafields: [{
        ownerId: `gid://shopify/DiscountNode/${params.id}`,
        namespace: "$app:bogo-discount",
        key: "function-configuration",
        type: "json",
        value: JSON.stringify(config)
      }]
    }
  });

  const mutation = type === "DiscountCodeApp"
    ? `
      mutation UpdateCodeDiscount($id: ID!, $title: String!, $startsAt: DateTime!, $endsAt: DateTime, $usageLimit: Int, $appliesOncePerCustomer: Boolean) {
        discountCodeAppUpdate(id: $id, codeAppDiscount: {
          title: $title,
          startsAt: $startsAt,
          endsAt: $endsAt,
          usageLimit: $usageLimit,
          appliesOncePerCustomer: $appliesOncePerCustomer
        }) {
          codeAppDiscount { title }
          userErrors { message }
        }
      }
    `
    : `
      mutation UpdateAutomaticDiscount($id: ID!, $title: String!, $startsAt: DateTime!, $endsAt: DateTime) {
        discountAutomaticAppUpdate(id: $id, automaticAppDiscount: {
          title: $title,
          startsAt: $startsAt,
          endsAt: $endsAt
        }) {
          automaticAppDiscount { title }
          userErrors { message }
        }
      }
    `;

  const result = await admin.graphql(mutation, { variables: updated });
  const resultJson = await result.json();
  const errors = resultJson.data?.discountCodeAppUpdate?.userErrors ||
    resultJson.data?.discountAutomaticAppUpdate?.userErrors || [];

  return json({
    success: errors.length === 0,
    message: errors.length === 0 ? "Discount updated successfully" : "Failed to update discount",
    errors
  });
};

function ProductSelector({
  selectedProducts,
  onSelect,
  onRemove,
  label,
  helpText,
  isLoading,
}) {
  return (
    <BlockStack gap="400">
      <BlockStack gap="200">
        <Text as="p" variant="headingMd">{label}</Text>
        {helpText && <Text as="p" tone="subdued">{helpText}</Text>}
      </BlockStack>
      {selectedProducts.length > 0 ? (
        <BlockStack gap="200">
          {selectedProducts.slice(0, 3).map((product) => (
            <Card key={product.id}>
              <Box padding="300">
                <InlineStack align="space-between" blockAlign="center" wrap={false}>
                  <InlineStack gap="300" blockAlign="center" wrap={false}>
                    <Box
                      as="span"
                      width="32px"
                      height="32px"
                      borderRadius="100"
                      overflow="hidden"
                      background="bg-surface-tertiary"
                    >
                      {product.images?.[0] ? (
                        <img
                          src={product.images[0].originalSrc || product.images[0].url}
                          alt={product.title}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div style={{ padding: '4px' }}>
                          <Icon source={ProductIcon} />
                        </div>
                      )}
                    </Box>
                    <Text as="p">{product.title}</Text>
                  </InlineStack>
                  <Button
                    variant="plain"
                    icon={XIcon}
                    onClick={() => onRemove(product.id)}
                    disabled={isLoading}
                    accessibilityLabel={`Remove ${product.title}`}
                  />
                </InlineStack>
              </Box>
            </Card>
          ))}
          {selectedProducts.length > 3 && (
            <Text as="p" tone="subdued">...and {selectedProducts.length - 3} more</Text>
          )}
        </BlockStack>
      ) : (
        <Card background="bg-surface-secondary">
          <Box padding="200">
            <BlockStack gap="200" inlineAlign="center">
              <Icon source={ProductIcon} tone="subdued" />
              <BlockStack gap="100" inlineAlign="center">
                <Text as="p" variant="headingSm">No products selected</Text>
                <Text as="p" tone="subdued" textAlign="center">
                  Select products for this discount.
                </Text>
              </BlockStack>
            </BlockStack>
          </Box>
        </Card>
      )}
      <Button onClick={onSelect} disabled={isLoading}>
        {selectedProducts.length > 0 ? "Change products" : "Select products"}
      </Button>
    </BlockStack>
  );
}

export default function BogoDiscountDetail() {
  const data = useLoaderData();
  const submit = useSubmit();
  const navigation = useNavigation();
  const actionData = useActionData();
  const navigate = useNavigate();

  // Form state
  const [title, setTitle] = useState(data.title);
  const [code, setCode] = useState(data.code || "");
  const [startsAt, setStartsAt] = useState(() => {
    if (!data.startsAt) return "";
    try {
      return new Date(data.startsAt).toISOString();
    } catch (e) {
      return "";
    }
  });

  const [endsAt, setEndsAt] = useState(() => {
    if (!data.endsAt) return "";
    try {
      return new Date(data.endsAt).toISOString();
    } catch (e) {
      return "";
    }
  });

  // Configuration state
  const [discountType, setDiscountType] = useState(data.config?.discountType || "BOGO");
  const [buyQuantity, setBuyQuantity] = useState(String(data.config?.buyQuantity || 1));
  const [getQuantity, setGetQuantity] = useState(String(data.config?.getQuantity || 1));
  const [appliesTo, setAppliesTo] = useState(data.config?.appliesTo || "all");
  const [collectionId, setCollectionId] = useState(data.config?.collectionId || "");
  // Add these new state variables
  const [selectedProducts, setSelectedProducts] = useState(data.selectedProductsData || []);
  const [selectedBuyProducts, setSelectedBuyProducts] = useState(data.selectedBuyProductsData || []);

  // Usage limits state
  const [usageLimitType, setUsageLimitType] = useState(() => {
    if (data.appliesOncePerCustomer) return "once_per_customer";
    if (data.usageLimit) return "limited";
    return "unlimited";
  });
  const [usageLimit, setUsageLimit] = useState(data.usageLimit || "");

  // UI state
  const [activeTab, setActiveTab] = useState(0);
  const [toast, setToast] = useState(false);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [modalMessage, setModalMessage] = useState("");
  const [suggestedPlan, setSuggestedPlan] = useState("");

  const app = useAppBridge();
  const redirect = Redirect.create(app);
  const isLoading = navigation.state === "submitting";

  // Helper functions
  const getStoreName = (shopDomain) => {
    return shopDomain.split('.')[0];
  };

  const returnToDiscounts = () => {
    const storeName = getStoreName(data.shop);
    const discountsUrl = `https://admin.shopify.com/store/${storeName}/discounts`;
    window.top.location.href = discountsUrl;
  };

  const goToPricing = () => {
    const host = new URLSearchParams(window.location.search).get("host");
    const path = `/app/pricing${host ? `?host=${host}` : ""}`;
    redirect.dispatch(Redirect.Action.APP, path);
  };

  const goToTimers = () => {
    const host = new URLSearchParams(window.location.search).get("host");
    const path = `/app/timers${host ? `?host=${host}` : ""}`;
    redirect.dispatch(Redirect.Action.APP, path);
  };

  const handleProductSelection = useCallback(
    async (type = "get") => {
      const selected = type === "get" ? selectedProducts : selectedBuyProducts;

      try {
        const selection = await window.shopify.resourcePicker({
          type: "product",
          multiple: true,
          action: "select",
          selectionIds: selected.map((p) => ({ id: p.id })),
        });

        if (selection) {
          const limits = PLAN_LIMITS[data.plan.tier] || PLAN_LIMITS["Free"];
          const maxProducts = limits.maxProducts;

          if (maxProducts !== Infinity && selection.length > maxProducts) {
            const isFreePlan = data.plan.tier === "Free";
            const suggested = isFreePlan ? "Pro plan" : "Premium";
            setModalMessage(
              `You've selected ${selection.length} products, but you can only apply discounts to up to ${maxProducts} products on the ${data.plan.tier} plan.`
            );
            setSuggestedPlan(suggested);
            setShowLimitModal(true);
            return;
          }

          const formattedProducts = selection.map((product) => ({
            id: product.id,
            title: product.title,
            handle: product.handle,
            images: product.images || [],
          }));

          if (type === "get") {
            setSelectedProducts(formattedProducts);
          } else {
            setSelectedBuyProducts(formattedProducts);
          }
        }
      } catch (error) {
        console.error("Product selection error:", error);
      }
    },
    [data.plan.tier, selectedProducts, selectedBuyProducts]
  );

  const removeProduct = useCallback((productId, type = "get") => {
    if (type === "get") {
      setSelectedProducts((prev) =>
        prev.filter((product) => product.id !== productId)
      );
    } else {
      setSelectedBuyProducts((prev) =>
        prev.filter((product) => product.id !== productId)
      );
    }
  }, []);

  const handleSubmit = () => {
    const formData = new FormData();
    formData.append("discountId", data.id);
    formData.append("discountType", data.type);
    formData.append("title", title);
    formData.append("startsAt", startsAt);
    formData.append("endsAt", endsAt);
    formData.append("appliesTo", appliesTo);
    formData.append("collectionId", collectionId);
    formData.append("configDiscountType", discountType);
    formData.append("buyQuantity", buyQuantity);
    formData.append("getQuantity", getQuantity);
    formData.append("usageLimitType", usageLimitType);

    // Add product data
    if (appliesTo === "products") {
      formData.append("productIds", JSON.stringify(selectedProducts.map(p => p.id)));
      if (discountType === "BXGY" && selectedBuyProducts.length > 0) {
        formData.append("getBuyProductIds", JSON.stringify(selectedBuyProducts.map(p => p.id)));
      }
    }

    if (usageLimitType === "limited") {
      formData.append("usageLimit", usageLimit);
    }

    submit(formData, { method: "post" });
  };

  // Get plan limits
  const limits = PLAN_LIMITS[data.plan.tier] || PLAN_LIMITS["Free"];
  const maxCampaigns = limits.maxActiveCampaigns;
  const maxProducts = limits.maxProducts;
  const campaignLimitText = maxCampaigns === Infinity ? "Unlimited" : maxCampaigns;
  const productLimitText = maxProducts === Infinity ? "Unlimited" : maxProducts;

  const getDiscountSummaryTitle = () => {
    if (discountType === "BOGO") {
      return "Buy One Get One";
    }
    return `Buy ${buyQuantity || "X"} Get ${getQuantity || "Y"}`;
  };

  const tabs = [
    { id: "setup", content: "Discount Setup" },
    { id: "advanced", content: "Advanced Settings" },
  ];

  const collectionOptions = data.collections.map((c) => ({
    label: c.title,
    value: c.id,
  }));

  useEffect(() => {
    if (actionData?.success) {
      setToast(true);
      setTimeout(() => returnToDiscounts(), 2000);
    }

    if (actionData?.errors?.length > 0) {
      const limitError = actionData.errors.find(err => err.upgradeRequired);
      if (limitError) {
        setModalMessage(limitError.message);
        setSuggestedPlan(limitError.suggestedPlan || "Pro");
        setShowLimitModal(true);
      }
    }
  }, [actionData]);

  return (
    <Frame>
      {toast && (
        <Toast content="Discount updated successfully!" onDismiss={() => setToast(false)} />
      )}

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

      <Page
        backAction={{ content: "Discounts", onAction: returnToDiscounts }}
        title={`Edit ${getDiscountSummaryTitle()} discount`}
        primaryAction={{
          content: "Save changes",
          onAction: handleSubmit,
          loading: isLoading,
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
      >
        <Layout>
          <Layout.Section>
            <BlockStack gap="500">
              {/* Method Card */}
              <Card>
                <BlockStack gap="400" padding="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text as="h2" variant="headingMd">
                      {getDiscountSummaryTitle()}
                    </Text>
                    <Badge tone={data.type === "DiscountCodeApp" ? "info" : "success"}>
                      {data.type === "DiscountCodeApp" ? "Discount Code" : "Automatic"}
                    </Badge>
                  </InlineStack>

                  <TextField
                    label="Discount title"
                    value={title}
                    onChange={setTitle}
                    autoComplete="off"
                  />

                  {data.type === "DiscountCodeApp" && (
                    <TextField
                      label="Discount code"
                      value={code}
                      onChange={setCode}
                      disabled
                      helpText="Discount codes cannot be changed after creation"
                    />
                  )}
                </BlockStack>
              </Card>

              {/* Main Configuration */}
              <Card>
                <Tabs tabs={tabs} selected={activeTab} onSelect={setActiveTab} fitted>
                  {activeTab === 0 ? (
                    <BlockStack gap="500" padding="400">
                      {/* Discount Type Selector */}
                      <BlockStack gap="400">
                        <Text as="h3" variant="headingMd">Discount Type</Text>
                        <InlineStack gap="400" blockAlign="stretch">
                          <div style={{ flex: 1 }}>
                            <Box
                              as="button"
                              type="button"
                              onClick={() => {
                                setDiscountType("BOGO");
                                setBuyQuantity("1");
                                setGetQuantity("1");
                              }}
                              padding="400"
                              borderRadius="200"
                              width="100%"
                              background={discountType === "BOGO" ? "bg-surface-selected" : "bg-surface"}
                              borderColor={discountType === "BOGO" ? "border-interactive" : "border"}
                              borderWidth="025"
                              shadow="100"
                            >
                              <BlockStack gap="200" inlineAlign="start">
                                <Text as="p" variant="headingMd">Buy One Get One (BOGO)</Text>
                                <Text as="p" tone="subdued">Classic BOGO offer. Buy 1 item and get 1 item free.</Text>
                              </BlockStack>
                            </Box>
                          </div>
                          <div style={{ flex: 1 }}>
                            <Box
                              as="button"
                              type="button"
                              onClick={() => setDiscountType("BXGY")}
                              padding="400"
                              borderRadius="200"
                              width="100%"
                              background={discountType === "BXGY" ? "bg-surface-selected" : "bg-surface"}
                              borderColor={discountType === "BXGY" ? "border-interactive" : "border"}
                              borderWidth="025"
                              shadow="100"
                            >
                              <BlockStack gap="200" inlineAlign="start">
                                <Text as="p" variant="headingMd">Buy X Get Y (BXGY)</Text>
                                <Text as="p" tone="subdued">Flexible quantity offer. Buy X items, get Y items free.</Text>
                              </BlockStack>
                            </Box>
                          </div>
                        </InlineStack>

                        {discountType === "BXGY" && (
                          <Card background="bg-surface-secondary">
                            <BlockStack gap="300" padding="400">
                              <Text as="p" variant="headingMd">Quantity Configuration</Text>
                              <Text as="p" tone="subdued">
                                Example: Buy 3 Get 1 means customers get 1 free item for every 3 they purchase.
                              </Text>
                              <InlineStack gap="300" blockAlign="end">
                                <TextField
                                  label="Buy quantity"
                                  type="number"
                                  min="1"
                                  max="99"
                                  value={buyQuantity}
                                  onChange={setBuyQuantity}
                                  autoComplete="off"
                                  helpText="Minimum items customer must buy"
                                />
                                <TextField
                                  label="Get quantity"
                                  type="number"
                                  min="1"
                                  max="99"
                                  value={getQuantity}
                                  onChange={setGetQuantity}
                                  autoComplete="off"
                                  helpText="Free items customer receives"
                                />
                                <Box paddingBlockEnd="200">
                                  <Text as="p" tone="subdued">item(s) free</Text>
                                </Box>
                              </InlineStack>
                            </BlockStack>
                          </Card>
                        )}
                      </BlockStack>

                      <Divider />

                      {/* Product Application */}
                      <BlockStack gap="400">
                        <ChoiceList
                          title="Applies to"
                          choices={[
                            {
                              label: "All products",
                              value: "all",
                              helpText: "Discount applies to your entire product catalog.",
                            },
                            {
                              label: `Specific collection (up to ${productLimitText} products)`,
                              value: "collection",
                              helpText: "Select a collection to apply the discount to.",
                            },
                            {
                              label: `Specific product(s) (up to ${productLimitText} products)`,
                              value: "products",
                              helpText: "Hand-pick individual products for the discount.",
                            },
                          ]}
                          selected={[appliesTo]}
                          onChange={(selected) => setAppliesTo(selected[0])}
                        />

                        {appliesTo === "collection" && (
                          <Select
                            label="Customer gets item(s) from"
                            options={[{ label: "Choose a collection", value: "" }, ...collectionOptions]}
                            value={collectionId}
                            onChange={setCollectionId}
                          />
                        )}

                        {appliesTo === "products" && (
                          <BlockStack gap="400">
                            <ProductSelector
                              selectedProducts={selectedProducts}
                              onSelect={() => handleProductSelection("get")}
                              onRemove={(id) => removeProduct(id, "get")}
                              label="Customer gets item(s) from"
                              helpText="Customers will receive free items from this selection."
                              isLoading={isLoading}
                            />
                            {discountType === "BXGY" && (
                              <Card background="bg-surface-secondary">
                                <BlockStack gap="400" padding="400">
                                  <Text as="p" variant="headingMd">"Buy" requirement (optional)</Text>
                                  <Text as="p" tone="subdued">
                                    Specify different products customers must purchase to qualify for the discount.
                                    Leave empty to use the same products for both buying and getting.
                                  </Text>
                                  <ProductSelector
                                    selectedProducts={selectedBuyProducts}
                                    onSelect={() => handleProductSelection("buy")}
                                    onRemove={(id) => removeProduct(id, "buy")}
                                    label="Customer must buy item(s) from"
                                    isLoading={isLoading}
                                  />
                                </BlockStack>
                              </Card>
                            )}
                          </BlockStack>
                        )}
                      </BlockStack>
                    </BlockStack>
                  ) : (
                    <BlockStack gap="500" padding="400">
                      {/* Usage Limits */}
                      {data.type === "DiscountCodeApp" && (
                        <Card>
                          <BlockStack gap="400" padding="400">
                            <Text as="h3" variant="headingMd">Maximum discount uses</Text>

                            <ChoiceList
                              title=""
                              allowMultiple={false}
                              choices={[
                                {
                                  label: "Unlimited",
                                  value: "unlimited",
                                  helpText: "Discount can be used unlimited times",
                                },
                                {
                                  label: "Limit number of times this discount can be used in total",
                                  value: "limited",
                                },
                                {
                                  label: "Limit to one use per customer",
                                  value: "once_per_customer",
                                  helpText: "Each customer can only use this discount once",
                                },
                              ]}
                              selected={[usageLimitType]}
                              onChange={(selected) => {
                                setUsageLimitType(selected[0]);
                                if (selected[0] !== "limited") {
                                  setUsageLimit("");
                                }
                              }}
                            />

                            {usageLimitType === "limited" && (
                              <Box paddingInlineStart="600">
                                <TextField
                                  label="Usage limit"
                                  type="number"
                                  min="1"
                                  value={usageLimit}
                                  onChange={setUsageLimit}
                                  helpText="Total number of times this discount can be used across all customers"
                                  autoComplete="off"
                                />
                              </Box>
                            )}
                          </BlockStack>
                        </Card>
                      )}

                      {/* Active Dates */}
                      <Card>
                        <BlockStack gap="400" padding="400">
                          <Text as="h3" variant="headingMd">Active dates</Text>
                          <InlineStack gap="400">
                            <EditPageDateSection
                              startsAt={startsAt}
                              setStartsAt={setStartsAt}
                              endsAt={endsAt}
                              setEndsAt={setEndsAt}
                            />
                          </InlineStack>
                        </BlockStack>
                      </Card>
                    </BlockStack>
                  )}
                </Tabs>
              </Card>
            </BlockStack>
          </Layout.Section>

          {/* Sidebar */}
          <Layout.Section variant="oneThird">
            <BlockStack gap="500">
              {/* Plan Status */}
              <Card>
                <BlockStack gap="400" padding="400">
                  <InlineStack align="space-between" blockAlign="center" wrap={false}>
                    <InlineStack gap="200" blockAlign="center">
                      <Icon source={StarIcon} tone={data.plan.source !== 'free' ? 'success' : 'subdued'} />
                      <Text as="h3" variant="headingMd">{data.plan.tier} Plan</Text>
                    </InlineStack>
                    {data.plan.source === "free" && (
                      <Button size="slim" onClick={goToPricing}>Upgrade</Button>
                    )}
                  </InlineStack>

                  <BlockStack gap="300">
                    <div>
                      <InlineStack align="space-between">
                        <Text as="p">Active campaigns</Text>
                        <Text as="p" tone="subdued">{data.activeCount} / {campaignLimitText}</Text>
                      </InlineStack>
                    </div>
                    <div>
                      <InlineStack align="space-between">
                        <Text as="p">Products per campaign</Text>
                        <Text as="p" tone="subdued">Up to {productLimitText}</Text>
                      </InlineStack>
                    </div>
                  </BlockStack>
                </BlockStack>
              </Card>

              {/* Summary */}
              <Card>
                <BlockStack gap="200" padding="400">
                  <Text as="h3" variant="headingMd">Summary</Text>
                  <BlockStack gap="100">
                    <Text as="p" variant="bodyMd">{getDiscountSummaryTitle()}</Text>
                    {discountType === "BXGY" && (
                      <Text as="p" tone="subdued">
                        Buy {buyQuantity || "X"} items, get {getQuantity || "Y"} items free
                      </Text>
                    )}
                    <Text as="p" tone="subdued">
                      {appliesTo === "all"
                        ? "Applies to all products"
                        : appliesTo === "collection"
                          ? `Applies to "${data.collections.find(c => c.id === collectionId)?.title || "selected"}" collection`
                          : "Applies to specific products"
                      }
                    </Text>
                  </BlockStack>

                  <BlockStack gap="100">
                    <Text as="h3" variant="bodyMd" fontWeight="semibold">Method</Text>
                    <Text as="p" tone="subdued">
                      {data.type === "DiscountCodeApp"
                        ? `Discount code: ${code || "Not set"}`
                        : "Automatic discount"}
                    </Text>
                  </BlockStack>

                  {data.type === "DiscountCodeApp" && (
                    <BlockStack gap="100">
                      <Text as="h3" variant="bodyMd" fontWeight="semibold">Usage Limits</Text>
                      <Text as="p" tone="subdued">
                        {usageLimitType === "unlimited"
                          ? "Unlimited uses"
                          : usageLimitType === "limited"
                            ? `Limited to ${usageLimit || "X"} total uses`
                            : "One use per customer"
                        }
                      </Text>
                    </BlockStack>
                  )}
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </Page>
    </Frame>
  );
}

export function ErrorBoundary({ error }) {
  console.error('Route error:', error);
  return (
    <Frame>
      <Page title="Error">
        <Banner title="Something went wrong" tone="critical">
          <p>We encountered an error while loading the discount. Please try refreshing the page.</p>
          <p>Error: {error.message}</p>
        </Banner>
      </Page>
    </Frame>
  );
}