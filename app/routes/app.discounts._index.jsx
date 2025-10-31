// app/routes/app.discounts._index.jsx

import { json } from "@remix-run/node";
import { useLoaderData, useNavigation } from "@remix-run/react";
import {
  Page,
  Card,
  DataTable,
  Badge,
  Text,
  InlineStack,
  BlockStack,
  Banner,
  EmptyState
} from "@shopify/polaris";
import {
  ExternalIcon
} from "@shopify/polaris-icons";
import { getAppDiscounts } from "../utils/discount.server";
import shopify from "../shopify.server";

export const loader = async ({ request }) => {
  const { admin, session } = await shopify.authenticate.admin(request);
  
  try {
    const discounts = await getAppDiscounts(admin);
    return json({
      discounts,
      shop: session.shop
    });
  } catch (error) {
    console.error("Error loading discounts:", error);
    return json({
      discounts: [],
      shop: session.shop,
      error: "Failed to load discounts"
    });
  }
};

export default function DiscountsIndex() {
  const { discounts, shop, error } = useLoaderData();
  const navigation = useNavigation();

  const isLoading = navigation.state === "submitting";

  const redirectToAllDiscounts = () => {
    const shopName = shop.split('.')[0];
    const url = `https://admin.shopify.com/store/${shopName}/discounts`;
    window.top.location.href = url;
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      ACTIVE: { status: "success", children: "Active" },
      SCHEDULED: { status: "info", children: "Scheduled" },
      EXPIRED: { status: "critical", children: "Expired" },
      DISABLED: { status: "warning", children: "Disabled" }
    };
    return statusMap[status] || { status: "info", children: status };
  };

  const getDiscountTypeBadge = (type) => {
    const typeMap = {
      volume: { status: "attention", children: "Volume" },
      bogo: { status: "success", children: "BOGO" },
      bxgy: { status: "info", children: "BXGY" },
      unknown: { status: "subdued", children: "App Discount" }
    };
    return typeMap[type] || typeMap.unknown;
  };

  const formatDate = (dateString) => {
    if (!dateString) return "—";
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const rows = discounts.map((discount) => [
    // Title and Type
    <BlockStack gap="100" key={`title-${discount.id}`}>
      <Text variant="bodyMd" fontWeight="semibold">
        {discount.title}
      </Text>
      <InlineStack gap="200">
        <Badge {...getDiscountTypeBadge(discount.discountType)} />
        {!discount.isAutomatic && (
          <Text variant="bodySm" tone="subdued">
            Code: {discount.code}
          </Text>
        )}
        {discount.isAutomatic && (
          <Text variant="bodySm" tone="subdued">
            Automatic
          </Text>
        )}
      </InlineStack>
    </BlockStack>,

    // Status
    <Badge {...getStatusBadge(discount.status)} key={`status-${discount.id}`} />,

    // Usage
    <BlockStack gap="100" key={`usage-${discount.id}`}>
      <Text variant="bodyMd">
        {discount.usageCount || 0} uses
      </Text>
      {discount.usageLimit && (
        <Text variant="bodySm" tone="subdued">
          Limit: {discount.usageLimit}
        </Text>
      )}
    </BlockStack>,

    // Dates
    <BlockStack gap="100" key={`dates-${discount.id}`}>
      <Text variant="bodySm">
        Start: {formatDate(discount.startsAt)}
      </Text>
      {discount.endsAt && (
        <Text variant="bodySm" tone="subdued">
          End: {formatDate(discount.endsAt)}
        </Text>
      )}
    </BlockStack>
  ]);

  if (error) {
    return (
      <Page title="Discounts">
        <Banner tone="critical">
          {error}
        </Banner>
      </Page>
    );
  }

  return (
    <Page
      title="My App Discounts"
      primaryAction={{
        content: "View all discounts",
        icon: ExternalIcon,
        onAction: redirectToAllDiscounts
      }}
    >
      <BlockStack gap="500">
        {discounts.length === 0 ? (
          <Card>
            <EmptyState
              heading="No discounts created yet"
              image="https://cdn.shopify.com/s/files/1/0583/6465/7734/files/emptystate-files.png"
            >
              <Text as="p">
                Create volume discounts and BOGO offers to boost your sales.
              </Text>
            </EmptyState>
          </Card>
        ) : (
          <Card>
            <BlockStack gap="400">
              <InlineStack align="space-between">
                <Text variant="headingMd" as="h2">
                  {discounts.length} discount{discounts.length !== 1 ? 's' : ''}
                </Text>
                <Text variant="bodySm" tone="subdued">
                  Only showing discounts created by this app
                </Text>
              </InlineStack>
              
              <DataTable
                columnContentTypes={['text', 'text', 'text', 'text']}
                headings={['Discount', 'Status', 'Usage', 'Schedule']}
                rows={rows}
                loading={isLoading}
              />
            </BlockStack>
          </Card>
        )}
      </BlockStack>
    </Page>
  );
}