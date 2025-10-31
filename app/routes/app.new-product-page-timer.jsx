import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Page,
  Card,
  TextField,
  Button,
  RadioButton,
  Text,
  Box,
  Divider,
  Select,
  BlockStack,
  InlineStack,
  Tabs,
  Banner,
  Toast,
  Frame,
  Checkbox
} from '@shopify/polaris';
import { json } from '@remix-run/node';
import { authenticate } from "../shopify.server";
import { useLoaderData, useLocation, useNavigate } from '@remix-run/react';
import { useFetcher } from '@remix-run/react';
import { getActivePlan } from '../utils/getPlan';
import {
  canCreateTimer,
  canUseTheme,
  getUpgradeSuggestion,
  formatLimitText,
  getPlanLimits
} from '../utils/planLimits';

import { ModernColorPicker } from './components/ModernColorPicker';
import { GradientPresetPicker } from './components/GradientPresetPicker';

// Enhanced loader with edit/duplicate support and plan restrictions
export const loader = async ({ request }) => {
  const planData = await getActivePlan(request);
  console.log("🧠 Plan fetched in loader:", planData);

  const { session } = await authenticate.admin(request);
  const SHOPIFY_PRODUCT_BUNDLING_ID = process.env.SHOPIFY_PRODUCT_BUNDLING_ID;

  const url = new URL(request.url);
  const editTimerId = url.searchParams.get('edit');

  let existingConfig = null;
  let isEditing = false;
  let currentTimerCount = 0;

  const getServerDefaultEndDate = () => {
    const oneWeekFromNow = new Date();
    oneWeekFromNow.setDate(oneWeekFromNow.getDate() + 7);
    return oneWeekFromNow.toISOString().split('T')[0];
  };

  const getServerDefaultScheduledStartDate = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  };

  // Get current timer count for plan limit checks
  try {
    const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_timers&limit=250`, {
      headers: {
        'X-Shopify-Access-Token': session.accessToken,
      },
    });

    if (response.ok) {
      const data = await response.json();
      currentTimerCount = data.metafields ? data.metafields.length : 0;
    }
  } catch (error) {
    console.error('Error fetching timer count:', error);
  }

  // If editing existing timer, fetch its configuration
  if (editTimerId) {
    try {
      const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_timers&key=${editTimerId}`, {
        headers: {
          'X-Shopify-Access-Token': session.accessToken,
        },
      });

      if (response.ok) {
        const data = await response.json();
        if (data.metafields && data.metafields.length > 0) {
          existingConfig = JSON.parse(data.metafields[0].value);
          isEditing = true;
          console.log('Loaded existing timer config:', existingConfig);
        }
      }
    } catch (error) {
      console.error('Error fetching existing timer:', error);
    }
  }

  // Check if user can create new timer (if not editing)
  const timerLimitCheck = !isEditing ? canCreateTimer(planData.tier, currentTimerCount) : { allowed: true };

  return json({
    session,
    SHOPIFY_PRODUCT_BUNDLING_ID,
    planData,
    existingConfig,
    editTimerId,
    isEditing,
    currentTimerCount,
    timerLimitCheck,
    defaultEndDate: getServerDefaultEndDate(),
    defaultScheduledStartDate: getServerDefaultScheduledStartDate()
  });
};

// Updated action with comprehensive plan limit checks
export const action = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const planData = await getActivePlan(request);

  const formData = await request.formData();
  const timerData = formData.get('timerData');
  const timerId = formData.get('timerId');
  const isDraft = formData.get('isDraft') === 'true'; // NEW: Check if saving as draft
  const isEditing = !!timerId;

  const parsedTimerData = JSON.parse(timerData);

  // Verify status matches isDraft (defensive programming)
  if (isDraft && parsedTimerData.status !== 'draft') {
    parsedTimerData.status = 'draft';
  } else if (!isDraft && parsedTimerData.status !== 'published') {
    parsedTimerData.status = 'published';
  }

  // Check timer limit for new timers
  if (!isEditing) {
    // Get current timer count
    const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_timers&limit=250`, {
      headers: {
        'X-Shopify-Access-Token': session.accessToken,
      },
    });

    if (response.ok) {
      const data = await response.json();
      const currentTimerCount = data.metafields ? data.metafields.length : 0;

      // Use the plan limits utility
      const timerCheck = canCreateTimer(planData.tier, currentTimerCount);

      if (!timerCheck.allowed) {
        const suggestion = getUpgradeSuggestion(planData.tier, 'block timers');
        return json({
          success: false,
          error: `Timer limit reached. ${formatLimitText(planData.tier, 'block_timers')}. ${suggestion ? suggestion.message : 'Please upgrade your plan.'}`,
          limitReached: true,
          currentPlan: planData.tier,
          suggestedPlan: suggestion?.suggestedPlan
        }, { status: 403 });
      }
    }
  }

  // Generate unique timer ID
  const currentTimerId = timerId || `timer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  try {
    // Use unique key for each timer in countdown_timers namespace
    const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': session.accessToken,
      },
      body: JSON.stringify({
        metafield: {
          namespace: 'countdown_timers',
          key: currentTimerId,
          value: JSON.stringify(parsedTimerData), // Use updated data with status
          type: 'json'
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('API Error:', errorText);
      return json({ success: false, error: errorText }, { status: response.status });
    }

    const result = await response.json();
    console.log('Timer metafield created successfully:', result);
    return json({
      success: true,
      metafield: result.metafield,
      timerId: currentTimerId,
      isDraft: isDraft // NEW: Return draft status
    });

  } catch (error) {
    console.error('Error creating timer metafield:', error);
    return json({ success: false, error: error.message }, { status: 500 });
  }
};

export default function TimerConfigLayout() {

  const {
    session,
    SHOPIFY_PRODUCT_BUNDLING_ID,
    planData,
    existingConfig,
    editTimerId,
    isEditing,
    currentTimerCount,
    timerLimitCheck,
    defaultEndDate,
    defaultScheduledStartDate
  } = useLoaderData();

  const fetcher = useFetcher();
  const location = useLocation();
  const navigate = useNavigate();

  // Enhanced plan checking
  const isPro = planData.tier === "Pro" || planData.tier === "Trial";
  const isPremium = planData.tier === "Premium" || planData.tier === "Trial";
  const isProOrHigher = isPro || isPremium;
  const planLimits = getPlanLimits(planData.tier);

  // Check for duplicate config from navigation state
  const duplicateConfig = location.state?.duplicateConfig;
  const configToLoad = duplicateConfig || existingConfig;

  console.log("💡 Current plan:", planData);
  console.log("🔒 isPro =", isPro);
  console.log("🔒 isPremium =", isPremium);
  console.log("🔖 isEditing =", isEditing);
  console.log("📋 configToLoad =", configToLoad);
  console.log("🔢 currentTimerCount =", currentTimerCount);
  console.log("⚖️ timerLimitCheck =", timerLimitCheck);

  const [activeTab, setActiveTab] = useState(0);

  // Add timer ID state
  const [timerId, setTimerId] = useState(editTimerId || null);
  const [isNewTimer, setIsNewTimer] = useState(!isEditing);

  // Initialize state with existing config if available
  const [timerName, setTimerName] = useState(configToLoad?.timerName || 'Timer name');
  const [title, setTitle] = useState(configToLoad?.title || 'Hurry up!');
  const [subheading, setSubheading] = useState(configToLoad?.subheading || 'Sale ends in:');
  const [timerType, setTimerType] = useState(configToLoad?.timerType || 'countdown');
  const [timerStarts, setTimerStarts] = useState(configToLoad?.timerStarts || 'now');
  const [endDate, setEndDate] = useState(configToLoad?.endDate || defaultEndDate);
  const [hour, setHour] = useState(configToLoad?.hour || '12');
  const [minute, setMinute] = useState(configToLoad?.minute || '00');
  const [amPm, setAmPm] = useState(configToLoad?.amPm || 'PM');
  const [onceEnds, setOnceEnds] = useState(configToLoad?.onceEnds || 'unpublish');
  const [fixedMinutes, setFixedMinutes] = useState(configToLoad?.fixedMinutes || '30');

const [endDateError, setEndDateError] = useState(false);

  // Design tab state with existing config
  const [template, setTemplate] = useState(configToLoad?.template || 'custom');
  const [cardType, setCardType] = useState(configToLoad?.cardType || 'single-color');
  const [backgroundColor, setBackgroundColor] = useState(configToLoad?.backgroundColor || 'e3e3e3');
  const [gradientAngle, setGradientAngle] = useState(configToLoad?.gradientAngle || '45');
  const [firstGradientColor, setFirstGradientColor] = useState(configToLoad?.firstGradientColor || 'DDDDDD');
  const [secondGradientColor, setSecondGradientColor] = useState(configToLoad?.secondGradientColor || 'FFFFFF');
  const [borderRadius, setBorderRadius] = useState(configToLoad?.borderRadius || '17');
  const [borderSize, setBorderSize] = useState(configToLoad?.borderSize || '0');
  const [borderColor, setBorderColor] = useState(configToLoad?.borderColor || '5c5c5c');
  const [insideTopSpacing, setInsideTopSpacing] = useState(configToLoad?.insideTopSpacing || '30');
  const [insideBottomSpacing, setInsideBottomSpacing] = useState(configToLoad?.insideBottomSpacing || '30');
  const [outsideTopSpacing, setOutsideTopSpacing] = useState(configToLoad?.outsideTopSpacing || '20');
  const [outsideBottomSpacing, setOutsideBottomSpacing] = useState(configToLoad?.outsideBottomSpacing || '20');
  const [fontFamily, setFontFamily] = useState(configToLoad?.fontFamily || 'system-ui');
  const [titleSize, setTitleSize] = useState(configToLoad?.titleSize || '28');
  const [titleColor, setTitleColor] = useState(configToLoad?.titleColor || '202223');
  const [subheadingSize, setSubheadingSize] = useState(configToLoad?.subheadingSize || '16');
  const [subheadingColor, setSubheadingColor] = useState(configToLoad?.subheadingColor || '202223');
  const [timerSize, setTimerSize] = useState(configToLoad?.timerSize || '40');
  const [timerColor, setTimerColor] = useState(configToLoad?.timerColor || '202223');
  const [legendSize, setLegendSize] = useState(configToLoad?.legendSize || '14');
  const [legendColor, setLegendColor] = useState(configToLoad?.legendColor || '6d7175');

  // Element spacing state
  const [headingBottomSpacing, setHeadingBottomSpacing] = useState(configToLoad?.headingBottomSpacing || '12');
  const [subheadingBottomSpacing, setSubheadingBottomSpacing] = useState(configToLoad?.subheadingBottomSpacing || '16');
  const [timerBottomSpacing, setTimerBottomSpacing] = useState(configToLoad?.timerBottomSpacing || '0');
  const [elementGap, setElementGap] = useState(configToLoad?.elementGap || '8');

  // Number box styling state
  const [showNumberBox, setShowNumberBox] = useState(configToLoad?.showNumberBox !== undefined ? configToLoad.showNumberBox : true);
  const [numberBoxColor, setNumberBoxColor] = useState(configToLoad?.numberBoxColor || '000000');
  const [numberBoxOpacity, setNumberBoxOpacity] = useState(configToLoad?.numberBoxOpacity || '15');
  const [numberBoxRadius, setNumberBoxRadius] = useState(configToLoad?.numberBoxRadius || '15');

  const [toastActive, setToastActive] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [scheduledStartDate, setScheduledStartDate] = useState(configToLoad?.scheduledStartDate || defaultScheduledStartDate);
  const [scheduledStartHour, setScheduledStartHour] = useState(configToLoad?.scheduledStartHour || '12');
  const [scheduledStartMinute, setScheduledStartMinute] = useState(configToLoad?.scheduledStartMinute || '00');
  const [scheduledStartAmPm, setScheduledStartAmPm] = useState(configToLoad?.scheduledStartAmPm || 'PM');

  const [expiredMessage, setExpiredMessage] = useState(configToLoad?.expiredMessage || 'This offer has expired');
  const [hasExpired, setHasExpired] = useState(false);

  const [showResetIndicator, setShowResetIndicator] = useState(false);

  // Theme presets with distinct colors for each element
  const themePresets = {
    'modern-gradient': {
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      titleColor: 'ffffff',
      subheadingColor: 'e0e7ff',
      timerColor: 'ffffff',
      legendColor: 'd1d5db'
    },
    'corporate-blue': {
      background: 'linear-gradient(135deg, #1e40af 0%, #3b82f6 100%)',
      titleColor: 'ffffff',
      subheadingColor: 'dbeafe',
      timerColor: 'd6e9ff',
      legendColor: 'e5e7eb'
    },
    'professional-dark': {
      background: 'linear-gradient(135deg, #1f2937 0%, #374151 100%)',
      titleColor: 'f9fafb',
      subheadingColor: 'd1d5db',
      timerColor: '10b981',
      legendColor: '9ca3af'
    },
    'premium-gold': {
      background: 'linear-gradient(135deg, #92400e 0%, #d97706 100%)',
      titleColor: 'fef3c7',
      subheadingColor: 'fed7aa',
      timerColor: 'fbbf24',
      legendColor: 'f3f4f6'
    },
    'tech-mint': {
      background: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)',
      titleColor: 'ecfdf5',
      subheadingColor: 'd1fae5',
      timerColor: '34d399',
      legendColor: 'e5e7eb'
    },
    'elegant-purple': {
      background: 'linear-gradient(135deg, #581c87 0%, #8b5cf6 100%)',
      titleColor: 'f3e8ff',
      subheadingColor: 'e9d5ff',
      timerColor: 'a78bfa',
      legendColor: 'd1d5db'
    },
    'minimal-white': {
      background: '#ffffff',
      titleColor: '1f2937',
      subheadingColor: '6b7280',
      timerColor: '3b82f6',
      legendColor: '9ca3af'
    },
    'sunset-orange': {
      background: 'linear-gradient(135deg, #ea580c 0%, #fb923c 100%)',
      titleColor: 'fff7ed',
      subheadingColor: 'fed7aa',
      timerColor: 'fddf72',
      legendColor: 'f3f4f6'
    },
    'deep-ocean': {
      background: 'linear-gradient(135deg, #0c4a6e 0%, #0369a1 100%)',
      titleColor: 'e0f2fe',
      subheadingColor: 'bae6fd',
      timerColor: '38bdf8',
      legendColor: 'e5e7eb'
    },
    'forest-green': {
      background: 'linear-gradient(135deg, #14532d 0%, #22c55e 100%)',
      titleColor: 'f0fdf4',
      subheadingColor: 'dcfce7',
      timerColor: '4ade80',
      legendColor: 'e5e7eb'
    },
    'rose-elegant': {
      background: 'linear-gradient(135deg, #9f1239 0%, #e11d48 100%)',
      titleColor: 'fff1f2',
      subheadingColor: 'fecaca',
      timerColor: 'fb7185',
      legendColor: 'f3f4f6'
    },
    'slate-modern': {
      background: 'linear-gradient(135deg, #0f172a 0%, #334155 100%)',
      titleColor: 'f1f5f9',
      subheadingColor: 'cbd5e1',
      timerColor: '06b6d4',
      legendColor: '94a3b8'
    }
  };

  // Timer labels with existing config
  const [timerLabels, setTimerLabels] = useState(configToLoad?.timerLabels || {
    days: 'Days',
    hours: 'Hrs',
    minutes: 'Mins',
    seconds: 'Secs'
  });

  const [editingLabel, setEditingLabel] = useState(null);
  const [tempLabel, setTempLabel] = useState('');

  // Timer state for live preview
  const [timeLeft, setTimeLeft] = useState({
    days: '00',
    hours: '00',
    minutes: '00',
    seconds: '00'
  });

  // Tab definitions (removed placement tab)
  const tabs = [
    {
      id: 'content',
      content: 'Content',
      accessibilityLabel: 'Content tab',
      panelID: 'content-panel',
    },
    {
      id: 'design',
      content: 'Design',
      accessibilityLabel: 'Design tab',
      panelID: 'design-panel',
    },
  ];

  const validateEndDate = useCallback(() => {
  if (timerType !== 'countdown') {
    setEndDateError(false);
    return true;
  }

  const targetDate = new Date(`${endDate}T${hour.padStart(2, '0')}:${minute.padStart(2, '0')}:00`);
  
  if (amPm === 'PM' && parseInt(hour, 10) !== 12) {
    targetDate.setHours(targetDate.getHours() + 12);
  } else if (amPm === 'AM' && parseInt(hour, 10) === 12) {
    targetDate.setHours(0);
  }

  const now = new Date();
  const isInPast = targetDate.getTime() <= now.getTime();
  
  setEndDateError(isInPast);
  return !isInPast;
}, [endDate, hour, minute, amPm, timerType]);

useEffect(() => {
  if (timerType === 'countdown') {
    validateEndDate();
  }
}, [endDate, hour, minute, amPm, timerType, validateEndDate]);

  // Helper function to get font family value
  const getFontFamilyValue = useCallback((fontKey) => {
    switch (fontKey) {
      case 'system-ui':
        return 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      case 'inter':
        return '"Inter", system-ui, -apple-system, sans-serif';
      case 'helvetica':
        return '"Helvetica Neue", Helvetica, Arial, sans-serif';
      case 'roboto':
        return '"Roboto", system-ui, -apple-system, sans-serif';
      case 'open-sans':
        return '"Open Sans", system-ui, -apple-system, sans-serif';
      case 'poppins':
        return '"Poppins", system-ui, -apple-system, sans-serif';
      case 'montserrat':
        return '"Montserrat", system-ui, -apple-system, sans-serif';
      case 'theme':
      default:
        return 'inherit';
    }
  }, []);

  // Memoize the timer calculation function to prevent unnecessary re-renders
  const calculateTimeLeft = useCallback(() => {
    if (timerType === 'fixed') {
      const totalSeconds = parseInt(fixedMinutes, 10) * 60;

      // Validate the fixedMinutes input
      if (isNaN(totalSeconds) || totalSeconds <= 0) {
        return {
          days: '00',
          hours: '00',
          minutes: '00',
          seconds: '00',
          isExpired: false
        };
      }

      // Create a unique storage key
      const storageKey = timerId ? `countdown_timer_${timerId}` : 'countdown_timer_preview';

      // Get or create a start time for this specific timer
      let startTime = sessionStorage.getItem(storageKey);
      if (!startTime) {
        startTime = new Date().getTime();
        sessionStorage.setItem(storageKey, startTime.toString());
      } else {
        startTime = parseInt(startTime, 10);
      }

      const now = new Date().getTime();
      const secondsElapsed = Math.floor((now - startTime) / 1000);
      const remainingSeconds = totalSeconds - secondsElapsed;

      if (remainingSeconds > 0) {
        const days = Math.floor(remainingSeconds / (60 * 60 * 24));
        const hours = Math.floor((remainingSeconds % (60 * 60 * 24)) / (60 * 60));
        const minutes = Math.floor((remainingSeconds % (60 * 60)) / 60);
        const seconds = remainingSeconds % 60;

        return {
          days: days.toString().padStart(2, '0'),
          hours: hours.toString().padStart(2, '0'),
          minutes: minutes.toString().padStart(2, '0'),
          seconds: seconds.toString().padStart(2, '0'),
          isExpired: false
        };
      } else {
        // Timer has expired
        return {
          days: '00',
          hours: '00',
          minutes: '00',
          seconds: '00',
          isExpired: true
        };
      }
    } else {
      // Countdown timer logic (existing code)
      const targetDate = new Date(`${endDate}T${hour.padStart(2, '0')}:${minute.padStart(2, '0')}:00`);

      if (amPm === 'PM' && parseInt(hour, 10) !== 12) {
        targetDate.setHours(targetDate.getHours() + 12);
      } else if (amPm === 'AM' && parseInt(hour, 10) === 12) {
        targetDate.setHours(0);
      }

      const now = new Date();
      const difference = targetDate.getTime() - now.getTime();

      if (difference > 0) {
        const days = Math.floor(difference / (1000 * 60 * 60 * 24));
        const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((difference % (1000 * 60)) / 1000);

        return {
          days: days.toString().padStart(2, '0'),
          hours: hours.toString().padStart(2, '0'),
          minutes: minutes.toString().padStart(2, '0'),
          seconds: seconds.toString().padStart(2, '0'),
          isExpired: false
        };
      }
    }

    return {
      days: '00',
      hours: '00',
      minutes: '00',
      seconds: '00',
      isExpired: true
    };
  }, [endDate, hour, minute, amPm, timerType, fixedMinutes, timerId]);

  const handleSaveDraft = async () => {

    // Validate end date before saving draft
  if (timerType === 'countdown' && !validateEndDate()) {
    setToastMessage('Cannot save: End date/time must be in the future');
    setToastActive(true);
    return;
  }

    // Use existing timer ID if editing, otherwise generate new one
    const currentTimerId = timerId || `timer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    if (!timerId) {
      setTimerId(currentTimerId);
      setIsNewTimer(false);
    }

    const timerData = {
      // Add timer ID to the config
      timerId: currentTimerId,

      // Add draft status
      status: 'draft',

      // Content fields
      timerName: timerName,
      title: title,
      subheading: subheading,
      timerType: timerType,
      timerStarts: timerStarts,
      endDate: endDate,
      hour: hour,
      minute: minute,
      amPm: amPm,
      onceEnds: onceEnds,
      fixedMinutes: fixedMinutes,

      // Element spacing
      headingBottomSpacing: headingBottomSpacing,
      subheadingBottomSpacing: subheadingBottomSpacing,
      timerBottomSpacing: timerBottomSpacing,
      elementGap: elementGap,

      // Scheduled start fields
      scheduledStartDate: scheduledStartDate,
      scheduledStartHour: scheduledStartHour,
      scheduledStartMinute: scheduledStartMinute,
      scheduledStartAmPm: scheduledStartAmPm,

      // Expired message field
      expiredMessage: expiredMessage,

      // Timer labels
      timerLabels: timerLabels,

      // Design fields - Card
      template: template,
      cardType: cardType,
      backgroundColor: backgroundColor,
      gradientAngle: gradientAngle,
      firstGradientColor: firstGradientColor,
      secondGradientColor: secondGradientColor,

      // Design fields - Border and spacing
      borderRadius: borderRadius,
      borderSize: borderSize,
      borderColor: borderColor,
      insideTopSpacing: insideTopSpacing,
      insideBottomSpacing: insideBottomSpacing,
      outsideTopSpacing: outsideTopSpacing,
      outsideBottomSpacing: outsideBottomSpacing,

      // Design fields - Typography
      fontFamily: fontFamily,
      titleSize: titleSize,
      titleColor: titleColor,
      subheadingSize: subheadingSize,
      subheadingColor: subheadingColor,
      timerSize: timerSize,
      timerColor: timerColor,
      legendSize: legendSize,
      legendColor: legendColor,

      // Number box styling
      showNumberBox: showNumberBox,
      numberBoxColor: numberBoxColor,
      numberBoxOpacity: numberBoxOpacity,
      numberBoxRadius: numberBoxRadius,

      // Metadata
      createdAt: isEditing ? (configToLoad?.createdAt || new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    console.log('Saving timer as draft with ID:', currentTimerId);

    // Submit to server action with draft flag
    fetcher.submit(
      {
        timerData: JSON.stringify(timerData),
        timerId: currentTimerId,
        isDraft: 'true' // NEW: Mark as draft
      },
      { method: 'POST' }
    );
  };

  useEffect(() => {
    // Clean up timer storage when switching timer types
    if (timerType !== 'fixed') {
      sessionStorage.removeItem('countdown_timer_preview');
      sessionStorage.removeItem('preview_timer_start');
    }

    return () => {
      // Cleanup on unmount only for preview timers
      if (!timerId) {
        sessionStorage.removeItem('countdown_timer_preview');
        sessionStorage.removeItem('preview_timer_start');
      }
    };
  }, [timerType, timerId]);

  useEffect(() => {
    if (timerType === 'fixed') {
      setShowResetIndicator(true);
      const timer = setTimeout(() => setShowResetIndicator(false), 1000);
      return () => clearTimeout(timer);
    }
  }, [fixedMinutes, timerType]);

  useEffect(() => {
    if (timerType === 'fixed') {
      // Reset the timer storage when fixed minutes value changes
      const storageKey = timerId ? `countdown_timer_${timerId}` : 'countdown_timer_preview';
      sessionStorage.removeItem(storageKey);
      sessionStorage.removeItem('preview_timer_start');

      // Force immediate recalculation
      const newTimeLeft = calculateTimeLeft();
      setTimeLeft(newTimeLeft);
    }
  }, [fixedMinutes, timerType, calculateTimeLeft, timerId]);

  // Add reset function for testing fixed timers
  const resetFixedTimer = () => {
    const storageKey = timerId ? `countdown_timer_${timerId}` : 'countdown_timer_preview';
    sessionStorage.removeItem(storageKey); // ← Fixed
    sessionStorage.removeItem('preview_timer_start');
    const newTimeLeft = calculateTimeLeft();
    setTimeLeft(newTimeLeft);
  };

  // Live timer effect with optimized updates
  useEffect(() => {
    const timer = setInterval(() => {
      const newTimeLeft = calculateTimeLeft();

      // Check if timer just expired
      if (newTimeLeft.isExpired && !hasExpired) {
        setHasExpired(true);
      }

      // Only update state if the time has actually changed
      setTimeLeft(prevTimeLeft => {
        if (
          prevTimeLeft.days !== newTimeLeft.days ||
          prevTimeLeft.hours !== newTimeLeft.hours ||
          prevTimeLeft.minutes !== newTimeLeft.minutes ||
          prevTimeLeft.seconds !== newTimeLeft.seconds
        ) {
          return newTimeLeft;
        }
        return prevTimeLeft;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [calculateTimeLeft]);

  useEffect(() => {
    if (fetcher.data) {
      if (fetcher.data.success) {
        console.log('✅ Timer data saved successfully!');
        const savedTimerId = fetcher.data.timerId;
        const isDraft = fetcher.data.isDraft;

        console.log('🎯 Saved Timer ID:', savedTimerId);

        if (isDraft) {
          // Draft saved - show message but don't open theme editor
          setToastMessage(`✓ Draft saved! Timer ID: ${savedTimerId}`);
          setToastActive(true);

          // Optionally navigate back to timers list or stay on page
          // navigate('/app/timers');
        } else {
          // Published - copy to clipboard and open theme editor
          const copyToClipboard = async () => {
            try {
              if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(savedTimerId);
                setToastMessage(`✓ Timer published! ID "${savedTimerId}" copied to clipboard.`);
              } else {
                // Fallback for browsers without clipboard API
                const textArea = document.createElement('textarea');
                textArea.value = savedTimerId;
                textArea.style.position = 'fixed';
                textArea.style.left = '-999999px';
                textArea.style.top = '-999999px';
                document.body.appendChild(textArea);
                textArea.focus();
                textArea.select();

                const successful = document.execCommand('copy');
                document.body.removeChild(textArea);

                if (successful) {
                  setToastMessage(`✓ Timer published! ID "${savedTimerId}" copied to clipboard.`);
                } else {
                  setToastMessage(`✓ Timer published! ID: ${savedTimerId}`);
                }
              }
            } catch (error) {
              console.warn('Failed to copy to clipboard:', error);
              setToastMessage(`✓ Timer published! ID: ${savedTimerId}`);
            } finally {
              setToastActive(true);
            }
          };

          copyToClipboard();

          // Open theme editor
          const themeEditorUrl = `https://${session.shop}/admin/themes/current/editor?template=product&addAppBlockId=${SHOPIFY_PRODUCT_BUNDLING_ID}/countdown-timer&target=mainSection&timer_id=${savedTimerId}`;
          window.open(themeEditorUrl, '_blank');
        }

      } else {
        console.error('❌ Failed to save timer data:', fetcher.data.error);

        // Show error toast
        setToastMessage(`Failed to save timer: ${fetcher.data.error}`);
        setToastActive(true);

        if (fetcher.data.limitReached) {
          const suggestion = getUpgradeSuggestion(fetcher.data.currentPlan, 'timers');
          // Show additional alert for limit reached
          setTimeout(() => {
            alert(`${fetcher.data.error}\n\n${suggestion ? `Consider upgrading to ${suggestion.suggestedPlan} plan for more features.` : ''}`);
            navigate('/app/pricing');
          }, 100);
        }
      }
    }
  }, [fetcher.data, session.shop, SHOPIFY_PRODUCT_BUNDLING_ID, navigate]);

  const copyTimerIdToClipboard = async (id) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(id);
        setToastMessage(`Timer ID "${id}" copied to clipboard!`);
        setToastActive(true);
      } catch (error) {
        console.warn('Failed to copy to clipboard:', error);
        setToastMessage('Failed to copy to clipboard');
        setToastActive(true);
      }
    } else {
      // Fallback method
      try {
        const textArea = document.createElement('textarea');
        textArea.value = id;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        const successful = document.execCommand('copy');
        document.body.removeChild(textArea);

        if (successful) {
          setToastMessage(`Timer ID "${id}" copied to clipboard!`);
        } else {
          setToastMessage('Failed to copy to clipboard');
        }
        setToastActive(true);
      } catch (error) {
        console.warn('Fallback copy failed:', error);
        setToastMessage('Failed to copy to clipboard');
        setToastActive(true);
      }
    }
  };

  const handleLabelClick = (labelKey) => {
    setEditingLabel(labelKey);
    setTempLabel(timerLabels[labelKey]);
  };

  const handleLabelSave = () => {
    if (editingLabel && tempLabel.trim()) {
      setTimerLabels(prev => ({
        ...prev,
        [editingLabel]: tempLabel.trim()
      }));
    }
    setEditingLabel(null);
    setTempLabel('');
  };

  const handleLabelCancel = () => {
    setEditingLabel(null);
    setTempLabel('');
  };

  const handleLabelKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleLabelSave();
    } else if (e.key === 'Escape') {
      handleLabelCancel();
    }
  };

  // Fixed timer type change handler with plan restrictions
  const handleTimerTypeChange = (checked, id) => {
    if (checked) {
      setTimerType(id);
    }
  };

  // Fixed timer starts change handler with plan restrictions
  const handleTimerStartsChange = (checked, id) => {
    if (checked) {
      // Check if scheduled start is restricted
      if (id === 'scheduled' && !isProOrHigher) {
        // Don't change the timer starts, user will see disabled state
        return;
      }
      setTimerStarts(id);
    }
  };

  // Design handlers
  const handleCardTypeChange = (checked, id) => {
    if (checked) {
      setCardType(id);
    }
  };

  // Handle template change and apply theme preset with plan restrictions
  const handleTemplateChange = (value) => {
    // Check theme restrictions
    const themeIndex = themeOptions.findIndex(option => option.value === value);
    const themeCheck = canUseTheme(planData.tier, themeIndex);

    if (!themeCheck.allowed) {
      // Don't change template, user will see disabled state in select
      return;
    }

    setTemplate(value);
    if (value !== 'custom' && themePresets[value]) {
      const preset = themePresets[value];

      // Apply background settings
      if (preset.background.includes('gradient')) {
        setCardType('gradient');
        // Extract gradient colors from the preset
        const gradientMatch = preset.background.match(/#([a-fA-F0-9]{6})/g);
        if (gradientMatch && gradientMatch.length >= 2) {
          setFirstGradientColor(gradientMatch[0].substring(1));
          setSecondGradientColor(gradientMatch[1].substring(1));
        }
        // Extract angle
        const angleMatch = preset.background.match(/(\d+)deg/);
        if (angleMatch) {
          setGradientAngle(angleMatch[1]);
        }
      } else {
        setCardType('single-color');
        const bgColor = preset.background.startsWith('#') ? preset.background.substring(1) : preset.background;
        setBackgroundColor(bgColor);
      }

      // Apply individual colors for each element
      setTitleColor(preset.titleColor);
      setSubheadingColor(preset.subheadingColor);
      setTimerColor(preset.timerColor);
      setLegendColor(preset.legendColor);
    }
  };

  // Memoize timer style to prevent unnecessary recalculations
  const timerStyleMemo = useMemo(() => {
    return {
      fontSize: `${timerSize}px`,
      fontWeight: 'bold',
      fontFamily: getFontFamilyValue(fontFamily),
      color: `#${timerColor}`,
      letterSpacing: '2px',
      lineHeight: '1.2',
    };
  }, [timerSize, fontFamily, timerColor, getFontFamilyValue]);

  // Memoize card style to prevent unnecessary recalculations
  const cardStyleMemo = useMemo(() => {
    let style = {
      borderRadius: `${borderRadius}px`,
      border: borderSize !== '0' ? `${borderSize}px solid #${borderColor}` : 'none',
      padding: `${insideTopSpacing}px 40px ${insideBottomSpacing}px 40px`,
      margin: `${outsideTopSpacing}px 0 ${outsideBottomSpacing}px 0`,
    };

    if (cardType === 'single-color') {
      style.backgroundColor = `#${backgroundColor}`;
    } else if (cardType === 'gradient') {
      style.background = `linear-gradient(${gradientAngle}deg, #${firstGradientColor}, #${secondGradientColor})`;
    }

    return style;
  }, [cardType, backgroundColor, gradientAngle, firstGradientColor, secondGradientColor, borderRadius, borderSize, borderColor, insideTopSpacing, insideBottomSpacing, outsideTopSpacing, outsideBottomSpacing]);

  // Content Tab Component with plan restrictions
  const ContentTab = useMemo(() => (
    <BlockStack gap="500">
      {/* Countdown Name */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Countdown name</Text>
        <TextField
          label="Countdown name"
          labelHidden
          value={timerName}
          onChange={setTimerName}
          autoComplete="off"
        />
        <Text variant="bodySm" tone="subdued">
          Only visible to you. For your own internal reference.
        </Text>
      </BlockStack>

      <Divider />

      {/* Title */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Title</Text>
        <TextField
          label="Title"
          labelHidden
          value={title}
          onChange={setTitle}
          autoComplete="off"
        />
      </BlockStack>

      <Divider />

      {/* Subheading */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Subheading</Text>
        <TextField
          label="Subheading"
          labelHidden
          value={subheading}
          onChange={setSubheading}
          autoComplete="off"
        />
      </BlockStack>

      <Divider />

      {/* Timer Labels */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Timer labels</Text>
        <Text variant="bodySm" tone="subdued">
          Click on any label to edit it
        </Text>
        <InlineStack gap="200" wrap>
          {Object.entries(timerLabels).map(([key, label]) => (
            <div key={key}>
              {editingLabel === key ? (
                <TextField
                  label={`Edit ${key} label`}
                  labelHidden
                  value={tempLabel}
                  onChange={setTempLabel}
                  onBlur={handleLabelSave}
                  onKeyDown={handleLabelKeyPress}
                  autoFocus
                />
              ) : (
                <Button
                  onClick={() => handleLabelClick(key)}
                  variant="secondary"
                >
                  {label}
                </Button>
              )}
            </div>
          ))}
        </InlineStack>
      </BlockStack>

      <Divider />

      {/* Timer Type */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Timer Type</Text>
        <BlockStack gap="400">
          <RadioButton
            label="Countdown to a date"
            helpText="Timer that ends at the specific date."
            checked={timerType === 'countdown'}
            id="countdown"
            name="timerType"
            onChange={handleTimerTypeChange}
          />
          <RadioButton
            label="Fixed minutes"
            helpText="Individual fixed minutes countdown for each buyer session."
            checked={timerType === 'fixed'}
            id="fixed"
            name="timerType"
            onChange={handleTimerTypeChange}
          />
        </BlockStack>
      </BlockStack>

      <Divider />

      {/* Timer Starts */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Timer starts</Text>
        <BlockStack gap="400">
          <RadioButton
            label="Right now"
            checked={timerStarts === 'now'}
            id="now"
            name="timerStarts"
            onChange={handleTimerStartsChange}
          />
          <RadioButton
            label="Schedule to start later"
            checked={timerStarts === "scheduled"}
            id="scheduled"
            name="timerStarts"
            onChange={handleTimerStartsChange}
            disabled={!isProOrHigher}
            helpText={
              !isProOrHigher && (
                <Text tone="subdued" variant="bodySm">
                  Available with Pro plan. <Button variant="plain" url="/app/pricing">Upgrade now</Button>
                </Text>
              )
            }
          />
        </BlockStack>

        {/* Conditional scheduled start fields */}
        {timerStarts === 'scheduled' && isProOrHigher && (
          <BlockStack gap="300">
            <Text variant="headingSm" as="h4">Scheduled start date and time</Text>
            <TextField
              label="Start Date"
              value={scheduledStartDate}
              onChange={setScheduledStartDate}
              type="date"
              autoComplete="off"
            />
            <InlineStack gap="300" align="end">
              <div style={{ flex: 1 }}>
                <TextField
                  label="Hour"
                  value={scheduledStartHour}
                  onChange={setScheduledStartHour}
                  type="number"
                  min="1"
                  max="12"
                  autoComplete="off"
                />
              </div>
              <div style={{ flex: 1 }}>
                <TextField
                  label="Minute"
                  value={scheduledStartMinute}
                  onChange={setScheduledStartMinute}
                  type="number"
                  min="0"
                  max="59"
                  autoComplete="off"
                />
              </div>
              <div style={{ flex: 1 }}>
                <Select
                  label="AM/PM"
                  options={[
                    { label: 'AM', value: 'AM' },
                    { label: 'PM', value: 'PM' }
                  ]}
                  value={scheduledStartAmPm}
                  onChange={setScheduledStartAmPm}
                />
              </div>
            </InlineStack>
            <Text variant="bodySm" tone="subdued">
              The timer will only appear on your store after this scheduled start time
            </Text>
          </BlockStack>
        )}
      </BlockStack>

      <Divider />

      {/* End Date or Fixed Minutes - Conditional */}
      {timerType === 'countdown' ? (
        <BlockStack gap="300">
          <Text variant="headingMd" as="h3">End date</Text>
          <TextField
            label="End Date"
            labelHidden
            value={endDate}
            onChange={setEndDate}
            type="date"
            autoComplete="off"
          />
          <InlineStack gap="300" align="end">
            <div style={{ flex: 1 }}>
              <TextField
                label="Hour"
                value={hour}
                onChange={setHour}
                type="number"
                min="1"
                max="12"
                autoComplete="off"
              />
            </div>
            <div style={{ flex: 1 }}>
              <TextField
                label="Minute"
                value={minute}
                onChange={setMinute}
                type="number"
                min="0"
                max="59"
                autoComplete="off"
              />
            </div>
            <div style={{ flex: 1 }}>
              <Select
                label="AM/PM"
                options={[
                  { label: 'AM', value: 'AM' },
                  { label: 'PM', value: 'PM' }
                ]}
                value={amPm}
                onChange={setAmPm}
              />
            </div>
          </InlineStack>

          {/* ADD THE ERROR BOX HERE */}
    {endDateError && (
      <div style={{
        backgroundColor: '#fef2f2',
        border: '1px solid #fecaca',
        borderRadius: '8px',
        padding: '12px 16px',
        marginTop: '8px'
      }}>
        <InlineStack gap="200" align="start">
          <div style={{ color: '#dc2626', marginTop: '2px' }}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
          </div>
          <BlockStack gap="100">
            <Text variant="bodyMd" as="p" tone="critical" fontWeight="semibold">
              Invalid end date
            </Text>
            <Text variant="bodySm" as="p" tone="subdued">
              The end date and time must be in the future. Please select a date and time that hasn't passed yet.
            </Text>
          </BlockStack>
        </InlineStack>
      </div>
    )}
        </BlockStack>
      ) : timerType === 'fixed' ? (
        <BlockStack gap="300">
          <Text variant="headingMd" as="h3">Fixed minutes</Text>
          <Text variant="bodySm" tone="subdued">
            Set how many minutes the timer should count down for each visitor
          </Text>
          <div style={{ maxWidth: '200px' }}>
            <TextField
              label="Minutes"
              value={fixedMinutes}
              onChange={setFixedMinutes}
              type="number"
              min="1"
              max="1440"
              suffix="minutes"
              autoComplete="off"
            />
          </div>
          <BlockStack gap="200">
            <Button
              onClick={resetFixedTimer}
              variant="secondary"
              size="slim"
            >
              Reset Timer (for testing)
            </Button>
            <Text variant="bodySm" tone="subdued">
              This will reset the timer to start counting down from the beginning
            </Text>
          </BlockStack>
        </BlockStack>
      ) : null}

      <Divider />

      {/* Once it ends */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Once it ends</Text>
        <Select
          label="Once it ends action"
          labelHidden
          options={[
            { label: 'Unpublish timer', value: 'unpublish' },
            { label: 'Show expired message', value: 'expired' }
          ]}
          value={onceEnds}
          onChange={setOnceEnds}
        />

        {/* Conditional expired message field */}
        {onceEnds === 'expired' && (
          <BlockStack gap="200">
            <Text variant="bodySm" as="p">Expired message</Text>
            <TextField
              label="Expired message"
              labelHidden
              value={expiredMessage}
              onChange={setExpiredMessage}
              placeholder="This offer has expired"
              helpText="This message will be shown when the timer reaches zero"
              autoComplete="off"
            />
          </BlockStack>
        )}
      </BlockStack>
    </BlockStack>
  ), [timerName, title, subheading, timerLabels, editingLabel, tempLabel, timerType, timerStarts, endDate, hour, minute, amPm, fixedMinutes, onceEnds, isProOrHigher]);

  const themeOptions = [
    { label: 'Custom Colors', value: 'custom' },
    { label: 'Modern Gradient', value: 'modern-gradient' },
    { label: 'Corporate Blue', value: 'corporate-blue' },
    { label: 'Professional Dark', value: 'professional-dark' },
    { label: 'Premium Gold', value: 'premium-gold' },
    { label: 'Tech Mint', value: 'tech-mint' },
    { label: 'Elegant Purple', value: 'elegant-purple' },
    { label: 'Minimal White', value: 'minimal-white' },
    { label: 'Sunset Orange', value: 'sunset-orange' },
    { label: 'Deep Ocean', value: 'deep-ocean' },
    { label: 'Forest Green', value: 'forest-green' },
    { label: 'Rose Elegant', value: 'rose-elegant' },
    { label: 'Slate Modern', value: 'slate-modern' },
  ];

  // Enhanced theme options with plan restrictions
  const themeOptionsWithLock = themeOptions.map((option, index) => {
    const themeCheck = canUseTheme(planData.tier, index);
    return {
      ...option,
      disabled: !themeCheck.allowed,
    };
  });

  // Design Tab Component with plan restrictions
  const DesignTab = useMemo(() => (
    <BlockStack gap="500">
      {/* Template */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Template</Text>
        <Select
          label="Choose a theme"
          labelHidden
          options={themeOptionsWithLock}
          value={template}
          onChange={handleTemplateChange}
        />
        {planData.tier === "Free" && (
          <Text variant="bodySm" tone="subdued">
            {formatLimitText(planData.tier, 'themes')}. <Button variant="plain" onClick={() => navigate("/app/pricing")}>Upgrade for all themes</Button>
          </Text>
        )}
      </BlockStack>

      <Divider />

      {/* Card */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Card</Text>
        <BlockStack gap="400">
          <RadioButton
            label="Single color background"
            checked={cardType === 'single-color'}
            id="single-color"
            name="cardType"
            onChange={handleCardTypeChange}
          />
          <ModernColorPicker
            value={backgroundColor}
            onChange={setBackgroundColor}
            label="Background"
          />
          <RadioButton
            label="Gradient background"
            checked={cardType === 'gradient'}
            id="gradient"
            name="cardType"
            onChange={handleCardTypeChange}
          />
        </BlockStack>

        {cardType === 'gradient' && (
          <BlockStack gap="300">
            {/* Add Gradient Presets */}
            <GradientPresetPicker
              onSelect={(gradient) => {
                setGradientAngle(gradient.angle);
                setFirstGradientColor(gradient.firstColor);
                setSecondGradientColor(gradient.secondColor);
              }}
              selectedGradient={{
                angle: gradientAngle,
                firstColor: firstGradientColor,
                secondColor: secondGradientColor
              }}
            />

            <Divider />

            {/* Keep existing manual controls */}
            <Text variant="headingSm" as="h4">Custom gradient</Text>
            <TextField
              label="Gradient angle"
              labelHidden
              value={gradientAngle}
              onChange={setGradientAngle}
              suffix="°"
              type="number"
              autoComplete="off"
            />
            <ModernColorPicker
              value={firstGradientColor}
              onChange={setFirstGradientColor}
              label="First Color"
            />
            <ModernColorPicker
              value={secondGradientColor}
              onChange={setSecondGradientColor}
              label="Second Color"
            />
          </BlockStack>
        )}
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Border</Text>
        <InlineStack gap="400" align="end" wrap={false}>
          <div style={{ flex: 1 }}>
            <BlockStack gap="200">
              <Text variant="bodySm" as="p">Border size</Text>
              <TextField
                label="Border size"
                labelHidden
                value={borderSize}
                onChange={setBorderSize}
                suffix="px"
                type="number"
                autoComplete="off"
              />
            </BlockStack>
          </div>
          <div style={{ flex: 1 }}>
            <BlockStack gap="200">
              <Text variant="bodySm" as="p">Border color</Text>
              <ModernColorPicker
                value={borderColor}
                onChange={setBorderColor}
                label="Border"
              />
            </BlockStack>
          </div>
        </InlineStack>
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Border radius</Text>
        <TextField
          label="Border radius"
          labelHidden
          value={borderRadius}
          onChange={setBorderRadius}
          suffix="px"
          type="number"
          autoComplete="off"
        />
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Spacing</Text>
        <InlineStack gap="400" align="start">
          <BlockStack gap="200">
            <Text variant="bodySm">Inside top</Text>
            <TextField
              label="Inside top"
              labelHidden
              value={insideTopSpacing}
              onChange={setInsideTopSpacing}
              suffix="px"
              type="number"
              autoComplete="off"
            />
          </BlockStack>
          <BlockStack gap="200">
            <Text variant="bodySm">Inside bottom</Text>
            <TextField
              label="Inside bottom"
              labelHidden
              value={insideBottomSpacing}
              onChange={setInsideBottomSpacing}
              suffix="px"
              type="number"
              autoComplete="off"
            />
          </BlockStack>
        </InlineStack>
        <InlineStack gap="400" align="start">
          <BlockStack gap="200">
            <Text variant="bodySm" tone="subdued">Outside top</Text>
            <TextField
              label="Outside top"
              labelHidden
              value={outsideTopSpacing}
              onChange={setOutsideTopSpacing}
              suffix="px"
              type="number"
              autoComplete="off"
            />
          </BlockStack>
          <BlockStack gap="200">
            <Text variant="bodySm" tone="subdued">Outside bottom</Text>
            <TextField
              label="Outside bottom"
              labelHidden
              value={outsideBottomSpacing}
              onChange={setOutsideBottomSpacing}
              suffix="px"
              type="number"
              autoComplete="off"
            />
          </BlockStack>
        </InlineStack>
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Element Spacing</Text>
        <Text variant="bodySm" tone="subdued">
          Control spacing between title, subheading, and timer
        </Text>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Title bottom spacing</Text>
          <TextField
            label="Title bottom spacing"
            labelHidden
            value={headingBottomSpacing}
            onChange={setHeadingBottomSpacing}
            suffix="px"
            type="number"
            min="0"
            max="50"
            autoComplete="off"
            helpText="Space below the title"
          />
        </BlockStack>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Subheading bottom spacing</Text>
          <TextField
            label="Subheading bottom spacing"
            labelHidden
            value={subheadingBottomSpacing}
            onChange={setSubheadingBottomSpacing}
            suffix="px"
            type="number"
            min="0"
            max="50"
            autoComplete="off"
            helpText="Space below the subheading"
          />
        </BlockStack>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Timer numbers gap</Text>
          <TextField
            label="Timer numbers gap"
            labelHidden
            value={elementGap}
            onChange={setElementGap}
            suffix="px"
            type="number"
            min="0"
            max="30"
            autoComplete="off"
            helpText="Space between timer number groups (days, hours, etc.)"
          />
        </BlockStack>
      </BlockStack>

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Typography</Text>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Font</Text>
          <Select
            label="Font"
            labelHidden
            options={[
              { label: 'Theme Default', value: 'theme' },
              { label: 'System UI', value: 'system-ui' },
              { label: 'Inter', value: 'inter' },
              { label: 'Helvetica', value: 'helvetica' },
              { label: 'Roboto', value: 'roboto' },
              { label: 'Open Sans', value: 'open-sans' },
              { label: 'Poppins', value: 'poppins' },
              { label: 'Montserrat', value: 'montserrat' }
            ]}
            value={fontFamily}
            onChange={setFontFamily}
          />
          <Text variant="bodySm" tone="subdued">
            Theme fonts are not available in the preview mode. Publish timer to preview it in store
          </Text>
        </BlockStack>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Title size and color</Text>
          <InlineStack gap="400" align="end" wrap={false}>
            <div style={{ flex: 1 }}>
              <TextField
                label="Title size"
                labelHidden
                value={titleSize}
                onChange={setTitleSize}
                suffix="px"
                type="number"
                autoComplete="off"
              />
            </div>
            <div style={{ flex: 1 }}>
              <ModernColorPicker
                value={titleColor}
                onChange={setTitleColor}
                label="Title"
              />
            </div>
          </InlineStack>
        </BlockStack>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Subheading size and color</Text>
          <InlineStack gap="400" align="end" wrap={false}>
            <div style={{ flex: 1 }}>
              <TextField
                label="Subheading size"
                labelHidden
                value={subheadingSize}
                onChange={setSubheadingSize}
                suffix="px"
                type="number"
                autoComplete="off"
              />
            </div>
            <div style={{ flex: 1 }}>
              <ModernColorPicker
                value={subheadingColor}
                onChange={setSubheadingColor}
                label="Subheading"
              />
            </div>
          </InlineStack>
        </BlockStack>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Timer size and color</Text>
          <InlineStack gap="400" align="end" wrap={false}>
            <div style={{ flex: 1 }}>
              <TextField
                label="Timer size"
                labelHidden
                value={timerSize}
                onChange={setTimerSize}
                suffix="px"
                type="number"
                autoComplete="off"
              />
            </div>
            <div style={{ flex: 1 }}>
              <ModernColorPicker
                value={timerColor}
                onChange={setTimerColor}
                label="Timer"
              />
            </div>
          </InlineStack>
        </BlockStack>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Legend size and color</Text>
          <InlineStack gap="400" align="end" wrap={false}>
            <div style={{ flex: 1 }}>
              <TextField
                label="Legend size"
                labelHidden
                value={legendSize}
                onChange={setLegendSize}
                suffix="px"
                type="number"
                autoComplete="off"
              />
            </div>
            <div style={{ flex: 1 }}>
              <ModernColorPicker
                value={legendColor}
                onChange={setLegendColor}
                label="Legend"
              />
            </div>
          </InlineStack>
        </BlockStack>

        <Divider />

        <BlockStack gap="300">
          <Text variant="headingMd" as="h3">Number Box Background</Text>
          <Checkbox
            label="Show background box behind numbers"
            checked={showNumberBox}
            onChange={setShowNumberBox}
          />

          {showNumberBox && (
            <BlockStack gap="300">
              <BlockStack gap="200">
                <Text variant="headingSm" as="h4">Box Color</Text>
                <ModernColorPicker
                  value={numberBoxColor}
                  onChange={setNumberBoxColor}
                  label="Number Box Color"
                />
              </BlockStack>

              <BlockStack gap="200">
                <Text variant="headingSm" as="h4">Box Opacity</Text>
                <TextField
                  label="Box Opacity"
                  labelHidden
                  value={numberBoxOpacity}
                  onChange={setNumberBoxOpacity}
                  suffix="%"
                  type="number"
                  min="0"
                  max="100"
                  autoComplete="off"
                  helpText="0% = transparent, 100% = solid"
                />
              </BlockStack>

              <BlockStack gap="200">
                <Text variant="headingSm" as="h4">Box Border Radius</Text>
                <TextField
                  label="Box Border Radius"
                  labelHidden
                  value={numberBoxRadius}
                  onChange={setNumberBoxRadius}
                  suffix="px"
                  type="number"
                  min="0"
                  max="20"
                  autoComplete="off"
                />
              </BlockStack>
            </BlockStack>
          )}
        </BlockStack>
      </BlockStack>
    </BlockStack>
  ), [template, cardType, backgroundColor, gradientAngle, firstGradientColor, secondGradientColor, borderRadius, borderSize, borderColor, insideTopSpacing, insideBottomSpacing, outsideTopSpacing, outsideBottomSpacing, fontFamily, titleSize, titleColor, subheadingSize, subheadingColor, timerSize, timerColor, legendSize, legendColor, showNumberBox, numberBoxColor, numberBoxOpacity, numberBoxRadius, themeOptionsWithLock, handleTemplateChange, handleCardTypeChange, planData, formatLimitText, navigate]);

  const handleTabChange = (selectedTabIndex) => {
    setActiveTab(selectedTabIndex);
  };

  const getTabContent = () => {
    switch (activeTab) {
      case 0:
        return ContentTab;
      case 1:
        return DesignTab;
      default:
        return ContentTab;
    }
  };

  const getContinueButtonText = () => {
    switch (activeTab) {
      case 0:
        return 'Continue to Design';
      case 1:
        return isEditing ? 'Update & Publish' : 'Save & Publish';
      default:
        return 'Continue';
    }
  };

  const handleContinueClick = async () => {
    if (activeTab < 1) {
      setActiveTab(activeTab + 1);
    } else {
      handlePublishSimple();
    }
  };

  // Updated handlePublishSimple with unique timer ID support
  const handlePublishSimple = async () => {
    
    // Validate end date before publishing
  if (timerType === 'countdown' && !validateEndDate()) {
    setToastMessage('Cannot publish: End date/time must be in the future');
    setToastActive(true);
    return;
  }

    // Use existing timer ID if editing, otherwise generate new one
    const currentTimerId = timerId || `timer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    if (!timerId) {
      setTimerId(currentTimerId);
      setIsNewTimer(false);
    }

    const timerData = {
      // Add timer ID to the config
      timerId: currentTimerId,
      status: 'published', // Set status to published on publish

      // Content fields
      timerName: timerName,
      title: title,
      subheading: subheading,
      timerType: timerType,
      timerStarts: timerStarts,
      endDate: endDate,
      hour: hour,
      minute: minute,
      amPm: amPm,
      onceEnds: onceEnds,
      fixedMinutes: fixedMinutes,

      // Element spacing (add after insideBottomSpacing)
      headingBottomSpacing: headingBottomSpacing,
      subheadingBottomSpacing: subheadingBottomSpacing,
      timerBottomSpacing: timerBottomSpacing,
      elementGap: elementGap,

      // Add new scheduled start fields
      scheduledStartDate: scheduledStartDate,
      scheduledStartHour: scheduledStartHour,
      scheduledStartMinute: scheduledStartMinute,
      scheduledStartAmPm: scheduledStartAmPm,

      // Add expired message field
      expiredMessage: expiredMessage,

      // Timer labels
      timerLabels: timerLabels,

      // Design fields - Card
      template: template,
      cardType: cardType,
      backgroundColor: backgroundColor,
      gradientAngle: gradientAngle,
      firstGradientColor: firstGradientColor,
      secondGradientColor: secondGradientColor,

      // Design fields - Border and spacing
      borderRadius: borderRadius,
      borderSize: borderSize,
      borderColor: borderColor,
      insideTopSpacing: insideTopSpacing,
      insideBottomSpacing: insideBottomSpacing,
      outsideTopSpacing: outsideTopSpacing,
      outsideBottomSpacing: outsideBottomSpacing,

      // Design fields - Typography
      fontFamily: fontFamily,
      titleSize: titleSize,
      titleColor: titleColor,
      subheadingSize: subheadingSize,
      subheadingColor: subheadingColor,
      timerSize: timerSize,
      timerColor: timerColor,
      legendSize: legendSize,
      legendColor: legendColor,

      // Number box styling
      showNumberBox: showNumberBox,
      numberBoxColor: numberBoxColor,
      numberBoxOpacity: numberBoxOpacity,
      numberBoxRadius: numberBoxRadius,

      // Test message
      testMessage: "Timer created successfully with unique ID!",

      // Metadata
      createdAt: isEditing ? (configToLoad?.createdAt || new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    console.log('Sending timer data with ID:', currentTimerId);

    // Submit to server action
    fetcher.submit(
      {
        timerData: JSON.stringify(timerData),
        timerId: currentTimerId,
        isDraft: 'false' // Indicate this is a publish action
      },
      { method: 'POST' }
    );
  };

  // Check if user can create new timer (for UI restrictions)
  const canCreateNewTimer = isEditing || timerLimitCheck.allowed;

  return (
    <Frame>
      {toastActive && (
        <Toast
          content={toastMessage}
          onDismiss={() => setToastActive(false)}
          duration={5000}
        />
      )}
      <Page
        title={timerName}
        subtitle={timerId ? `Timer ID: ${timerId}` : "Timer ID: Save or Publish to show timer ID"}
        breadcrumbs={[{ content: 'Timers', url: '/app/timers' }]}
        backAction={{
          content: 'Back to Timer Types',
          onAction: () => navigate('/app/new-timer'),
        }}
        primaryAction={{
          content: isEditing ? 'Update & Publish' : 'Save & Publish',
          variant: 'primary',
          onClick: handlePublishSimple,
          disabled: !canCreateNewTimer && !isEditing
        }}
        secondaryActions={[
          {
            content: 'Save as Draft',
            onClick: handleSaveDraft, // Changed from console.log
            disabled: !canCreateNewTimer && !isEditing,
            loading: fetcher.state === 'submitting' // Show loading state
          }
        ]}
      >

        {/* Enhanced banner for plan restrictions */}
        {!canCreateNewTimer && !isEditing && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner
              title="Timer limit reached"
              status="critical"
            >
              {formatLimitText(planData.tier, 'block_timers')}. You currently have {currentTimerCount} timers.
              <br />
              <Button variant="plain" url="/app/pricing">Upgrade to {getUpgradeSuggestion(planData.tier, 'timers')?.suggestedPlan || 'Pro'} plan</Button>
            </Banner>
          </div>
        )}

        {/* Trial Status Banner */}
        {planData?.source === 'trial' && planData?.justStarted && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner tone="success" title="Welcome to your 28-day free trial!">
              All premium features unlocked! Create unlimited timers, use all themes, and explore advanced features.
              Trial ends in {planData.daysRemaining || 28} days.
            </Banner>
          </div>
        )}

        {planData?.source === 'trial' && !planData?.justStarted && planData?.daysRemaining && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner tone={planData.daysRemaining <= 7 ? "critical" : "success"}>
              <InlineStack gap="200" align="space-between">
                <Text as="p">
                  <strong>Free Trial:</strong> {planData.daysRemaining} days remaining •
                  <strong>All premium features unlocked!</strong>
                </Text>
                <Button onClick={() => navigate("/app/pricing")} variant="primary" size="slim">
                  Upgrade Now
                </Button>
              </InlineStack>
            </Banner>
          </div>
        )}

        {planData?.source === 'free' && planData?.trialExpired && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner tone="critical" title="Trial Expired">
              Your 28-day trial has ended. Upgrade to continue using premium features.
              <Button onClick={() => navigate("/app/pricing")} variant="primary" size="slim">
                Upgrade Plan
              </Button>
            </Banner>
          </div>
        )}

        {/* Usage info banner for free plan users */}
        {planData.tier === "Free" && isEditing && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner
              title="Timer usage"
              status="info"
            >
              You're using {currentTimerCount} of {planLimits.maxBlockTimers} available timers on the Free plan.
              <br />
              <Button variant="plain" url="/app/pricing">Upgrade for unlimited timers</Button>
            </Banner>
          </div>
        )}

        {/* Add banner for editing mode */}
        {isEditing && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner status="info">
              You are editing an existing timer. Changes will update the timer configuration.
            </Banner>
          </div>
        )}

        {/* Add banner for duplicate mode */}
        {duplicateConfig && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner status="success">
              Timer duplicated successfully! You can now modify the settings and save as a new timer.
            </Banner>
          </div>
        )}

        {/* Enhanced premium features banner */}
        {!isProOrHigher && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner
              title="Unlock premium timer features"
              status="info"
              onDismiss={() => { }}
            >
              Upgrade to Pro for <strong>unlimited timers</strong>, <strong>premium themes</strong>, <strong>scheduled start times</strong>.
              <br />
              <Button variant="plain" url="/app/pricing">View pricing plans</Button>
            </Banner>
          </div>
        )}

        <div style={{ display: 'flex', gap: '2rem' }}>
          {/* Left Panel - Configuration */}
          <div style={{ flex: '1', maxWidth: '500px' }}>
            <Card>
              <Box>
                {/* Tabs */}
                <Tabs tabs={tabs} selected={activeTab} onSelect={handleTabChange} />

                {/* Tab Content */}
                <Box padding="500">
                  {getTabContent()}

                  <Divider />

                  {/* Continue Button with enhanced restrictions */}
                  <Box paddingBlockStart="500">
                    <Button
                      fullWidth
                      variant="primary"
                      size="large"
                      onClick={handleContinueClick}
                      disabled={!canCreateNewTimer && !isEditing}
                    >
                      {getContinueButtonText()}
                    </Button>
                    {!canCreateNewTimer && !isEditing && (
                      <Text variant="bodySm" tone="subdued" alignment="center">
                        <br />
                        Upgrade your plan to create more timers
                      </Text>
                    )}
                  </Box>
                </Box>
              </Box>
            </Card>
          </div>

          {/* Right Panel - Live Timer Preview */}
          <div style={{ flex: '1.2' }}>
            <div style={{
              position: 'sticky',
              top: '20px',
              maxHeight: 'calc(100vh - 40px)',
              overflowY: 'auto'
            }}>
              {/* Discount Timer Banner */}
              <div style={{ marginBottom: '1rem' }}>
                <Banner status="info">
                  If you want to create a timer for a discount, you need to set the start and end dates to match those of the discount.
                </Banner>
              </div>
              <Card>
                <Box padding="100" style={{ textAlign: 'center', minHeight: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {/* Replace the entire timer preview section with this */}
                  <div style={{ ...cardStyleMemo, minWidth: '400px', fontFamily: getFontFamilyValue(fontFamily) }}>
                    {hasExpired && onceEnds === 'expired' ? (
                      // Show only the expired message in larger font
                      <Box>
                        <div style={{
                          fontSize: `${titleSize}px`,
                          color: `#${titleColor}`,
                          fontFamily: getFontFamilyValue(fontFamily),
                          margin: 0,
                          lineHeight: '1.2',
                          fontWeight: 'bold'
                        }}>
                          {expiredMessage}
                        </div>
                      </Box>
                    ) : (
                      // Show normal timer content
                      <>
                        <Box paddingBlockEnd="300" style={{ marginBottom: `${headingBottomSpacing}px` }}>
                          <h2 style={{
                            fontSize: `${titleSize}px`,
                            color: `#${titleColor}`,
                            fontFamily: getFontFamilyValue(fontFamily),
                            margin: 0,
                            lineHeight: '1.2',
                            fontWeight: 'bold'
                          }}>
                            {title}
                          </h2>
                        </Box>
                        <Box paddingBlockEnd="100" style={{ marginBottom: `${subheadingBottomSpacing}px` }}>
                          <p style={{
                            fontSize: `${subheadingSize}px`,
                            color: `#${subheadingColor}`,
                            fontFamily: getFontFamilyValue(fontFamily),
                            margin: 0,
                            lineHeight: '1.3'
                          }}>
                            {subheading}
                          </p>
                        </Box>
                        <Box paddingBlockEnd="100">
                          {/* Timer display with optional background */}
                          <div style={{
                            display: 'inline-block',
                            background: showNumberBox ? `rgba(${parseInt(numberBoxColor.substring(0, 2), 16)}, ${parseInt(numberBoxColor.substring(2, 4), 16)}, ${parseInt(numberBoxColor.substring(4, 6), 16)}, ${parseInt(numberBoxOpacity) / 100})` : 'transparent',
                            padding: showNumberBox ? '12px 20px' : '0',
                            borderRadius: showNumberBox ? `${numberBoxRadius}px` : '15'
                          }}>
                            <div style={{
                              display: 'flex',
                              justifyContent: 'center',
                              alignItems: 'baseline',
                              gap: `${elementGap}px`,
                              fontFamily: getFontFamilyValue(fontFamily)
                            }}>
                              {/* Days */}
                              <div style={{ textAlign: 'center' }}>
                                <div style={{
                                  fontSize: `${timerSize}px`,
                                  fontWeight: 'bold',
                                  color: `#${timerColor}`,
                                  letterSpacing: '2px',
                                  lineHeight: '1.2',
                                  marginBottom: '4px'
                                }}>
                                  {timeLeft.days}
                                </div>
                                <div style={{
                                  fontSize: `${legendSize}px`,
                                  color: `#${legendColor}`,
                                  fontWeight: '500',
                                  textTransform: 'uppercase',
                                  letterSpacing: '1px'
                                }}>
                                  {timerLabels.days}
                                </div>
                              </div>

                              {/* Colon separator */}
                              <div style={{
                                fontSize: `${timerSize}px`,
                                fontWeight: 'bold',
                                color: `#${timerColor}`,
                                lineHeight: '1.2',
                                paddingBottom: `${parseInt(legendSize) + 4}px`
                              }}>
                                :
                              </div>

                              {/* Hours */}
                              <div style={{ textAlign: 'center' }}>
                                <div style={{
                                  fontSize: `${timerSize}px`,
                                  fontWeight: 'bold',
                                  color: `#${timerColor}`,
                                  letterSpacing: '2px',
                                  lineHeight: '1.2',
                                  marginBottom: '4px'
                                }}>
                                  {timeLeft.hours}
                                </div>
                                <div style={{
                                  fontSize: `${legendSize}px`,
                                  color: `#${legendColor}`,
                                  fontWeight: '500',
                                  textTransform: 'uppercase',
                                  letterSpacing: '1px'
                                }}>
                                  {timerLabels.hours}
                                </div>
                              </div>

                              {/* Colon separator */}
                              <div style={{
                                fontSize: `${timerSize}px`,
                                fontWeight: 'bold',
                                color: `#${timerColor}`,
                                lineHeight: '1.2',
                                paddingBottom: `${parseInt(legendSize) + 4}px`
                              }}>
                                :
                              </div>

                              {/* Minutes */}
                              <div style={{ textAlign: 'center' }}>
                                <div style={{
                                  fontSize: `${timerSize}px`,
                                  fontWeight: 'bold',
                                  color: `#${timerColor}`,
                                  letterSpacing: '2px',
                                  lineHeight: '1.2',
                                  marginBottom: '4px'
                                }}>
                                  {timeLeft.minutes}
                                </div>
                                <div style={{
                                  fontSize: `${legendSize}px`,
                                  color: `#${legendColor}`,
                                  fontWeight: '500',
                                  textTransform: 'uppercase',
                                  letterSpacing: '1px'
                                }}>
                                  {timerLabels.minutes}
                                </div>
                              </div>

                              {/* Colon separator */}
                              <div style={{
                                fontSize: `${timerSize}px`,
                                fontWeight: 'bold',
                                color: `#${timerColor}`,
                                lineHeight: '1.2',
                                paddingBottom: `${parseInt(legendSize) + 4}px`
                              }}>
                                :
                              </div>

                              {/* Seconds */}
                              <div style={{ textAlign: 'center' }}>
                                <div style={{
                                  fontSize: `${timerSize}px`,
                                  fontWeight: 'bold',
                                  color: `#${timerColor}`,
                                  letterSpacing: '2px',
                                  lineHeight: '1.2',
                                  marginBottom: '4px'
                                }}>
                                  {timeLeft.seconds}
                                </div>
                                <div style={{
                                  fontSize: `${legendSize}px`,
                                  color: `#${legendColor}`,
                                  fontWeight: '500',
                                  textTransform: 'uppercase',
                                  letterSpacing: '1px'
                                }}>
                                  {timerLabels.seconds}
                                </div>
                              </div>
                            </div>
                          </div>
                        </Box>
                      </>
                    )}
                  </div>
                </Box>
              </Card>

              {/* Setup Instructions - Moved from Setup Tab */}
              <Box paddingBlockStart="400">
                <Card>
                  <Box padding="400">
                    <Text variant="headingMd" as="h3">Setup Instructions</Text>

                    {timerId ? (
                      <BlockStack gap="400">
                        <BlockStack gap="200">
                          <Text variant="headingSm" as="h4">Your Timer ID</Text>
                          <div style={{ position: 'relative' }}>
                            <TextField
                              label="Timer ID"
                              labelHidden
                              value={timerId}
                              readOnly
                              autoComplete="off"
                              helpText="Use this ID in your theme editor"
                              connectedRight={
                                <Button
                                  onClick={() => copyTimerIdToClipboard(timerId)}
                                  variant="primary"
                                >
                                  Copy
                                </Button>
                              }
                            />
                          </div>
                        </BlockStack>

                        <BlockStack gap="200">
                          <Text variant="headingSm" as="h4">How to Add Timer to Your Store</Text>
                          <div style={{
                            background: '#f6f6f7',
                            padding: '16px',
                            borderRadius: '8px',
                            border: '1px solid #e1e1e1'
                          }}>
                            <Text variant="bodySm" as="div">
                              <ol style={{ paddingLeft: '20px', margin: 0 }}>
                                <li style={{ marginBottom: '8px' }}>The theme editor opened automatically with your timer ready to add</li>
                                <li style={{ marginBottom: '8px' }}>Add the <strong>"Countdown Timer"</strong> app block to any section</li>
                                <li style={{ marginBottom: '8px' }}>Your Timer ID is automatically applied</li>
                                <li>Save your theme to make it live</li>
                              </ol>
                            </Text>
                          </div>
                        </BlockStack>
                      </BlockStack>
                    ) : (
                      <div style={{
                        background: '#fff3cd',
                        padding: '16px',
                        marginTop: '12px',
                        borderRadius: '8px',
                        border: '1px solid #ffeaa7'
                      }}>
                        <Text variant="bodySm" tone="subdued">
                          Setup instructions will appear here after you publish your timer.
                        </Text>
                      </div>
                    )}
                  </Box>
                </Card>
              </Box>
            </div>
          </div>
        </div>
      </Page>
    </Frame>
  );
}