// app/routes/auth.jsx
import { redirect } from "@remix-run/node";
import shopify from "../shopify.server";

export const loader = async ({ request }) => {
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop");

  if (!shop) {
    return new Response("Missing shop parameter", { status: 400 });
  }

  return await shopify.auth.begin({
    shop,
    callbackPath: "/auth/callback",
    isOnline: true,
  });
};
