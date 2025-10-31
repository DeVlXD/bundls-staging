import { DiscountApplicationStrategy } from "../generated/api";

/**
 * @typedef {import("../generated/api").RunInput} RunInput
 * @typedef {import("../generated/api").FunctionRunResult} FunctionRunResult
 */

const EMPTY_DISCOUNT = {
  discountApplicationStrategy: DiscountApplicationStrategy.First,
  discounts: [],
};

export function run(input) {
  console.log("=== FUNCTION INPUT START ===");
  console.log(JSON.stringify(input, null, 2));
  console.log("=== FUNCTION INPUT END ===");
  
  // Add comprehensive input validation
  if (!input || !input.discountNode) {
    console.error("Invalid input: missing discountNode");
    return EMPTY_DISCOUNT;
  }

  if (!input.cart || !Array.isArray(input.cart.lines)) {
    console.error("Invalid input: missing or invalid cart lines");
    return EMPTY_DISCOUNT;
  }

  let config = {};
  try {
    const metafieldValue = input?.discountNode?.metafield?.value;
    console.log("=== RAW METAFIELD VALUE ===");
    console.log(metafieldValue);

    if (!metafieldValue) {
      console.log("No metafield value found, using defaults");
      config = {
        discountType: "BOGO",
        buyQuantity: 1,
        getQuantity: 1,
        appliesTo: "all",
        variantIds: [],
        getBuyVariantIds: [],
      };
    } else {
      config = JSON.parse(metafieldValue);
      console.log("=== PARSED CONFIG ===");
      console.log(JSON.stringify(config, null, 2));
    }
  } catch (e) {
    console.error("Failed to parse metafield value:", e);
    console.error("Raw metafield value:", input?.discountNode?.metafield?.value);
    return EMPTY_DISCOUNT;
  }

  // Extract configuration with proper defaults and type conversion
  const {
    discountType = "BOGO",
    buyQuantity: rawBuyQuantity = 1,
    getQuantity: rawGetQuantity = 1,
    appliesTo = "all",
    variantIds = [],
    getBuyVariantIds = [],
  } = config;

  // Ensure quantities are numbers (they might come as strings from the form)
  const buyQuantity = Number(rawBuyQuantity) || 1;
  const getQuantity = Number(rawGetQuantity) || 1;

  console.log("=== FINAL VALUES USED ===");
  console.log("discountType:", discountType);
  console.log("buyQuantity:", buyQuantity);
  console.log("getQuantity:", getQuantity);

  // Validate quantities
  if (buyQuantity < 1 || getQuantity < 1) {
    console.error("Invalid quantities:", { buyQuantity, getQuantity });
    return EMPTY_DISCOUNT;
  }

  // Ensure variantIds are arrays and properly formatted
  const normalizedVariantIds = Array.isArray(variantIds) ? variantIds : [];
  const normalizedBuyVariantIds = Array.isArray(getBuyVariantIds) ? getBuyVariantIds : [];

  console.log("Discount config:", { 
    discountType, 
    buyQuantity, 
    getQuantity, 
    appliesTo,
    variantIdsCount: normalizedVariantIds.length,
    buyVariantIdsCount: normalizedBuyVariantIds.length,
    variantIds: normalizedVariantIds.slice(0, 3), // Show first 3 for debugging
    cartLinesCount: input.cart.lines.length
  });

  // Handle discount object - it might be null for automatic discounts
  const discount = input.discountNode?.discount;
  const isCodeDiscount = discount?.__typename === "DiscountCodeApp";

  console.log("Discount object details:", {
    hasDiscount: !!discount,
    discountType: discount?.__typename,
    isCodeDiscount
  });

  // For code discounts, check if the code is applied
  if (isCodeDiscount) {
    const discountCodes = input.cart?.discountCodes;
    if (!Array.isArray(discountCodes)) {
      console.log("No discount codes array found");
      return EMPTY_DISCOUNT;
    }
    
    const codeUsed = discountCodes.some(
      (dc) => dc?.appliesTo === "ALL" && dc?.code === discount?.title
    );

    if (!codeUsed) {
      console.log("Code discount not applied");
      return EMPTY_DISCOUNT;
    }
  }

  // For automatic discounts, we don't need the discount object to apply the discount
  // The configuration in the metafield is sufficient

  // Helper function to check if a line is eligible
  function isLineEligible(line, allowedVariantIds) {
    if (!line || !line.merchandise) {
      return false;
    }

    const variant = line.merchandise;
    const variantId = String(variant?.id || '').trim();

    if (!variantId || variant?.__typename !== "ProductVariant") {
      return false;
    }

    if (appliesTo === "all") {
      return true;
    }

    if (!Array.isArray(allowedVariantIds) || allowedVariantIds.length === 0) {
      // If no specific variants defined but appliesTo is not "all", 
      // this might be a configuration issue
      console.log("No allowed variant IDs for non-all appliesTo:", appliesTo);
      return appliesTo === "all";
    }

    return allowedVariantIds.some((id) => String(id || '').trim() === variantId);
  }

  // Get eligible lines for "get" (discount application)
  const getEligibleLines = input.cart.lines.filter((line) => 
    isLineEligible(line, normalizedVariantIds)
  );

  if (getEligibleLines.length === 0) {
    console.log("No eligible lines for discount");
    return EMPTY_DISCOUNT;
  }

  // For BXGY, check "buy" requirements
  let buyEligibleLines = [];
  if (discountType === "BXGY" && normalizedBuyVariantIds.length > 0) {
    // Different products for buy requirement
    buyEligibleLines = input.cart.lines.filter((line) => 
      isLineEligible(line, normalizedBuyVariantIds)
    );
  } else {
    // Same products for buy and get (or BOGO)
    buyEligibleLines = getEligibleLines;
  }

  if (buyEligibleLines.length === 0) {
    console.log("No eligible lines for buy requirement");
    return EMPTY_DISCOUNT;
  }

  // Calculate total buy quantity with validation
  const totalBuyQuantity = buyEligibleLines.reduce((sum, line) => {
    const qty = Number(line?.quantity || 0);
    return sum + (isNaN(qty) ? 0 : qty);
  }, 0);

  // Calculate how many discount sets we can apply
  // For BOGO: every (buyQuantity + getQuantity) items gives getQuantity free items
  // For BXGY: every buyQuantity items gives getQuantity free items
  let discountSets;
  
  if (discountType === "BOGO") {
    // BOGO: For every 2 items (1 buy + 1 get), give 1 free
    discountSets = Math.floor(totalBuyQuantity / (buyQuantity + getQuantity));
  } else {
    // BXGY: For every buyQuantity items, give getQuantity free
    discountSets = Math.floor(totalBuyQuantity / buyQuantity);
  }
  
  if (discountSets === 0) {
    console.log("Insufficient buy quantity", { totalBuyQuantity, buyQuantity });
    return EMPTY_DISCOUNT;
  }

  // Calculate total free items to give
  const totalFreeItems = discountSets * getQuantity;

  // Add:
console.log("=== DISCOUNT CALCULATION DEBUG ===");
console.log("totalBuyQuantity:", totalBuyQuantity);
console.log("buyQuantity:", buyQuantity);
console.log("getQuantity:", getQuantity);
console.log("discountSets:", discountSets);
console.log("totalFreeItems:", totalFreeItems);
console.log("discountType:", discountType);

  console.log("Discount calculation:", { 
    totalBuyQuantity, 
    discountSets, 
    totalFreeItems,
    buyQuantity,
    getQuantity
  });

  // Create units array for "get" products (sorted by price descending for fairness)
  const getUnits = [];
  for (const line of getEligibleLines) {
    const priceStr = line?.cost?.amountPerQuantity?.amount;
    const quantity = Number(line?.quantity || 0);

    if (!priceStr || isNaN(quantity) || quantity <= 0) {
      console.log("Skipping line with invalid price or quantity:", { 
        lineId: line?.id, 
        priceStr, 
        quantity 
      });
      continue;
    }

    const price = parseFloat(priceStr);
    if (isNaN(price)) {
      console.log("Skipping line with invalid price:", { lineId: line?.id, priceStr });
      continue;
    }

    for (let i = 0; i < quantity; i++) {
      getUnits.push({
        cartLineId: line.id,
        price,
      });
    }
  }

  if (getUnits.length === 0) {
    console.log("No valid units found for discount application");
    return EMPTY_DISCOUNT;
  }

  // Apply discounts to the cheapest qualifying items (more customer-friendly)
  getUnits.sort((a, b) => a.price - b.price);

  const freeUnits = getUnits.slice(0, totalFreeItems);

  if (freeUnits.length === 0) {
    console.log("No units to apply discount to");
    return EMPTY_DISCOUNT;
  }

  // Group free units by cart line ID and calculate discount percentage
  const lineDiscounts = new Map();

  for (const unit of freeUnits) {
    if (!lineDiscounts.has(unit.cartLineId)) {
      lineDiscounts.set(unit.cartLineId, { count: 0, totalQuantity: 0 });
    }
    lineDiscounts.get(unit.cartLineId).count++;
  }

  // Get total quantities for each line to calculate percentage
  for (const line of getEligibleLines) {
    if (lineDiscounts.has(line.id)) {
      const qty = Number(line?.quantity || 0);
      if (!isNaN(qty)) {
        lineDiscounts.get(line.id).totalQuantity = qty;
      }
    }
  }

  const discounts = [];

  for (const [cartLineId, { count, totalQuantity }] of lineDiscounts) {
    if (count > 0 && totalQuantity > 0) {
      const discountPercentage = Math.min((count / totalQuantity) * 100, 100);
      
      // Ensure the percentage is valid
      if (!isNaN(discountPercentage) && discountPercentage > 0) {
        discounts.push({
          targets: [{ cartLine: { id: cartLineId } }],
          value: {
            percentage: {
              value: discountPercentage.toFixed(2),
            },
          },
        });
      }
    }
  }

  console.log("Final discounts:", discounts);

  if (discounts.length === 0) {
    console.log("No valid discounts generated");
    return EMPTY_DISCOUNT;
  }

  return {
    discountApplicationStrategy: DiscountApplicationStrategy.First,
    discounts,
  };
}