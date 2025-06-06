import prisma from "../db.server";

export async function handleOrderAnalytics(order, shop) {
  const discountApps = order.discount_applications || [];

  for (const discount of discountApps) {
    const isTracked =
      discount.title.toLowerCase().includes("bogo") ||
      discount.title.toLowerCase().includes("volume");

    if (!isTracked) continue;

    await prisma.discountAnalytics.create({
      data: {
        shopId: shop,
        discountId: discount.code || "unknown",
        discountType: discount.title.toLowerCase().includes("bogo") ? "BOGO" : "VOLUME",
        appliedAt: new Date(order.created_at),
        discountAmount: parseFloat(discount.total_allocated_amount),
        orderId: order.id.toString(),
        productIds: order.line_items
          .map((li) => li.product_id?.toString() ?? "unknown")
          .join(","),
        cartValue: parseFloat(order.total_price),
      },
    });
  }
}
