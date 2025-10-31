// app/routes/app.discounts._index.jsx

import { useState, useCallback } from "react";
import { json } from "@remix-run/node";
import { useLoaderData, useSubmit, useNavigation, useNavigate } from "@remix-run/react";
import {
  Page,
  Card,
  DataTable,
  Button,
  Badge,
  Text,
  InlineStack,
  BlockStack,
  Box,
  Modal,
  Banner,
  EmptyState,
  Tooltip,
  Icon,
  ButtonGroup
} from "@shopify/polaris";
import {
  PlusIcon,
  DeleteIcon,
  ViewIcon,
  ExternalIcon
} from "@shopify/polaris-icons";
import { getAppDiscounts, deleteDiscount } from "../utils/discount.server";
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

export const action = async ({ request }) => {
  const { admin } = await shopify.authenticate.admin(request);
  const formData = await request.formData();
  const action = formData.get("action");
  const discountId = formData.get("discountId");

  if (action === "delete" && discountId) {
    try {
      const result = await deleteDiscount(admin, discountId);
      if (result.data?.discountDelete?.userErrors?.length > 0) {
        return json({
          error: result.data.discountDelete.userErrors[0].message
        }, { status: 400 });
      }
      return json({ success: true });
    } catch (error) {
      return json({
        error: "Failed to delete discount"
      }, { status: 500 });
    }
  }

  return json({ error: "Invalid action" }, { status: 400 });
};

export default function DiscountsIndex() {
  const { discounts, shop, error } = useLoaderData();
  const submit = useSubmit();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const [deleteModal, setDeleteModal] = useState({ open: false, discount: null });

  const isLoading = navigation.state === "submitting";

  const handleDelete = useCallback((discount) => {
    setDeleteModal({ open: true, discount });
  }, []);

  const confirmDelete = useCallback(() => {
    if (deleteModal.discount) {
      const formData = new FormData();
      formData.append("action", "delete");
      formData.append("discountId", deleteModal.discount.id);
      submit(formData, { method: "post" });
      setDeleteModal({ open: false, discount: null });
    }
  }, [deleteModal.discount, submit]);

  const navigateToCreateDiscount = () => {
    navigate("/app");
  };

  const navigateToDetails = (discountId) => {
    console.log('Navigating to details for discount ID:', discountId);
    // Extract numeric ID from GraphQL global ID if needed
    const numericId = discountId.includes('gid://') 
      ? discountId.split('/').pop() 
      : discountId;
    console.log('Using numeric ID:', numericId);
    navigate(`/app/discounts/${numericId}`);
  };

  const handleViewDetails = (discount) => {
    console.log('Viewing details for discount:', discount);
    
    // Extract numeric ID from GraphQL global ID if needed
    const numericId = discount.id.includes('gid://') 
      ? discount.id.split('/').pop() 
      : discount.discountId;
      
    console.log('Navigating to:', `/app/discounts/${numericId}`);
    navigate(`/app/discounts/${numericId}`);
  };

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
    </BlockStack>,

    // Actions
    <ButtonGroup key={`actions-${discount.id}`}>
      <Tooltip content="View details">
        <Button
          onClick={() => handleViewDetails(discount)}
          variant="plain"
          icon={ViewIcon}
          size="slim"
        />
      </Tooltip>
      <Tooltip content="Delete discount">
        <Button
          onClick={() => handleDelete(discount)}
          variant="plain"
          icon={DeleteIcon}
          tone="critical"
          size="slim"
          disabled={isLoading}
        />
      </Tooltip>
    </ButtonGroup>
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
        content: "Create discount",
        icon: PlusIcon,
        onAction: navigateToCreateDiscount
      }}
      secondaryActions={[
        {
          content: "View all discounts",
          icon: ExternalIcon,
          onAction: redirectToAllDiscounts
        }
      ]}
    >
      <BlockStack gap="500">
        {discounts.length === 0 ? (
          <Card>
            <EmptyState
              heading="No discounts created yet"
              action={{
                content: "Create your first discount",
                onAction: navigateToCreateDiscount
              }}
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
                columnContentTypes={['text', 'text', 'text', 'text', 'text']}
                headings={['Discount', 'Status', 'Usage', 'Schedule', 'Actions']}
                rows={rows}
                loading={isLoading}
              />
            </BlockStack>
          </Card>
        )}

        <Modal
          open={deleteModal.open}
          onClose={() => setDeleteModal({ open: false, discount: null })}
          title="Delete discount"
          primaryAction={{
            content: "Delete",
            onAction: confirmDelete,
            destructive: true,
            loading: isLoading
          }}
          secondaryActions={[
            {
              content: "Cancel",
              onAction: () => setDeleteModal({ open: false, discount: null })
            }
          ]}
        >
          <Modal.Section>
            <Text as="p">
              Are you sure you want to delete "{deleteModal.discount?.title}"? 
              This action cannot be undone.
            </Text>
          </Modal.Section>
        </Modal>
      </BlockStack>
    </Page>
  );
}