import { json } from "@remix-run/node";
import { useLoaderData, useNavigate, useFetcher } from "@remix-run/react";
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
  ButtonGroup,
  Modal,
  TextContainer,
  Toast,
  Frame,
  Icon,
  InlineStack,
} from "@shopify/polaris";
import { ClockIcon, CalendarIcon } from '@shopify/polaris-icons';
import { useAppBridge } from "@shopify/app-bridge-react";
import { Redirect } from "@shopify/app-bridge/actions";

import { authenticate } from "../shopify.server";
import { getActivePlan } from "../utils/getPlan";
import { PLAN_LIMITS } from "../utils/planLimits";

// Updated loader function - replace your existing one with this:
export async function loader({ request }) {
  const { session } = await authenticate.admin(request);
  const planData = await getActivePlan(request);
  // Remove this line: const plan = planData.name || planData;

  try {
    // Fetch from BOTH namespaces: countdown_timers AND countdown_bars
    const [regularTimersResponse, barTimersResponse] = await Promise.all([
      // Fetch regular timers
      fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_timers&limit=250`, {
        headers: {
          'X-Shopify-Access-Token': session.accessToken,
        },
      }),
      // Fetch bar timers
      fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_bars&limit=250`, {
        headers: {
          'X-Shopify-Access-Token': session.accessToken,
        },
      })
    ]);

    // Handle regular timers
    let regularTimers = [];
    if (regularTimersResponse.ok) {
      const regularData = await regularTimersResponse.json();
      const regularMetafields = regularData.metafields || [];

      regularTimers = regularMetafields.map(metafield => {
        try {
          const config = JSON.parse(metafield.value);

          // Determine status based on timer configuration and current time
          let status = 'draft';
          if (config.timerType === 'countdown' && config.endDate) {
            const endDateTime = new Date(`${config.endDate}T${(config.hour || '12').padStart(2, '0')}:${(config.minute || '00').padStart(2, '0')}:00`);
            if (config.amPm === 'PM' && parseInt(config.hour || '12', 10) !== 12) {
              endDateTime.setHours(endDateTime.getHours() + 12);
            } else if (config.amPm === 'AM' && parseInt(config.hour || '12', 10) === 12) {
              endDateTime.setHours(0);
            }

            const now = new Date();
            if (now < endDateTime) {
              status = 'published';
            } else {
              status = 'expired';
            }
          } else if (config.timerType === 'fixed') {
            status = 'published';
          }

          return {
            id: metafield.key,
            name: config.timerName || 'Unnamed Timer',
            type: config.timerType === 'countdown' ? 'Countdown Timer' :
              config.timerType === 'fixed' ? 'Fixed Timer' :
                config.timerType === 'daily' ? 'Daily Recurring' : 'Timer',
            timerFormat: config.timerType === 'countdown' ? 'Date-based' :
              config.timerType === 'fixed' ? 'Session-based' : 'Recurring',
            createdDate: config.createdAt ? new Date(config.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            createdAt: config.createdAt ? new Date(config.createdAt) : new Date(),
            endDate: config.timerType === 'countdown' ? config.endDate : null,
            status: status,
            config: config,
            metafieldId: metafield.id,
            timerCategory: 'regular',
            displayType: 'Block Timer'
          };
        } catch (error) {
          console.error('Error parsing regular timer config:', error);
          return null;
        }
      }).filter(timer => timer !== null);
    }

    // Handle bar timers
    let barTimers = [];
    if (barTimersResponse.ok) {
      const barData = await barTimersResponse.json();
      const barMetafields = barData.metafields || [];

      barTimers = barMetafields.map(metafield => {
        try {
          const config = JSON.parse(metafield.value);

          // Determine status for bar timers
          let status = 'draft';
          if (config.timerType === 'countdown' && config.endDate) {
            const endDateTime = new Date(`${config.endDate}T${(config.hour || '12').padStart(2, '0')}:${(config.minute || '00').padStart(2, '0')}:00`);
            if (config.amPm === 'PM' && parseInt(config.hour || '12', 10) !== 12) {
              endDateTime.setHours(endDateTime.getHours() + 12);
            } else if (config.amPm === 'AM' && parseInt(config.hour || '12', 10) === 12) {
              endDateTime.setHours(0);
            }

            const now = new Date();
            if (now < endDateTime) {
              status = 'published';
            } else {
              status = 'expired';
            }
          } else if (config.timerType === 'fixed') {
            status = 'published';
          }

          return {
            id: metafield.key,
            name: config.timerName || 'Unnamed Timer Bar',
            type: config.timerType === 'countdown' ? 'Countdown Timer' :
              config.timerType === 'fixed' ? 'Fixed Timer' : 'Timer',
            timerFormat: config.timerType === 'countdown' ? 'Date-based' :
              config.timerType === 'fixed' ? 'Session-based' : 'Recurring',
            createdDate: config.createdAt ? new Date(config.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            createdAt: config.createdAt ? new Date(config.createdAt) : new Date(),
            endDate: config.timerType === 'countdown' ? config.endDate : null,
            status: status,
            config: config,
            metafieldId: metafield.id,
            timerCategory: 'bar',
            displayType: 'Timer Bar'
          };
        } catch (error) {
          console.error('Error parsing bar timer config:', error);
          return null;
        }
      }).filter(timer => timer !== null);
    }

    // Combine both timer types
    const allTimers = [...regularTimers, ...barTimers];

    // Sort all timers by creation timestamp (most recent first) - FIXED SORTING
    allTimers.sort((a, b) => {
      const dateA = a.createdAt.getTime();
      const dateB = b.createdAt.getTime();
      return dateB - dateA; // Most recent first
    });

    // Separate timers by category for limit checking
    const blockTimers = allTimers.filter(timer => timer.timerCategory === 'regular');
    const barTimers_filtered = allTimers.filter(timer => timer.timerCategory === 'bar');

    return json({
      timers: allTimers,
      blockTimerCount: blockTimers.length,
      barTimerCount: barTimers_filtered.length,
      totalTimerCount: allTimers.length,
      isAppActivated: true,
      plan: planData
    });
  } catch (error) {
    console.error('Error fetching timers:', error);
    return json({
      timers: [],
      blockTimerCount: 0,
      barTimerCount: 0,
      totalTimerCount: 0,
      isAppActivated: true,
      plan: planData
    });
  }
}

// Action function for handling timer operations
export async function action({ request }) {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");
  const timerId = formData.get("timerId");
  const metafieldId = formData.get("metafieldId");

  if (intent === "delete" && metafieldId) {
    try {
      // Delete the metafield (works for both namespaces since we have the metafield ID)
      const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields/${metafieldId}.json`, {
        method: 'DELETE',
        headers: {
          'X-Shopify-Access-Token': session.accessToken,
        },
      });

      if (response.ok) {
        return json({ success: true, message: 'Timer deleted successfully' });
      } else {
        return json({ success: false, error: 'Failed to delete timer' });
      }
    } catch (error) {
      console.error('Error deleting timer:', error);
      return json({ success: false, error: error.message });
    }
  }

  if (intent === "duplicate" && timerId) {
    // Handle timer duplication logic here
    return json({ success: true, message: 'Timer duplicated successfully' });
  }

  return json({ success: false });
}

export default function CountdownTimersPage() {
  const {
    timers,
    blockTimerCount,
    barTimerCount,
    totalTimerCount,
    isAppActivated,
    plan
  } = useLoaderData();

  const navigate = useNavigate();
  const fetcher = useFetcher();
  const app = useAppBridge();

  const [showBanner, setShowBanner] = useState(!isAppActivated);
  const [deleteModalActive, setDeleteModalActive] = useState(false);
  const [timerToDelete, setTimerToDelete] = useState(null);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [limitModalMessage, setLimitModalMessage] = useState("");

  // Toast state for copy feedback
  const [toastActive, setToastActive] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Get plan limits
  const limits = PLAN_LIMITS[plan.tier] || PLAN_LIMITS["Free"];
  const maxBlockTimers = limits.maxBlockTimers;
  const maxBarTimers = limits.maxBarTimers;

  // Check if user can create more timers
  const canCreateBlockTimer = maxBlockTimers === Infinity || blockTimerCount < maxBlockTimers;
  const canCreateBarTimer = maxBarTimers === Infinity || barTimerCount < maxBarTimers;

  const goToPricing = () => {
    navigate("/app/pricing");
  };

  // Format creation date
  const formatCreationDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  // Format end date for countdown timers
  const formatEndDate = (endDate) => {
    if (!endDate) return '-';
    const date = new Date(endDate);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const getBadgeStatus = (status) => {
    switch (status) {
      case "published":
        return "success";
      case "draft":
        return "attention";
      case "expired":
        return "critical";
      case "not_published":
      default:
        return "info";
    }
  };

  const getBadgeLabel = (status) => {
    switch (status) {
      case "published":
        return "Active";
      case "draft":
        return "Draft";
      case "expired":
        return "Expired";
      case "not_published":
      default:
        return "Not published";
    }
  };

  const handleActivate = () => {
    setShowBanner(false);
  };

  const handleCreateTimer = () => {
    navigate("/app/new-timer");
  };

  const handleCreateBlockTimer = () => {
    if (!canCreateBlockTimer) {
      const isFreePlan = plan.tier === "Free";
      const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
      setLimitModalMessage(`Block timer limit reached: You can only have ${maxBlockTimers} block timers on the ${plan.tier} plan. Upgrade to ${suggestedPlan} for ${isFreePlan ? "more" : "unlimited"} block timers.`);
      setShowLimitModal(true);
      return;
    }
    navigate("/app/new-product-page-timer");
  };

  const handleCreateBarTimer = () => {
    if (!canCreateBarTimer) {
      const isFreePlan = plan.tier === "Free";
      const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";
      setLimitModalMessage(`Bar timer limit reached: You can only have ${maxBarTimers} bar timers on the ${plan.tier} plan. Upgrade to ${suggestedPlan} for ${isFreePlan ? "more" : "unlimited"} bar timers.`);
      setShowLimitModal(true);
      return;
    }
    navigate("/app/new-countdown-bar-timer");
  };

  // Updated handleTimerClick to navigate to correct timer type
  const handleTimerClick = (timer) => {
    const isBarTimer = timer.timerCategory === 'bar' || timer.id.startsWith('bar_');

    if (isBarTimer) {
      navigate(`/app/new-countdown-bar-timer?edit=${timer.id}`);
    } else {
      navigate(`/app/new-product-page-timer?edit=${timer.id}`);
    }
  };

  // Copy Timer ID functionality
  const handleCopyTimerId = async (timerId, event) => {
    event.stopPropagation();

    try {
      await navigator.clipboard.writeText(timerId);
      setToastMessage(`Timer ID copied successfully!`);
      setToastActive(true);
    } catch (error) {
      console.error('Failed to copy timer ID:', error);
      setToastMessage('Failed to copy Timer ID');
      setToastActive(true);
    }
  };

  // Updated handleDuplicateTimer with limit checking
  const handleDuplicateTimer = (timer, event) => {
    event.stopPropagation();

    // Check limits before allowing duplication
    const isBarTimer = timer.timerCategory === 'bar';
    const canDuplicate = isBarTimer ? canCreateBarTimer : canCreateBlockTimer;

    if (!canDuplicate) {
      const timerType = isBarTimer ? "bar" : "block";
      const maxLimit = isBarTimer ? maxBarTimers : maxBlockTimers;
      const isFreePlan = plan.tier === "Free";
      const suggestedPlan = isFreePlan ? "Pro plan" : "Premium";

      setLimitModalMessage(`Cannot duplicate timer: You can only have ${maxLimit} ${timerType} timers on the ${plan.tier} plan. Upgrade to ${suggestedPlan} for ${isFreePlan ? "more" : "unlimited"} ${timerType} timers.`);
      setShowLimitModal(true);
      return;
    }

    // Create a new timer with modified name and current timestamp
    const duplicatedConfig = {
      ...timer.config,
      timerName: `${timer.config.timerName} (Copy)`,
      createdAt: new Date().toISOString(),
    };

    // Navigate to correct timer page based on timer category
    if (timer.timerCategory === 'bar') {
      navigate("/app/new-countdown-bar-timer", {
        state: { duplicateConfig: duplicatedConfig }
      });
    } else {
      navigate("/app/new-product-page-timer", {
        state: { duplicateConfig: duplicatedConfig }
      });
    }
  };

  const handleDeleteTimer = (timer, event) => {
    event.stopPropagation();
    setTimerToDelete(timer);
    setDeleteModalActive(true);
  };

  const confirmDelete = () => {
    if (timerToDelete) {
      fetcher.submit(
        {
          intent: "delete",
          timerId: timerToDelete.id,
          metafieldId: timerToDelete.metafieldId
        },
        { method: "post" }
      );
    }
    setDeleteModalActive(false);
    setTimerToDelete(null);
  };

  const renderTimerItem = (timer) => {
    const { id, name, type, timerFormat, displayType, createdDate, endDate, status } = timer;

    return (
      <ResourceItem
        id={id}
        onClick={() => handleTimerClick(timer)}
        accessibilityLabel={`Edit timer: ${name}`}
      >
        <div style={{
          display: "grid",
          gridTemplateColumns: "2.5fr 1fr 1fr 1fr 1fr auto auto",
          gap: "1rem",
          alignItems: "center",
          width: "100%"
        }}>
          {/* Timer Name & ID */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <Icon source={timer.timerCategory === 'bar' ? CalendarIcon : ClockIcon} tone="subdued" />
              <Text variant="bodyMd" fontWeight="medium" as="h3">
                {name}
              </Text>
              <Badge tone={timer.timerCategory === 'bar' ? 'info' : 'attention'} size="small">
                {displayType}
              </Badge>
            </div>
            <Text variant="bodySm" as="p" tone="subdued">
              ID: {id}
            </Text>
          </div>

          {/* Timer Type & Format */}
          <div>
            <Text variant="bodyMd" as="p" fontWeight="medium">
              {type}
            </Text>
            <Text variant="bodySm" as="p" tone="subdued">
              {timerFormat}
            </Text>
          </div>

          {/* Created Date */}
          <div>
            <Text variant="bodyMd" as="p">
              {formatCreationDate(createdDate)}
            </Text>
          </div>

          {/* End Date */}
          <div>
            <Text variant="bodyMd" as="p" tone={endDate ? "base" : "subdued"}>
              {formatEndDate(endDate)}
            </Text>
          </div>

          {/* Status */}
          <div>
            <Badge
              tone={getBadgeStatus(status)}
              size="small"
            >
              {getBadgeLabel(status)}
            </Badge>
          </div>

          {/* Actions */}
          <div>
            <ButtonGroup>
              <Button
                size="slim"
                onClick={(e) => handleCopyTimerId(id, e)}
                variant="secondary"
                accessibilityLabel={`Copy timer ID: ${id}`}
              >
                Copy ID
              </Button>
              <Button
                size="slim"
                onClick={(e) => handleDuplicateTimer(timer, e)}
                variant="secondary"
              >
                Duplicate
              </Button>
              <Button
                size="slim"
                onClick={(e) => handleDeleteTimer(timer, e)}
                variant="primary"
                tone="critical"
              >
                Delete
              </Button>
            </ButtonGroup>
          </div>
        </div>
      </ResourceItem>
    );
  };

  const toggleToastActive = () => setToastActive(!toastActive);

  const toastMarkup = toastActive ? (
    <Toast content={toastMessage} onDismiss={toggleToastActive} />
  ) : null;

  // Get display text for limits
  const blockTimerLimitText = maxBlockTimers === Infinity ? "Unlimited" : maxBlockTimers;
  const barTimerLimitText = maxBarTimers === Infinity ? "Unlimited" : maxBarTimers;

  return (
    <Frame>
      <Page
        title="All Timers"
        subtitle={`${totalTimerCount} timer${totalTimerCount !== 1 ? 's' : ''} total • Block: ${blockTimerCount}/${blockTimerLimitText} • Bar: ${barTimerCount}/${barTimerLimitText}`}
        primaryAction={{
          content: "Create new timer",
          onAction: handleCreateTimer,
        }}
        secondaryActions={[
          {
            content: "Create Block Timer",
            onAction: handleCreateBlockTimer,
            disabled: !canCreateBlockTimer
          },
          {
            content: "Create Bar Timer",
            onAction: handleCreateBarTimer,
            disabled: !canCreateBarTimer
          }
        ]}
      >
        <Layout>
          <Layout.Section>
            {/* Trial and Plan Usage Banners */}
            {plan?.justStarted && (
              <Banner tone="success" title="Welcome to your 28-day free trial!">
                <Text as="p">
                  All premium features are now unlocked! Create unlimited timers, customize designs,
                  and explore all advanced features. Your trial ends in {plan.daysRemaining || 28} days.
                </Text>
              </Banner>
            )}

            {plan?.source === 'trial' && !plan?.justStarted && plan?.daysRemaining && (
              <Banner tone={plan.daysRemaining <= 7 ? "critical" : "success"}>
                <InlineStack gap="200" align="space-between">
                  <Text as="p">
                    <strong>Free Trial:</strong> {plan.daysRemaining} days remaining •
                    <strong> All features unlocked!</strong> Block Timers: {blockTimerCount} (unlimited) •
                    Bar Timers: {barTimerCount} (unlimited)
                  </Text>
                  <Button onClick={goToPricing} variant="primary" size="slim">
                    Upgrade Now
                  </Button>
                </InlineStack>
              </Banner>
            )}

            {plan?.source === 'subscription' && (
              <Banner tone="info">
                <InlineStack gap="200" align="space-between">
                  <Text as="p">
                    <strong>Current Plan:</strong> {plan.name} •
                    <strong> Block Timers:</strong> {blockTimerCount} / {blockTimerLimitText} •
                    <strong> Bar Timers:</strong> {barTimerCount} / {barTimerLimitText}
                  </Text>
                </InlineStack>
              </Banner>
            )}

            {plan?.source === 'free' && plan?.trialExpired && (
              <Banner tone="critical">
                <InlineStack gap="200" align="space-between">
                  <div>
                    <Text as="p">
                      <strong>Trial Expired:</strong> Your 28-day free trial has ended •
                      <strong> Block Timers:</strong> {blockTimerCount} / {blockTimerLimitText} •
                      <strong> Bar Timers:</strong> {barTimerCount} / {barTimerLimitText}
                    </Text>
                    <Text as="p" tone="subdued" variant="bodySm">
                      Upgrade now to continue using premium features and unlimited timers.
                    </Text>
                  </div>
                  <Button onClick={goToPricing} variant="primary" size="slim">
                    Upgrade Plan
                  </Button>
                </InlineStack>
              </Banner>
            )}

            {plan?.source === 'free' && !plan?.trialExpired && (
              <Banner tone="warning">
                <InlineStack gap="200" align="space-between">
                  <Text as="p">
                    <strong>Free Plan:</strong> Limited features •
                    <strong> Block Timers:</strong> {blockTimerCount} / {blockTimerLimitText} •
                    <strong> Bar Timers:</strong> {barTimerCount} / {barTimerLimitText}
                  </Text>
                </InlineStack>
              </Banner>
            )}

            {/* Limit Warning Banners */}
            {!canCreateBlockTimer && (
              <div style={{ marginTop: "1rem" }}>
                <Banner
                  title="Block Timer limit reached"
                  tone="warning"
                >
                  <p>You've created {blockTimerCount} block timers (maximum {maxBlockTimers} on {plan.tier} plan).</p>
                  <p>Upgrade to get more block timers and premium features.</p>
                  <Button onClick={goToPricing} size="slim">
                    Upgrade Plan
                  </Button>
                </Banner>
              </div>
            )}

            {!canCreateBarTimer && (
              <div style={{ marginTop: "1rem" }}>
                <Banner
                  title="Bar Timer limit reached"
                  tone="warning"
                >
                  <p>You've created {barTimerCount} bar timers (maximum {maxBarTimers} on {plan.tier} plan).</p>
                  <p>Upgrade to get more bar timers and premium features.</p>
                  <Button onClick={goToPricing} size="slim">
                    Upgrade Plan
                  </Button>
                </Banner>
              </div>
            )}

            {/* Warning when approaching limits */}
            {maxBlockTimers !== Infinity && canCreateBlockTimer && blockTimerCount >= maxBlockTimers - 1 && (
              <div style={{ marginTop: "1rem" }}>
                <Banner
                  title="Approaching block timer limit"
                  tone="info"
                >
                  <p>You have {maxBlockTimers - blockTimerCount} block timer{maxBlockTimers - blockTimerCount !== 1 ? 's' : ''} remaining on the {plan.tier} plan.</p>
                  <Button onClick={goToPricing} variant="plain">
                    Upgrade for more timers
                  </Button>
                </Banner>
              </div>
            )}

            {maxBarTimers !== Infinity && canCreateBarTimer && barTimerCount >= maxBarTimers - 1 && (
              <div style={{ marginTop: "1rem" }}>
                <Banner
                  title="Approaching bar timer limit"
                  tone="info"
                >
                  <p>You have {maxBarTimers - barTimerCount} bar timer{maxBarTimers - barTimerCount !== 1 ? 's' : ''} remaining on the {plan.tier} plan.</p>
                  <Button onClick={goToPricing} variant="plain">
                    Upgrade for more timers
                  </Button>
                </Banner>
              </div>
            )}

            {showBanner && (
              <div style={{ marginTop: "1rem" }}>
                <Banner
                  tone="warning"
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

            {/* Help Banner for Timer Setup */}
            <div style={{ marginTop: "1rem" }}>
              <Banner tone="info">
                <Text as="p">
                  💡 <strong>Quick tip:</strong> Click on any timer to edit it, or use "Copy ID" to get the Timer ID for adding to your theme.
                </Text>
              </Banner>
            </div>

            <Card>
              <ResourceList
                resourceName={{ singular: "timer", plural: "timers" }}
                items={timers}
                renderItem={renderTimerItem}
                headerContent={
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "2.5fr 1fr 1fr 1fr 1fr auto auto",
                    gap: "1rem",
                    padding: "0.75rem 1rem",
                    borderBottom: "1px solid var(--p-color-border-subdued)",
                    alignItems: "center"
                  }}>
                    <Text variant="headingSm" as="h4">Timer Details</Text>
                    <Text variant="headingSm" as="h4">Type</Text>
                    <Text variant="headingSm" as="h4">Created</Text>
                    <Text variant="headingSm" as="h4">Ends</Text>
                    <Text variant="headingSm" as="h4">Status</Text>
                    <Text variant="headingSm" as="h4">Actions</Text>
                    <div></div>
                  </div>
                }
                emptyState={
                  <div style={{ padding: "2rem", textAlign: "center" }}>
                    <Text variant="headingMd" as="h3">
                      No timers created yet
                    </Text>
                    <div style={{ marginTop: "1rem" }}>
                      <Text variant="bodyMd" as="p" tone="subdued">
                        Create your first timer to get started with countdown functionality.
                        {maxBlockTimers !== Infinity && ` ${plan.tier} plan includes ${maxBlockTimers} block timers and ${maxBarTimers} bar timers.`}
                      </Text>
                    </div>
                    <div style={{ marginTop: "1.5rem" }}>
                      <Button
                        variant="primary"
                        onClick={handleCreateTimer}
                      >
                        Create your first timer
                      </Button>
                    </div>
                  </div>
                }
              />
            </Card>
          </Layout.Section>
        </Layout>

        {/* Limit Modal */}
        <Modal
          open={showLimitModal}
          onClose={() => setShowLimitModal(false)}
          title="Upgrade Required"
          primaryAction={{
            content: "Upgrade Plan",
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
            <Text as="p">{limitModalMessage}</Text>
          </Modal.Section>
        </Modal>

        {/* Delete Confirmation Modal */}
        <Modal
          open={deleteModalActive}
          onClose={() => setDeleteModalActive(false)}
          title="Delete timer"
          primaryAction={{
            content: 'Delete',
            onAction: confirmDelete,
            destructive: true,
          }}
          secondaryActions={[
            {
              content: 'Cancel',
              onAction: () => setDeleteModalActive(false),
            },
          ]}
        >
          <Modal.Section>
            <TextContainer>
              <p>
                Are you sure you want to delete "<strong>{timerToDelete?.name}</strong>"?
              </p>
              <p>
                This action cannot be undone and will remove the timer from all pages where it's currently displayed.
              </p>
              <div style={{
                background: '#f6f6f7',
                padding: '12px',
                borderRadius: '6px',
                marginTop: '12px',
                border: '1px solid #e1e1e1'
              }}>
                <Text variant="bodySm" as="p" tone="subdued">
                  <strong>Timer ID:</strong> {timerToDelete?.id}<br />
                  <strong>Type:</strong> {timerToDelete?.displayType}
                </Text>
              </div>
            </TextContainer>
          </Modal.Section>
        </Modal>
      </Page>
      {toastMarkup}
    </Frame>
  );
}