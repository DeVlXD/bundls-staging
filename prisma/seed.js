import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const sampleShops = ["myshop.myshopify.com", "another-shop.myshopify.com"];
  const devices = ["desktop", "mobile"];
  const regions = ["NY", "CA", "TX", "FL", "WA"];
  const productIds = ["111", "222", "333", "444", "555"];
  const purchasedIds = ["AAA", "BBB", "CCC", "DDD", "EEE"];

  for (let i = 0; i < 20; i++) {
    await prisma.discountAnalytics.create({
      data: {
        shopId: sampleShops[i % 2],
        discountId: `DISC-${1000 + i}`,
        discountType: i % 2 === 0 ? "BOGO" : "Volume",
        appliedAt: new Date(Date.now() - i * 86400000),
        discountAmount: Math.random() * 30 + 5,
        cartValue: Math.random() * 100 + 50,
        cartSize: Math.floor(Math.random() * 5) + 1,
        conversionRate: parseFloat((Math.random() * 20 + 10).toFixed(1)),
        deviceType: devices[Math.floor(Math.random() * devices.length)],
        region: regions[Math.floor(Math.random() * regions.length)],
        productIds: productIds
          .sort(() => 0.5 - Math.random())
          .slice(0, 2)
          .join(","),
        purchasedProductIds: purchasedIds
          .sort(() => 0.5 - Math.random())
          .slice(0, 2)
          .join(","),
      },
    });
  }
}

main()
  .then(() => {
    console.log("Dummy data added");
    return prisma.$disconnect();
  })
  .catch((e) => {
    console.error(e);
    return prisma.$disconnect();
  });
