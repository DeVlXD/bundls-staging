import "@shopify/shopify-app-remix/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  shopifyApp,
  BillingInterval,
} from "@shopify/shopify-app-remix/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import prisma from "./db.server";

// Import plan constants from shared file
import {
  MONTHLY_PLAN,
  ANNUAL_PLAN,
  PRO_MONTHLY_PLAN,
  PRO_ANNUAL_PLAN,
  PREMIUM_MONTHLY_PLAN,
  PREMIUM_ANNUAL_PLAN
} from "./planConstants";

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: ApiVersion.January25,
  scopes: process.env.SCOPES?.split(","),
  appUrl: process.env.SHOPIFY_APP_URL || "",
  authPathPrefix: "/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  distribution: AppDistribution.Public,
  billing: {
    // Keep existing plans for backward compatibility
    [MONTHLY_PLAN]: {
      lineItems: [
        {
          amount: 19,
          currencyCode: 'USD',
          interval: BillingInterval.Every30Days,
        }
      ],
    },
    [ANNUAL_PLAN]: {
      lineItems: [
        {
          amount: 199,
          currencyCode: 'USD',
          interval: BillingInterval.Annual, // Changed from Every12Months
        }
      ],
    },
    // New Pro plans (replacing the above eventually)
    [PRO_MONTHLY_PLAN]: {
      lineItems: [
        {
          amount: 19,
          currencyCode: 'USD',
          interval: BillingInterval.Every30Days,
        }
      ],
    },
    [PRO_ANNUAL_PLAN]: {
      lineItems: [
        {
          amount: 199,
          currencyCode: 'USD',
          interval: BillingInterval.Annual, // Changed from Every12Months
        }
      ],
    },
    // New Premium plans
    [PREMIUM_MONTHLY_PLAN]: {
      lineItems: [
        {
          amount: 19,
          currencyCode: 'USD',
          interval: BillingInterval.Every30Days,
        }
      ],
    },
    [PREMIUM_ANNUAL_PLAN]: {
      lineItems: [
        {
          amount: 199,
          currencyCode: 'USD',
          interval: BillingInterval.Annual, // Changed from Every12Months
        }
      ],
    },
  },
  future: {
    unstable_newEmbeddedAuthStrategy: true,
    removeRest: true,
  },
  ...(process.env.SHOP_CUSTOM_DOMAIN
    ? { customShopDomains: [process.env.SHOP_CUSTOM_DOMAIN] }
    : {}),
});

export default shopify;
export const apiVersion = ApiVersion.January25;
export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
export const authenticate = shopify.authenticate;
export const unauthenticated = shopify.unauthenticated;
export const login = shopify.login;
export const registerWebhooks = shopify.registerWebhooks;
export const sessionStorage = shopify.sessionStorage;

// Re-export constants for server-side use
export {
  MONTHLY_PLAN,
  ANNUAL_PLAN,
  PRO_MONTHLY_PLAN,
  PRO_ANNUAL_PLAN,
  PREMIUM_MONTHLY_PLAN,
  PREMIUM_ANNUAL_PLAN
} from "./planConstants";