import { authenticate, MONTHLY_PLAN, ANNUAL_PLAN } from "../shopify.server";

export async function getActivePlan(request) {
  const { billing } = await authenticate.admin(request);

  try {
    const billingCheck = await billing.require({
      plans: [MONTHLY_PLAN, ANNUAL_PLAN],
      isTest: true,
      onFailure: () => {
        throw new Error("No active plan");
      },
    });

    return billingCheck.appSubscriptions?.[0]?.name || "Free";
  } catch (error) {
    return "Free";
  }
}
