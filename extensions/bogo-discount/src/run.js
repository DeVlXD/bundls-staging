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
  console.log(JSON.stringify(input, null, 2));
  let config = {};
  try {
    config = JSON.parse(input?.discountNode?.metafield?.value ?? "{}");
  } catch (e) {
    console.error("Failed to parse metafield value:", e);
    return EMPTY_DISCOUNT;
  }

  const appliesToAll = config.appliesTo === "all";
  const allowedVariantIds = Array.isArray(config.variantIds) ? config.variantIds : [];

  const isCodeDiscount = input.discountNode.discount?.__typename === "DiscountCodeApp";

  // ✅ Safe check for discountCodes existence
  const codeUsed =
    Array.isArray(input.cart.discountCodes) &&
    input.cart.discountCodes.some(
      (dc) => dc.appliesTo === "ALL" && dc.code === input.discountNode.discount?.title
    );

  if (isCodeDiscount && !codeUsed) {
    return EMPTY_DISCOUNT;
  }

  const eligibleLines = input.cart.lines.filter((line) => {
    const variant = line.merchandise;
    const variantId = String(variant?.id).trim();

    if (!variantId) return false;

    if (appliesToAll) {
      return true;
    }

    return (
      variant?.__typename === "ProductVariant" &&
      allowedVariantIds.some((id) => String(id).trim() === variantId)
    );
  });

  if (eligibleLines.length === 0) {
    return EMPTY_DISCOUNT;
  }

  const discounts = [];
  const allUnits = [];

  for (const line of eligibleLines) {
    const priceStr = line.cost?.amountPerQuantity?.amount;
    const quantity = Number(line.quantity);

    if (!priceStr || isNaN(quantity) || quantity <= 0) {
      continue;
    }

    const price = parseFloat(priceStr);

    // Accumulate individual units for mixed-product logic
    for (let i = 0; i < quantity; i++) {
      allUnits.push({
        cartLineId: line.id,
        price,
      });
    }

    // Same-product BOGO (Buy 2 get 1 free style)
    const freeQty = Math.floor(quantity / 2);
    if (freeQty > 0) {
      const discountPercentage = (freeQty / quantity) * 100;
      discounts.push({
        targets: [{ cartLine: { id: line.id } }],
        value: {
          percentage: {
            value: discountPercentage.toFixed(6),
          },
        },
      });
    }
  }

  // Mixed-product logic (cross-line BOGO)
  allUnits.sort((a, b) => b.price - a.price);
  const usedLines = new Map();

  while (allUnits.length >= 2) {
    const expensive = allUnits.shift();
    const cheap = allUnits.pop();

    if (!expensive || !cheap) break;

    // Avoid giving full discount to the same line more than once
    if (cheap.cartLineId === expensive.cartLineId) {
      if (!usedLines.has(cheap.cartLineId)) {
        discounts.push({
          targets: [{ cartLine: { id: cheap.cartLineId } }],
          value: { percentage: { value: "50" } },
        });
        usedLines.set(cheap.cartLineId, true);
      }
    } else {
      discounts.push({
        targets: [{ cartLine: { id: cheap.cartLineId } }],
        value: { percentage: { value: "100" } },
      });
    }
  }

  if (discounts.length === 0) {
    return EMPTY_DISCOUNT;
  }

  return {
    discountApplicationStrategy: DiscountApplicationStrategy.First,
    discounts,
  };
}
