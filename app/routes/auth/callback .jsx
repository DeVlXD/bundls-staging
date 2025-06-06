// app/routes/auth/callback.jsx
import { redirect } from "@remix-run/node";
import shopify from "../../shopify.server";

export const loader = async ({ request }) => {
  const url = new URL(request.url);
  const host = url.searchParams.get("host");

  const { session } = await shopify.auth.callback({ rawRequest: request });

  await shopify.registerWebhooks({
    session,
    webhooks: [
      {
        path: "/webhooks/app-uninstalled",
        topic: "APP_UNINSTALLED",
        deliveryMethod: "HTTP",
      },
    ],
  });

  return redirect(`/app?shop=${session.shop}&host=${host}`);
};

