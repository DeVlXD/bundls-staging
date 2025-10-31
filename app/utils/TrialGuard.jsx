// components/TrialGuard.jsx
import { Banner, Button, Box, Text, Modal } from "@shopify/polaris";
import { useState } from "react";
import { useFetcher } from "@remix-run/react";
import { getDaysRemainingInTrial } from "./trialUtils";

export function TrialGuard({ 
  plan, 
  feature, 
  children, 
  fallback,
  showStartTrialOption = true 
}) {
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const fetcher = useFetcher();

  // Allow access for paid plans and active trials
  const hasAccess = plan.tier === "Pro" || 
                   plan.tier === "Premium" || 
                   plan.tier === "Trial";

  const handleStartTrial = () => {
    fetcher.submit({}, { 
      method: "post", 
      action: "/app/start-trial" 
    });
  };

  if (hasAccess) {
    return (
      <>
        {/* Trial warning for users with < 3 days remaining */}
        {plan.tier === "Trial" && getDaysRemainingInTrial(plan.trialStartDate) <= 3 && (
          <Box paddingBlockEnd="400">
            <Banner tone="critical">
              <Text>
                Trial expires in {getDaysRemainingInTrial(plan.trialStartDate)} days! 
                Upgrade now to avoid losing access to {feature}.
              </Text>
              <Box paddingBlockStart="200">
                <Button 
                  variant="primary" 
                  size="slim"
                  url="/app/pricing"
                >
                  Upgrade Now
                </Button>
              </Box>
            </Banner>
          </Box>
        )}
        {children}
      </>
    );
  }

  // Show fallback or upgrade prompt
  if (fallback) {
    return fallback;
  }

  return (
    <>
      <Banner tone="info">
        <Text>
          {feature} is available with Pro plan features. 
          {plan.tier === "Free" && !plan.hasTrialed && showStartTrialOption
            ? " Start your free trial to test it out!"
            : " Upgrade to unlock this feature."}
        </Text>
        <Box paddingBlockStart="300">
          {plan.tier === "Free" && !plan.hasTrialed && showStartTrialOption ? (
            <Button 
              variant="primary"
              onClick={handleStartTrial}
              loading={fetcher.state === "submitting"}
            >
              Start Free Trial
            </Button>
          ) : (
            <Button variant="primary" url="/app/pricing">
              Upgrade Plan
            </Button>
          )}
        </Box>
      </Banner>
      
      {/* Upgrade Modal */}
      <Modal
        open={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        title="Upgrade Required"
        primaryAction={{
          content: "View Plans",
          url: "/app/pricing"
        }}
      >
        <Modal.Section>
          <Text>This feature requires a Pro or Premium plan. Would you like to view our pricing plans?</Text>
        </Modal.Section>
      </Modal>
    </>
  );
}