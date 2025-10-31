import { authenticate } from "../shopify.server";
import { getTrialData, isTrialActive, getTrialDaysRemaining, startTrial, hasUsedTrial } from "./trialUtils";
import {
  MONTHLY_PLAN, 
  ANNUAL_PLAN,
  PRO_MONTHLY_PLAN,
  PRO_ANNUAL_PLAN,
  PREMIUM_MONTHLY_PLAN,
  PREMIUM_ANNUAL_PLAN 
} from "../planConstants";

export function getPlanTier(planName) {
  if (!planName || planName === "Free") return "Free";
  
  // All paid plans (including Premium) become "Pro"
  if (planName === MONTHLY_PLAN || planName === ANNUAL_PLAN) return "Pro";
  if (planName === PRO_MONTHLY_PLAN || planName === PRO_ANNUAL_PLAN) return "Pro";
  // Map existing Premium users to Pro
  if (planName === PREMIUM_MONTHLY_PLAN || planName === PREMIUM_ANNUAL_PLAN) return "Pro";
  
  return "Free";
}

export function getBillingInterval(planName) {
  if (planName?.includes("Annual")) return "Annual";
  if (planName?.includes("Monthly") || planName === MONTHLY_PLAN) return "Monthly";
  return null;
}

export async function getActivePlan(request) {
  const { billing, session } = await authenticate.admin(request);
  
  const allPlans = [
    MONTHLY_PLAN, 
    ANNUAL_PLAN,
    PRO_MONTHLY_PLAN,
    PRO_ANNUAL_PLAN,
    PREMIUM_MONTHLY_PLAN,
    PREMIUM_ANNUAL_PLAN
  ];

  try {
    // First check for paid subscription
    const billingCheck = await billing.require({
      plans: allPlans,
      isTest: true,
      onFailure: () => {
        throw new Error("No active plan");
      },
    });

    const activePlan = billingCheck.appSubscriptions?.[0];
    
    if (activePlan) {
      return {
        name: activePlan.name,
        tier: getPlanTier(activePlan.name),
        interval: getBillingInterval(activePlan.name),
        id: activePlan.id,
        source: 'subscription'
      };
    }
  } catch (error) {
    // No paid plan found, check trial status
  }

  // Check for existing trial
  const trialData = await getTrialData(session);
  
  if (trialData) {
    // Trial data exists - check if it's still active
    if (isTrialActive(trialData.trialStartDate, trialData.trialEndDate)) {
      // Active trial
      const daysRemaining = getTrialDaysRemaining(trialData.trialEndDate);
      
      return {
        name: "Free Trial",
        tier: "Trial",
        interval: null,
        id: null,
        source: 'trial',
        daysRemaining,
        trialEndDate: trialData.trialEndDate,
        trialStartDate: trialData.trialStartDate
      };
    } else {
      // Trial has expired - they've used their one trial
      return { 
        name: "Free", 
        tier: "Free", 
        interval: null, 
        id: null,
        source: 'free',
        trialExpired: true,
        trialUsed: true
      };
    }
  } else {
    // No trial data exists - check if this is truly a new store
    // For extra security, you could check install date vs current date
    
    // Attempt to start trial for first-time users
    try {
      const newTrial = await startTrial(session);
      
      if (newTrial.success) {
        const daysRemaining = getTrialDaysRemaining(newTrial.trialData.trialEndDate);
        
        return {
          name: "Free Trial",
          tier: "Trial",
          interval: null,
          id: null,
          source: 'trial',
          daysRemaining,
          trialEndDate: newTrial.trialData.trialEndDate,
          trialStartDate: newTrial.trialData.trialStartDate,
          justStarted: true
        };
      } else if (newTrial.reason === 'trial_already_used') {
        // This shouldn't happen if our logic is correct, but just in case
        return { 
          name: "Free", 
          tier: "Free", 
          interval: null, 
          id: null,
          source: 'free',
          trialUsed: true
        };
      }
    } catch (error) {
      console.error('Failed to start trial:', error);
    }
  }
  
  // Fallback to free plan
  return { 
    name: "Free", 
    tier: "Free", 
    interval: null, 
    id: null,
    source: 'free'
  };
}