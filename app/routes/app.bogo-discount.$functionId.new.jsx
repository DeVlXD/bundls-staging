import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { json } from "@remix-run/node";
import { useForm, useField } from "@shopify/react-form";
import { CurrencyCode } from "@shopify/react-i18n";
import { getActivePlan } from "../utils/getPlan";
import { PLAN_LIMITS } from "../utils/planLimits";
import { getActiveAppDiscountCount } from "../utils/getActiveDiscountCount";
import {
  Form,
  useActionData,
  useNavigation,
  useSubmit,
  useLoaderData,
  useNavigate,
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
  Select,
  BlockStack,
  Box,
  ChoiceList,
  Frame,
  Toast,
  Modal,
  InlineStack,
  Badge,
  TextField,
  Divider,
  Button,
  Icon,
  ProgressBar,
  CalloutCard,
  EmptyState,
  Tabs,
  Checkbox,
} from "@shopify/polaris";
import {
  ProductIcon,
  XIcon,
  InfoIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  StarIcon,
  RewardIcon,
  CartIcon,
  ClockIcon,
  ArrowRightIcon,
} from "@shopify/polaris-icons";
import { useAppBridge } from "@shopify/app-bridge-react";
import { Redirect } from "@shopify/app-bridge/actions";
import { NewPageDateSection } from './components/SimpleDateTimeInput';

import shopify from "../shopify.server";

// 👉 LOADER AND ACTION (UPDATED TO INCLUDE SHOP INFO)
export const loader = async ({ request }) => {
  const { admin, session } = await shopify.authenticate.admin(request);

  const collectionsResponse = await admin.graphql(`
    {
      collections(first: 50) {
        nodes {
          id
          title
        }
      }
    }
  `);

  const collectionsRes = await collectionsResponse.json();
  const collections = collectionsRes.data.collections.nodes || [];

  const planData = await getActivePlan(request);
  const activeCount = await getActiveAppDiscountCount(admin);

  return json({
    collections,
    plan: planData,
    activeCount,
    shop: session.shop, // Add shop domain to the loader data
  });
};

export const action = async ({ params, request }) => {
  const { functionId } = params;
  const { admin } = await shopify.authenticate.admin(request);
  const formData = await request.formData();

  const planData = await getActivePlan(request);
  const planTier = planData.tier;
  const activeCount = await getActiveAppDiscountCount(admin);

  const limits = PLAN_LIMITS[planTier] || PLAN_LIMITS["Free"];
  const maxCampaigns = limits.maxActiveCampaigns;
  const maxProducts = limits.maxProducts;

  if (maxCampaigns !== Infinity && activeCount >= maxCampaigns) {
    const isFreePlan = planTier === "Free";
    const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
    const upgradeMessage = isFreePlan
      ? "Start your free trial or upgrade to Pro plan to unlock more campaigns and advanced features."
      : "Upgrade to Premium plan for unlimited campaigns and enterprise features.";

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

  console.log("=== SERVER-SIDE: Received discount data ===");
  console.log("Configuration received:", JSON.stringify(configuration, null, 2));
  console.log("Discount Type:", configuration.discountType);
  console.log("Buy Quantity:", configuration.buyQuantity, "Type:", typeof configuration.buyQuantity);
  console.log("Get Quantity:", configuration.getQuantity, "Type:", typeof configuration.getQuantity);

  const baseDiscount = {
    functionId,
    title,
    combinesWith,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: endsAt ? new Date(endsAt).toISOString() : null,
  };

  const metafields = [
    {
      namespace: "$app:bogo-discount",
      key: "function-configuration",
      type: "json",
      value: JSON.stringify({
        discountType: configuration.discountType,
        buyQuantity: configuration.buyQuantity,
        getQuantity: configuration.getQuantity,
        appliesTo: configuration.appliesTo,
        collectionId: configuration.collectionId,
        productIds: configuration.productIds ?? [],
        variantIds: configuration.variantIds ?? [],
        getBuyCollectionId: configuration.getBuyCollectionId,
        getBuyProductIds: configuration.getBuyProductIds ?? [],
        getBuyVariantIds: configuration.getBuyVariantIds ?? [],
      }),
    },
  ];

  // Handle collection-based discounts
  if (configuration.appliesTo === "collection") {
    const query = await admin.graphql(
      `
        query getVariants($id: ID!) {
          collection(id: $id) {
            products(first: 250) {
              nodes {
                id
                variants(first: 50) {
                  nodes {
                    id
                  }
                }
              }
            }
          }
        }
      `,
      {
        variables: { id: configuration.collectionId },
      }
    );

    const res = await query.json();
    const products = res?.data?.collection?.products?.nodes || [];

    if (maxProducts !== Infinity && products.length > maxProducts) {
      const isFreePlan = planTier === "Free";
      const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
      const upgradeMessage = isFreePlan
        ? "Upgrade to Pro plan to unlock more products and advanced features."
        : "Upgrade to Premium plan for unlimited products and enterprise features.";

      return json({
        errors: [
          {
            message: `Product limit exceeded: This collection has ${products.length} products, but you can only apply discounts to up to ${maxProducts} products on the ${planTier} plan. ${upgradeMessage}`,
            field: ["discount"],
            upgradeRequired: true,
            suggestedPlan,
          },
        ],
      }, { status: 403 });
    }

    const variantIds = products.flatMap((p) => p.variants.nodes.map((v) => v.id));
    const productIds = products.map((p) => p.id);

    configuration.variantIds = variantIds;
    configuration.productIds = productIds;

    metafields[0].value = JSON.stringify({
      discountType: configuration.discountType,
      buyQuantity: configuration.buyQuantity,
      getQuantity: configuration.getQuantity,
      appliesTo: configuration.appliesTo,
      collectionId: configuration.collectionId,
      productIds: configuration.productIds,
      variantIds: configuration.variantIds,
      getBuyCollectionId: configuration.getBuyCollectionId,
      getBuyProductIds: configuration.getBuyProductIds ?? [],
      getBuyVariantIds: configuration.getBuyVariantIds ?? [],
    });

  }

  // Handle individual product selection
  if (configuration.appliesTo === "products") {
    if (maxProducts !== Infinity && configuration.productIds.length > maxProducts) {
      const isFreePlan = planTier === "Free";
      const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
      const upgradeMessage = isFreePlan
        ? "Upgrade to Pro plan to unlock more products and advanced features."
        : "Upgrade to Premium plan for unlimited products and enterprise features.";

      return json({
        errors: [
          {
            message: `Product limit exceeded: You selected ${configuration.productIds.length} products, but you can only apply discounts to up to ${maxProducts} products on the ${planTier} plan. ${upgradeMessage}`,
            field: ["discount"],
            upgradeRequired: true,
            suggestedPlan,
          },
        ],
      }, { status: 403 });
    }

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
      {
        variables: { ids: configuration.productIds },
      }
    );

    const res = await query.json();
    const products = res?.data?.nodes || [];
    const variantIds = products.flatMap((p) => p.variants?.nodes?.map((v) => v.id) || []);

    configuration.variantIds = variantIds;

    metafields[0].value = JSON.stringify({
      discountType: configuration.discountType,
      buyQuantity: configuration.buyQuantity,
      getQuantity: configuration.getQuantity,
      appliesTo: configuration.appliesTo,
      productIds: configuration.productIds,
      variantIds: configuration.variantIds,
      getBuyProductIds: configuration.getBuyProductIds ?? [],
      getBuyVariantIds: configuration.getBuyVariantIds ?? [],
    });

  }

  // Handle BXGY buy requirements for individual products
  if (configuration.discountType === "BXGY" && configuration.appliesTo === "products" && configuration.getBuyProductIds?.length > 0) {
    const buyProductQuery = await admin.graphql(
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
      {
        variables: { ids: configuration.getBuyProductIds },
      }
    );

    const buyProductRes = await buyProductQuery.json();
    const buyProducts = buyProductRes?.data?.nodes || [];
    const getBuyVariantIds = buyProducts.flatMap((p) => p.variants?.nodes?.map((v) => v.id) || []);

    configuration.getBuyVariantIds = getBuyVariantIds;

    // Update metafields to include buy variant IDs
    metafields[0].value = JSON.stringify({
      discountType: configuration.discountType,
      buyQuantity: configuration.buyQuantity,
      getQuantity: configuration.getQuantity,
      appliesTo: configuration.appliesTo,
      productIds: configuration.productIds,
      variantIds: configuration.variantIds,
      getBuyProductIds: configuration.getBuyProductIds,
      getBuyVariantIds: configuration.getBuyVariantIds,
    });
  }

  // Handle BXGY buy requirements for collections
  if (configuration.discountType === "BXGY" && configuration.appliesTo === "collection" && configuration.getBuyCollectionId) {
    const buyCollectionQuery = await admin.graphql(
      `
      query getVariants($id: ID!) {
        collection(id: $id) {
          products(first: 250) {
            nodes {
              id
              variants(first: 50) {
                nodes {
                  id
                }
              }
            }
          }
        }
      }
    `,
      {
        variables: { id: configuration.getBuyCollectionId },
      }
    );

    const buyCollectionRes = await buyCollectionQuery.json();
    const buyProducts = buyCollectionRes?.data?.collection?.products?.nodes || [];
    const getBuyVariantIds = buyProducts.flatMap((p) => p.variants.nodes.map((v) => v.id));
    const getBuyProductIds = buyProducts.map((p) => p.id);

    configuration.getBuyVariantIds = getBuyVariantIds;
    configuration.getBuyProductIds = getBuyProductIds;

    // Update metafields
    metafields[0].value = JSON.stringify({
      discountType: configuration.discountType,
      buyQuantity: configuration.buyQuantity,
      getQuantity: configuration.getQuantity,
      appliesTo: configuration.appliesTo,
      collectionId: configuration.collectionId,
      productIds: configuration.productIds,
      variantIds: configuration.variantIds,
      getBuyCollectionId: configuration.getBuyCollectionId,
      getBuyProductIds: configuration.getBuyProductIds,
      getBuyVariantIds: configuration.getBuyVariantIds,
    });
  }

  console.log("=== FINAL METAFIELD VALUE BEING SAVED ===");
  console.log(metafields[0].value);
  console.log("Parsed:", JSON.parse(metafields[0].value));

  if (method === DiscountMethod.Code) {
    const response = await admin.graphql(
      `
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
      `,
      {
        variables: {
          discount: {
            ...baseDiscount,
            title: code,
            code,
            usageLimit,
            appliesOncePerCustomer,
            metafields,
          },
        },
      }
    );

    const jsonRes = await response.json();
    const errors = jsonRes.data.discountCreate?.userErrors || [];
    const discount = jsonRes.data.discountCreate?.codeAppDiscount;

    return json({
      errors,
      discount: { ...discount, functionId },
      success: errors.length === 0 && !!discount?.discountId
    });

  } else {
    const response = await admin.graphql(
      `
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
        }
      `,
      {
        variables: {
          discount: {
            ...baseDiscount,
            metafields,
          },
        },
      }
    );

    const jsonRes = await response.json();
    const errors = jsonRes.data.discountCreate?.userErrors || [];
    const discount = jsonRes.data.discountCreate?.automaticAppDiscount;

    return json({
      errors,
      discount: { ...discount, functionId },
      success: errors.length === 0 && !!discount?.discountId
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
// Timer Option Card Component with HTML previews instead of images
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

// 👉 COMPONENT START (UPDATED WITH DYNAMIC STORE REDIRECT)
export default function BogoNew() {
  const { collections, plan, activeCount, shop } = useLoaderData();
  const submitForm = useSubmit();
  const actionData = useActionData();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const todaysDate = useMemo(() => new Date(), []);
  const isLoading = navigation.state === "submitting";
  const currencyCode = CurrencyCode.Cad; // Or your store's currency
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [modalMessage, setModalMessage] = useState("");
  const [suggestedPlan, setSuggestedPlan] = useState("");
  const [activeTab, setActiveTab] = useState(0);

  const [selectedProducts, setSelectedProducts] = useState([]);
  const [selectedBuyProducts, setSelectedBuyProducts] = useState([]);

  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [createdDiscountData, setCreatedDiscountData] = useState(null);

  const app = useAppBridge();
  const redirect = Redirect.create(app);

  // Helper function to get store name from shop domain
  const getStoreName = (shopDomain) => {
    // Extract store name from domain like "revynox.myshopify.com"
    return shopDomain.split('.')[0];
  };

  const returnToDiscounts = () => {
    const storeName = getStoreName(shop);
    const discountsUrl = `https://admin.shopify.com/store/${storeName}/discounts`;
    window.top.location.href = discountsUrl;
  };

  const goToPricing = () => {
    const host = new URLSearchParams(window.location.search).get("host");
    const path = `/app/pricing${host ? `?host=${host}` : ""}`;
    redirect.dispatch(Redirect.Action.APP, path);
  };

  const handleProductSelection = useCallback(
    async (type = "get") => {
      const selected =
        type === "get" ? selectedProducts : selectedBuyProducts;
      const selection = await window.shopify.resourcePicker({
        type: "product",
        multiple: true,
        action: "select",
        selectionIds: selected.map((p) => ({ id: p.id })),
      });

      if (selection) {
        const limits = PLAN_LIMITS[plan.tier] || PLAN_LIMITS["Free"];
        const maxProducts = limits.maxProducts;

        if (maxProducts !== Infinity && selection.length > maxProducts) {
          const isFreePlan = plan.tier === "Free";
          const suggested = isFreePlan ? "Pro plan" : "Premium";
          setModalMessage(
            `You've selected ${selection.length} products, but you can only apply discounts to up to ${maxProducts} products on the ${plan.tier} plan.`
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
    },
    [plan.tier, selectedProducts, selectedBuyProducts]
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

  const [toastActive, setToastActive] = useState(false);



  const limits = PLAN_LIMITS[plan.tier] || PLAN_LIMITS["Free"];
  const maxCampaigns = limits.maxActiveCampaigns;
  const maxProducts = limits.maxProducts;
  const campaignLimitText = maxCampaigns === Infinity ? "Unlimited" : maxCampaigns;
  const productLimitText = maxProducts === Infinity ? "Unlimited" : maxProducts;
  const campaignLimitReached =
    maxCampaigns !== Infinity && activeCount >= maxCampaigns && plan.source !== "trial";

  const {
    fields: {
      discountTitle,
      discountCode,
      discountMethod,
      combinesWith,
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
        productDiscounts: false,
        shippingDiscounts: false,
      }),
      usageLimit: useField(null),
      appliesOncePerCustomer: useField(false),
      usageLimitType: useField("unlimited"),
      startDate: useField(todaysDate),
      endDate: useField(null),
      configuration: {
        discountType: useField("BOGO"),
        buyQuantity: useField("2"),
        getQuantity: useField("1"),
        appliesTo: useField("all"),
        collectionId: useField(""),
        getBuyCollectionId: useField(""),
      },
    },
    onSubmit: async (form) => {

      // Validate BXGY configuration
      const validation = validateBXGYConfiguration();
      if (!validation.valid) {
        // You could show an error banner or toast here
        console.error("Validation error:", validation.error);
        return { status: "error", errors: [{ message: validation.error }] };
      }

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
          discountType: form.configuration.discountType,
          buyQuantity: parseInt(form.configuration.buyQuantity) || 1,
          getQuantity: parseInt(form.configuration.getQuantity) || 1,
          appliesTo: form.configuration.appliesTo,
          collectionId:
            form.configuration.appliesTo === "collection"
              ? form.configuration.collectionId
              : null,
          productIds:
            form.configuration.appliesTo === "products"
              ? selectedProducts.map((p) => p.id)
              : [],
          getBuyCollectionId:
            form.configuration.discountType === "BXGY" &&
              form.configuration.appliesTo === "collection"
              ? form.configuration.getBuyCollectionId
              : null,
          getBuyProductIds:
            form.configuration.discountType === "BXGY" &&
              form.configuration.appliesTo === "products"
              ? selectedBuyProducts.map((p) => p.id)
              : [],
        },
      };

      // ADD THIS LOGGING
      console.log("=== CLIENT-SIDE: Submitting discount ===");
      console.log("Discount Type:", discount.configuration.discountType);
      console.log("Buy Quantity:", discount.configuration.buyQuantity);
      console.log("Get Quantity:", discount.configuration.getQuantity);
      console.log("Applies To:", discount.configuration.appliesTo);
      console.log("Full discount object:", JSON.stringify(discount, null, 2));

      submitForm({ discount: JSON.stringify(discount) }, { method: "post" });
      return { status: "success" };
    },
  });

  useEffect(() => {
    if (actionData?.success) {
      setCreatedDiscountData({
        title: discountTitle.value,
        discountId: actionData.discount.discountId,
        method: discountMethod.value,
        code: discountCode.value,
        discountType: configuration.discountType.value,
        buyQuantity: configuration.buyQuantity.value,
        getQuantity: configuration.getQuantity.value,
      });
      setShowSuccessModal(true);
    }
    if (actionData?.errors?.some((e) => e.upgradeRequired)) {
      const err = actionData.errors.find((e) => e.upgradeRequired);
      setModalMessage(err.message);
      setSuggestedPlan(err.suggestedPlan);
      setShowLimitModal(true);
    }
  }, [actionData, discountTitle.value, discountMethod.value, discountCode.value, configuration.discountType.value, configuration.buyQuantity.value, configuration.getQuantity.value]);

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
    setTimeout(() => returnToDiscounts(), 1500);
  };

  const validateBXGYConfiguration = useCallback(() => {
    if (configuration.discountType.value !== "BXGY") return { valid: true };

    const buyQty = parseInt(configuration.buyQuantity.value) || 0;
    const getQty = parseInt(configuration.getQuantity.value) || 0;

    if (buyQty < 1 || getQty < 1) {
      return {
        valid: false,
        error: "Buy and get quantities must be at least 1"
      };
    }

    if (configuration.appliesTo.value === "products") {
      // Check if we have products selected for "get"
      if (selectedProducts.length === 0) {
        return {
          valid: false,
          error: "Please select products that customers will receive for free"
        };
      }

      // For BXGY with different buy products, check if buy products are selected
      if (selectedBuyProducts.length === 0 && configuration.discountType.value === "BXGY") {
        // This is fine - it means buy and get from same products
      }
    }

    return { valid: true };
  }, [configuration, selectedProducts, selectedBuyProducts]);

  const submitErrors = actionData?.errors || [];
  const errorBanner =
    submitErrors.length > 0 ? (
      <Layout.Section>
        <Banner title="There were errors with your submission" tone="critical">
          <ul>
            {submitErrors.map(({ message }, index) => (
              <li key={index}>{message}</li>
            ))}
          </ul>
        </Banner>
      </Layout.Section>
    ) : null;

  const collectionOptions = collections.map((c) => ({
    label: c.title,
    value: c.id,
  }));

  const tabs = [
    { id: "setup", content: "Discount Setup" },
    { id: "advanced", content: "Advanced Settings" },
  ];

  const getDiscountSummaryTitle = () => {
    if (configuration.discountType.value === "BOGO") {
      return "Buy One Get One";
    }
    return `Buy ${configuration.buyQuantity.value || "X"} Get ${configuration.getQuantity.value || "Y"
      }`;
  };

  return (
    <Frame>
      {toastActive && (
        <Toast content="Discount created" onDismiss={() => setToastActive(false)} />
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
        title={`Create ${getDiscountSummaryTitle()} discount`}
        primaryAction={{
          content: "Save discount",
          onAction: submit,
          loading: isLoading,
          disabled: campaignLimitReached,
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
          {errorBanner}
          <Layout.Section>
            <Form method="post">
              <BlockStack gap="500">
                <MethodCard
                  title={getDiscountSummaryTitle()}
                  discountTitle={discountTitle}
                  discountClass={DiscountClass.Product}
                  discountCode={discountCode}
                  discountMethod={discountMethod}
                />
                <Card>
                  <Tabs tabs={tabs} selected={activeTab} onSelect={setActiveTab} fitted>
                    {activeTab === 0 ? (
                      <BlockStack gap="500" padding="400">
                        <DiscountTypeSelector configuration={configuration} />
                        <Divider />
                        <ProductApplicationSelector
                          configuration={configuration}
                          collectionOptions={collectionOptions}
                          productLimitText={productLimitText}
                          selectedProducts={selectedProducts}
                          selectedBuyProducts={selectedBuyProducts}
                          onSelectProducts={handleProductSelection}
                          onRemoveProduct={removeProduct}
                          isLoading={isLoading}
                        />
                      </BlockStack>
                    ) : (
                      <BlockStack gap="500" padding="400">
                        {discountMethod.value === DiscountMethod.Code && (
                          <CustomUsageLimitsCard
                            usageLimitType={usageLimitType}
                            usageLimit={usageLimit}
                          />
                        )}
                        <CombinationCard
                          combinableDiscountTypes={combinesWith}
                          discountClass={DiscountClass.Product}
                          discountDescriptor="Discount"
                        />
                        <NewPageDateSection
                          startDate={startDate}
                          endDate={endDate}
                          disabled={isLoading}
                        />
                      </BlockStack>
                    )}
                  </Tabs>
                </Card>
              </BlockStack>
            </Form>
          </Layout.Section>

          <Layout.Section variant="oneThird">
            <BlockStack gap="500">
              <PlanStatusCard
                plan={plan}
                activeCount={activeCount}
                maxCampaigns={maxCampaigns}
                campaignLimitText={campaignLimitText}
                productLimitText={productLimitText}
                campaignLimitReached={campaignLimitReached}
                onUpgrade={goToPricing}
              />
              <Card>
                <BlockStack gap="200" padding="400">
                  <Text as="h3" variant="headingMd">
                    Summary
                  </Text>
                  <BlockStack gap="100">
                    <Text as="p" variant="bodyMd">
                      {getDiscountSummaryTitle()}
                    </Text>
                    <Text as="p" tone="subdued">
                      {
                        {
                          all: "Applies to all products",
                          collection: `Applies to the "${collections.find(
                            (c) => c.id === configuration.collectionId.value
                          )?.title || "selected"
                            }" collection`,
                          products: `Applies to ${selectedProducts.length
                            } selected product(s)`,
                        }[configuration.appliesTo.value]
                      }
                    </Text>
                  </BlockStack>
                  <BlockStack gap="100">
                    <Text as="h3" variant="bodyMd" fontWeight="semibold">
                      Method
                    </Text>
                    <Text as="p" tone="subdued">
                      {discountMethod.value === DiscountMethod.Code
                        ? `Discount code: ${discountCode.value || "Not set"}`
                        : "Automatic discount"}
                    </Text>
                  </BlockStack>
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>
          <Layout.Section>
            <Box paddingBlockEnd="400"> {/* Adjust the padding value as needed */}
            </Box>
          </Layout.Section>
        </Layout>
      </Page>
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

// 👉 Sub-components for better organization and readability (UNCHANGED)

function CustomUsageLimitsCard({ usageLimitType, usageLimit }) {
  return (
    <Card>
      <BlockStack gap="400" padding="400">
        <Text as="h3" variant="headingMd">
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
            />
          </Box>
        )}
      </BlockStack>
    </Card>
  );
}

function PlanStatusCard({
  plan,
  activeCount,
  maxCampaigns,
  campaignLimitText,
  productLimitText,
  campaignLimitReached,
  onUpgrade,
}) {
  const usagePercentage = maxCampaigns === Infinity ? 0 : (activeCount / maxCampaigns) * 100;
  const isNearLimit = usagePercentage > 80;

  return (
    <Card>
      <BlockStack gap="400" padding="400">
        <InlineStack align="space-between" blockAlign="center" wrap={false}>
          <InlineStack gap="200" blockAlign="center">
            <Icon source={StarIcon} tone={plan.source !== 'free' ? 'success' : 'subdued'} />
            <Text as="h3" variant="headingMd">
              {plan.tier} Plan
            </Text>
          </InlineStack>
          {plan.source === "free" && (
            <Button size="slim" onClick={onUpgrade}>Upgrade</Button>
          )}
        </InlineStack>

        {plan.source === "trial" && (
          <Text as="p" tone="success">
            {plan.daysRemaining} trial days remaining
          </Text>
        )}

        <BlockStack gap="300">
          <div>
            <InlineStack align="space-between">
              <Text as="p">Active campaigns</Text>
              <Text as="p" tone={campaignLimitReached ? "critical" : "subdued"}>
                {activeCount} / {campaignLimitText}
              </Text>
            </InlineStack>
            {maxCampaigns !== Infinity && (
              <Box paddingBlockStart="100">
                <ProgressBar
                  progress={usagePercentage}
                  tone={
                    campaignLimitReached
                      ? "critical"
                      : isNearLimit
                        ? "warning"
                        : "primary"
                  }
                  size="small"
                />
              </Box>
            )}
          </div>
          <div>
            <InlineStack align="space-between">
              <Text as="p">Products per campaign</Text>
              <Text as="p" tone="subdued">Up to {productLimitText}</Text>
            </InlineStack>
          </div>
        </BlockStack>

        {campaignLimitReached && (
          <CalloutCard
            title="Campaign limit reached"
            illustration="https://cdn.shopify.com/s/files/1/0583/6465/7734/files/tag.png"
            primaryAction={{
              content: `Upgrade to ${plan.tier === "Free" ? "Pro" : "Premium"}`,
              onAction: onUpgrade,
            }}
          >
            <p>Upgrade your plan to create more discount campaigns.</p>
          </CalloutCard>
        )}
      </BlockStack>
    </Card>
  );
}

function DiscountTypeSelector({ configuration }) {
  const { discountType, buyQuantity, getQuantity } = configuration;

  return (
    <BlockStack gap="400">
      <Text as="h3" variant="headingMd">Discount Type</Text>
      <InlineStack gap="400" blockAlign="stretch">
        <div style={{ flex: 1 }}>
          <Box
            as="button"
            type="button"
            onClick={() => {
              discountType.onChange("BOGO");
              // Reset quantities for BOGO
              buyQuantity.onChange("1");
              getQuantity.onChange("1");
            }}
            padding="400"
            borderRadius="200"
            width="100%"
            background={discountType.value === "BOGO" ? "bg-surface-selected" : "bg-surface"}
            borderColor={discountType.value === "BOGO" ? "border-interactive" : "border"}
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
            onClick={() => discountType.onChange("BXGY")}
            padding="400"
            borderRadius="200"
            width="100%"
            background={discountType.value === "BXGY" ? "bg-surface-selected" : "bg-surface"}
            borderColor={discountType.value === "BXGY" ? "border-interactive" : "border"}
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
      {discountType.value === "BXGY" && (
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
                {...buyQuantity}
                autoComplete="off"
                helpText="Minimum items customer must buy"
              />
              <TextField
                label="Get quantity"
                type="number"
                min="1"
                max="99"
                {...getQuantity}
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
  );
}

function ProductApplicationSelector({
  configuration,
  collectionOptions,
  productLimitText,
  selectedProducts,
  selectedBuyProducts,
  onSelectProducts,
  onRemoveProduct,
  isLoading,
}) {
  const { appliesTo, collectionId, discountType, getBuyCollectionId } = configuration;

  return (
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
            label: `Specific collection(s)`,
            value: "collection",
            helpText: `Select a collection (up to ${productLimitText} products).`,
          },
          {
            label: `Specific product(s)`,
            value: "products",
            helpText: `Hand-pick products (up to ${productLimitText} products).`,
          },
        ]}
        selected={[appliesTo.value]}
        onChange={(selected) => appliesTo.onChange(selected[0])}
      />
      {appliesTo.value === "collection" && (
        <BlockStack gap="400">
          <Select
            label='Customer gets item(s) from'
            options={[{ label: "Choose a collection", value: "" }, ...collectionOptions]}
            {...collectionId}
          />
          {discountType.value === "BXGY" && (
            <Card background="bg-surface-secondary">
              <BlockStack gap="200" padding="400">
                <Text as="p" variant="headingMd">"Buy" requirement</Text>
                <Select
                  label='Customer must buy item(s) from (optional)'
                  options={[{ label: "Same collection as above", value: "" }, ...collectionOptions]}
                  {...getBuyCollectionId}
                  helpText="Leave empty to use the same collection for both buying and getting items."
                />
              </BlockStack>
            </Card>
          )}
        </BlockStack>
      )}
      {appliesTo.value === "products" && (
        <BlockStack gap="400">
          <ProductSelector
            selectedProducts={selectedProducts}
            onSelect={() => onSelectProducts("get")}
            onRemove={(id) => onRemoveProduct(id, "get")}
            label="Customer gets item(s) from"
            helpText="Customers will receive free items from this selection."
            isLoading={isLoading}
          />
          {discountType.value === "BXGY" && (
            <Card background="bg-surface-secondary">
              <BlockStack gap="400" padding="400">
                <Text as="p" variant="headingMd">"Buy" requirement (optional)</Text>
                <Text as="p" tone="subdued">Specify different products customers must purchase to qualify for the discount. Leave empty to use the same products for both buying and getting.</Text>
                <ProductSelector
                  selectedProducts={selectedBuyProducts}
                  onSelect={() => onSelectProducts("buy")}
                  onRemove={(id) => onRemoveProduct(id, "buy")}
                  label="Customer must buy item(s) from"
                  isLoading={isLoading}
                />
              </BlockStack>
            </Card>
          )}
        </BlockStack>
      )}
    </BlockStack>
  );
}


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
                          src={product.images[0].originalSrc}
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
          <Box padding="200"> {/* Reduced from "400" to "200" */}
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