# Discount Timer Integration Implementation Plan

**Date Created:** 2025-10-27
**Status:** Ready to implement

---

## Overview

This document outlines the plan to add countdown timer functionality directly to the discount creation workflow, leveraging the existing timer infrastructure in the Bundls app.

---

## Current Architecture Understanding

### Existing Timer System
- **Storage:** Shop metafields in namespace `countdown_timers`
- **Key Format:** `timer_${timestamp}_${random}` (e.g., `timer_1234567890_abc123`)
- **Type:** JSON metafield
- **Display:** Theme blocks (`countdown-timer.liquid` and `countdown-bar.liquid`)
- **Management:** Routes in `app/routes/app.new-product-page-timer.jsx`

### Timer Configuration Structure
```javascript
{
  timerId: "timer_1234567890_abc123",
  status: "published" | "draft" | "expired",
  timerName: "Internal name",
  title: "Hurry up!",
  subheading: "Sale ends in:",
  timerType: "countdown" | "fixed",

  // For countdown timers
  endDate: "2025-06-25",  // YYYY-MM-DD
  hour: "12",
  minute: "00",
  amPm: "PM",

  // Display settings
  template: "custom" | "modern-gradient" | etc.,
  cardType: "single-color" | "gradient",
  backgroundColor: "e3e3e3",
  firstGradientColor: "DDDDDD",
  secondGradientColor: "FFFFFF",
  gradientAngle: "45",

  // Styling
  titleSize: "28",
  titleColor: "202223",
  timerSize: "40",
  timerColor: "202223",
  // ... many more style options

  timerLabels: {
    days: "Days",
    hours: "Hrs",
    minutes: "Mins",
    seconds: "Secs"
  },

  createdAt: "ISO timestamp",
  updatedAt: "ISO timestamp"
}
```

### Existing Discount Structure
```javascript
{
  discountType: "BOGO" | "BXGY",
  buyQuantity: 1,
  getQuantity: 1,
  appliesTo: "all" | "collection" | "products",
  productIds: ["gid://shopify/Product/123"],
  // ... other discount fields
}
```

---

## Implementation Plan

### Goal
Allow merchants to create/link countdown timers directly when creating/editing discounts, with automatic date synchronization from discount `endsAt` field.

### Approach
**Option chosen:** Extend discount metafield to include linked timer reference

### Data Model Change
```javascript
// Discount metafield: $app:bogo-discount/function-configuration
{
  discountType: "BOGO",
  buyQuantity: 1,
  getQuantity: 1,
  // ... existing fields ...

  // NEW FIELDS
  linkedTimerId: "timer_1234567890_abc123",  // Reference to timer in countdown_timers namespace
  timerTitle: "Limited Time Offer!",          // User-customizable
  timerSubheading: "Sale ends in:"            // User-customizable
}
```

---

## Implementation Steps

### Step 1: Add Timer Section to Discount Edit Form

**Files to modify:**
- `app/routes/app.bogo-discount.$functionId.$id.jsx`
- `app/routes/app.volume-discount.$functionId.$id.jsx`

**Changes needed:**

1. **Add state variables** (after existing state declarations):
```javascript
const [timerEnabled, setTimerEnabled] = useState(false);
const [timerId, setTimerId] = useState(null);
const [timerTitle, setTimerTitle] = useState("Limited Time Offer!");
const [timerSubheading, setTimerSubheading] = useState("Sale ends in:");
```

2. **Load timer data** (in useEffect):
```javascript
useEffect(() => {
  if (discountNode?.metafield?.value) {
    const config = JSON.parse(discountNode.metafield.value);
    if (config.linkedTimerId) {
      setTimerEnabled(true);
      setTimerId(config.linkedTimerId);
      setTimerTitle(config.timerTitle || "Limited Time Offer!");
      setTimerSubheading(config.timerSubheading || "Sale ends in:");
    }
  }
}, [discountNode]);
```

3. **Add UI section** (after combinesWith card):
```jsx
<Card>
  <BlockStack gap="4">
    <InlineStack align="space-between" blockAlign="center">
      <Text variant="headingMd" as="h2">Countdown Timer</Text>
      <Checkbox
        label="Enable timer"
        checked={timerEnabled}
        onChange={setTimerEnabled}
      />
    </InlineStack>

    {timerEnabled && (
      <BlockStack gap="4">
        <Banner tone="info">
          A countdown timer will be automatically created using this discount's end date
        </Banner>

        <TextField
          label="Timer Title"
          value={timerTitle}
          onChange={setTimerTitle}
          placeholder="Limited Time Offer!"
          helpText="Main heading displayed on the timer"
        />

        <TextField
          label="Timer Subheading"
          value={timerSubheading}
          onChange={setTimerSubheading}
          placeholder="Sale ends in:"
          helpText="Text displayed above the countdown"
        />

        {endsAt ? (
          <Box background="success-subdued" padding="4" borderRadius="2">
            <InlineStack gap="2" align="center">
              <Icon source={ClockIcon} tone="success" />
              <Text variant="bodyMd" as="p">
                Timer will end on: {new Date(endsAt).toLocaleString()}
              </Text>
            </InlineStack>
          </Box>
        ) : (
          <Box background="warning-subdued" padding="4" borderRadius="2">
            <InlineStack gap="2" align="center">
              <Icon source={ClockIcon} tone="warning" />
              <Text variant="bodyMd" as="p">
                Set an end date above to enable the timer
              </Text>
            </InlineStack>
          </Box>
        )}

        {timerId && (
          <BlockStack gap="2">
            <Box background="bg-surface-info" padding="4" borderRadius="2">
              <Text variant="bodySm" as="p" tone="subdued">
                Timer ID: {timerId}
              </Text>
            </Box>
            <Button
              onClick={() => navigate(`/app/new-product-page-timer?edit=${timerId}`)}
              icon={ClockIcon}
              size="slim"
            >
              Edit Timer Design
            </Button>
          </BlockStack>
        )}
      </BlockStack>
    )}
  </BlockStack>
</Card>
```

4. **Add form fields** (in Form JSX):
```jsx
<input type="hidden" name="timerEnabled" value={timerEnabled.toString()} />
<input type="hidden" name="timerTitle" value={timerTitle} />
<input type="hidden" name="timerSubheading" value={timerSubheading} />
<input type="hidden" name="timerId" value={timerId || ""} />
```

---

### Step 2: Update Action Handler to Create/Update Timer

**File:** `app/routes/app.bogo-discount.$functionId.$id.jsx` (action function)

**Add after form data extraction:**

```javascript
const timerEnabled = formData.get("timerEnabled") === "true";
const timerTitle = formData.get("timerTitle");
const timerSubheading = formData.get("timerSubheading");
const existingTimerId = formData.get("timerId");

let linkedTimerId = existingTimerId;

// Create or update timer if enabled
if (timerEnabled && endsAt) {
  const endDate = new Date(endsAt);
  const currentTimerId = existingTimerId || `timer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  // Prepare timer configuration (matching existing timer structure)
  const timerConfig = {
    timerId: currentTimerId,
    status: 'published',
    timerName: `Timer for ${title}`,
    title: timerTitle || "Limited Time Offer!",
    subheading: timerSubheading || "Sale ends in:",
    timerType: 'countdown',
    timerStarts: 'now',

    // Extract date/time from discount endsAt
    endDate: endDate.toISOString().split('T')[0],
    hour: (endDate.getHours() % 12 || 12).toString(),
    minute: endDate.getMinutes().toString().padStart(2, '0'),
    amPm: endDate.getHours() >= 12 ? 'PM' : 'AM',

    onceEnds: 'unpublish',
    fixedMinutes: '30',

    // Default design settings
    template: 'custom',
    cardType: 'gradient',
    firstGradientColor: 'ff4444',
    secondGradientColor: 'ff6b6b',
    gradientAngle: '135',
    backgroundColor: 'ff4444',
    borderRadius: '12',
    borderSize: '0',
    borderColor: 'cccccc',
    insideTopSpacing: '24',
    insideBottomSpacing: '24',
    outsideTopSpacing: '16',
    outsideBottomSpacing: '16',

    fontFamily: 'system-ui',
    titleSize: '24',
    titleColor: 'ffffff',
    subheadingSize: '16',
    subheadingColor: 'ffffff',
    timerSize: '36',
    timerColor: 'ffffff',
    legendSize: '12',
    legendColor: 'e0e0e0',

    headingBottomSpacing: '12',
    subheadingBottomSpacing: '16',
    timerBottomSpacing: '0',
    elementGap: '8',

    showNumberBox: true,
    numberBoxColor: '000000',
    numberBoxOpacity: '15',
    numberBoxRadius: '15',

    timerLabels: {
      days: 'Days',
      hours: 'Hrs',
      minutes: 'Mins',
      seconds: 'Secs'
    },

    createdAt: existingTimerId ? undefined : new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  // Save timer to shop metafield using REST API
  try {
    const timerResponse = await fetch(
      `https://${session.shop}/admin/api/2023-10/metafields.json`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Access-Token': session.accessToken,
        },
        body: JSON.stringify({
          metafield: {
            namespace: 'countdown_timers',
            key: currentTimerId,
            value: JSON.stringify(timerConfig),
            type: 'json'
          }
        })
      }
    );

    if (timerResponse.ok) {
      linkedTimerId = currentTimerId;
      console.log('✅ Timer created/updated:', currentTimerId);
    } else {
      const errorText = await timerResponse.text();
      console.error('❌ Failed to create timer:', errorText);
    }
  } catch (error) {
    console.error('❌ Timer creation error:', error);
  }
}

// If timer was disabled but existed before, we could optionally delete it
if (!timerEnabled && existingTimerId) {
  try {
    // Fetch the metafield ID first
    const getResponse = await fetch(
      `https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_timers&key=${existingTimerId}`,
      {
        headers: {
          'X-Shopify-Access-Token': session.accessToken,
        },
      }
    );

    if (getResponse.ok) {
      const data = await getResponse.json();
      if (data.metafields && data.metafields.length > 0) {
        const metafieldId = data.metafields[0].id;

        // Delete the timer metafield
        await fetch(
          `https://${session.shop}/admin/api/2023-10/metafields/${metafieldId}.json`,
          {
            method: 'DELETE',
            headers: {
              'X-Shopify-Access-Token': session.accessToken,
            },
          }
        );
        console.log('🗑️ Timer deleted:', existingTimerId);
      }
    }
  } catch (error) {
    console.error('Failed to delete timer:', error);
  }

  linkedTimerId = null;
}
```

**Update configuration object:**
```javascript
const configuration = {
  discountType: formData.get("discountType"),
  buyQuantity: parseInt(formData.get("buyQuantity")),
  getQuantity: parseInt(formData.get("getQuantity")),
  // ... other existing fields ...

  // NEW: Link to timer
  linkedTimerId: timerEnabled ? linkedTimerId : null,
  timerTitle: timerEnabled ? timerTitle : null,
  timerSubheading: timerEnabled ? timerSubheading : null,
};
```

---

### Step 3: Update Loader to Fetch Timer Data

**File:** `app/routes/app.bogo-discount.$functionId.$id.jsx` (loader function)

**Add before the return statement:**

```javascript
// Check if discount has linked timer
let timerConfig = null;
if (discountNode?.metafield?.value) {
  const config = JSON.parse(discountNode.metafield.value);

  if (config.linkedTimerId) {
    try {
      const timerResponse = await fetch(
        `https://${session.shop}/admin/api/2023-10/metafields.json?namespace=countdown_timers&key=${config.linkedTimerId}`,
        {
          headers: {
            'X-Shopify-Access-Token': session.accessToken,
          },
        }
      );

      if (timerResponse.ok) {
        const timerData = await timerResponse.json();
        if (timerData.metafields && timerData.metafields.length > 0) {
          timerConfig = JSON.parse(timerData.metafields[0].value);
        }
      }
    } catch (error) {
      console.error('Failed to fetch timer:', error);
    }
  }
}

return json({
  discountNode,
  collections: collectionsJson.data.collections.nodes,
  timerConfig, // NEW: Include timer config
  // ... other existing loader data
});
```

---

### Step 4: Update Theme Block to Auto-Detect Discount Timers

**File:** `extensions/product-bundling/blocks/countdown-timer.liquid`

**Add at the beginning (before existing timer rendering):**

```liquid
{% comment %}
  ENHANCEMENT: AUTO-DETECT TIMER FROM DISCOUNT
  If no timer_id is provided in settings, check if product has a linked discount with timer
{% endcomment %}

{% assign timer_id = block.settings.timer_id %}

{% if timer_id == blank %}
  {% comment %} Try to find timer from product's discount metafields {% endcomment %}
  {% assign product_id = product.id | prepend: 'gid://shopify/Product/' %}

  {% assign bogo_config = product.metafields['$app:bogo-discount']['function-configuration'] %}
  {% assign volume_config = product.metafields['$app:volume-discount']['function-configuration'] %}

  {% if bogo_config %}
    {% assign bogo_parsed = bogo_config | parse_json %}
    {% if bogo_parsed.linkedTimerId %}
      {% assign timer_id = bogo_parsed.linkedTimerId %}
    {% endif %}
  {% endif %}

  {% if volume_config and timer_id == blank %}
    {% assign volume_parsed = volume_config | parse_json %}
    {% if volume_parsed.linkedTimerId %}
      {% assign timer_id = volume_parsed.linkedTimerId %}
    {% endif %}
  {% endif %}
{% endif %}

{% comment %} Rest of your existing countdown-timer.liquid code {% endcomment %}
{% if timer_id != blank %}
  {% assign timer_config = shop.metafields.countdown_timers[timer_id] %}

  {% if timer_config %}
    <!-- YOUR EXISTING TIMER RENDERING CODE CONTINUES HERE -->
  {% endif %}
{% endif %}
```

---

### Step 5: Ensure Product Metafields are Updated

**Important:** When saving the discount, also update product-level metafields so the theme can access them.

**Add to action handler (after saving discount metafield):**

```javascript
// Also save to product metafields for theme access
if (configuration.productIds && configuration.productIds.length > 0) {
  const productMetafieldInputs = configuration.productIds.map(productId => ({
    ownerId: productId,
    namespace: "$app:bogo-discount",
    key: "function-configuration",
    type: "json",
    value: JSON.stringify(configuration)
  }));

  await admin.graphql(`
    mutation SetProductMetafields($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id }
        userErrors { field message }
      }
    }
  `, {
    variables: { metafields: productMetafieldInputs }
  });
}
```

---

## File Reference

### Files to Modify
1. **`app/routes/app.bogo-discount.$functionId.$id.jsx`** - Add timer UI and logic
2. **`app/routes/app.bogo-discount.$functionId.new.jsx`** - Add timer UI and logic
3. **`app/routes/app.volume-discount.$functionId.$id.jsx`** - Same changes as BOGO
4. **`app/routes/app.volume-discount.$functionId.new.jsx`** - Same changes as BOGO
5. **`extensions/product-bundling/blocks/countdown-timer.liquid`** - Add auto-detection logic

### Files for Reference
- **`app/routes/app.new-product-page-timer.jsx`** - Existing timer creation form (lines 1-2388)
- **`extensions/product-bundling/assets/countdown-timer.js`** - Timer JavaScript logic
- **`app/utils/planLimits.js`** - Plan limits (if you want to limit timer creation by plan)

---

## Key Implementation Notes

### Date Format Conversion
```javascript
// Discount uses ISO 8601
const endsAt = "2025-06-25T15:30:00Z";

// Timer uses components
const endDate = new Date(endsAt);
const timerDate = endDate.toISOString().split('T')[0];  // "2025-06-25"
const timerHour = (endDate.getHours() % 12 || 12).toString();  // "3"
const timerMinute = endDate.getMinutes().toString().padStart(2, '0');  // "30"
const timerAmPm = endDate.getHours() >= 12 ? 'PM' : 'AM';  // "PM"
```

### Validation
- Timer can only be enabled if `endsAt` is set
- Timer end date must be in the future
- Timer should be automatically updated if discount `endsAt` changes

### Plan Limits
Current timer limits (from `app/utils/planLimits.js`):
- Free: 1 block timer
- Pro: 5 block timers
- Premium: Unlimited

Consider: Should discount-linked timers count toward this limit?

---

## Testing Checklist

- [ ] Create new BOGO discount with timer enabled → Timer appears on product page
- [ ] Edit existing discount to enable timer → Timer created and linked
- [ ] Update discount end date → Timer updates automatically
- [ ] Disable timer on discount → Timer removed from display
- [ ] Delete discount → Timer optionally cleaned up
- [ ] Timer displays correctly on storefront
- [ ] "Edit Timer Design" button opens timer editor with correct ID
- [ ] Timer auto-detection works when no timer_id set in theme block
- [ ] Multiple products in discount → Timer appears on all product pages
- [ ] Discount without end date → Timer disabled with warning message
- [ ] Timer respects plan limits

---

## Benefits

✅ **Seamless workflow** - Create timer directly from discount form
✅ **Auto-synchronization** - Timer dates automatically match discount dates
✅ **Reuses existing infrastructure** - No code duplication
✅ **Flexible** - Can edit timer design separately after creation
✅ **Theme-ready** - Works with existing countdown-timer.liquid block
✅ **Clean data model** - Timer reference stored in discount metafield
✅ **Smart detection** - Theme block can auto-detect discount timers

---

## Future Enhancements

1. **Bulk timer creation** - Add timers to multiple existing discounts
2. **Timer templates** - Preset timer designs for quick setup
3. **Conditional display** - Show timer only to specific customer segments
4. **A/B testing** - Test different timer designs for conversion
5. **Analytics** - Track timer impact on discount performance

---

## Questions & Decisions

### Should we auto-create timers for ALL discounts?
**Decision:** No, make it opt-in with checkbox. Merchants choose when timers add value.

### What happens to timer when discount is deleted?
**Options:**
1. Keep timer (can be reused)
2. Delete timer automatically
3. Mark timer as orphaned

**Recommendation:** Keep timer but mark as inactive. Allow cleanup via timer management page.

### Should timer count toward plan limits?
**Recommendation:** Yes, but provide clear messaging that timers can be edited/reused.

---

## Contact & Next Steps

When ready to implement:
1. Start with Step 1 (Add UI to one discount type - BOGO)
2. Test the UI and data flow
3. Implement Step 2 (Action handler)
4. Test timer creation
5. Implement Steps 3-5
6. Test end-to-end on development store
7. Repeat for Volume discount
8. Deploy to staging

**Estimated Implementation Time:** 4-6 hours

---

**Document Version:** 1.0
**Last Updated:** 2025-10-27
