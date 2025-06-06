import prisma from "../db.server"; // adjust path if needed

export async function deleteSessionsForShop(shopDomain) {
  await prisma.session.deleteMany({
    where: {
      shop: shopDomain,
    },
  });
}
