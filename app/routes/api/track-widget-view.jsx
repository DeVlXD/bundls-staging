import { json } from "@remix-run/node";
import { prisma } from "../../db.server";

export const action = async ({ request }) => {
  try {
    const body = await request.json();

    await prisma.widgetView.create({
      data: {
        shopId: body.shop,
        discountId: body.discountId,
        discountType: body.discountType,
      },
    });

    return json({ ok: true });
  } catch (error) {
    console.error("Widget tracking error:", error);
    return json({ ok: false }, { status: 500 });
  }
};
