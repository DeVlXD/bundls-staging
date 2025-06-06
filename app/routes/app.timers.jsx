import { json } from "@remix-run/node";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { useState } from "react";
import {
  Page,
  Card,
  ResourceList,
  ResourceItem,
  Badge,
  Banner,
  Text,
  Button,
  Layout,
  LegacyStack,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";

// Loader function for Remix
export async function loader({ request }) {
  const { admin } = await authenticate.admin(request);
  
  // In a real app, you'd fetch from your database
  const timers = [
    {
      id: "1",
      name: "Timer name",
      type: "Product page",
      startDate: "2025-06-03",
      endDate: "2025-06-04",
      status: "not_published",
    },
    {
      id: "2", 
      name: "Timer name",
      type: "Product page",
      startDate: "2025-05-30",
      endDate: "2025-05-31",
      status: "not_published",
    },
  ];

  return json({
    timers,
    isAppActivated: false, // This would come from your app settings
  });
}

// Action function for handling form submissions
export async function action({ request }) {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "activate") {
    // Handle app activation logic
    return json({ success: true });
  }

  return json({ success: false });
}

export default function CountdownTimersPage() {
  const { timers, isAppActivated } = useLoaderData();
  const navigate = useNavigate();
  const [showBanner, setShowBanner] = useState(!isAppActivated);

  const formatDateRange = (startDate, endDate) => {
    const start = new Date(startDate).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const end = new Date(endDate).toLocaleDateString("en-US", {
      month: "short", 
      day: "numeric",
      year: "numeric",
    });
    return `${start} - ${end}`;
  };

  const getBadgeStatus = (status) => {
    switch (status) {
      case "published":
        return "success";
      case "draft":
        return "attention";
      case "not_published":
      default:
        return "info";
    }
  };

  const getBadgeLabel = (status) => {
    switch (status) {
      case "published":
        return "Published";
      case "draft":
        return "Draft";
      case "not_published":
      default:
        return "Not published";
    }
  };

  const handleActivate = () => {
    // In a real app, you'd submit a form or make an API call
    console.log("Activating app...");
    setShowBanner(false);
  };

  // Fixed: Ensure we always navigate to a string, ignore any parameters
  const handleCreateTimer = () => {
    console.log("Redirecting to new timer page...");
    navigate("/app/new-timer");
  };

  const handleTimerClick = (timerId) => {
    navigate(`/app/timers/${timerId}`);
  };

  const renderTimerItem = (timer) => {
    const { id, name, type, startDate, endDate, status } = timer;
    
    return (
      <ResourceItem
        id={id}
        onClick={() => handleTimerClick(id)}
        accessibilityLabel={`View details for ${name}`}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div style={{ flex: "1" }}>
            <Text variant="bodyMd" fontWeight="medium" as="h3">
              {name}
            </Text>
          </div>
          <div style={{ flex: "1" }}>
            <Text variant="bodyMd" as="p" color="subdued">
              {type}
            </Text>
          </div>
          <div style={{ flex: "1" }}>
            <Text variant="bodyMd" as="p" color="subdued">
              {formatDateRange(startDate, endDate)}
            </Text>
          </div>
          <div style={{ flex: "0 0 auto" }}>
            <Badge
              status={getBadgeStatus(status)}
              size="small"
            >
              {getBadgeLabel(status)}
            </Badge>
          </div>
        </div>
      </ResourceItem>
    );
  };

  return (
    <Page
      title="Countdown timers"
      primaryAction={{
        content: "Create a new timer",
        onAction: () => handleCreateTimer(), // Fixed: Wrap in arrow function
      }}
    >
      <Layout>
        <Layout.Section>
          {showBanner && (
            <div style={{ marginBottom: "1rem" }}>
              <Banner
                status="warning"
                onDismiss={() => setShowBanner(false)}
              >
                <LegacyStack alignment="center" distribution="equalSpacing">
                  <Text as="p">
                    Please activate the app by clicking 'Activate' button and then 'Save' in the following page.
                  </Text>
                  <Button onClick={handleActivate} size="slim">
                    Activate
                  </Button>
                </LegacyStack>
              </Banner>
            </div>
          )}

          <Card>
            <ResourceList
              resourceName={{ singular: "timer", plural: "timers" }}
              items={timers}
              renderItem={renderTimerItem}
              headerContent={
                <div style={{ 
                  display: "grid", 
                  gridTemplateColumns: "1fr 1fr 1fr auto",
                  gap: "1rem",
                  padding: "0.75rem 1rem",
                  borderBottom: "1px solid var(--p-color-border-subdued)"
                }}>
                  <Text variant="headingSm" as="h4">Timer name</Text>
                  <Text variant="headingSm" as="h4">Type</Text>
                  <Text variant="headingSm" as="h4">Date Range</Text>
                  <Text variant="headingSm" as="h4">Status</Text>
                </div>
              }
              emptyState={
                <div style={{ padding: "2rem", textAlign: "center" }}>
                  <Text variant="bodyMd" as="p" color="subdued">
                    No countdown timers found. Create your first timer to get started.
                  </Text>
                </div>
              }
            />
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}