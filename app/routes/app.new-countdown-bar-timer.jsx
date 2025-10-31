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
  Checkbox,
  Toast,
  Frame,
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

const getTodayString = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0'); // Months are 0-indexed
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getSevenDaysLaterString = () => {
  const today = new Date();
  const sevenDaysLater = new Date(today);
  sevenDaysLater.setDate(today.getDate() + 7);

  const year = sevenDaysLater.getFullYear();
  const month = String(sevenDaysLater.getMonth() + 1).padStart(2, '0');
  const day = String(sevenDaysLater.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Enhanced loader with edit/duplicate support
export const loader = async ({ request }) => {
  const planData = await getActivePlan(request);
  console.log("🧠 Plan fetched in loader:", planData);

  const { session } = await authenticate.admin(request);
  const SHOPIFY_PRODUCT_BUNDLING_ID = process.env.SHOPIFY_PRODUCT_BUNDLING_ID;

  const url = new URL(request.url);
  const editTimerId = url.searchParams.get('edit');

  let existingConfig = null;
  let isEditing = false;

  // If editing existing timer, fetch its configuration
  if (editTimerId) {
    try {
      const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_bars&key=${editTimerId}`, {
        headers: {
          'X-Shopify-Access-Token': session.accessToken,
        },
      });

      if (response.ok) {
        const data = await response.json();
        if (data.metafields && data.metafields.length > 0) {
          existingConfig = JSON.parse(data.metafields[0].value);
          isEditing = true;
          console.log('Loaded existing timer bar config:', existingConfig);
        }
      }
    } catch (error) {
      console.error('Error fetching existing timer bar:', error);
    }
  }

  // Get current timer count for plan limit checks
  let currentTimerCount = 0;
  try {
    const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_bars&limit=250`, {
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

  // Check if user can create new timer bar (if not editing)
  const timerLimitCheck = !isEditing ? canCreateTimer(planData, currentTimerCount) : { allowed: true };

  return json({
    session,
    SHOPIFY_PRODUCT_BUNDLING_ID,
    planData: planData, // Changed from planData to planData for consistency
    existingConfig,
    editTimerId,
    isEditing,
    currentTimerCount,
    timerLimitCheck
  });
};

// Updated action with unique timer ID support
export const action = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const planData = await getActivePlan(request);

  const formData = await request.formData();
  const timerBarData = formData.get('timerBarData');
  const timerId = formData.get('timerId');
  const isDraft = formData.get('isDraft') === 'true';
  const isEditing = !!timerId;

  // ✅ Parse timer data first
  const parsedTimerData = JSON.parse(timerBarData);

  // ✅ Add status based on isDraft flag
  parsedTimerData.status = isDraft ? 'draft' : 'published';

  // Check timer limit for new timer bars
  if (!isEditing) {
    // Get current timer bar count
    const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_bars&limit=250`, {
      headers: {
        'X-Shopify-Access-Token': session.accessToken,
      },
    });

    if (response.ok) {
      const data = await response.json();
      const currentTimerCount = data.metafields ? data.metafields.length : 0;

      // Use the plan limits utility for bar timers
      const timerCheck = canCreateTimer(planData, currentTimerCount);

      if (!timerCheck.allowed) {
        const suggestion = getUpgradeSuggestion(planData.tier, 'bar timers');
        return json({
          success: false,
          error: `Timer bar limit reached. ${formatLimitText(planData, 'bar_timers')}. ${suggestion ? suggestion.message : 'Please upgrade your plan.'}`,
          limitReached: true,
          currentPlan: planData.tier,
          suggestedPlan: suggestion?.suggestedPlan
        }, { status: 403 });
      }
    }
  }

  // Generate unique timer ID
  const currentTimerId = timerId || `bar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  try {
    // Use unique key for each timer bar in countdown_bars namespace
    const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': session.accessToken,
      },
      body: JSON.stringify({
        metafield: {
          namespace: 'countdown_bars', // Changed from countdown_bar
          key: currentTimerId, // Use unique timer ID as key
          value: JSON.stringify(parsedTimerData),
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
    console.log('Bar timer metafield created successfully:', result);
    return json({
      success: true,
      metafield: result.metafield,
      timerId: currentTimerId, // Return the timer ID
      isDraft: isDraft
    });

  } catch (error) {
    console.error('Error creating bar timer metafield:', error);
    return json({ success: false, error: error.message }, { status: 500 });
  }
};

export default function TimerBarConfigLayout() {
  const {
    session,
    SHOPIFY_PRODUCT_BUNDLING_ID,
    planData,
    existingConfig,
    editTimerId,
    isEditing,
    currentTimerCount,
    timerLimitCheck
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
  console.log("🔓 isPro =", isPro);
  console.log("📝 isEditing =", isEditing);
  console.log("📋 configToLoad =", configToLoad);

  const [activeTab, setActiveTab] = useState(0);

  // Add timer ID state
  const [timerId, setTimerId] = useState(editTimerId || null);
  const [isNewTimer, setIsNewTimer] = useState(!isEditing);

  // State for fixed timer preview
  const [previewFixedEndTime, setPreviewFixedEndTime] = useState(null);

  // Initialize state with existing config if available
  const [timerName, setTimerName] = useState(configToLoad?.timerName || 'Timer Bar');
  const [message, setMessage] = useState(configToLoad?.message || 'Limited Time Offer!');
  const [timerType, setTimerType] = useState(configToLoad?.timerType || 'countdown');
  const [timerStarts, setTimerStarts] = useState(configToLoad?.timerStarts || 'now');

  // NEW: State for start date and time
  const [startDate, setStartDate] = useState(configToLoad?.startDate || getTodayString());
  const [startHour, setStartHour] = useState(configToLoad?.startHour || '12');
  const [startMinute, setStartMinute] = useState(configToLoad?.startMinute || '00');
  const [startAmPm, setStartAmPm] = useState(configToLoad?.startAmPm || 'AM');

  const [endDate, setEndDate] = useState(configToLoad?.endDate || getSevenDaysLaterString());
  const [hour, setHour] = useState(configToLoad?.hour || '12');
  const [minute, setMinute] = useState(configToLoad?.minute || '00');
  const [amPm, setAmPm] = useState(configToLoad?.amPm || 'PM');
  const [onceEnds, setOnceEnds] = useState(configToLoad?.onceEnds || 'hide');
  const [fixedMinutes, setFixedMinutes] = useState(configToLoad?.fixedMinutes || '30');

  // Design tab state with existing config
  const [template, setTemplate] = useState(configToLoad?.template || 'custom');
  const [barHeight, setBarHeight] = useState(configToLoad?.barHeight || '60');
  const [backgroundType, setBackgroundType] = useState(configToLoad?.backgroundType || 'single-color');
  const [backgroundColor, setBackgroundColor] = useState(configToLoad?.backgroundColor || '1f2937');
  const [gradientAngle, setGradientAngle] = useState(configToLoad?.gradientAngle || '90');
  const [firstGradientColor, setFirstGradientColor] = useState(configToLoad?.firstGradientColor || '667eea');
  const [secondGradientColor, setSecondGradientColor] = useState(configToLoad?.secondGradientColor || '764ba2');
  const [textColor, setTextColor] = useState(configToLoad?.textColor || 'ffffff');
  const [timerColor, setTimerColor] = useState(configToLoad?.timerColor || 'fbbf24');
  const [fontSize, setFontSize] = useState(configToLoad?.fontSize || '16');
  const [timerSize, setTimerSize] = useState(configToLoad?.timerSize || '18');
  const [fontFamily, setFontFamily] = useState(configToLoad?.fontFamily || 'system-ui');
  const [showCloseButton, setShowCloseButton] = useState(configToLoad?.showCloseButton !== undefined ? configToLoad.showCloseButton : true);
  const [animationStyle, setAnimationStyle] = useState(configToLoad?.animationStyle || 'pulse');

  // Add new state for copy functionality
  const [copyToastActive, setCopyToastActive] = useState(false);
  const [copyButtonText, setCopyButtonText] = useState('Copy Timer Bar ID');

  // New Shop Now Button state with existing config
  const [showShopButton, setShowShopButton] = useState(configToLoad?.showShopButton || false);
  const [shopButtonText, setShopButtonText] = useState(configToLoad?.shopButtonText || 'Shop Now!');

  // Placement tab state with existing config
  const [productSelection, setProductSelection] = useState(configToLoad?.productSelection || 'all-products');
  const [displayPages, setDisplayPages] = useState(configToLoad?.displayPages || 'all-pages');
  const [barPosition, setBarPosition] = useState(configToLoad?.barPosition || 'fixed');

  const [toastActive, setToastActive] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [expiredMessage, setExpiredMessage] = useState(configToLoad?.expiredMessage || 'This offer has expired!');

  // Timer state for live preview
  const [timeLeft, setTimeLeft] = useState({
    days: '00',
    hours: '00',
    minutes: '00',
    seconds: '00'
  });

  // This effect will set/reset the end time for the preview of the fixed timer
  useEffect(() => {
    if (timerType === 'fixed' && timerStarts === 'now') {
      const newEndTime = Date.now() + parseInt(fixedMinutes, 10) * 60 * 1000;
      setPreviewFixedEndTime(newEndTime);
    }
  }, [timerType, fixedMinutes, timerStarts]); // Resets when type, minutes, or start type change

  // Enhanced theme presets with button colors
  const themePresets = {
    'urgent-red': {
      backgroundType: 'gradient',
      backgroundColor: 'dc2626',
      gradientAngle: '135',
      firstGradientColor: 'dc2626',
      secondGradientColor: 'ef4444',
      textColor: 'ffffff',
      timerColor: 'fbbf24',
      buttonColor: 'fbbf24'
    },
    'professional-blue': {
      backgroundType: 'gradient',
      backgroundColor: '1e40af',
      gradientAngle: '135',
      firstGradientColor: '1e40af',
      secondGradientColor: '3b82f6',
      textColor: 'ffffff',
      timerColor: 'ffffff',
      buttonColor: '60a5fa'
    },
    'success-green': {
      backgroundType: 'gradient',
      backgroundColor: '059669',
      gradientAngle: '135',
      firstGradientColor: '059669',
      secondGradientColor: '10b981',
      textColor: 'ffffff',
      timerColor: 'ffffff',
      buttonColor: '34d399'
    },
    'premium-black': {
      backgroundType: 'gradient',
      backgroundColor: '111827',
      gradientAngle: '135',
      firstGradientColor: '111827',
      secondGradientColor: '374151',
      textColor: 'f9fafb',
      timerColor: 'fbbf24',
      buttonColor: 'fbbf24'
    },
    'purple-glow': {
      backgroundType: 'gradient',
      backgroundColor: '5e4b8b',
      gradientAngle: '90',
      firstGradientColor: '5e4b8b',
      secondGradientColor: 'b084cc',
      textColor: 'ffffff',
      timerColor: 'ffffff',
      buttonColor: 'd2b7f0'
    },
    'pastel-gradient': {
      backgroundType: 'gradient',
      backgroundColor: 'fbc2eb',
      gradientAngle: '90',
      firstGradientColor: 'fbc2eb',
      secondGradientColor: 'a6c1ee',
      textColor: '333333',
      timerColor: 'ff5c95',
      buttonColor: 'f78fb3'
    },
    'minimal-light': {
      backgroundType: 'single-color',
      backgroundColor: 'ffffff',
      textColor: '222222',
      timerColor: '333333',
      buttonColor: '007bff'
    },
    'minty-fresh': {
      backgroundType: 'gradient',
      backgroundColor: 'a8edea',
      gradientAngle: '90',
      firstGradientColor: 'a8edea',
      secondGradientColor: 'fed6e3',
      textColor: '1b1b1b',
      timerColor: '008a6e',
      buttonColor: '00b894'
    },
    'urgent-dark': {
      backgroundType: 'single-color',
      backgroundColor: '000000',
      textColor: 'FF5E57',
      timerColor: 'FF5E57',
      buttonColor: 'FF5E57'
    },
    'ocean-blue': {
      backgroundType: 'gradient',
      backgroundColor: '667eea',
      gradientAngle: '135',
      firstGradientColor: '667eea',
      secondGradientColor: '764ba2',
      textColor: 'ffffff',
      timerColor: '4facfe',
      buttonColor: '4facfe'
    },
    'sunset-orange': {
      backgroundType: 'gradient',
      backgroundColor: 'ff9a9e',
      gradientAngle: '45',
      firstGradientColor: 'ff9a9e',
      secondGradientColor: 'fecfef',
      textColor: '2c2c2c',
      timerColor: 'ff6b6b',
      buttonColor: 'ff6b6b'
    },
    'neon-cyber': {
      backgroundType: 'gradient',
      backgroundColor: '0f0f23',
      gradientAngle: '45',
      firstGradientColor: '0f0f23',
      secondGradientColor: '1a1a2e',
      textColor: '00ff88',
      timerColor: 'ff389c',
      buttonColor: 'ff0080'
    },
    'golden-luxury': {
      backgroundType: 'gradient',
      backgroundColor: 'd4af37',
      gradientAngle: '135',
      firstGradientColor: 'd4af37',
      secondGradientColor: 'ffd700',
      textColor: '2c1810',
      timerColor: '8b4513',
      buttonColor: '8b4513'
    },
    'forest-green': {
      backgroundType: 'gradient',
      backgroundColor: '134e5e',
      gradientAngle: '90',
      firstGradientColor: '134e5e',
      secondGradientColor: '71b280',
      textColor: 'ffffff',
      timerColor: 'd3fecd',
      buttonColor: '2d5a27'
    },
    'rose-gold': {
      backgroundType: 'gradient',
      backgroundColor: 'f093fb',
      gradientAngle: '45',
      firstGradientColor: 'f093fb',
      secondGradientColor: 'f5576c',
      textColor: 'ffffff',
      timerColor: 'e91e63',
      buttonColor: 'e91e63'
    },
    'midnight-blue': {
      backgroundType: 'gradient',
      backgroundColor: '1e3c72',
      gradientAngle: '135',
      firstGradientColor: '1e3c72',
      secondGradientColor: '2a5298',
      textColor: 'ffffff',
      timerColor: '9ecbff',
      buttonColor: '4a90e2'
    },
    'neon-runner': {
      backgroundType: 'gradient',
      backgroundColor: '0a0a0a',
      gradientAngle: '90',
      firstGradientColor: '0a0a0a',
      secondGradientColor: '1a1a2e',
      textColor: '00ff88',
      timerColor: 'ff4d00',
      buttonColor: 'ff0080'
    },
    'fire-scroll': {
      backgroundType: 'gradient',
      backgroundColor: 'ff4e50',
      gradientAngle: '90',
      firstGradientColor: 'ff4e50',
      secondGradientColor: 'f9ca24',
      textColor: 'ffffff',
      timerColor: 'ff0f0f',
      buttonColor: 'ffa502'
    },
    'galaxy-drift': {
      backgroundType: 'gradient',
      backgroundColor: '667eea',
      gradientAngle: '90',
      firstGradientColor: '667eea',
      secondGradientColor: '764ba2',
      textColor: 'ffffff',
      timerColor: 'a8edea',
      buttonColor: 'a8edea'
    },
    'retro-wave': {
      backgroundType: 'gradient',
      backgroundColor: 'ff006e',
      gradientAngle: '90',
      firstGradientColor: 'ff006e',
      secondGradientColor: '8338ec',
      textColor: 'ffffff',
      timerColor: 'ffbe0b',
      buttonColor: 'ffbe0b'
    },
    'ocean-wave': {
      backgroundType: 'gradient',
      backgroundColor: '0077be',
      gradientAngle: '90',
      firstGradientColor: '0077be',
      secondGradientColor: '00a8cc',
      textColor: 'ffffff',
      timerColor: '90e0ef',
      buttonColor: '90e0ef'
    },
    'sunset-flow': {
      backgroundType: 'gradient',
      backgroundColor: 'ff9068',
      gradientAngle: '90',
      firstGradientColor: 'ff9068',
      secondGradientColor: 'fd746c',
      textColor: 'ffffff',
      timerColor: 'ffffff',
      buttonColor: 'f8b500'
    },
    'cyber-pulse': {
      backgroundType: 'gradient',
      backgroundColor: '0f3460',
      gradientAngle: '90',
      firstGradientColor: '0f3460',
      secondGradientColor: '16537e',
      textColor: '00d9ff',
      timerColor: 'fe6281',
      buttonColor: 'ff073a'
    },
    'emerald-stream': {
      backgroundType: 'gradient',
      backgroundColor: '134e5e',
      gradientAngle: '90',
      firstGradientColor: '134e5e',
      secondGradientColor: '71b280',
      textColor: 'ffffff',
      timerColor: '6cfed2',
      buttonColor: '88d8c0'
    },
    'cosmic-purple': {
      backgroundType: 'gradient',
      backgroundColor: '667eea',
      gradientAngle: '135',
      firstGradientColor: '667eea',
      secondGradientColor: '764ba2',
      textColor: 'ffffff',
      timerColor: 'e0e7ff',
      buttonColor: 'e0e7ff'
    }
  };

  // Tab definitions - Updated with Setup tab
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

  // Helper function to get font family value
  const getFontFamilyValue = useCallback((fontKey) => {
    switch (fontKey) {
      case 'system-ui':
        return 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      case 'helvetica':
        return '"Helvetica Neue", Helvetica, Arial, sans-serif';
      case 'georgia':
        return 'Georgia, serif';
      case 'courier':
        return '"Courier New", monospace';
      case 'verdana':
        return 'Verdana, Geneva, sans-serif';
      case 'trebuchet':
        return '"Trebuchet MS", sans-serif';
      case 'lucida':
        return '"Lucida Sans Unicode", sans-serif';
      case 'impact':
        return 'Impact, "Franklin Gothic Bold", sans-serif';
      case 'arial-black':
        return '"Arial Black", sans-serif';
      case 'comic-sans':
        return '"Comic Sans MS", cursive';
      case 'times':
        return '"Times New Roman", serif';
      case 'palatino':
        return '"Palatino Linotype", serif';
      case 'brush-script':
        return '"Brush Script MT", cursive';
      case 'bebas':
        return '"Bebas Neue", Impact, sans-serif';
      case 'oswald':
        return '"Oswald", Impact, sans-serif';
      case 'anton':
        return '"Anton", Impact, sans-serif';
      case 'roboto-condensed':
        return '"Roboto Condensed", sans-serif';
      case 'poppins':
        return '"Poppins", sans-serif';
      case 'ubuntu':
        return '"Ubuntu", sans-serif';
      case 'roboto':
        return '"Roboto", sans-serif';
      case 'orbitron':
        return '"Orbitron", monospace';
      case 'roboto-mono':
        return '"Roboto Mono", monospace';
      case 'dancing-script':
        return '"Dancing Script", cursive';
      case 'playfair':
        return '"Playfair Display", serif';
      case 'roboto-slab':
        return '"Roboto Slab", serif';
      case 'inter':
        return '"Inter", system-ui, -apple-system, sans-serif';
      case 'open-sans':
        return '"Open Sans", system-ui, -apple-system, sans-serif';
      case 'montserrat':
        return '"Montserrat", system-ui, -apple-system, sans-serif';
      case 'theme':
      default:
        return 'inherit';
    }
  }, []);

  const handleCopyTimerId = () => {
    if (!timerId) return;

    // Reset toast first to ensure re-render
    setCopyToastActive(false);

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(timerId)
        .then(() => {
          setCopyButtonText('Copied!');
          setCopyToastActive(true);
          setTimeout(() => {
            setCopyButtonText('Copy Timer Bar ID');
          }, 2000);
        })
        .catch((error) => {
          console.error('Failed to copy to clipboard:', error);
          setCopyButtonText('Failed to copy');
          setCopyToastActive(true);
          setTimeout(() => {
            setCopyButtonText('Copy Timer Bar ID');
          }, 2000);
        });
    } else {
      // Fallback method
      try {
        const textArea = document.createElement('textarea');
        textArea.value = timerId;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        const successful = document.execCommand('copy');
        document.body.removeChild(textArea);

        if (successful) {
          setCopyButtonText('Copied!');
        } else {
          setCopyButtonText('Failed to copy');
        }
        setCopyToastActive(true);
        setTimeout(() => {
          setCopyButtonText('Copy Timer Bar ID');
        }, 2000);
      } catch (fallbackError) {
        console.error('Fallback copy failed:', fallbackError);
        setCopyButtonText('Failed to copy');
        setCopyToastActive(true);
        setTimeout(() => {
          setCopyButtonText('Copy Timer Bar ID');
        }, 2000);
      }
    }
  };


  // Memoize the timer calculation function
  const calculateTimeLeft = useCallback(() => {
    // If timer is scheduled, don't show countdown in preview
    if (timerStarts === 'scheduled') {
      return { days: '00', hours: '00', minutes: '00', seconds: '00' };
    }

    if (timerType === 'fixed') {
      if (!previewFixedEndTime) {
        return { days: '00', hours: '00', minutes: '00', seconds: '00' };
      }

      const difference = previewFixedEndTime - Date.now();

      if (difference > 0) {
        const days = Math.floor(difference / (1000 * 60 * 60 * 24));
        const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((difference % (1000 * 60)) / 1000);

        return {
          days: days.toString().padStart(2, '0'),
          hours: hours.toString().padStart(2, '0'),
          minutes: minutes.toString().padStart(2, '0'),
          seconds: seconds.toString().padStart(2, '0')
        };
      } else {
        return { days: '00', hours: '00', minutes: '00', seconds: '00' };
      }
    } else { // 'countdown' timer type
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
          seconds: seconds.toString().padStart(2, '0')
        };
      } else {
        return { days: '00', hours: '00', minutes: '00', seconds: '00' };
      }
    }
  }, [endDate, hour, minute, amPm, timerType, timerStarts, previewFixedEndTime]);

  // Live timer effect
  useEffect(() => {
    const timer = setInterval(() => {
      // For fixed timer preview, check if it needs to be restarted
      if (timerType === 'fixed' && timerStarts === 'now' && previewFixedEndTime && Date.now() > previewFixedEndTime) {
        // Restart the timer for the preview
        setPreviewFixedEndTime(Date.now() + parseInt(fixedMinutes, 10) * 60 * 1000);
      }
      setTimeLeft(calculateTimeLeft());
    }, 1000);

    return () => clearInterval(timer);
  }, [calculateTimeLeft, timerType, fixedMinutes, previewFixedEndTime, timerStarts]);


  // Event handlers

  const handleBarPositionChange = (checked, id) => {
    if (checked) setBarPosition(id);
  };

  const handleTimerTypeChange = (checked, id) => {
    if (checked) setTimerType(id);
  };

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

  const handleBackgroundTypeChange = (checked, id) => {
    if (checked) setBackgroundType(id);
  };

  const handleProductSelectionChange = (checked, id) => {
    if (checked) setProductSelection(id);
  };

  const handleDisplayPagesChange = (checked, id) => {
    if (checked) setDisplayPages(id);
  };

  const handleShowCloseButtonChange = (checked) => {
    setShowCloseButton(checked);
  };

  const handleShowShopButtonChange = (checked) => {
    setShowShopButton(checked);
  };

  // Handle template change with plan restrictions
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
      setBackgroundType(preset.backgroundType || 'single-color');
      setBackgroundColor(preset.backgroundColor);

      if (preset.backgroundType === 'gradient') {
        setGradientAngle(preset.gradientAngle || '135');
        setFirstGradientColor(preset.firstGradientColor);
        setSecondGradientColor(preset.secondGradientColor);
      }

      // Apply colors
      setTextColor(preset.textColor);
      setTimerColor(preset.timerColor);
    }
  };

  // Get button color from current theme
  const getButtonColor = () => {
    if (template !== 'custom' && themePresets[template]) {
      return themePresets[template].buttonColor;
    }
    return timerColor; // Default to timer color
  };

  // FIXED: Updated barStyleMemo in your React component
  const barStyleMemo = useMemo(() => {
    const baseStyle = {
      // Enhanced professional styling
      padding: '18px 28px',
      borderRadius: '0', // FIXED: Remove border radius for flush appearance
      fontFamily: getFontFamilyValue(fontFamily),
      color: `#${textColor}`,
      boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
      margin: '0', // FIXED: Remove all margins
      width: '100%',
      boxSizing: 'border-box',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
      zIndex: 1000,
      fontWeight: '500',
      lineHeight: '1.4',
      minHeight: `${barHeight}px`
    };

    // Apply background based on type
    if (backgroundType === 'single-color') {
      baseStyle.backgroundColor = `#${backgroundColor}`;
    } else if (backgroundType === 'gradient') {
      baseStyle.background = `linear-gradient(${gradientAngle}deg, #${firstGradientColor}, #${secondGradientColor})`;
    }

    // Enhanced animations
    if (animationStyle === 'pulse') {
      baseStyle.animation = 'pulseEnhanced 2s ease-in-out infinite alternate';
    } else if (animationStyle === 'slide') {
      baseStyle.animation = 'slideInEnhanced 0.6s ease-out';
    }

    return baseStyle;
  }, [backgroundType, backgroundColor, gradientAngle, firstGradientColor, secondGradientColor, textColor, barHeight, fontFamily, animationStyle, getFontFamilyValue]);

  const timerStyleMemo = useMemo(() => ({
    fontFamily: 'monospace',
    fontWeight: 'bold',
    fontSize: `${timerSize}px`,
    color: `#${timerColor}`,
    letterSpacing: '2px',
    padding: '8px 12px',
    background: 'rgba(255, 255, 255, 0.1)',
    borderRadius: '6px',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    backdropFilter: 'blur(5px)',
    whiteSpace: 'nowrap',
    flexShrink: '0'
  }), [timerColor, timerSize]);

  const buttonStyleMemo = useMemo(() => ({
    background: `#${getButtonColor()}`,
    color: 'white',
    padding: '10px 20px',
    borderRadius: '6px',
    fontWeight: 'bold',
    fontSize: '14px',
    border: 'none',
    cursor: 'pointer',
    textDecoration: 'none',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    whiteSpace: 'nowrap',
    flexShrink: '0',
    transition: 'all 0.3s ease',
    boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
  }), [getButtonColor]);

  // Content Tab
  const ContentTab = useMemo(() => (
    <BlockStack gap="500">
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Timer Bar Name</Text>
        <TextField
          label="Timer bar name"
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

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Message</Text>
        <TextField
          label="Message"
          labelHidden
          value={message}
          onChange={setMessage}
          autoComplete="off"
          placeholder="Limited Time Offer!"
        />
        <Text variant="bodySm" tone="subdued">
          The main message displayed in the timer bar
        </Text>
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Bar Position</Text>
        <BlockStack gap="400">
          <RadioButton
            label="Fixed at top"
            helpText="Bar stays at the top of the viewport even when scrolling (maximum visibility)"
            checked={barPosition === 'fixed'}
            id="bar-pos-fixed"
            name="barPosition"
            onChange={(checked) => handleBarPositionChange(checked, 'fixed')}
          />
        </BlockStack>
      </BlockStack>

      <Divider />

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
            id="timer-type-fixed"
            name="timerType"
            onChange={(checked) => handleTimerTypeChange(checked, 'fixed')}
          />
        </BlockStack>
      </BlockStack>

      <Divider />

      {/* Timer starts */}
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

          {/* Conditional scheduled start fields */}
          {timerStarts === 'scheduled' && isProOrHigher && (
            <Box paddingBlockStart="400" paddingInlineStart="400">
              <BlockStack gap="300">
                <Text variant="headingSm" as="h4">Scheduled start date and time</Text>
                <TextField
                  label="Start Date"
                  value={startDate}
                  onChange={setStartDate}
                  type="date"
                  autoComplete="off"
                />
                <InlineStack gap="300" align="end">
                  <div style={{ flex: 1 }}>
                    <TextField
                      label="Hour"
                      value={startHour}
                      onChange={setStartHour}
                      type="number"
                      min="1"
                      max="12"
                      autoComplete="off"
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <TextField
                      label="Minute"
                      value={startMinute}
                      onChange={setStartMinute}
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
                      value={startAmPm}
                      onChange={setStartAmPm}
                    />
                  </div>
                </InlineStack>
                <Text variant="bodySm" tone="subdued">
                  The timer bar will only appear on your store after this scheduled start time
                </Text>
              </BlockStack>
            </Box>
          )}
        </BlockStack>
      </BlockStack>

      <Divider />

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
        </BlockStack>
      ) : (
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
        </BlockStack>
      )}

      <Divider />

      {/* Once it ends */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Once it ends</Text>
        <Select
          label="Once it ends action"
          labelHidden
          options={[
            { label: 'Hide timer bar', value: 'hide' },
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
              placeholder="This offer has expired!"
              helpText="This message will be shown when the timer reaches zero"
              autoComplete="off"
            />
          </BlockStack>
        )}
      </BlockStack>
    </BlockStack>
  ), [timerName, message, timerType, timerStarts, endDate, hour, minute, amPm, fixedMinutes, onceEnds, isProOrHigher, barPosition, startDate, startHour, startMinute, startAmPm]);

  // Free/Pro theme options configuration
  const freeLimit = 3; // Only first 4 themes are free
  const themeOptions = [
    { label: 'Custom Colors', value: 'custom' },
    { label: 'Minimal Light', value: 'minimal-light' },
    { label: 'Professional Blue', value: 'professional-blue' },
    // Pro themes start here
    { label: 'Urgent Red', value: 'urgent-red' },
    { label: 'Success Green', value: 'success-green' },
    { label: 'Premium Black', value: 'premium-black' },
    { label: 'Purple Glow', value: 'purple-glow' },
    { label: 'Pastel Gradient', value: 'pastel-gradient' },
    { label: 'Minimal Light', value: 'minimal-light' },
    { label: 'Minty Fresh', value: 'minty-fresh' },
    { label: 'Urgent Dark', value: 'urgent-dark' },
    { label: 'Ocean Blue', value: 'ocean-blue' },
    { label: 'Sunset Orange', value: 'sunset-orange' },
    { label: 'Neon Cyber', value: 'neon-cyber' },
    { label: 'Golden Luxury', value: 'golden-luxury' },
    { label: 'Forest Green', value: 'forest-green' },
    { label: 'Rose Gold', value: 'rose-gold' },
    { label: 'Midnight Blue', value: 'midnight-blue' },
    { label: 'Neon Runner', value: 'neon-runner' },
    { label: 'Fire Scroll', value: 'fire-scroll' },
    { label: 'Galaxy Drift', value: 'galaxy-drift' },
    { label: 'Retro Wave', value: 'retro-wave' },
    { label: 'Ocean Wave', value: 'ocean-wave' },
    { label: 'Sunset Flow', value: 'sunset-flow' },
    { label: 'Cyber Pulse', value: 'cyber-pulse' },
    { label: 'Emerald Stream', value: 'emerald-stream' },
    { label: 'Cosmic Purple', value: 'cosmic-purple' }
  ];

  // Enhanced theme options with plan restrictions
  const themeOptionsWithLock = themeOptions.map((option, index) => {
    const themeCheck = canUseTheme(planData.tier, index);
    return {
      ...option,
      disabled: !themeCheck.allowed,
    };
  });

  // Design Tab
  // Add this near other plan checks around line 200
  const canCustomizeDesignOptions = planData.tier === "Pro" || planData.tier === "Premium" || planData.tier === "Trial";
  const DesignTab = useMemo(() => (
    <BlockStack gap="500">
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Template</Text>
        <Select
          label="Template"
          labelHidden
          options={themeOptionsWithLock}
          value={template}
          onChange={handleTemplateChange}
        />
        {planData.tier === "Free" && (
          <Text variant="bodySm" tone="subdued">
            {formatLimitText(planData.tier, 'themes')}. <Button variant="plain" url="/app/pricing">Upgrade for all themes</Button>
          </Text>
        )}
        <Text variant="bodySm" tone="subdued">
          Bar will always display at the top of the page
        </Text>
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Shop Now Button</Text>
        <Checkbox
          label="Show Shop Now button"
          checked={showShopButton}
          onChange={handleShowShopButtonChange}
        />

        {showShopButton && (
          <BlockStack gap="300">
            <TextField
              label="Button Text"
              value={shopButtonText}
              onChange={setShopButtonText}
              autoComplete="off"
              placeholder="Shop Now!"
            />
            <Text variant="bodySm" tone="subdued">
              Button will link to your all products page (/collections/all)
            </Text>
          </BlockStack>
        )}
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Bar Height</Text>
        <TextField
          label="Bar height"
          labelHidden
          value={barHeight}
          onChange={setBarHeight}
          suffix="px"
          type="number"
          min="40"
          max="120"
          autoComplete="off"
        />
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Background</Text>
        <BlockStack gap="400">
          <RadioButton
            label="Single color background"
            checked={backgroundType === 'single-color'}
            id="single-color"
            name="backgroundType"
            onChange={handleBackgroundTypeChange}
          />
          {backgroundType === 'single-color' && (
            <ModernColorPicker
              value={backgroundColor}
              onChange={setBackgroundColor}
              label="Background"
              disabled={!canCustomizeDesignOptions}
            />
          )}

          <RadioButton
            label="Gradient background"
            checked={backgroundType === 'gradient'}
            id="gradient"
            name="backgroundType"
            onChange={handleBackgroundTypeChange}
            disabled={!canCustomizeDesignOptions}
          />

          {backgroundType === 'gradient' && (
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
              <Text variant="bodySm" tone="subdued">First gradient color</Text>
              <ModernColorPicker
                value={firstGradientColor}
                onChange={setFirstGradientColor}
                label="First Color"
                disabled={!canCustomizeDesignOptions}
              />
              <Text variant="bodySm" tone="subdued">Second gradient color</Text>
              <ModernColorPicker
                value={secondGradientColor}
                onChange={setSecondGradientColor}
                label="Second Color"
                disabled={!canCustomizeDesignOptions}
              />
            </BlockStack>
          )}
        </BlockStack>
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Colors</Text>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Text Color</Text>
          <ModernColorPicker
            value={textColor}
            onChange={setTextColor}
            label="Text"
            disabled={!canCustomizeDesignOptions}
          />
        </BlockStack>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Timer Color</Text>
          <ModernColorPicker
            value={timerColor}
            onChange={setTimerColor}
            label="Timer"
            disabled={!canCustomizeDesignOptions}
          />
        </BlockStack>
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Typography</Text>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Font Family</Text>
          <Select
            label="Font"
            labelHidden
            options={[
              { label: 'Theme Default', value: 'theme' },
              { label: 'System UI', value: 'system-ui' },
              { label: 'Helvetica / Arial', value: 'helvetica' },
              { label: 'Georgia', value: 'georgia' },
              { label: 'Courier New', value: 'courier' },
              { label: 'Verdana', value: 'verdana' },
              { label: 'Trebuchet MS', value: 'trebuchet' },
              { label: 'Lucida Sans', value: 'lucida' },
              { label: 'Impact', value: 'impact' },
              { label: 'Arial Black', value: 'arial-black' },
              { label: 'Comic Sans MS', value: 'comic-sans' },
              { label: 'Times New Roman', value: 'times' },
              { label: 'Palatino', value: 'palatino' },
              { label: 'Brush Script', value: 'brush-script' },
              { label: 'Bebas Neue', value: 'bebas' },
              { label: 'Oswald', value: 'oswald' },
              { label: 'Anton', value: 'anton' },
              { label: 'Roboto Condensed', value: 'roboto-condensed' },
              { label: 'Poppins', value: 'poppins' },
              { label: 'Ubuntu', value: 'ubuntu' },
              { label: 'Roboto', value: 'roboto' },
              { label: 'Orbitron', value: 'orbitron' },
              { label: 'Roboto Mono', value: 'roboto-mono' },
              { label: 'Dancing Script', value: 'dancing-script' },
              { label: 'Playfair Display', value: 'playfair' },
              { label: 'Roboto Slab', value: 'roboto-slab' },
              { label: 'Inter', value: 'inter' },
              { label: 'Open Sans', value: 'open-sans' },
              { label: 'Montserrat', value: 'montserrat' }
            ]}
            value={fontFamily}
            onChange={setFontFamily}
            disabled={!canCustomizeDesignOptions} // Add this line
          />
          <Text variant="bodySm" tone="subdued">
            Theme fonts will apply when published to your store
          </Text>
        </BlockStack>

        <InlineStack gap="400" align="start">
          <BlockStack gap="200">
            <Text variant="headingSm" as="h4">Message Size</Text>
            <TextField
              label="Message size"
              labelHidden
              value={fontSize}
              onChange={setFontSize}
              suffix="px"
              type="number"
              autoComplete="off"
            />
          </BlockStack>
          <BlockStack gap="200">
            <Text variant="headingSm" as="h4">Timer Size</Text>
            <TextField
              label="Timer size"
              labelHidden
              value={timerSize}
              onChange={setTimerSize}
              suffix="px"
              type="number"
              autoComplete="off"
            />
          </BlockStack>
        </InlineStack>
      </BlockStack>

      <Divider />

      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Additional Options</Text>

        <BlockStack gap="200">
          <Text variant="headingSm" as="h4">Animation Style</Text>
          <Select
            label="Animation"
            labelHidden
            options={[
              { label: 'None', value: 'none' },
              { label: 'Pulse', value: 'pulse' },
              { label: 'Slide In', value: 'slide' }
            ]}
            value={animationStyle}
            onChange={setAnimationStyle}
            disabled={!canCustomizeDesignOptions} // Add this line
          />
        </BlockStack>

        <Checkbox
          label="Show close button"
          checked={showCloseButton}
          onChange={handleShowCloseButtonChange}
        />
      </BlockStack>
    </BlockStack>
  ), [template, barHeight, backgroundType, backgroundColor, gradientAngle, firstGradientColor, secondGradientColor, textColor, timerColor, fontFamily, fontSize, timerSize, animationStyle, showCloseButton, showShopButton, shopButtonText, themeOptionsWithLock, handleTemplateChange, canCustomizeDesignOptions, planData]);

  // Setup Tab Component - Similar to product page timer setup
  const SetupTab = useMemo(() => (
    <BlockStack gap="500">
      {/* Timer ID and Setup Instructions */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Timer Bar Setup Instructions</Text>

        {timerId ? (
          <BlockStack gap="400">
            <BlockStack gap="200">
              <Text variant="headingSm" as="h4">Your Timer Bar ID</Text>
              <TextField
                label="Timer Bar ID"
                labelHidden
                value={timerId}
                readOnly
                autoComplete="off"
                helpText="Copy this ID to use in your theme editor"
              />
              <Button
                onClick={handleCopyTimerId}
                size="slim"
                variant={copyButtonText === 'Copied!' ? 'primary' : 'secondary'}
              >
                {copyButtonText}
              </Button>
            </BlockStack>

            <BlockStack gap="200">
              <Text variant="headingSm" as="h4">How to Add Timer Bar to Your Store</Text>
              <div style={{
                background: '#f6f6f7',
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #e1e1e1'
              }}>
                <Text variant="bodySm" as="div">
                  <ol style={{ paddingLeft: '20px', margin: 0 }}>
                    <li style={{ marginBottom: '8px' }}>Click <strong>"Save & Publish"</strong> below to save your timer bar</li>
                    <li style={{ marginBottom: '8px' }}>In the theme editor that opens, add the <strong>"Countdown Bar"</strong> app block to the header section</li>
                    <li style={{ marginBottom: '8px' }}>In the block settings, paste your Timer Bar ID: <code style={{ background: '#fff', padding: '2px 4px', borderRadius: '3px', fontFamily: 'monospace' }}>{timerId}</code></li>
                    <li style={{ marginBottom: '8px' }}>The timer bar will automatically display at the top of your pages</li>
                    <li>Save your theme to make it live</li>
                  </ol>
                </Text>
              </div>
            </BlockStack>

            <BlockStack gap="200">
              <Text variant="headingSm" as="h4">Timer Bar Features</Text>
              <div style={{
                background: '#f0f8ff',
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #b3d9ff'
              }}>
                <Text variant="bodySm" as="div">
                  Your countdown bar includes:
                  <ul style={{ paddingLeft: '20px', margin: '8px 0 0 0' }}>
                    <li>Always displays at top of page</li>
                    <li>Responsive design for all devices</li>
                    <li>Real-time countdown updates</li>
                    <li>Optional close button</li>
                    <li>Optional Shop Now button</li>
                    <li>Smooth animations and effects</li>
                    <li>Full-width display across entire viewport</li>
                  </ul>
                </Text>
              </div>
            </BlockStack>
          </BlockStack>
        ) : (
          <div style={{
            background: '#fff3cd',
            padding: '16px',
            borderRadius: '8px',
            border: '1px solid #ffeaa7'
          }}>
            <Text variant="bodySm" tone="subdued">
              Save your timer bar configuration to get your unique Timer Bar ID and setup instructions.
            </Text>
          </div>
        )}
      </BlockStack>

      <Divider />

      {/* Additional Help */}
      <BlockStack gap="300">
        <Text variant="headingMd" as="h3">Need Help?</Text>
        <Text variant="bodySm" tone="subdued">
          If you're having trouble setting up your countdown timer bar, check our documentation or contact support.
        </Text>
        <InlineStack gap="200">
          <Button variant="secondary" size="slim">
            View Documentation
          </Button>
          <Button variant="secondary" size="slim">
            Contact Support
          </Button>
        </InlineStack>
      </BlockStack>
    </BlockStack>
  ), [timerId, copyButtonText, handleCopyTimerId]);

  const handleTabChange = (selectedTabIndex) => {
    setActiveTab(selectedTabIndex);
  };

  const getTabContent = () => {
    switch (activeTab) {
      case 0: return ContentTab;
      case 1: return DesignTab;
      case 2: return SetupTab;
      default: return ContentTab;
    }
  };

  const getContinueButtonText = () => {
    switch (activeTab) {
      case 0: return 'Continue to Design';
      case 1: return isEditing ? 'Update & Publish' : 'Save & Publish';
      default: return 'Continue';
    }
  };

  const handleContinueClick = () => {
    if (activeTab < 1) {
      setActiveTab(activeTab + 1);
    } else {
      handlePublishSimple();
    }
  };

  // Updated publish function to include shop button data and timer ID
  const handlePublishSimple = async () => {
    // Use existing timer ID if editing, otherwise generate new one
    const currentTimerId = timerId || `bar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    if (!timerId) {
      setTimerId(currentTimerId);
      setIsNewTimer(false);
    }

    const timerBarData = {
      // Add timer ID to the config
      timerId: currentTimerId,

      // ✅ Add published status
      status: 'published',

      // Basic info
      timerName: timerName,
      message: message,
      timerType: timerType,
      timerStarts: timerStarts,

      // Start date/time
      startDate: startDate,
      startHour: startHour,
      startMinute: startMinute,
      startAmPm: startAmPm,

      // Timer settings
      endDate: endDate,
      hour: hour,
      minute: minute,
      amPm: amPm,
      onceEnds: onceEnds,
      fixedMinutes: fixedMinutes,

      // Expired message field
      expiredMessage: expiredMessage,

      // Design settings
      template: template,
      barHeight: barHeight,
      backgroundType: backgroundType,
      backgroundColor: backgroundColor,
      gradientAngle: gradientAngle,
      firstGradientColor: firstGradientColor,
      secondGradientColor: secondGradientColor,
      textColor: textColor,
      timerColor: timerColor,
      fontSize: fontSize,
      timerSize: timerSize,
      fontFamily: fontFamily,
      showCloseButton: showCloseButton,
      animationStyle: animationStyle,

      // Shop Button settings
      showShopButton: showShopButton,
      shopButtonText: shopButtonText,

      // Placement settings
      productSelection: productSelection,
      displayPages: displayPages,
      barPosition: barPosition,

      // Metadata
      createdAt: isEditing ? (configToLoad?.createdAt || new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    console.log('Sending bar timer data with ID:', currentTimerId);

    // Submit to server action
    fetcher.submit(
      {
        timerBarData: JSON.stringify(timerBarData),
        timerId: currentTimerId,
        isDraft: 'false' // ✅ Mark as published
      },
      { method: 'POST' }
    );
  };

  const handleSaveDraft = async () => {
    // Use existing timer ID if editing, otherwise generate new one
    const currentTimerId = timerId || `bar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    if (!timerId) {
      setTimerId(currentTimerId);
      setIsNewTimer(false);
    }

    const timerBarData = {
      // Add timer ID to the config
      timerId: currentTimerId,

      // ✅ Add draft status
      status: 'draft',

      // Basic info
      timerName: timerName,
      message: message,
      timerType: timerType,
      timerStarts: timerStarts,

      // Start date/time
      startDate: startDate,
      startHour: startHour,
      startMinute: startMinute,
      startAmPm: startAmPm,

      // Timer settings
      endDate: endDate,
      hour: hour,
      minute: minute,
      amPm: amPm,
      onceEnds: onceEnds,
      fixedMinutes: fixedMinutes,

      // Expired message field
      expiredMessage: expiredMessage,

      // Design settings
      template: template,
      barHeight: barHeight,
      backgroundType: backgroundType,
      backgroundColor: backgroundColor,
      gradientAngle: gradientAngle,
      firstGradientColor: firstGradientColor,
      secondGradientColor: secondGradientColor,
      textColor: textColor,
      timerColor: timerColor,
      fontSize: fontSize,
      timerSize: timerSize,
      fontFamily: fontFamily,
      showCloseButton: showCloseButton,
      animationStyle: animationStyle,

      // Shop Button settings
      showShopButton: showShopButton,
      shopButtonText: shopButtonText,

      // Placement settings
      productSelection: productSelection,
      displayPages: displayPages,
      barPosition: barPosition,

      // Metadata
      createdAt: isEditing ? (configToLoad?.createdAt || new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    console.log('Saving timer bar as draft with ID:', currentTimerId);

    // Submit to server action with draft flag
    fetcher.submit(
      {
        timerBarData: JSON.stringify(timerBarData),
        timerId: currentTimerId,
        isDraft: 'true' // ✅ Mark as draft
      },
      { method: 'POST' }
    );
  };

  // Updated response handler
  useEffect(() => {
    if (fetcher.data) {
      if (fetcher.data.success) {
        console.log('✅ Bar timer data saved successfully!');
        const savedTimerId = fetcher.data.timerId;
        const isDraft = fetcher.data.isDraft;

        console.log('🎯 Saved Timer Bar ID:', savedTimerId);

        if (isDraft) {
          // ✅ Draft saved - show message but don't open theme editor
          setToastMessage(`✓ Draft saved! Timer Bar ID: ${savedTimerId}`);
          setToastActive(true);

          // Optionally navigate back to timers list or stay on page
          // navigate('/app/timers');
        } else {
          // ✅ Published - copy to clipboard and open theme editor
          if (navigator.clipboard) {
            navigator.clipboard.writeText(savedTimerId).then(() => {
              setToastMessage(`Timer bar published successfully! ID ${savedTimerId} copied to clipboard.`);
              setToastActive(true);
            }).catch(() => {
              setToastMessage(`Timer bar published successfully! ID: ${savedTimerId}`);
              setToastActive(true);
            });
          } else {
            setToastMessage(`Timer bar published successfully! ID: ${savedTimerId}`);
            setToastActive(true);
          }

          // Open theme editor targeting header section for timer bar
          const themeEditorUrl = `https://${session.shop}/admin/themes/current/editor?template=index&addAppBlockId=${SHOPIFY_PRODUCT_BUNDLING_ID}/countdown-bar&target=sectionGroup:header&timer_bar_id=${savedTimerId}`;

          console.log('🔗 Opening theme editor URL:', themeEditorUrl);

          window.open(themeEditorUrl, '_blank');
        }

      } else {
        console.error('❌ Failed to save bar timer data:', fetcher.data.error);

        // Show limit reached error with enhanced messaging
        if (fetcher.data.limitReached) {
          const suggestion = getUpgradeSuggestion(fetcher.data.currentPlan, 'timer bars');
          alert(`${fetcher.data.error}\n\n${suggestion ? `Consider upgrading to ${suggestion.suggestedPlan} plan for more features.` : ''}`);
          navigate('/app/pricing');
        }
      }
    }
  }, [fetcher.data, session.shop, SHOPIFY_PRODUCT_BUNDLING_ID, navigate]);

  // Add restriction banner for new timer bars on free plan
  // Check if user can create new timer bar (for UI restrictions)
  const isTrialActive = planData?.source === 'trial';
  const canCreateNewTimerBar = isEditing || timerLimitCheck.allowed || planData.tier === "Pro";

  return (
    <Frame>
      {toastActive && (
        <Toast
          content={toastMessage}
          onDismiss={() => setToastActive(false)}
          duration={5000}
        />
      )}
      {copyToastActive && (
        <Toast
          content="Timer Bar ID copied to clipboard!"
          onDismiss={() => setCopyToastActive(false)}
          duration={3000}
        />
      )}
      <Page
        title={timerName}
        subtitle={timerId ? `Timer Bar ID: ${timerId}` : "Timer Bar ID: Save or Publish to show timer bar ID"}
        breadcrumbs={[{ content: 'Timer Bars', url: '/app/timer-bars' }]}
        backAction={{
          content: 'Back to Timer Types',
          onAction: () => navigate('/app/new-timer'),
        }}
        primaryAction={{
          content: isEditing ? 'Update & Publish' : 'Save & Publish',
          variant: 'primary',
          onClick: handlePublishSimple,
          disabled: !canCreateNewTimerBar && !isEditing
        }}
        secondaryActions={[
          {
            content: 'Save as Draft',
            onClick: handleSaveDraft, // ✅ Changed from console.log to handleSaveDraft
            disabled: !canCreateNewTimerBar && !isEditing,
            loading: fetcher.state === 'submitting' // ✅ Show loading state
          }
        ]}
      >

        {/* Enhanced banner for plan restrictions */}
        {!canCreateNewTimerBar && !isEditing && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner
              title="Timer bar limit reached"
              status="critical"
            >
              {formatLimitText(planData.tier, 'bar_timers')}. You currently have {currentTimerCount} timer bars.
              <br />
              <Button variant="plain" url="/app/pricing">Upgrade to {getUpgradeSuggestion(planData.tier, 'timer bars')?.suggestedPlan || 'Pro'} plan</Button>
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
              title="Timer bar usage"
              status="info"
            >
              You're using {currentTimerCount} of {planLimits.maxBarTimers} available timer bars on the Free plan.
              <br />
              <Button variant="plain" onClick={() => navigate("/app/pricing")}>Upgrade now</Button>
            </Banner>
          </div>
        )}

        {/* Add banner for editing mode */}
        {isEditing && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner status="info">
              You are editing an existing timer bar. Changes will update the timer bar configuration.
            </Banner>
          </div>
        )}

        {/* Add banner for duplicate mode */}
        {duplicateConfig && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner status="success">
              Timer bar duplicated successfully! You can now modify the settings and save as a new timer bar.
            </Banner>
          </div>
        )}

        {/* Enhanced premium features banner */}
        {!isProOrHigher && (
          <div style={{ marginBottom: '1rem' }}>
            <Banner
              title="Unlock premium timer bar features"
              status="info"
              onDismiss={() => { }}
            >
              Upgrade to Pro for <strong>unlimited timer bars</strong>, <strong>premium themes</strong>, <strong>scheduled start times</strong>, and <strong>advanced customization options</strong>.
              <br />
              <Button variant="plain" url="/app/pricing">View pricing plans</Button>
            </Banner>
          </div>
        )}

        <style>
          {`
          @keyframes pulseEnhanced {
            from {
              box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
              transform: scale(1);
            }
            to {
              box-shadow: 0 4px 20px rgba(0, 0, 0, 0.25), 0 0 15px rgba(255, 255, 255, 0.1);
              transform: scale(1.005);
            }
          }
          @keyframes slideInEnhanced {
            from { 
              transform: translateY(-100%);
              opacity: 0;
            }
            to { 
              transform: translateY(0);
              opacity: 1;
            }
          }
        `}
        </style>

        <div style={{ display: 'flex', gap: '2rem' }}>
          {/* Left Panel - Configuration */}
          <div style={{ flex: '1', maxWidth: '500px' }}>
            <Card>
              <Box>
                <Tabs tabs={tabs} selected={activeTab} onSelect={handleTabChange} />

                <Box padding="500">
                  {getTabContent()}

                  <Divider />

                  <Box paddingBlockStart="500">
                    <Button
                      fullWidth
                      variant="primary"
                      size="large"
                      onClick={handleContinueClick}
                      disabled={!canCreateNewTimerBar && !isEditing}
                    >
                      {getContinueButtonText()}
                    </Button>
                    {!canCreateNewTimerBar && !isEditing && (
                      <Text variant="bodySm" tone="subdued" alignment="center">
                        <br />
                        Upgrade your plan to create more timer bars
                      </Text>
                    )}
                  </Box>
                </Box>
              </Box>
            </Card>
          </div>

          {/* Right Panel - Live Timer Bar Preview with Shop Button */}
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
                <Box padding="400">
                  <Text variant="headingMd" as="h3" alignment="center">Live Preview</Text>
                  <Box paddingBlockStart="400">
                    <div style={{
                      border: '2px dashed #ddd',
                      borderRadius: '8px',
                      padding: '20px',
                      minHeight: '200px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center'
                    }}>
                      <Text variant="bodySm" tone="subdued" alignment="center">
                        Preview of timer bar as it will appear on your website
                      </Text>
                      <Box paddingBlockStart="400">
                        <div style={barStyleMemo}>
                          {showCloseButton && (
                            <button style={{
                              position: 'absolute',
                              right: '28px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              background: 'rgba(255, 255, 255, 0.2)',
                              border: '1px solid rgba(255, 255, 255, 0.3)',
                              borderRadius: '50%',
                              width: '32px',
                              height: '32px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: `#${textColor}`,
                              fontSize: '18px',
                              cursor: 'pointer',
                              backdropFilter: 'blur(5px)',
                              fontWeight: 'bold',
                              zIndex: '10'
                            }}>
                              ×
                            </button>
                          )}

                          {timerStarts === 'scheduled' ? (
                            <span style={{ fontSize: `${fontSize}px`, color: `#${textColor}` }}>
                              Timer is scheduled and will start as configured.
                            </span>
                          ) : (
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '16px',
                              width: '100%',
                              flexWrap: 'nowrap',
                              minWidth: '0',
                              paddingRight: showCloseButton ? '60px' : '0'
                            }}>
                              <span style={{
                                fontWeight: '600',
                                fontSize: `${fontSize}px`,
                                color: `#${textColor}`,
                                letterSpacing: '0.5px',
                                whiteSpace: 'nowrap',
                                flexShrink: '0'
                              }}>
                                {message}
                              </span>
                              <span style={timerStyleMemo}>
                                {timeLeft.days} : {timeLeft.hours} : {timeLeft.minutes} : {timeLeft.seconds}
                              </span>

                              {showShopButton && (
                                <button style={buttonStyleMemo}>
                                  {shopButtonText}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </Box>

                      <Box paddingBlockStart="400">
                        <Text variant="bodySm" tone="subdued" alignment="center">
                          Always displays at the top of the page
                        </Text>
                      </Box>
                    </div>
                  </Box>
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
                          <Text variant="headingSm" as="h4">Your Timer Bar ID</Text>
                          <TextField
                            label="Timer Bar ID"
                            labelHidden
                            value={timerId}
                            readOnly
                            autoComplete="off"
                            helpText="This ID was automatically copied when you published"
                          />
                          <Button
                            onClick={handleCopyTimerId}
                            size="slim"
                            variant={copyButtonText === 'Copied!' ? 'primary' : 'secondary'}
                          >
                            {copyButtonText}
                          </Button>
                        </BlockStack>

                        <BlockStack gap="200">
                          <Text variant="headingSm" as="h4">How to Add Timer Bar to Your Store</Text>
                          <div style={{
                            background: '#f6f6f7',
                            padding: '16px',
                            borderRadius: '8px',
                            marginTop: '12px',
                            border: '1px solid #e1e1e1'
                          }}>
                            <Text variant="bodySm" as="div">
                              <ol style={{ paddingLeft: '20px', margin: 0 }}>
                                <li style={{ marginBottom: '8px' }}>The theme editor opened automatically with your timer bar ready to add</li>
                                <li style={{ marginBottom: '8px' }}>Add the <strong>"Countdown Bar"</strong> app block to the header section</li>
                                <li style={{ marginBottom: '8px' }}>Your Timer Bar ID is automatically applied</li>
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
                        borderRadius: '8px',
                        marginTop: '12px',
                        border: '1px solid #ffeaa7'
                      }}>
                        <Text variant="bodySm" tone="subdued">
                          Setup instructions will appear here after you publish your timer bar.
                        </Text>
                      </div>
                    )}
                  </Box>
                </Card>
              </Box>

              {/* Additional Preview Information */}
              <Box paddingBlockStart="400">
                <Card>
                  <Box padding="400">
                    <Text variant="headingMd" as="h3">Timer Bar Features</Text>
                    <Box paddingBlockStart="300">
                      <BlockStack gap="200">
                        <InlineStack gap="200" align="start">
                          <div style={{
                            width: '8px',
                            height: '8px',
                            backgroundColor: '#22c55e',
                            borderRadius: '50%',
                            marginTop: '4px'
                          }}></div>
                          <Text variant="bodySm">Responsive design for all devices</Text>
                        </InlineStack>
                        <InlineStack gap="200" align="start">
                          <div style={{
                            width: '8px',
                            height: '8px',
                            backgroundColor: '#22c55e',
                            borderRadius: '50%',
                            marginTop: '4px'
                          }}></div>
                          <Text variant="bodySm">Real-time countdown updates</Text>
                        </InlineStack>
                        <InlineStack gap="200" align="start">
                          <div style={{
                            width: '8px',
                            height: '8px',
                            backgroundColor: '#22c55e',
                            borderRadius: '50%',
                            marginTop: '4px'
                          }}></div>
                          <Text variant="bodySm">Always displays at top of page</Text>
                        </InlineStack>
                        <InlineStack gap="200" align="start">
                          <div style={{
                            width: '8px',
                            height: '8px',
                            backgroundColor: '#22c55e',
                            borderRadius: '50%',
                            marginTop: '4px'
                          }}></div>
                          <Text variant="bodySm">Optional close button</Text>
                        </InlineStack>
                        <InlineStack gap="200" align="start">
                          <div style={{
                            width: '8px',
                            height: '8px',
                            backgroundColor: '#22c55e',
                            borderRadius: '50%',
                            marginTop: '4px'
                          }}></div>
                          <Text variant="bodySm">Optional Shop Now button</Text>
                        </InlineStack>
                        <InlineStack gap="200" align="start">
                          <div style={{
                            width: '8px',
                            height: '8px',
                            backgroundColor: '#22c55e',
                            borderRadius: '50%',
                            marginTop: '4px'
                          }}></div>
                          <Text variant="bodySm">Smooth animations</Text>
                        </InlineStack>
                      </BlockStack>
                    </Box>
                  </Box>
                </Card>
              </Box>
            </div>
          </div>
        </div>
      </Page>
    </Frame >
  );
}
