// utils/planLimits.js

// Define plan limits - Trial gets unlimited access to everything
export const PLAN_LIMITS = {
  "Free": {
    maxActiveCampaigns: 3,
    maxProducts: 30,
    maxBarTimers: 1,
    maxBlockTimers: 1,
    maxThemes: 2,
    canCustomizeDesign: false,
    canScheduleTimers: false,
  },
  "Trial": { // NEW: Unlimited trial access
    maxActiveCampaigns: Infinity,
    maxProducts: Infinity,
    maxBarTimers: Infinity,
    maxBlockTimers: Infinity,
    maxThemes: Infinity,
    canCustomizeDesign: true,
    canScheduleTimers: true,
  },
  "Pro": {
    maxActiveCampaigns: Infinity,
    maxProducts: Infinity,
    maxBarTimers: Infinity,
    maxBlockTimers: Infinity,
    maxThemes: Infinity,
    canCustomizeDesign: true,
    canScheduleTimers: true,
  },
  "Pro Monthly": {
    maxActiveCampaigns: Infinity,
    maxProducts: Infinity,
    maxBarTimers: Infinity,
    maxBlockTimers: Infinity,
    maxThemes: Infinity,
    canCustomizeDesign: true,
    canScheduleTimers: true,
  },
  "Pro Annual": {
    maxActiveCampaigns: Infinity,
    maxProducts: Infinity,
    maxBarTimers: Infinity,
    maxBlockTimers: Infinity,
    maxThemes: Infinity,
    canCustomizeDesign: true,
    canScheduleTimers: true,
  }
};

// Helper functions to check limits - now using tier instead of plan name
export function getPlanLimits(planTier) {
  return PLAN_LIMITS[planTier] || PLAN_LIMITS["Free"];
}

export function canCreateCampaign(planTier, currentCount) {
  const limits = getPlanLimits(planTier);
  const isUnlimited = limits.maxActiveCampaigns === Infinity;
  
  return {
    allowed: isUnlimited || currentCount < limits.maxActiveCampaigns,
    limit: limits.maxActiveCampaigns,
    current: currentCount,
    remaining: isUnlimited ? Infinity : Math.max(0, limits.maxActiveCampaigns - currentCount),
    isUnlimited
  };
}

export function canAddProducts(planTier, currentCount, additionalCount = 1) {
  const limits = getPlanLimits(planTier);
  const isUnlimited = limits.maxProducts === Infinity;
  const newTotal = currentCount + additionalCount;
  
  return {
    allowed: isUnlimited || newTotal <= limits.maxProducts,
    limit: limits.maxProducts,
    current: currentCount,
    wouldBe: newTotal,
    remaining: isUnlimited ? Infinity : Math.max(0, limits.maxProducts - currentCount),
    isUnlimited
  };
}

export function canCreateTimer(planTier, currentCount) {
  const limits = getPlanLimits(planTier);
  const limit = limits.maxBarTimers;
  const isUnlimited = limit === Infinity;
  
  return {
    allowed: isUnlimited || currentCount < limit,
    limit: limit,
    current: currentCount,
    remaining: isUnlimited ? Infinity : Math.max(0, limit - currentCount),
    isUnlimited
  };
}

export function canUseTheme(planTier, themeIndex) {
  const limits = getPlanLimits(planTier);
  const isUnlimited = limits.maxThemes === Infinity;
  
  if (themeIndex === 0) {
    return {
      allowed: limits.canCustomizeDesign,
      availableThemes: limits.maxThemes,
      isUnlimited,
      reason: limits.canCustomizeDesign ? null : 'Custom colors require Pro plan or trial'
    };
  }
  
  return {
    allowed: isUnlimited || themeIndex < limits.maxThemes,
    availableThemes: limits.maxThemes,
    isUnlimited
  };
}

export function canCustomizeDesign(planTier) {
  const limits = getPlanLimits(planTier);
  
  return {
    allowed: limits.canCustomizeDesign,
    reason: limits.canCustomizeDesign ? null : 'Design customization requires Pro plan or trial'
  };
}

export function canScheduleTimers(planTier) {
  const limits = getPlanLimits(planTier);
  
  return {
    allowed: limits.canScheduleTimers,
    reason: limits.canScheduleTimers ? null : 'Scheduled timers require Pro plan or trial'
  };
}

// Update getUpgradeSuggestion to only suggest Pro
export function getUpgradeSuggestion(planTier, feature) {
  const baseTier = planTier.replace(' Monthly', '').replace(' Annual', '').replace(' plan', '');
  
  if (baseTier === "Free") {
    return {
      suggestedPlan: "Pro",
      message: `Upgrade to Pro plan to unlock unlimited ${feature} and all premium features.`
    };
  }
  
  if (baseTier === "Trial") {
    return {
      suggestedPlan: "Pro", 
      message: `Continue enjoying ${feature} by upgrading to Pro plan when your trial ends.`
    };
  }
  
  // No upgrade needed for Pro users
  return null;
}

// Updated format limit text to handle trial
export function formatLimitText(planTier, feature) {
  const limits = getPlanLimits(planTier);
  
  // Special handling for trial
  if (planTier === "Trial") {
    switch (feature) {
      case 'campaigns':
        return 'Unlimited campaigns (Trial)';
      case 'products':
        return 'Unlimited products (Trial)';
      case 'bar_timers':
        return 'Unlimited bar timers (Trial)';
      case 'block_timers':
        return 'Unlimited block timers (Trial)';
      case 'themes':
        return 'All themes available (Trial)';
      case 'design':
        return 'Full design customization (Trial)';
      case 'scheduling':
        return 'Scheduled timer start times (Trial)';
      default:
        return `Unlimited ${feature} (Trial)`;
    }
  }
  
  switch (feature) {
    case 'campaigns':
      return limits.maxActiveCampaigns === Infinity ? 'Unlimited campaigns' : `Up to ${limits.maxActiveCampaigns} campaigns`;
    
    case 'products':
      return limits.maxProducts === Infinity ? 'Unlimited products' : `Up to ${limits.maxProducts} products`;
    
    case 'bar_timers':
      return limits.maxBarTimers === Infinity ? 'Unlimited bar timers' : `Up to ${limits.maxBarTimers} bar timers`;
    
    case 'block_timers':
      return limits.maxBlockTimers === Infinity ? 'Unlimited block timers' : `Up to ${limits.maxBlockTimers} block timers`;
    
    case 'themes':
      return limits.maxThemes === Infinity ? 'All themes available' : `${limits.maxThemes} professional themes included`;
    
    case 'design':
      return limits.canCustomizeDesign ? 'Full design customization' : 'Professional templates only';
    
    case 'scheduling':
      return limits.canScheduleTimers ? 'Scheduled timer start times' : 'Immediate timer start only';
    
    default:
      return '';
  }
}

export function isFeatureAvailable(planTier, feature, ...args) {
  switch (feature) {
    case 'campaigns':
      return canCreateCampaign(planTier, args[0]);
    
    case 'products':
      return canAddProducts(planTier, args[0], args[1]);
    
    case 'bar_timers':
      return canCreateTimer(planTier, args[0]);
    
    case 'block_timers':
      return canCreateTimer(planTier, args[0]);
    
    case 'themes':
      return canUseTheme(planTier, args[0]);
    
    case 'design_customization':
      return canCustomizeDesign(planTier);
    
    case 'scheduled_timers':
      return canScheduleTimers(planTier);
    
    default:
      return { allowed: false, reason: 'Unknown feature' };
  }
}

export function getPlanRestrictions(planTier) {
  const limits = getPlanLimits(planTier);
  
  return {
    campaigns: formatLimitText(planTier, 'campaigns'),
    products: formatLimitText(planTier, 'products'),
    barTimers: formatLimitText(planTier, 'bar_timers'),
    blockTimers: formatLimitText(planTier, 'block_timers'),
    themes: formatLimitText(planTier, 'themes'),
    designCustomization: formatLimitText(planTier, 'design'),
    scheduledTimers: formatLimitText(planTier, 'scheduling'),
    
    canCustomizeDesign: limits.canCustomizeDesign,
    canScheduleTimers: limits.canScheduleTimers,
    hasUnlimitedTimers: limits.maxBarTimers === Infinity,
    hasAllThemes: limits.maxThemes === Infinity
  };
}