import "@shopify/shopify-app-remix/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  DeliveryMethod,
  shopifyApp,
} from "@shopify/shopify-app-remix/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import prisma from "./db.server";

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY || "",
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: ApiVersion.July25,
  scopes: (
    process.env.SCOPES ||
    "read_products,write_products,read_orders,read_customers,write_app_proxy,read_themes,read_online_store_navigation"
  ).split(","),
  appUrl:
    process.env.SHOPIFY_APP_URL ||
    process.env.APP_URL ||
    process.env.HOST ||
    "",
  authPathPrefix: "/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  distribution: AppDistribution.AppStore,
  webhooks: {
    ORDERS_PAID: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: "/webhooks/orders_paid",
    },
  },
  hooks: {
    afterAuth: async ({ session }) => {
      try {
        const res = await shopify.registerWebhooks({ session });
        console.log("[REVUP REGISTER WEBHOOKS]", JSON.stringify(res));
      } catch (err) {
        console.error("[REVUP AFTER_AUTH WEBHOOKS WARNING]", err);
      }
    },
  },
  future: {
    unstable_newEmbeddedAuthStrategy: true,
    expiringOfflineAccessTokens: true,
  },
});

export default shopify;
export const apiVersion = ApiVersion.July25;

export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
export const authenticate = shopify.authenticate;
export const unauthenticated = shopify.unauthenticated;
export const login = shopify.login;
export const registerWebhooks = shopify.registerWebhooks;
export const sessionStorage = shopify.sessionStorage;
