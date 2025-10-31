import { json } from "@remix-run/node";
import { Link, Outlet, useLoaderData, useRouteError } from "@remix-run/react";
import polarisStyles from "@shopify/polaris/build/esm/styles.css?url";
import { AppProvider as DiscountProvider } from "@shopify/discount-app-components";
import { boundary } from "@shopify/shopify-app-remix/server";
import { AppProvider } from "@shopify/shopify-app-remix/react";

import { authenticate } from "../shopify.server";

export const links = () => [{ rel: "stylesheet", href: polarisStyles }];

export async function loader({ request }) {
  await authenticate.admin(request);
  const url = new URL(request.url);
  const host = url.searchParams.get("host");

  return json({
    apiKey: process.env.SHOPIFY_API_KEY,
    host,
  });
}

export default function App() {
  const { apiKey, host } = useLoaderData();

  return (
    <AppProvider isEmbeddedApp apiKey={apiKey} host={host}>
      <DiscountProvider locale="en-US" ianaTimezone="America/Toronto">
        <ui-nav-menu>
          <Link to="/app" rel="home">
            Home
          </Link>
          <Link to="/app/pricing">Pricing</Link>
          <Link to="/app/upgrade">Upgrade</Link>
          <Link to="/app/analytics">Analytics</Link>
          <Link to="/app/discounts">Discounts</Link>
          <Link to="/app/timers">Tickers</Link>
          <Link to="/app/onboarding">Onboarding</Link>
          <Link to="/app/webhook-test">Webhook Test</Link>
          <Link to="/app/api-testing">API Testing</Link>
          <Link to="/app/test-metafields">test metafields</Link>
          <Link to="/app/cleanup">cleanup</Link>
          <Link to="/app/cleanup-now">cleanup NOW</Link>
          <Link to="/app/subscription">subscription</Link>
        </ui-nav-menu>
        <Outlet />
      </DiscountProvider>
    </AppProvider>
  );
}

// Shopify needs Remix to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
