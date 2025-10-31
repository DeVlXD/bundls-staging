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
  ButtonGroup,
  Modal,
  TextContainer,
  Toast,
  Frame,
  Icon,
  InlineStack,
  BlockStack,
  Box,
  Divider,
  EmptyState,
} from "@shopify/polaris";
import { ClockIcon, CalendarIcon, PlusIcon } from '@shopify/polaris-icons';
import { authenticate } from "../shopify.server";
import { getActivePlan } from "../utils/getPlan";
import { PLAN_LIMITS } from "../utils/planLimits";

// Enhanced Timer Preview Components with better styling
const ProductTimerPreview = ({ config }) => {
  let backgroundStyle = {};

  if (config.cardType === 'gradient') {
    backgroundStyle.background = `linear-gradient(${config.gradientAngle || 45}deg, #${config.firstGradientColor || '667eea'}, #${config.secondGradientColor || '764ba2'})`;
  } else {
    backgroundStyle.backgroundColor = `#${config.backgroundColor || 'f8f9fa'}`;
  }

  const titleColor = config.titleColor || '202223';
  const timerColor = config.timerColor || '202223';

  return (
    <div style={{
      ...backgroundStyle,
      borderRadius: '12px',
      padding: '16px',
      textAlign: 'center',
      minHeight: '100px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      maxWidth: '240px',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
      border: '1px solid rgba(0, 0, 0, 0.08)'
    }}>
      <div style={{
        fontSize: '15px',
        fontWeight: '600',
        color: `#${titleColor}`,
        marginBottom: '8px',
        lineHeight: '1.3'
      }}>
        {config.title || 'Hurry up!'}
      </div>
      <div style={{
        fontSize: '13px',
        color: `#${titleColor}`,
        opacity: '0.8',
        marginBottom: '12px'
      }}>
        {config.subheading || 'Sale ends in:'}
      </div>
      <div style={{
        fontSize: '18px',
        fontWeight: '700',
        color: `#${timerColor}`,
        fontFamily: 'SF Mono, Monaco, Inconsolata, "Roboto Mono", Consolas, "Droid Sans Mono", monospace',
        letterSpacing: '0.5px',
        background: 'rgba(255, 255, 255, 0.15)',
        padding: '6px 12px',
        borderRadius: '6px',
        display: 'inline-block'
      }}>
        02:14:35:22
      </div>
    </div>
  );
};

const BarTimerPreview = ({ config }) => {
  let backgroundStyle = {};

  if (config.backgroundType === 'gradient') {
    backgroundStyle.background = `linear-gradient(${config.gradientAngle || 90}deg, #${config.firstGradientColor || 'dc2626'}, #${config.secondGradientColor || 'ef4444'})`;
  } else {
    backgroundStyle.backgroundColor = `#${config.backgroundColor || '1f2937'}`;
  }

  const textColor = config.textColor || 'ffffff';
  const timerColor = config.timerColor || 'fbbf24';

  return (
    <div style={{
      ...backgroundStyle,
      borderRadius: '8px',
      padding: '12px 16px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      maxWidth: '320px',
      minHeight: '48px',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.12)',
      border: '1px solid rgba(255, 255, 255, 0.1)'
    }}>
      <span style={{
        fontSize: '14px',
        fontWeight: '600',
        color: `#${textColor}`,
        letterSpacing: '0.025em'
      }}>
        {config.message || 'Limited Time Offer!'}
      </span>
      <span style={{
        fontSize: '13px',
        fontWeight: '700',
        color: `#${timerColor}`,
        fontFamily: 'SF Mono, Monaco, Inconsolata, "Roboto Mono", Consolas, "Droid Sans Mono", monospace',
        background: 'rgba(255,255,255,0.15)',
        padding: '4px 8px',
        borderRadius: '4px',
        letterSpacing: '0.5px'
      }}>
        23:14:35
      </span>
    </div>
  );
};

// [Your existing loader and action functions remain exactly the same]
export async function loader({ request }) {
  const { session } = await authenticate.admin(request);
  const planData = await getActivePlan(request);

  try {
    const [regularTimersResponse, barTimersResponse] = await Promise.all([
      fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_timers&limit=250`, {
        headers: {
          'X-Shopify-Access-Token': session.accessToken,
        },
      }),
      fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_bars&limit=250`, {
        headers: {
          'X-Shopify-Access-Token': session.accessToken,
        },
      })
    ]);

    let regularTimers = [];
    if (regularTimersResponse.ok) {
      const regularData = await regularTimersResponse.json();
      const regularMetafields = regularData.metafields || [];

      regularTimers = regularMetafields.map(metafield => {
        try {
          const config = JSON.parse(metafield.value);

          // Check if timer has explicit status from save
          let status = config.status || 'draft'; // ← ADD THIS: Default to saved status

          // Only auto-determine status if not explicitly set as draft
          if (status !== 'draft') {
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

    let barTimers = [];
    if (barTimersResponse.ok) {
      const barData = await barTimersResponse.json();
      const barMetafields = barData.metafields || [];

      barTimers = barMetafields.map(metafield => {
        try {
          const config = JSON.parse(metafield.value);

          // Check if timer has explicit status from save
          let status = config.status || 'draft'; // ← ADD THIS: Default to saved status

          // Only auto-determine status if not explicitly set as draft
          if (status !== 'draft') {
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

    const allTimers = [...regularTimers, ...barTimers];
    allTimers.sort((a, b) => {
      const dateA = a.createdAt.getTime();
      const dateB = b.createdAt.getTime();
      return dateB - dateA;
    });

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

export async function action({ request }) {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");
  const timerId = formData.get("timerId");
  const metafieldId = formData.get("metafieldId");

  if (intent === "delete" && metafieldId) {
    try {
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

  const [showBanner, setShowBanner] = useState(!isAppActivated);
  const [deleteModalActive, setDeleteModalActive] = useState(false);
  const [timerToDelete, setTimerToDelete] = useState(null);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [limitModalMessage, setLimitModalMessage] = useState("");
  const [toastActive, setToastActive] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const limits = PLAN_LIMITS[plan.tier] || PLAN_LIMITS["Free"];
  const maxBlockTimers = limits.maxBlockTimers;
  const maxBarTimers = limits.maxBarTimers;

  const canCreateBlockTimer = maxBlockTimers === Infinity || blockTimerCount < maxBlockTimers;
  const canCreateBarTimer = maxBarTimers === Infinity || barTimerCount < maxBarTimers;

  const goToPricing = () => {
    navigate("/app/pricing");
  };

  const formatCreationDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatEndDate = (endDate) => {
    if (!endDate) return '-';
    const date = new Date(endDate);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleActivate = () => {
    setShowBanner(false);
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

  const handleTimerClick = (timer) => {
    const isBarTimer = timer.timerCategory === 'bar' || timer.id.startsWith('bar_');

    if (isBarTimer) {
      navigate(`/app/new-countdown-bar-timer?edit=${timer.id}`);
    } else {
      navigate(`/app/new-product-page-timer?edit=${timer.id}`);
    }
  };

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

  const handleDuplicateTimer = (timer, event) => {
    event.stopPropagation();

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

    const duplicatedConfig = {
      ...timer.config,
      timerName: `${timer.config.timerName} (Copy)`,
      createdAt: new Date().toISOString(),
    };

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

  // Modern Enhanced Timer Card Component
  const renderTimerItem = (timer) => {
    const { id, name, type, timerFormat, displayType, createdDate, endDate, status, config } = timer;

    return (
      <Card key={id}>
        <div
          style={{
            padding: '24px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            position: 'relative'
          }}
          onClick={() => handleTimerClick(timer)}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-1px)';
            e.currentTarget.style.boxShadow = '0 8px 25px rgba(0, 0, 0, 0.1)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          {/* Header Section */}
          <div style={{ marginBottom: '20px' }}>
            <InlineStack gap="300" align="space-between" blockAlign="start">
              <InlineStack gap="200" align="start" blockAlign="center">
                <div style={{
                  padding: '8px',
                  borderRadius: '8px',
                  backgroundColor: timer.timerCategory === 'bar' ? '#f0f9ff' : '#fef3c7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Icon
                    source={timer.timerCategory === 'bar' ? CalendarIcon : ClockIcon}
                    tone={timer.timerCategory === 'bar' ? 'info' : 'warning'}
                  />
                </div>
                <BlockStack gap="100">
                  <InlineStack gap="200" align="start" blockAlign="center">
                    <Text variant="headingMd" as="h3" fontWeight="semibold">
                      {name}
                    </Text>
                    <Badge
                      tone={timer.timerCategory === 'bar' ? 'info' : 'warning'}
                      size="small"
                    >
                      {displayType}
                    </Badge>
                    <Badge tone={getBadgeStatus(status)} size="small">
                      {getBadgeLabel(status)}
                    </Badge>
                  </InlineStack>
                  <Text variant="bodySm" as="p" tone="subdued">
                    ID: {id}
                  </Text>
                </BlockStack>
              </InlineStack>

              {/* Action Buttons */}
              <div onClick={(e) => e.stopPropagation()}>
                <ButtonGroup variant="segmented">
                  <Button
                    size="slim"
                    onClick={(e) => handleCopyTimerId(id, e)}
                    variant="secondary"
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
                    // variant="tertiary"
                    tone="critical"
                  >
                    Delete
                  </Button>
                </ButtonGroup>
              </div>
            </InlineStack>
          </div>

          <Divider />

          {/* Content Section */}
          <div style={{
            marginTop: '20px',
            display: 'grid',
            gridTemplateColumns: '280px 1fr',
            gap: '24px',
            alignItems: 'start'
          }}>
            {/* Preview Section */}
            <Box>
              <div style={{ marginBottom: '12px' }}>
                <Text variant="bodyMd" as="p" fontWeight="medium" tone="subdued">
                  Live Preview
                </Text>
              </div>
              <div style={{
                padding: '16px',
                backgroundColor: '#f8f9fa',
                borderRadius: '12px',
                border: '1px solid #e3e5e7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {timer.timerCategory === 'bar' ? (
                  <BarTimerPreview config={config} />
                ) : (
                  <ProductTimerPreview config={config} />
                )}
              </div>
            </Box>

            {/* Timer Details */}
            <BlockStack gap="300">
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: '20px'
              }}>
                <Box>
                  <Text variant="bodySm" tone="subdued" as="p" fontWeight="medium">
                    Timer Type
                  </Text>
                  <Text variant="bodyMd" as="p" fontWeight="semibold">
                    {type}
                  </Text>
                  <Text variant="bodySm" tone="subdued" as="p">
                    {timerFormat}
                  </Text>
                </Box>

                <Box>
                  <Text variant="bodySm" tone="subdued" as="p" fontWeight="medium">
                    Created Date
                  </Text>
                  <Text variant="bodyMd" as="p" fontWeight="semibold">
                    {formatCreationDate(createdDate)}
                  </Text>
                </Box>

                <Box>
                  <Text variant="bodySm" tone="subdued" as="p" fontWeight="medium">
                    End Date
                  </Text>
                  <Text
                    variant="bodyMd"
                    as="p"
                    fontWeight="semibold"
                    tone={endDate ? "base" : "subdued"}
                  >
                    {formatEndDate(endDate)}
                  </Text>
                </Box>
              </div>

              {/* Additional Timer Info */}
              {config.timerType === 'countdown' && config.endDate && (
                <div style={{
                  padding: '12px',
                  backgroundColor: '#f0f9ff',
                  borderRadius: '8px',
                  border: '1px solid #bfdbfe'
                }}>
                  <Text variant="bodySm" as="p" tone="subdued">
                    This countdown timer will {status === 'expired' ? 'expired on' : 'expire on'} {formatEndDate(endDate)}
                  </Text>
                </div>
              )}
            </BlockStack>
          </div>
        </div>
      </Card>
    );
  };

  const toggleToastActive = () => setToastActive(!toastActive);

  const toastMarkup = toastActive ? (
    <Toast content={toastMessage} onDismiss={toggleToastActive} />
  ) : null;

  const blockTimerLimitText = maxBlockTimers === Infinity ? "Unlimited" : maxBlockTimers;
  const barTimerLimitText = maxBarTimers === Infinity ? "Unlimited" : maxBarTimers;

  // Enhanced Empty State
  const EmptyTimersState = () => (
    <div style={{
      textAlign: 'center',
      padding: '60px 20px',
      backgroundColor: '#fafbfb',
      borderRadius: '16px',
      border: '1px dashed #d2d5d8'
    }}>
      <div style={{
        width: '80px',
        height: '80px',
        borderRadius: '50%',
        backgroundColor: '#f0f9ff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        margin: '0 auto 24px'
      }}>
        <Icon source={ClockIcon} tone="info" />
      </div>

      <Text variant="headingLg" as="h3" alignment="center">
        No timers created yet
      </Text>

      <div style={{ marginTop: '12px', marginBottom: '32px' }}>
        <Text variant="bodyMd" as="p" tone="subdued" alignment="center">
          Create your first timer to add countdown functionality to your store.
          {maxBlockTimers !== Infinity && ` Your ${plan.tier} plan includes ${maxBlockTimers} block timers and ${maxBarTimers} bar timers.`}
        </Text>
      </div>

      <InlineStack gap="200" align="center">
        <Button
          variant="primary"
          size="large"
          onClick={handleCreateBlockTimer}
          disabled={!canCreateBlockTimer}
          icon={PlusIcon}
        >
          Create Block Timer
        </Button>
        <Button
          variant="secondary"
          size="large"
          onClick={handleCreateBarTimer}
          disabled={!canCreateBarTimer}
          icon={PlusIcon}
        >
          Create Bar Timer
        </Button>
      </InlineStack>
    </div>
  );

  return (
    <Frame>
      <Page
        title="Timer Management"
        subtitle={`${totalTimerCount} timer${totalTimerCount !== 1 ? 's' : ''} • Block: ${blockTimerCount}/${blockTimerLimitText} • Bar: ${barTimerCount}/${barTimerLimitText}`}
        primaryAction={{
          content: "Create Timer",
          onAction: handleCreateTimer,
          icon: PlusIcon
        }}
      >
        <Layout>
          <Layout.Section>
            {/* Enhanced Plan Status Banners */}
            {plan?.justStarted && (
              <Banner tone="success" title="🎉 Welcome to your 28-day free trial!">
                <Text as="p">
                  All premium features are unlocked! Create unlimited timers, customize designs,
                  and explore advanced features. Your trial ends in {plan.daysRemaining || 28} days.
                </Text>
              </Banner>
            )}

            {plan?.source === 'trial' && !plan?.justStarted && plan?.daysRemaining && (
              <Banner tone={plan.daysRemaining <= 7 ? "critical" : "success"}>
                <InlineStack gap="200" align="space-between">
                  <BlockStack gap="100">
                    <Text as="p" fontWeight="semibold">
                      Free Trial: {plan.daysRemaining} days remaining
                    </Text>
                    <Text as="p" variant="bodySm" tone="subdued">
                      All features unlocked • Block Timers: {blockTimerCount} (unlimited) • Bar Timers: {barTimerCount} (unlimited)
                    </Text>
                  </BlockStack>
                  <Button onClick={goToPricing} variant="primary" size="slim">
                    Upgrade Now
                  </Button>
                </InlineStack>
              </Banner>
            )}

            {plan?.source === 'subscription' && (
              <Banner tone="info">
                <InlineStack gap="200" align="space-between">
                  <BlockStack gap="100">
                    <Text as="p" fontWeight="semibold">
                      Current Plan: {plan.name}
                    </Text>
                    <Text as="p" variant="bodySm" tone="subdued">
                      Block Timers: {blockTimerCount} / {blockTimerLimitText} • Bar Timers: {barTimerCount} / {barTimerLimitText}
                    </Text>
                  </BlockStack>
                </InlineStack>
              </Banner>
            )}

            {plan?.source === 'free' && plan?.trialExpired && (
              <Banner tone="critical">
                <InlineStack gap="200" align="space-between">
                  <BlockStack gap="100">
                    <Text as="p" fontWeight="semibold">
                      Trial Expired
                    </Text>
                    <Text as="p" variant="bodySm" tone="subdued">
                      Your 28-day trial has ended • Block Timers: {blockTimerCount} / {blockTimerLimitText} • Bar Timers: {barTimerCount} / {barTimerLimitText}
                    </Text>
                    <Text as="p" variant="bodySm" tone="subdued">
                      Upgrade to continue using premium features and unlimited timers.
                    </Text>
                  </BlockStack>
                  <Button onClick={goToPricing} variant="primary" size="slim">
                    Upgrade Plan
                  </Button>
                </InlineStack>
              </Banner>
            )}

            {plan?.source === 'free' && !plan?.trialExpired && (
              <Banner tone="warning">
                <InlineStack gap="200" align="space-between">
                  <BlockStack gap="100">
                    <Text as="p" fontWeight="semibold">
                      Free Plan: Limited Features
                    </Text>
                    <Text as="p" variant="bodySm" tone="subdued">
                      Block Timers: {blockTimerCount} / {blockTimerLimitText} • Bar Timers: {barTimerCount} / {barTimerLimitText}
                    </Text>
                  </BlockStack>
                  <Button onClick={goToPricing} variant="secondary" size="slim">
                    Upgrade
                  </Button>
                </InlineStack>
              </Banner>
            )}

            {/* Enhanced Limit Warning Banners */}
            {!canCreateBlockTimer && (
              <div style={{ marginTop: "16px" }}>
                <Banner title="Block Timer Limit Reached" tone="warning">
                  <BlockStack gap="200">
                    <Text as="p">
                      You've reached your limit of {maxBlockTimers} block timers on the {plan.tier} plan.
                    </Text>
                    <InlineStack gap="200">
                      <Button onClick={goToPricing} size="slim" variant="primary">
                        Upgrade Plan
                      </Button>
                      <Text as="p" variant="bodySm" tone="subdued">
                        Get more timers and premium features
                      </Text>
                    </InlineStack>
                  </BlockStack>
                </Banner>
              </div>
            )}

            {!canCreateBarTimer && (
              <div style={{ marginTop: "16px" }}>
                <Banner title="Bar Timer Limit Reached" tone="warning">
                  <BlockStack gap="200">
                    <Text as="p">
                      You've reached your limit of {maxBarTimers} bar timers on the {plan.tier} plan.
                    </Text>
                    <InlineStack gap="200">
                      <Button onClick={goToPricing} size="slim" variant="primary">
                        Upgrade Plan
                      </Button>
                      <Text as="p" variant="bodySm" tone="subdued">
                        Get more timers and premium features
                      </Text>
                    </InlineStack>
                  </BlockStack>
                </Banner>
              </div>
            )}

            {/* Approaching Limits Info Banners */}
            {maxBlockTimers !== Infinity && canCreateBlockTimer && blockTimerCount >= maxBlockTimers - 1 && (
              <div style={{ marginTop: "16px" }}>
                <Banner title="Approaching Block Timer Limit" tone="info">
                  <InlineStack gap="200" align="space-between">
                    <Text as="p">
                      You have {maxBlockTimers - blockTimerCount} block timer{maxBlockTimers - blockTimerCount !== 1 ? 's' : ''} remaining on the {plan.tier} plan.
                    </Text>
                    <Button onClick={goToPricing} variant="plain" size="slim">
                      Upgrade for more
                    </Button>
                  </InlineStack>
                </Banner>
              </div>
            )}

            {maxBarTimers !== Infinity && canCreateBarTimer && barTimerCount >= maxBarTimers - 1 && (
              <div style={{ marginTop: "16px" }}>
                <Banner title="Approaching Bar Timer Limit" tone="info">
                  <InlineStack gap="200" align="space-between">
                    <Text as="p">
                      You have {maxBarTimers - barTimerCount} bar timer{maxBarTimers - barTimerCount !== 1 ? 's' : ''} remaining on the {plan.tier} plan.
                    </Text>
                    <Button onClick={goToPricing} variant="plain" size="slim">
                      Upgrade for more
                    </Button>
                  </InlineStack>
                </Banner>
              </div>
            )}

            {showBanner && (
              <div style={{ marginTop: "16px" }}>
                <Banner tone="warning" onDismiss={() => setShowBanner(false)}>
                  <InlineStack gap="200" align="space-between">
                    <Text as="p">
                      Please activate the app by clicking 'Activate' and then 'Save' on the following page.
                    </Text>
                    <Button onClick={handleActivate} size="slim" variant="primary">
                      Activate App
                    </Button>
                  </InlineStack>
                </Banner>
              </div>
            )}

            {/* Enhanced Help Banner */}
            <div style={{ marginTop: "16px" }}>
              <Banner tone="info">
                <InlineStack gap="200" align="space-between">
                  <Text as="p">
                    💡 <strong>Quick tip:</strong> Click any timer card to edit, or use "Copy ID" to get the Timer ID for your theme.
                  </Text>
                </InlineStack>
              </Banner>
            </div>

            {/* Enhanced Timer List */}
            <div style={{ marginTop: "24px" }}>
              {timers.length === 0 ? (
                <EmptyTimersState />
              ) : (
                <BlockStack gap="400">
                  {timers.map((timer) => renderTimerItem(timer))}
                </BlockStack>
              )}
            </div>
          </Layout.Section>
        </Layout>

        {/* Enhanced Limit Modal */}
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
            <BlockStack gap="300">
              <Text as="p">{limitModalMessage}</Text>
              <div style={{
                padding: '16px',
                backgroundColor: '#f8f9fa',
                borderRadius: '8px',
                border: '1px solid #e3e5e7'
              }}>
                <Text variant="bodySm" as="p" tone="subdued">
                  💡 Upgrading will unlock more timers, advanced customization options, and priority support.
                </Text>
              </div>
            </BlockStack>
          </Modal.Section>
        </Modal>

        {/* Enhanced Delete Confirmation Modal */}
        <Modal
          open={deleteModalActive}
          onClose={() => setDeleteModalActive(false)}
          title="Delete Timer"
          primaryAction={{
            content: 'Delete Timer',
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
            <BlockStack gap="300">
              <Text as="p">
                Are you sure you want to delete "<strong>{timerToDelete?.name}</strong>"?
              </Text>
              <Text as="p" tone="subdued">
                This action cannot be undone and will remove the timer from all pages where it's currently displayed.
              </Text>
              <div style={{
                background: '#fef3c7',
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #fcd34d'
              }}>
                <BlockStack gap="100">
                  <Text variant="bodySm" as="p" fontWeight="semibold">
                    Timer Details:
                  </Text>
                  <Text variant="bodySm" as="p" tone="subdued">
                    <strong>ID:</strong> {timerToDelete?.id}
                  </Text>
                  <Text variant="bodySm" as="p" tone="subdued">
                    <strong>Type:</strong> {timerToDelete?.displayType}
                  </Text>
                  <Text variant="bodySm" as="p" tone="subdued">
                    <strong>Status:</strong> {getBadgeLabel(timerToDelete?.status)}
                  </Text>
                </BlockStack>
              </div>
            </BlockStack>
          </Modal.Section>
        </Modal>
      </Page>
      {toastMarkup}
    </Frame>
  );
}