// @ts-check
import { DiscountApplicationStrategy } from "../generated/api";

/**
 * @typedef {import("../generated/api").RunInput} RunInput
 * @typedef {import("../generated/api").FunctionRunResult} FunctionRunResult
 * @typedef {import("../generated/api").Target} Target
 */

/**
 * @type {FunctionRunResult}
 */
const EMPTY_DISCOUNT = {
  discountApplicationStrategy: DiscountApplicationStrategy.All,
  discounts: [],
};

/**
 * Migration helper: Convert old single-tier format to new multi-tier format
 * @param {any} config
 * @returns {any}
 */
function migrateOldConfiguration(config) {
  // If it's already the new format, return as-is
  if (config.tiers && Array.isArray(config.tiers)) {
    return config;
  }
  
  // If it's the old format, convert to new format
  if (config.quantity && config.percentage) {
    console.log("🔄 Migrating old configuration format to multi-tier");
    return {
      tiers: [{
        minQuantity: config.quantity,
        maxQuantity: null, // Unlimited for backward compatibility
        percentage: config.percentage
      }],
      appliesTo: config.selectedProducts?.length > 0 ? "specific" : "all",
      selectedProducts: config.selectedProducts || []
    };
  }
  
  // Invalid configuration
  return null;
}

/**
 * Find the best discount tier for a given quantity
 * @param {number} quantity 
 * @param {Array} tiers 
 * @returns {Object|null}
 */
function findBestTierForQuantity(quantity, tiers) {
  if (!tiers || !Array.isArray(tiers)) {
    return null;
  }

  // Filter tiers that apply to this quantity
  const applicableTiers = tiers.filter(tier => {
    const meetsMinimum = quantity >= tier.minQuantity;
    const meetsMaximum = tier.maxQuantity === null || quantity <= tier.maxQuantity;
    return meetsMinimum && meetsMaximum && tier.percentage > 0;
  });

  if (applicableTiers.length === 0) {
    return null;
  }

  // Return the tier with the highest discount percentage
  return applicableTiers.reduce((best, current) => 
    current.percentage > best.percentage ? current : best
  );
}

/**
 * Check if a product should receive the discount
 * @param {string} productId 
 * @param {any} configuration 
 * @returns {boolean}
 */
function shouldApplyToProduct(productId, configuration) {
  // If appliesTo is "all", discount applies to all products
  if (configuration.appliesTo === "all") {
    return true;
  }

  // If appliesTo is "specific", check if product is in selectedProducts
  if (configuration.appliesTo === "specific" && configuration.selectedProducts) {
    return configuration.selectedProducts.some(product => product.id === productId);
  }

  // Backward compatibility: if selectedProducts is empty, apply to all
  if (!configuration.selectedProducts || configuration.selectedProducts.length === 0) {
    return true;
  }

  // Check if product is in the selected products list (handles both old and new format)
  return configuration.selectedProducts.some(product => {
    // Handle both string IDs and product objects
    return typeof product === 'string' ? product === productId : product.id === productId;
  });
}

/**
 * 🎯 HYBRID METAFIELD APPROACH - Shopify Function
 * 
 * This function runs during checkout/cart operations and reads configuration
 * from the DISCOUNT-LEVEL metafield (input.discountNode.metafield).
 * 
 * The hybrid approach also creates:
 * - Product-level metafields for theme access (specific products)
 * - Shop-level metafields for theme access (all products)
 * 
 * But this function continues to use discount-level metafields as before.
 * 
 * @param {RunInput} input
 * @returns {FunctionRunResult}
 */
export function run(input) {
  console.log("🚀 Volume Discount Function Starting (Hybrid Metafield Support)");
  
  // Parse configuration from discount-level metafield (unchanged)
  let rawConfig;
  try {
    rawConfig = JSON.parse(input?.discountNode?.metafield?.value ?? "{}");
  } catch (error) {
    console.error("❌ Error parsing discount configuration:", error);
    return EMPTY_DISCOUNT;
  }

  if (!rawConfig || Object.keys(rawConfig).length === 0) {
    console.log("⚠️ No discount configuration found");
    return EMPTY_DISCOUNT;
  }

  // Migrate old format to new format if needed
  const configuration = migrateOldConfiguration(rawConfig);
  
  if (!configuration) {
    console.error("❌ Invalid discount configuration");
    return EMPTY_DISCOUNT;
  }

  console.log("⚙️ Using configuration:", {
    tiersCount: configuration.tiers?.length || 0,
    appliesTo: configuration.appliesTo,
    selectedProductsCount: configuration.selectedProducts?.length || 0,
    discountTitle: configuration.discountTitle || 'Unknown'
  });

  // Exit early if no tiers are configured
  if (!configuration.tiers || configuration.tiers.length === 0) {
    console.log("⚠️ No discount tiers configured");
    return EMPTY_DISCOUNT;
  }

  // Group cart lines by product and calculate total quantities per product
  const productQuantities = new Map();
  const productLines = new Map();

  input.cart.lines.forEach((line) => {
    // Ensure the cart line is a product variant
    if (line.merchandise.__typename !== "ProductVariant") {
      return;
    }

    const productId = line.merchandise.product.id;
    
    // Check if this product should receive the discount
    if (!shouldApplyToProduct(productId, configuration)) {
      console.log(`⏭️ Skipping product ${productId} - not in scope`);
      return;
    }

    // Accumulate quantities and track lines for each product
    const currentQuantity = productQuantities.get(productId) || 0;
    productQuantities.set(productId, currentQuantity + line.quantity);
    
    if (!productLines.has(productId)) {
      productLines.set(productId, []);
    }
    productLines.get(productId).push(line);
  });

  console.log("📊 Product quantities:", Array.from(productQuantities.entries()));

  // Collect all qualifying targets
  const allTargets = [];
  let qualifyingProducts = 0;

  productQuantities.forEach((totalQuantity, productId) => {
    console.log(`🔍 Checking product ${productId} with quantity ${totalQuantity}`);
    
    // Find the best tier for this product's total quantity
    const bestTier = findBestTierForQuantity(totalQuantity, configuration.tiers);
    
    if (!bestTier) {
      console.log(`⚠️ No qualifying tier found for product ${productId} (quantity: ${totalQuantity})`);
      return;
    }

    console.log(`✅ Found qualifying tier for product ${productId}:`, {
      minQuantity: bestTier.minQuantity,
      maxQuantity: bestTier.maxQuantity,
      percentage: bestTier.percentage
    });

    qualifyingProducts++;

    // Add all cart lines for this product as targets
    const productLinesArray = productLines.get(productId) || [];
    productLinesArray.forEach((line) => {
      allTargets.push({
        cartLine: {
          id: line.id,
        },
      });
    });
  });

  // If no lines qualify for any discount, return empty
  if (allTargets.length === 0) {
    console.log("❌ No cart lines qualify for volume discount");
    return EMPTY_DISCOUNT;
  }

  // Determine the best discount percentage to apply
  // Since Shopify Functions apply one discount percentage to all targets,
  // we need to find the best overall discount
  let bestOverallPercentage = 0;
  
  productQuantities.forEach((totalQuantity, productId) => {
    const bestTier = findBestTierForQuantity(totalQuantity, configuration.tiers);
    if (bestTier && bestTier.percentage > bestOverallPercentage) {
      bestOverallPercentage = bestTier.percentage;
    }
  });

  console.log(`🎯 Volume Discount Summary:`);
  console.log(`- Qualifying products: ${qualifyingProducts}`);
  console.log(`- Cart lines affected: ${allTargets.length}`);
  console.log(`- Best discount: ${bestOverallPercentage}%`);
  console.log(`- Discount title: ${configuration.discountTitle || 'Unknown'}`);
  console.log(`- Applies to: ${configuration.appliesTo}`);

  // Return the discount application result
  return {
    discounts: [
      {
        targets: allTargets,
        value: {
          percentage: {
            value: bestOverallPercentage.toString(),
          },
        },
      },
    ],
    discountApplicationStrategy: DiscountApplicationStrategy.All,
  };
}