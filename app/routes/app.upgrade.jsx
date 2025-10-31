// app/routes/app.upgrade.jsx
import { redirect } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import {
  MONTHLY_PLAN, 
  ANNUAL_PLAN,
  PRO_MONTHLY_PLAN,
  PRO_ANNUAL_PLAN,
  PREMIUM_MONTHLY_PLAN,
  PREMIUM_ANNUAL_PLAN
} from "../planConstants";

export const loader = async ({ request }) => {
  const { billing, session } = await authenticate.admin(request);
  const { shop } = session;
  const url = new URL(request.url);
  
  // Get plan parameters from URL
  const planTier = url.searchParams.get("plan") || "Pro";
  const interval = url.searchParams.get("interval") || "monthly";

  const myShop = shop.replace(/\.myshopify\.com$/, "");

  // Only Pro plans available for new subscriptions
  const selectedPlan = interval === "annual" ? PRO_ANNUAL_PLAN : PRO_MONTHLY_PLAN;

  const result = await billing.require({
    plans: [selectedPlan],
    isTest: true,
    onFailure: async () =>
      billing.request({
        plan: selectedPlan,
        isTest: true,
        returnUrl: `https://admin.shopify.com/store/${myShop}/apps/${process.env.APP_NAME}/app/pricing`,
      }),
  });

  // If we get a URL, redirect to Shopify billing page
  if (result?.url) {
    return redirect(result.url);
  }

  // If user already has this plan, redirect to pricing
  return redirect("/app/pricing");
};