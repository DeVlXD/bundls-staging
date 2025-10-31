// planConstants.js - Updated for 2-tier system

// Legacy plan constants (keep for backward compatibility)
export const MONTHLY_PLAN = 'Pro plan';
export const ANNUAL_PLAN = 'Annual subscription';

// New plan constants - REMOVE PREMIUM
export const PRO_MONTHLY_PLAN = 'Pro Monthly';
export const PRO_ANNUAL_PLAN = 'Pro Annual';

// Plan tier mappings - REMOVE PREMIUM
export const PLAN_TIERS = {
  FREE: 'Free',
  PRO: 'Pro'
};

// Updated plan data - Pro gets all Premium features
export const PLAN_DATA = {
  Free: {
    title: "Free",
    description: "Free plan with basic features",
    monthlyPrice: 0,
    annualPrice: 0,
    features: [
      "Free Trial for 28 days with full features",
      "Up to 3 active discount campaigns",
      "After trial ends, Maximum 30 products eligible for discounts",
      "Basic BOGO and volume discount options", 
      "Standard theme integration",
      "Email support"
    ]
  },
  Pro: {
    title: "Pro",
    description: "Everything you need to scale your business",
    monthlyPrice: 19, // Updated to Premium pricing
    annualPrice: 199, // Updated to Premium pricing
    features: [
      "Unlimited discount campaigns",
      "Unlimited products eligible for discounts",
      "Advanced customization options",
      "Premium theme integration",
      "Advanced A/B testing",
      "Custom discount rules engine",
      "Dedicated account manager",
      "White-label customization", 
      "API access for integrations",
      "Advanced analytics dashboard",
      "Priority support with 1-hour response time"
    ]
  }
};