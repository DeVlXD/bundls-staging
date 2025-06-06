// app/routes/api.get-plan.js
import { json } from "@remix-run/node";
import { db } from "../../db.server"; // Your DB util

export const loader = async ({ request }) => {
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop");

  if (!shop) {
    return json({ error: "Missing shop param" }, { status: 400 });
  }

  const shopRecord = await db.shop.findUnique({
    where: { shop },
    select: { plan: true },
  });

  return json({
    plan: shopRecord?.plan || "free", // default to free if not found
  });
};
