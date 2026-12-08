import { jsx, jsxs } from "react/jsx-runtime";
import { PassThrough } from "node:stream";
import { createReadableStreamFromReadable, json } from "@remix-run/node";
import { RemixServer, useLoaderData, Meta, Links, Outlet, ScrollRestoration, Scripts, useRouteError, useNavigation, Form, useNavigate, useLocation } from "@remix-run/react";
import { isbot } from "isbot";
import { renderToPipeableStream } from "react-dom/server";
import "@shopify/shopify-app-remix/adapters/node";
import { shopifyApp, AppDistribution, ApiVersion, boundary } from "@shopify/shopify-app-remix/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import { PrismaClient } from "@prisma/client";
import { AppProvider } from "@shopify/shopify-app-remix/react";
import crypto from "node:crypto";
import { IndexTable, Text, BlockStack, Badge, Link, Card, Box, Button, Checkbox, Grid, TextField, Banner, InlineStack, Icon, Page, Tabs } from "@shopify/polaris";
import { useState } from "react";
import { ProductIcon, OrderIcon, AlertBubbleIcon } from "@shopify/polaris-icons";
const prisma = global.prisma || new PrismaClient();
if (process.env.NODE_ENV !== "production") {
  global.prisma = prisma;
}
const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY || "",
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: ApiVersion.July25,
  scopes: (process.env.SCOPES || "read_products,write_products").split(","),
  appUrl: process.env.APP_URL || process.env.HOST || "",
  authPathPrefix: "/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  distribution: AppDistribution.SingleMerchant,
  future: {
    unstable_newEmbeddedAuthStrategy: true
  }
});
ApiVersion.July25;
const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
const authenticate = shopify.authenticate;
shopify.unauthenticated;
const login = shopify.login;
shopify.registerWebhooks;
shopify.sessionStorage;
function handleRequest(request, responseStatusCode, responseHeaders, remixContext, _loadContext) {
  addDocumentResponseHeaders(request, responseHeaders);
  return new Promise((resolve, reject) => {
    let shellRendered = false;
    const { pipe, abort } = renderToPipeableStream(
      /* @__PURE__ */ jsx(RemixServer, { context: remixContext, url: request.url }),
      {
        onShellReady() {
          shellRendered = true;
          const body = new PassThrough();
          responseHeaders.set("Content-Type", "text/html");
          resolve(
            new Response(createReadableStreamFromReadable(body), {
              headers: responseHeaders,
              status: responseStatusCode
            })
          );
          pipe(body);
        },
        onShellError(error) {
          reject(error);
        },
        onError(error) {
          responseStatusCode = 500;
          if (shellRendered) {
            console.error(error);
          }
        }
      }
    );
    if (isbot(request.headers.get("user-agent") || "")) {
      setTimeout(abort, 5e3);
    }
  });
}
const entryServer = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  default: handleRequest
}, Symbol.toStringTag, { value: "Module" }));
const polarisStyles = "/assets/styles-C7YjYK5e.css";
const links = () => [
  { rel: "stylesheet", href: polarisStyles }
];
const loader$a = async ({ request }) => {
  const apiKey = process.env.SHOPIFY_API_KEY || "";
  if (!apiKey) {
    throw new Response("Missing SHOPIFY_API_KEY. Check .env and Shopify app configuration.", {
      status: 500
    });
  }
  return { apiKey };
};
function App() {
  const { apiKey } = useLoaderData();
  return /* @__PURE__ */ jsxs("html", { children: [
    /* @__PURE__ */ jsxs("head", { children: [
      /* @__PURE__ */ jsx("meta", { charSet: "utf-8" }),
      /* @__PURE__ */ jsx("meta", { name: "viewport", content: "width=device-width,initial-scale=1" }),
      /* @__PURE__ */ jsx(Meta, {}),
      /* @__PURE__ */ jsx(Links, {})
    ] }),
    /* @__PURE__ */ jsxs("body", { children: [
      /* @__PURE__ */ jsx(AppProvider, { isEmbeddedApp: true, apiKey, children: /* @__PURE__ */ jsx(Outlet, {}) }),
      /* @__PURE__ */ jsx(ScrollRestoration, {}),
      /* @__PURE__ */ jsx(Scripts, {})
    ] })
  ] });
}
function HydrateFallback() {
  return /* @__PURE__ */ jsxs("html", { children: [
    /* @__PURE__ */ jsx("head", { children: /* @__PURE__ */ jsx("meta", { charSet: "utf-8" }) }),
    /* @__PURE__ */ jsx("body", { children: /* @__PURE__ */ jsx("pre", { children: "App hydrate fallback rendered." }) })
  ] });
}
const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
function ErrorBoundary() {
  return boundary.error(useRouteError());
}
const route0 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ErrorBoundary,
  HydrateFallback,
  default: App,
  headers,
  links,
  loader: loader$a
}, Symbol.toStringTag, { value: "Module" }));
async function action$5({ request }) {
  const { shop } = await authenticate.webhook(request);
  await prisma.session.deleteMany({ where: { shop } });
  return new Response("OK");
}
const route1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$5
}, Symbol.toStringTag, { value: "Module" }));
async function createShare({
  shop,
  productGid,
  productHandle,
  sharerCustomerId,
  parentToken
}) {
  const parent = parentToken ? await prisma.revupShare.findFirst({ where: { shop, token: parentToken, productGid } }) : null;
  return prisma.revupShare.create({
    data: {
      shop,
      productGid,
      productHandle,
      sharerCustomerId,
      parentShareId: parent == null ? void 0 : parent.id,
      token: crypto.randomBytes(24).toString("hex")
    }
  });
}
async function getShareChain(shop, shareTokenOrId) {
  const first = await prisma.revupShare.findFirst({ where: { shop, token: shareTokenOrId } }) || await prisma.revupShare.findFirst({ where: { shop, id: shareTokenOrId } });
  const chain = [];
  const seen = /* @__PURE__ */ new Set();
  let current = first;
  while (current && !seen.has(current.id)) {
    chain.push({
      id: current.id,
      sharerCustomerId: current.sharerCustomerId,
      parentShareId: current.parentShareId
    });
    seen.add(current.id);
    current = current.parentShareId ? await prisma.revupShare.findFirst({ where: { shop, id: current.parentShareId } }) : null;
  }
  return chain;
}
async function calculateOrderCommissions({
  shop,
  orderGid,
  currency,
  lineItems
}) {
  const existing = await prisma.commission.count({ where: { shop, orderGid } });
  if (existing > 0) {
    return 0;
  }
  let created = 0;
  const groups = /* @__PURE__ */ new Map();
  for (const item of lineItems) {
    if (!item.revupShareToken || !item.productGid || item.amount <= 0) {
      continue;
    }
    const product = await prisma.revupProduct.findFirst({
      where: { shop, productGid: item.productGid, isRevup: true }
    });
    if (!product) {
      continue;
    }
    const chain = await getShareChain(shop, item.revupShareToken);
    if (!chain.length) {
      continue;
    }
    if (!groups.has(item.productGid)) {
      groups.set(item.productGid, { amount: 0, chains: [] });
    }
    const group = groups.get(item.productGid);
    group.amount += item.amount;
    group.chains.push(chain);
  }
  for (const [productGid, group] of groups) {
    const product = await prisma.revupProduct.findFirst({
      where: { shop, productGid, isRevup: true }
    });
    if (!product) {
      continue;
    }
    const directUsers = uniqueDirectUsers(group.chains);
    const throughoutUsers = uniqueThroughoutUsers(group.chains, Object.keys(directUsers));
    const directPool = percentage(group.amount, product.directCommissionPct);
    const throughoutPool = percentage(group.amount, product.throughoutCommissionPct);
    if (directPool > 0 && Object.keys(directUsers).length > 0) {
      const split = roundMoney(directPool / Object.keys(directUsers).length);
      for (const [customerId, sourceShareId] of Object.entries(directUsers)) {
        await createCommission(shop, orderGid, productGid, customerId, "direct", split, currency, sourceShareId);
        created++;
      }
    }
    if (throughoutPool > 0 && Object.keys(throughoutUsers).length > 0) {
      const split = roundMoney(throughoutPool / Object.keys(throughoutUsers).length);
      for (const [customerId, sourceShareId] of Object.entries(throughoutUsers)) {
        await createCommission(shop, orderGid, productGid, customerId, "throughout", split, currency, sourceShareId);
        created++;
      }
    }
  }
  return created;
}
function uniqueDirectUsers(chains) {
  const users = {};
  for (const chain of chains) {
    const direct = chain[0];
    if (direct && !users[direct.sharerCustomerId]) {
      users[direct.sharerCustomerId] = direct.id;
    }
  }
  return users;
}
function uniqueThroughoutUsers(chains, directCustomerIds) {
  const users = {};
  for (const chain of chains) {
    for (const share of chain.slice(1)) {
      if (!directCustomerIds.includes(share.sharerCustomerId) && !users[share.sharerCustomerId]) {
        users[share.sharerCustomerId] = share.id;
      }
    }
  }
  return users;
}
function percentage(amount, pct) {
  return roundMoney(amount * pct / 100);
}
function roundMoney(amount) {
  return Math.round(amount * 100) / 100;
}
async function createCommission(shop, orderGid, productGid, customerId, commissionType, amount, currency, sourceShareId) {
  return prisma.commission.create({
    data: {
      shop,
      orderGid,
      productGid,
      customerId,
      commissionType,
      amount,
      currency,
      sourceShareId
    }
  });
}
async function action$4({ request }) {
  var _a;
  const { shop, payload } = await authenticate.webhook(request);
  const order = payload;
  const orderGid = `gid://shopify/Order/${((_a = order.admin_graphql_api_id) == null ? void 0 : _a.split("/").pop()) || order.id}`;
  const currency = order.currency || "USD";
  const lineItems = (order.line_items || []).map((item) => ({
    productGid: item.admin_graphql_api_id ? item.product_admin_graphql_api_id || `gid://shopify/Product/${item.product_id}` : `gid://shopify/Product/${item.product_id}`,
    amount: Number(item.price || 0) * Number(item.quantity || 1),
    revupShareToken: findProperty(item.properties || [], "_revup_share_token")
  }));
  await calculateOrderCommissions({ shop, orderGid, currency, lineItems });
  return new Response("OK");
}
function findProperty(properties, name) {
  var _a;
  return ((_a = properties.find((property) => property.name === name)) == null ? void 0 : _a.value) || null;
}
const route2 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$4
}, Symbol.toStringTag, { value: "Module" }));
function formatMoney(amount, currency = "USD") {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency
  }).format(amount || 0);
}
async function getProducts(admin) {
  const response = await admin.graphql(`
    query RevupProducts {
      products(first: 50, sortKey: UPDATED_AT, reverse: true) {
        nodes {
          id
          title
          handle
        }
      }
    }
  `);
  const json2 = await response.json();
  return json2.data.products.nodes;
}
async function getCustomers(admin, customerIds) {
  var _a;
  if (customerIds.length === 0) return {};
  const gids = customerIds.map((id) => id.startsWith("gid://") ? id : `gid://shopify/Customer/${id}`);
  try {
    const response = await admin.graphql(
      `query GetCustomers($ids: [ID!]!) {
        nodes(ids: $ids) {
          ... on Customer {
            id
            displayName
            email
          }
        }
      }`,
      { variables: { ids: gids } }
    );
    const json2 = await response.json();
    const nodes = ((_a = json2.data) == null ? void 0 : _a.nodes) || [];
    const mapping = {};
    for (const node of nodes) {
      if (node) {
        const parts = node.id.split("/");
        const shortId = parts[parts.length - 1];
        const data = {
          name: node.displayName || "Unknown Customer",
          email: node.email || "No email"
        };
        mapping[shortId] = data;
        mapping[node.id] = data;
      }
    }
    return mapping;
  } catch (error) {
    console.error("Failed to fetch customers from Shopify API", error);
    return {};
  }
}
async function getProductTitles(admin, productGids) {
  var _a;
  if (productGids.length === 0) return {};
  const uniqGids = [...new Set(productGids)];
  try {
    const response = await admin.graphql(
      `query GetProducts($ids: [ID!]!) {
        nodes(ids: $ids) {
          ... on Product {
            id
            title
          }
        }
      }`,
      { variables: { ids: uniqGids } }
    );
    const json2 = await response.json();
    const nodes = ((_a = json2.data) == null ? void 0 : _a.nodes) || [];
    const mapping = {};
    for (const node of nodes) {
      if (node) {
        mapping[node.id] = node.title;
        const shortId = node.id.split("/").pop();
        if (shortId) {
          mapping[shortId] = node.title;
        }
      }
    }
    return mapping;
  } catch (error) {
    console.error("Failed to fetch product titles from Shopify API", error);
    return {};
  }
}
async function loader$9({ request }) {
  const { admin, session } = await authenticate.admin(request);
  const commissions = await prisma.commission.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
    take: 300,
    include: { sourceShare: true }
  });
  const customerIds = [...new Set(commissions.map((item) => item.customerId))];
  const productGids = [...new Set(commissions.map((item) => item.productGid))];
  const [customerMap, productMap] = await Promise.all([
    getCustomers(admin, customerIds),
    getProductTitles(admin, productGids)
  ]);
  return { commissions, customerMap, productMap };
}
function Commissions() {
  const { commissions, customerMap, productMap } = useLoaderData();
  const resourceName = {
    singular: "commission",
    plural: "commissions"
  };
  const rowMarkup = commissions.map((row, index) => {
    const customer = customerMap[row.customerId] || { name: `Customer #${row.customerId}`, email: "" };
    const productTitle = productMap[row.productGid] || `Product #${row.productGid.split("/").pop()}`;
    const orderId = row.orderGid.split("/").pop();
    const refUrl = `/apps/revup/ref?token=${row.sourceShare.token}`;
    return /* @__PURE__ */ jsxs(IndexTable.Row, { id: row.id, position: index, children: [
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: /* @__PURE__ */ jsxs(Text, { variant: "bodyMd", fontWeight: "bold", as: "span", children: [
        "#",
        orderId
      ] }) }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: productTitle }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: /* @__PURE__ */ jsxs(BlockStack, { children: [
        /* @__PURE__ */ jsx(Text, { variant: "bodyMd", as: "span", children: customer.name }),
        customer.email && /* @__PURE__ */ jsx(Text, { variant: "bodySm", tone: "subdued", as: "span", children: customer.email })
      ] }) }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: /* @__PURE__ */ jsx(Badge, { tone: row.commissionType === "direct" ? "success" : "attention", children: row.commissionType === "direct" ? "Direct" : "Throughout" }) }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: /* @__PURE__ */ jsxs(Link, { url: refUrl, target: "_blank", children: [
        row.sourceShare.token.slice(0, 8),
        "..."
      ] }) }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: formatMoney(row.amount, row.currency) }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: new Date(row.createdAt).toLocaleDateString() })
    ] }, row.id);
  });
  return /* @__PURE__ */ jsxs(BlockStack, { gap: "400", children: [
    /* @__PURE__ */ jsx(Text, { variant: "headingLg", as: "h2", children: "Revup Commissions" }),
    /* @__PURE__ */ jsx(Text, { variant: "bodyMd", as: "p", tone: "subdued", children: "View and track commissions generated by customer referrals." }),
    /* @__PURE__ */ jsxs(Card, { padding: "0", children: [
      /* @__PURE__ */ jsx(
        IndexTable,
        {
          resourceName,
          itemCount: commissions.length,
          headings: [
            { title: "Order" },
            { title: "Product" },
            { title: "User (Sharer)" },
            { title: "Type" },
            { title: "Referral Token" },
            { title: "Amount" },
            { title: "Date" }
          ],
          selectable: false,
          children: rowMarkup
        }
      ),
      commissions.length === 0 && /* @__PURE__ */ jsx(Box, { padding: "400", align: "center", children: /* @__PURE__ */ jsx(Text, { variant: "bodyMd", tone: "subdued", as: "span", children: "No commissions found." }) })
    ] })
  ] });
}
const route3 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  default: Commissions,
  loader: loader$9
}, Symbol.toStringTag, { value: "Module" }));
async function loader$8({ request }) {
  const { admin, session } = await authenticate.admin(request);
  const withdrawals = await prisma.withdrawal.findMany({
    where: { shop: session.shop },
    orderBy: { requestedAt: "desc" },
    take: 300
  });
  const customerIds = [...new Set(withdrawals.map((item) => item.customerId))];
  const customerMap = await getCustomers(admin, customerIds);
  return { withdrawals, customerMap };
}
async function action$3({ request }) {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const id = String(form.get("id") || "");
  await prisma.withdrawal.updateMany({
    where: { id, shop: session.shop, status: "requested" },
    data: { status: "processed", processedAt: /* @__PURE__ */ new Date() }
  });
  return null;
}
function Withdrawals() {
  const { withdrawals, customerMap } = useLoaderData();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const resourceName = {
    singular: "withdrawal request",
    plural: "withdrawal requests"
  };
  const rowMarkup = withdrawals.map((row, index) => {
    const customer = customerMap[row.customerId] || { name: `Customer #${row.customerId}`, email: "" };
    return /* @__PURE__ */ jsxs(IndexTable.Row, { id: row.id, position: index, children: [
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: /* @__PURE__ */ jsxs(BlockStack, { children: [
        /* @__PURE__ */ jsx(Text, { variant: "bodyMd", fontWeight: "bold", as: "span", children: customer.name }),
        customer.email && /* @__PURE__ */ jsx(Text, { variant: "bodySm", tone: "subdued", as: "span", children: customer.email })
      ] }) }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: /* @__PURE__ */ jsxs(BlockStack, { gap: "100", children: [
        /* @__PURE__ */ jsxs(Text, { variant: "bodyMd", as: "span", children: [
          /* @__PURE__ */ jsx("strong", { children: "Bank:" }),
          " ",
          row.bankName
        ] }),
        /* @__PURE__ */ jsxs(Text, { variant: "bodySm", tone: "subdued", as: "span", children: [
          /* @__PURE__ */ jsx("strong", { children: "Branch:" }),
          " ",
          row.branchName,
          " | ",
          /* @__PURE__ */ jsx("strong", { children: "IFSC:" }),
          " ",
          row.ifscCode
        ] }),
        /* @__PURE__ */ jsxs(Text, { variant: "bodySm", tone: "subdued", as: "span", children: [
          /* @__PURE__ */ jsx("strong", { children: "Account:" }),
          " ",
          row.accountNumber,
          " | ",
          /* @__PURE__ */ jsx("strong", { children: "Name:" }),
          " ",
          row.accountName
        ] })
      ] }) }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: /* @__PURE__ */ jsx(Text, { variant: "bodyMd", fontWeight: "bold", as: "span", children: formatMoney(row.amount, row.currency) }) }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: new Date(row.requestedAt).toLocaleString() }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: /* @__PURE__ */ jsx(Badge, { tone: row.status === "processed" ? "success" : "attention", children: row.status === "processed" ? "Processed" : "Requested" }) }),
      /* @__PURE__ */ jsx(IndexTable.Cell, { children: row.status === "processed" ? /* @__PURE__ */ jsxs(Text, { variant: "bodySm", tone: "subdued", as: "span", children: [
        "Processed on ",
        row.processedAt ? new Date(row.processedAt).toLocaleDateString() : ""
      ] }) : /* @__PURE__ */ jsxs(Form, { method: "post", children: [
        /* @__PURE__ */ jsx("input", { type: "hidden", name: "id", value: row.id }),
        /* @__PURE__ */ jsx(Button, { submit: true, size: "slim", variant: "primary", loading: isSubmitting, children: "Process Request" })
      ] }) })
    ] }, row.id);
  });
  return /* @__PURE__ */ jsxs(BlockStack, { gap: "400", children: [
    /* @__PURE__ */ jsx(Text, { variant: "headingLg", as: "h2", children: "Withdraw Requests" }),
    /* @__PURE__ */ jsx(Text, { variant: "bodyMd", as: "p", tone: "subdued", children: "Manage payout requests submitted by storefront referrers." }),
    /* @__PURE__ */ jsxs(Card, { padding: "0", children: [
      /* @__PURE__ */ jsx(
        IndexTable,
        {
          resourceName,
          itemCount: withdrawals.length,
          headings: [
            { title: "User" },
            { title: "Bank details" },
            { title: "Amount" },
            { title: "Date" },
            { title: "Status" },
            { title: "Action" }
          ],
          selectable: false,
          children: rowMarkup
        }
      ),
      withdrawals.length === 0 && /* @__PURE__ */ jsx(Box, { padding: "400", align: "center", children: /* @__PURE__ */ jsx(Text, { variant: "bodyMd", tone: "subdued", as: "span", children: "No withdrawal requests found." }) })
    ] })
  ] });
}
const route4 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$3,
  default: Withdrawals,
  loader: loader$8
}, Symbol.toStringTag, { value: "Module" }));
function page(title, body) {
  return new Response(
    `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      margin: 0;
      padding: 24px;
      line-height: 1.5;
      color: #2c3e50;
      background-color: #f9fafb;
    }
    h1, h2, h3 {
      color: #1a2530;
      font-weight: 600;
      margin-top: 0;
    }
    .revup-container {
      max-width: 960px;
      margin: 0 auto;
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      margin-bottom: 24px;
      background: #fff;
      padding: 24px;
      border-radius: 12px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      border: 1px solid #e5e7eb;
    }
    .top-stats {
      display: flex;
      gap: 32px;
    }
    .stat-card {
      display: flex;
      flex-direction: column;
    }
    .stat-label {
      font-size: 13px;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      font-weight: 500;
    }
    .stat-val {
      font-size: 26px;
      font-weight: 700;
      color: #111827;
      margin-top: 4px;
    }
    .stat-val.available {
      color: #008060;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      margin-top: 16px;
      background: #fff;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      border: 1px solid #e5e7eb;
    }
    th, td {
      padding: 14px 16px;
      text-align: left;
      vertical-align: middle;
      border-bottom: 1px solid #f3f4f6;
    }
    th {
      background: #f9fafb;
      font-weight: 600;
      color: #4b5563;
      font-size: 14px;
    }
    tr:last-child td {
      border-bottom: 0;
    }
    input, select {
      display: block;
      margin-top: 6px;
      margin-bottom: 16px;
      max-width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      width: 100%;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      font-size: 15px;
      background: #fff;
      transition: border-color 0.2s, box-shadow 0.2s;
    }
    input:focus, select:focus {
      outline: 0;
      border-color: #111827;
      box-shadow: 0 0 0 3px rgba(17,24,39,0.05);
    }
    label {
      font-weight: 500;
      font-size: 14px;
      color: #374151;
      display: block;
    }
    button, .button {
      background: #111827;
      border: 1px solid #111827;
      border-radius: 6px;
      color: #fff;
      cursor: pointer;
      display: inline-block;
      padding: 10px 20px;
      text-decoration: none;
      font-weight: 500;
      font-size: 15px;
      transition: all 0.2s;
      text-align: center;
      line-height: 1.2;
    }
    button:hover, .button:hover {
      background: #1f2937;
      border-color: #1f2937;
    }
    button.secondary, .button.secondary {
      background: #fff;
      border: 1px solid #d1d5db;
      color: #374151;
    }
    button.secondary:hover, .button.secondary:hover {
      background: #f9fafb;
      border-color: #c5c7cb;
    }
    .muted {
      color: #6b7280;
      font-size: 14px;
    }
    .revup-nav {
      display: flex;
      gap: 8px;
      margin-bottom: 24px;
      border-bottom: 1px solid #e5e7eb;
      padding-bottom: 12px;
    }
    .revup-nav a {
      color: #4b5563;
      padding: 8px 16px;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 500;
      font-size: 15px;
      transition: all 0.2s;
    }
    .revup-nav a:hover {
      background: #f3f4f6;
      color: #111827;
    }
    .revup-nav a.active {
      background: #111827;
      color: #fff;
    }
    .modal {
      background: rgba(17, 24, 39, 0.6);
      backdrop-filter: blur(4px);
      bottom: 0;
      display: none;
      left: 0;
      padding: 20px;
      position: fixed;
      right: 0;
      top: 0;
      z-index: 9999;
    }
    .modal:target {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .panel {
      background: #fff;
      border-radius: 12px;
      max-width: 480px;
      padding: 32px;
      position: relative;
      width: 100%;
      box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04);
      border: 1px solid #e5e7eb;
    }
    .panel h3 {
      margin-bottom: 16px;
      font-size: 20px;
    }
    .panel .close-btn {
      position: absolute;
      top: 20px;
      right: 20px;
      background: none;
      border: none;
      font-size: 24px;
      cursor: pointer;
      color: #9ca3af;
      padding: 0;
      line-height: 1;
    }
    .panel .close-btn:hover {
      color: #374151;
    }
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .bank-form-card {
      background: #fff;
      border-radius: 12px;
      padding: 24px;
      border: 1px solid #e5e7eb;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      margin-bottom: 24px;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 500;
    }
    .badge.success {
      background: #e8f5e9;
      color: #2e7d32;
    }
    .badge.attention {
      background: #fff3e0;
      color: #ef6c00;
    }
  </style>
</head>
<body>
  <div class="revup-container">
    ${body}
  </div>
</body>
</html>`,
    { headers: { "Content-Type": "text/html" } }
  );
}
function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
async function loader$7({ request, params }) {
  return page(
    "Revup loader marker",
    `<pre>Hit apps.revup.$page.tsx loader
path=${escapeHtml(new URL(request.url).pathname)}
params=${escapeHtml(JSON.stringify(params))}
</pre>`
  );
}
async function action$2({ request, params }) {
  const { session } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const form = await request.formData();
  if (!session || !session.shop) {
    return json({ ok: false, message: "Missing session after appProxy authentication." }, { status: 401 });
  }
  const shop = session.shop;
  const pageName = params.page || "";
  const customerId = getLoggedInCustomerId(url);
  if (!customerId) {
    return json({ ok: false, message: "Please login first." }, { status: 401 });
  }
  if (pageName === "share") {
    const productGid = String(form.get("product_gid") || "");
    const productHandle = String(form.get("product_handle") || "");
    const parentToken = String(form.get("parent_token") || "");
    const product = await prisma.revupProduct.findFirst({ where: { shop, productGid, isRevup: true } });
    if (!product) {
      return json({ ok: false, message: "This product is not a Revup product." }, { status: 400 });
    }
    const share = await createShare({ shop, productGid, productHandle, sharerCustomerId: customerId, parentToken });
    const shareUrl = `/apps/revup/ref?token=${encodeURIComponent(share.token)}`;
    return json({
      ok: true,
      url: shareUrl,
      title: String(form.get("product_title") || product.productTitle || "Revup product"),
      description: String(form.get("product_description") || "")
    });
  }
  if (pageName === "request-withdrawal") {
    const bankAccountId = String(form.get("bank_account_id") || "");
    const amount = Number(form.get("amount") || 0);
    const bank = await prisma.bankAccount.findFirst({ where: { id: bankAccountId, shop, customerId } });
    const available = await availableEarnings(shop, customerId);
    if (bank && amount > 0 && amount <= available) {
      await prisma.withdrawal.create({
        data: {
          shop,
          customerId,
          bankAccountId,
          amount,
          currency: await customerCurrency(shop, customerId),
          bankName: bank.bankName,
          branchName: bank.branchName,
          ifscCode: bank.ifscCode,
          accountNumber: bank.accountNumber,
          accountName: bank.accountName
        }
      });
    }
    return redirectProxy("/apps/revup/withdrawal-history");
  }
  if (pageName === "save-bank-account") {
    const id = String(form.get("id") || "");
    const data = {
      shop,
      customerId,
      bankName: clean(form.get("bank_name")),
      branchName: clean(form.get("branch_name")),
      ifscCode: clean(form.get("ifsc_code")),
      accountNumber: clean(form.get("account_number")),
      accountName: clean(form.get("account_name"))
    };
    if (id) {
      await prisma.bankAccount.updateMany({ where: { id, shop, customerId }, data });
    } else {
      await prisma.bankAccount.create({ data });
    }
    return redirectProxy("/apps/revup/bank-accounts");
  }
  if (pageName === "delete-bank-account") {
    const id = String(form.get("id") || "");
    await prisma.bankAccount.deleteMany({ where: { id, shop, customerId } });
    return redirectProxy("/apps/revup/bank-accounts");
  }
  return page("Revup Social", "<p>Unsupported action.</p>");
}
async function totalEarnings(shop, customerId) {
  const rows = await prisma.commission.findMany({ where: { shop, customerId } });
  return rows.reduce((sum, row) => sum + row.amount, 0);
}
async function totalWithdrawals(shop, customerId) {
  const rows = await prisma.withdrawal.findMany({ where: { shop, customerId, status: { in: ["requested", "processed"] } } });
  return rows.reduce((sum, row) => sum + row.amount, 0);
}
async function availableEarnings(shop, customerId) {
  return Math.max(0, await totalEarnings(shop, customerId) - await totalWithdrawals(shop, customerId));
}
async function customerCurrency(shop, customerId) {
  const row = await prisma.commission.findFirst({ where: { shop, customerId }, orderBy: { createdAt: "desc" } });
  return (row == null ? void 0 : row.currency) || "USD";
}
function redirectProxy(path) {
  return new Response(null, { status: 302, headers: { Location: path } });
}
function clean(value) {
  return String(value || "").trim().slice(0, 190);
}
function getLoggedInCustomerId(url) {
  return url.searchParams.get("logged_in_customer_id") || "";
}
const route5 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$2,
  loader: loader$7
}, Symbol.toStringTag, { value: "Module" }));
async function loader$6({ request }) {
  const { admin, session } = await authenticate.admin(request);
  const products = await getProducts(admin);
  const settings = await prisma.revupProduct.findMany({ where: { shop: session.shop } });
  const settingsByProduct = Object.fromEntries(settings.map((item) => [item.productGid, item]));
  return { products, settingsByProduct };
}
async function action$1({ request }) {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const productGid = String(form.get("productGid") || "");
  const productTitle = String(form.get("productTitle") || "");
  const isRevup = form.get("isRevup") === "true";
  const totalCommissionPct = clampPercent(form.get("totalCommissionPct"));
  const directCommissionPct = clampPercent(form.get("directCommissionPct"));
  const throughoutCommissionPct = clampPercent(form.get("throughoutCommissionPct"));
  const normalizedTotalCommissionPct = Math.max(totalCommissionPct, directCommissionPct + throughoutCommissionPct);
  await prisma.revupProduct.upsert({
    where: { shop_productGid: { shop: session.shop, productGid } },
    create: {
      shop: session.shop,
      productGid,
      productTitle,
      isRevup,
      totalCommissionPct: normalizedTotalCommissionPct,
      directCommissionPct,
      throughoutCommissionPct
    },
    update: {
      productTitle,
      isRevup,
      totalCommissionPct: normalizedTotalCommissionPct,
      directCommissionPct,
      throughoutCommissionPct
    }
  });
  return null;
}
function Products() {
  const { products, settingsByProduct } = useLoaderData();
  return /* @__PURE__ */ jsxs(BlockStack, { gap: "400", children: [
    /* @__PURE__ */ jsx(Text, { variant: "headingLg", as: "h2", children: "Products configuration" }),
    /* @__PURE__ */ jsx(Text, { variant: "bodyMd", as: "p", tone: "subdued", children: "Select which products are Revup products and configure referral commission percentages." }),
    /* @__PURE__ */ jsxs(BlockStack, { gap: "400", children: [
      products.map((product) => {
        const setting = settingsByProduct[product.id];
        return /* @__PURE__ */ jsx(ProductSettingsForm, { product, setting }, product.id);
      }),
      products.length === 0 && /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsx(Text, { variant: "bodyMd", as: "p", tone: "subdued", children: "No products found in your Shopify store." }) })
    ] })
  ] });
}
function ProductSettingsForm({
  product,
  setting
}) {
  const [isRevup, setIsRevup] = useState(Boolean(setting == null ? void 0 : setting.isRevup));
  const [total, setTotal] = useState(String((setting == null ? void 0 : setting.totalCommissionPct) || 0));
  const [direct, setDirect] = useState(String((setting == null ? void 0 : setting.directCommissionPct) || 0));
  const [throughout, setThroughout] = useState(String((setting == null ? void 0 : setting.throughoutCommissionPct) || 0));
  const navigation = useNavigation();
  const isSaving = navigation.state === "submitting";
  const totalNum = Number(total) || 0;
  const directNum = Number(direct) || 0;
  const throughoutNum = Number(throughout) || 0;
  const showWarning = isRevup && directNum + throughoutNum > totalNum;
  return /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsxs(Form, { method: "post", children: [
    /* @__PURE__ */ jsx("input", { type: "hidden", name: "productGid", value: product.id }),
    /* @__PURE__ */ jsx("input", { type: "hidden", name: "productTitle", value: product.title }),
    /* @__PURE__ */ jsx("input", { type: "hidden", name: "isRevup", value: String(isRevup) }),
    /* @__PURE__ */ jsxs(BlockStack, { gap: "400", children: [
      /* @__PURE__ */ jsx(Text, { variant: "headingMd", as: "h3", children: product.title }),
      /* @__PURE__ */ jsx(
        Checkbox,
        {
          label: "Is this a Revup product?",
          checked: isRevup,
          onChange: (val) => setIsRevup(val),
          helpText: "Enable customer sharing and referral chain tracking on this product page."
        }
      ),
      isRevup && /* @__PURE__ */ jsxs(BlockStack, { gap: "300", children: [
        /* @__PURE__ */ jsxs(Grid, { children: [
          /* @__PURE__ */ jsx(Grid.Cell, { columnSpan: { xs: 6, sm: 2, md: 4 }, children: /* @__PURE__ */ jsx(
            TextField,
            {
              label: "Total commission",
              type: "number",
              name: "totalCommissionPct",
              value: total,
              onChange: (val) => setTotal(val),
              suffix: "%",
              autoComplete: "off",
              min: 0,
              max: 100,
              helpText: "Maximum total margin for commissions"
            }
          ) }),
          /* @__PURE__ */ jsx(Grid.Cell, { columnSpan: { xs: 6, sm: 2, md: 4 }, children: /* @__PURE__ */ jsx(
            TextField,
            {
              label: "Direct commission",
              type: "number",
              name: "directCommissionPct",
              value: direct,
              onChange: (val) => setDirect(val),
              suffix: "%",
              autoComplete: "off",
              min: 0,
              max: 100,
              helpText: "Paid to the final referrer in the chain"
            }
          ) }),
          /* @__PURE__ */ jsx(Grid.Cell, { columnSpan: { xs: 6, sm: 2, md: 4 }, children: /* @__PURE__ */ jsx(
            TextField,
            {
              label: "Throughout commission",
              type: "number",
              name: "throughoutCommissionPct",
              value: throughout,
              onChange: (val) => setThroughout(val),
              suffix: "%",
              autoComplete: "off",
              min: 0,
              max: 100,
              helpText: "Shared equally among previous referrers"
            }
          ) })
        ] }),
        showWarning && /* @__PURE__ */ jsx(Banner, { tone: "warning", children: /* @__PURE__ */ jsxs("p", { children: [
          /* @__PURE__ */ jsx("strong", { children: "Warning:" }),
          " The sum of Direct (",
          direct,
          "%) and Throughout (",
          throughout,
          "%) commission exceeds the Total commission (",
          total,
          "%). Saving will automatically increase the total commission to ",
          directNum + throughoutNum,
          "%."
        ] }) })
      ] }),
      /* @__PURE__ */ jsx(InlineStack, { align: "end", children: /* @__PURE__ */ jsx(Button, { submit: true, variant: "primary", loading: isSaving, children: "Save Settings" }) })
    ] })
  ] }) });
}
function clampPercent(value) {
  const number = Number(value || 0);
  return Math.max(0, Math.min(100, Number.isFinite(number) ? number : 0));
}
const route6 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action: action$1,
  default: Products,
  loader: loader$6
}, Symbol.toStringTag, { value: "Module" }));
async function loader$5({ request }) {
  var _a;
  const { session } = await authenticate.admin(request);
  const [products, commissions, withdrawals] = await Promise.all([
    prisma.revupProduct.count({ where: { shop: session.shop, isRevup: true } }),
    prisma.commission.findMany({ where: { shop: session.shop } }),
    prisma.withdrawal.count({ where: { shop: session.shop, status: "requested" } })
  ]);
  const total = commissions.reduce((sum, row) => sum + row.amount, 0);
  const currency = ((_a = commissions[0]) == null ? void 0 : _a.currency) || "USD";
  return { products, total, currency, withdrawals };
}
function Dashboard() {
  const data = useLoaderData();
  return /* @__PURE__ */ jsxs(BlockStack, { gap: "500", children: [
    /* @__PURE__ */ jsx(Text, { variant: "headingLg", as: "h2", children: "Overview Dashboard" }),
    /* @__PURE__ */ jsxs(Grid, { children: [
      /* @__PURE__ */ jsx(Grid.Cell, { columnSpan: { xs: 6, sm: 3, md: 4 }, children: /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsxs(BlockStack, { gap: "200", children: [
        /* @__PURE__ */ jsxs(InlineStack, { align: "space-between", children: [
          /* @__PURE__ */ jsx(Text, { variant: "headingMd", as: "h3", children: "Revup Products" }),
          /* @__PURE__ */ jsx(Icon, { source: ProductIcon, tone: "base" })
        ] }),
        /* @__PURE__ */ jsx(Text, { variant: "heading2xl", as: "p", children: data.products }),
        /* @__PURE__ */ jsx(Text, { variant: "bodySm", as: "span", tone: "subdued", children: "Active products with sharing enabled" })
      ] }) }) }),
      /* @__PURE__ */ jsx(Grid.Cell, { columnSpan: { xs: 6, sm: 3, md: 4 }, children: /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsxs(BlockStack, { gap: "200", children: [
        /* @__PURE__ */ jsxs(InlineStack, { align: "space-between", children: [
          /* @__PURE__ */ jsx(Text, { variant: "headingMd", as: "h3", children: "Total Commissions" }),
          /* @__PURE__ */ jsx(Icon, { source: OrderIcon, tone: "base" })
        ] }),
        /* @__PURE__ */ jsx(Text, { variant: "heading2xl", as: "p", children: formatMoney(data.total, data.currency) }),
        /* @__PURE__ */ jsx(Text, { variant: "bodySm", as: "span", tone: "subdued", children: "Accumulated referral commissions" })
      ] }) }) }),
      /* @__PURE__ */ jsx(Grid.Cell, { columnSpan: { xs: 6, sm: 3, md: 4 }, children: /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsxs(BlockStack, { gap: "200", children: [
        /* @__PURE__ */ jsxs(InlineStack, { align: "space-between", children: [
          /* @__PURE__ */ jsx(Text, { variant: "headingMd", as: "h3", children: "Pending Withdrawals" }),
          /* @__PURE__ */ jsx(Icon, { source: AlertBubbleIcon, tone: "base" })
        ] }),
        /* @__PURE__ */ jsx(Text, { variant: "heading2xl", as: "p", children: data.withdrawals }),
        /* @__PURE__ */ jsx(Text, { variant: "bodySm", as: "span", tone: "subdued", children: "Withdrawal requests waiting for payout" })
      ] }) }) })
    ] })
  ] });
}
const route7 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  default: Dashboard,
  loader: loader$5
}, Symbol.toStringTag, { value: "Module" }));
async function loader$4({ request }) {
  const method = request.method.toUpperCase();
  if (method !== "POST") {
    return new Response("Use POST to /auth/login", { status: 405 });
  }
  return login(request);
}
async function action({ request }) {
  return login(request);
}
const route8 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  action,
  loader: loader$4
}, Symbol.toStringTag, { value: "Module" }));
async function loader$3({ request }) {
  try {
    await authenticate.admin(request);
    return null;
  } catch (error) {
    return json(
      {
        ok: false,
        error: (error == null ? void 0 : error.message) || "Admin authentication failed"
      },
      { status: 401 }
    );
  }
}
const route9 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  loader: loader$3
}, Symbol.toStringTag, { value: "Module" }));
async function loader$2({ request }) {
  const url = new URL(request.url);
  return new Response(`Revup Social dev root. Requested: ${url.pathname}${url.search}`, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8"
    }
  });
}
const route10 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  loader: loader$2
}, Symbol.toStringTag, { value: "Module" }));
async function loader$1({ request }) {
  await authenticate.admin(request);
  return { ok: true };
}
function AppLayout() {
  useLoaderData();
  const navigate = useNavigate();
  const location = useLocation();
  const tabs = [
    {
      id: "dashboard",
      content: "Dashboard",
      accessibilityLabel: "Dashboard",
      panelID: "dashboard-panel",
      path: "/admin"
    },
    {
      id: "products",
      content: "Products",
      accessibilityLabel: "Products",
      panelID: "products-panel",
      path: "/admin/products"
    },
    {
      id: "commissions",
      content: "Commissions",
      accessibilityLabel: "Commissions",
      panelID: "commissions-panel",
      path: "/admin/commissions"
    },
    {
      id: "withdrawals",
      content: "Withdraw Requests",
      accessibilityLabel: "Withdraw Requests",
      panelID: "withdrawals-panel",
      path: "/admin/withdrawals"
    }
  ];
  const currentTab = tabs.findIndex(
    (tab) => location.pathname === tab.path || tab.path !== "/admin" && location.pathname.startsWith(tab.path)
  );
  const selectedTab = currentTab === -1 ? 0 : currentTab;
  const handleTabChange = (selectedTabIndex) => {
    navigate(tabs[selectedTabIndex].path);
  };
  return /* @__PURE__ */ jsxs(
    Page,
    {
      title: "Revup Social",
      subtitle: "Referral-chain sharing and commission tracking",
      children: [
        " ",
        /* @__PURE__ */ jsxs(Tabs, { tabs, selected: selectedTab, onSelect: handleTabChange, children: [
          " ",
          /* @__PURE__ */ jsxs(Box, { paddingBlockStart: "400", children: [
            " ",
            /* @__PURE__ */ jsx(Outlet, {}),
            " "
          ] }),
          " "
        ] }),
        " "
      ]
    }
  );
}
const route11 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  default: AppLayout,
  loader: loader$1
}, Symbol.toStringTag, { value: "Module" }));
async function loader({ request }) {
  const url = new URL(request.url);
  if (url.searchParams.get("embedded") === "1") {
    const target = "/apps/revup/earnings";
    return new Response(`Embedded preview redirecting to: ${target}
Requested: ${url.pathname}${url.search}`, {
      status: 302,
      headers: {
        Location: target
      }
    });
  }
  return new Response(
    `No route matched for ${url.pathname}. This is a fallback route added to prevent blank pages.`,
    {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8"
      }
    }
  );
}
const route12 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  loader
}, Symbol.toStringTag, { value: "Module" }));
const serverManifest = { "entry": { "module": "/assets/entry.client-z_d8zeVq.js", "imports": ["/assets/components-DpYtW4aM.js"], "css": [] }, "routes": { "root": { "id": "root", "parentId": void 0, "path": "", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": true, "module": "/assets/root-DdgGdOKx.js", "imports": ["/assets/components-DpYtW4aM.js", "/assets/breakpoints-DaoSLbR-.js", "/assets/context-Cgg-esxd.js", "/assets/use-is-after-initial-mount-DP4gTMFp.js", "/assets/context-Cce3w8XE.js"], "css": [] }, "routes/webhooks.app_uninstalled": { "id": "routes/webhooks.app_uninstalled", "parentId": "root", "path": "webhooks/app_uninstalled", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": false, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/webhooks.app_uninstalled-l0sNRNKZ.js", "imports": [], "css": [] }, "routes/webhooks.orders_paid": { "id": "routes/webhooks.orders_paid", "parentId": "root", "path": "webhooks/orders_paid", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": false, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/webhooks.orders_paid-l0sNRNKZ.js", "imports": [], "css": [] }, "routes/admin.commissions": { "id": "routes/admin.commissions", "parentId": "routes/admin", "path": "commissions", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/admin.commissions-CU5HRc9o.js", "imports": ["/assets/components-DpYtW4aM.js", "/assets/money-oLHp4i7Z.js", "/assets/IndexTable-DjjGnDh6.js", "/assets/BlockStack-B0iH5XSo.js", "/assets/Pagination-C_PaXGVh.js", "/assets/banner-context-BXiq4Jmj.js", "/assets/ButtonGroup-_S6m4grF.js", "/assets/Card-CgW6-Ehe.js", "/assets/context-Cgg-esxd.js", "/assets/breakpoints-DaoSLbR-.js", "/assets/use-is-after-initial-mount-DP4gTMFp.js", "/assets/Checkbox-CMgazJ6J.js"], "css": [] }, "routes/admin.withdrawals": { "id": "routes/admin.withdrawals", "parentId": "routes/admin", "path": "withdrawals", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/admin.withdrawals-DUybQpQg.js", "imports": ["/assets/components-DpYtW4aM.js", "/assets/money-oLHp4i7Z.js", "/assets/IndexTable-DjjGnDh6.js", "/assets/BlockStack-B0iH5XSo.js", "/assets/Pagination-C_PaXGVh.js", "/assets/ButtonGroup-_S6m4grF.js", "/assets/Card-CgW6-Ehe.js", "/assets/context-Cgg-esxd.js", "/assets/breakpoints-DaoSLbR-.js", "/assets/use-is-after-initial-mount-DP4gTMFp.js", "/assets/Checkbox-CMgazJ6J.js"], "css": [] }, "routes/apps.revup.$page": { "id": "routes/apps.revup.$page", "parentId": "root", "path": "apps/revup/:page", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/apps.revup._page-l0sNRNKZ.js", "imports": [], "css": [] }, "routes/admin.products": { "id": "routes/admin.products", "parentId": "routes/admin", "path": "products", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/admin.products-BAqbPdat.js", "imports": ["/assets/components-DpYtW4aM.js", "/assets/BlockStack-B0iH5XSo.js", "/assets/Card-CgW6-Ehe.js", "/assets/Checkbox-CMgazJ6J.js", "/assets/Grid-kwgJtyeZ.js", "/assets/ButtonGroup-_S6m4grF.js", "/assets/banner-context-BXiq4Jmj.js", "/assets/breakpoints-DaoSLbR-.js", "/assets/XIcon.svg-Ct0MEGbW.js", "/assets/use-is-after-initial-mount-DP4gTMFp.js"], "css": [] }, "routes/admin._index": { "id": "routes/admin._index", "parentId": "routes/admin", "path": void 0, "index": true, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/admin._index-Bj2rIWwP.js", "imports": ["/assets/components-DpYtW4aM.js", "/assets/money-oLHp4i7Z.js", "/assets/BlockStack-B0iH5XSo.js", "/assets/Grid-kwgJtyeZ.js", "/assets/Card-CgW6-Ehe.js", "/assets/breakpoints-DaoSLbR-.js"], "css": [] }, "routes/auth.login": { "id": "routes/auth.login", "parentId": "root", "path": "auth/login", "index": void 0, "caseSensitive": void 0, "hasAction": true, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/auth.login-l0sNRNKZ.js", "imports": [], "css": [] }, "routes/auth.$": { "id": "routes/auth.$", "parentId": "root", "path": "auth/*", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/auth._-l0sNRNKZ.js", "imports": [], "css": [] }, "routes/_index": { "id": "routes/_index", "parentId": "root", "path": void 0, "index": true, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/_index-l0sNRNKZ.js", "imports": [], "css": [] }, "routes/admin": { "id": "routes/admin", "parentId": "root", "path": "admin", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/admin-CODBOCZG.js", "imports": ["/assets/components-DpYtW4aM.js", "/assets/BlockStack-B0iH5XSo.js", "/assets/ButtonGroup-_S6m4grF.js", "/assets/Pagination-C_PaXGVh.js", "/assets/context-Cce3w8XE.js", "/assets/breakpoints-DaoSLbR-.js", "/assets/context-Cgg-esxd.js", "/assets/use-is-after-initial-mount-DP4gTMFp.js", "/assets/XIcon.svg-Ct0MEGbW.js"], "css": [] }, "routes/$": { "id": "routes/$", "parentId": "root", "path": "*", "index": void 0, "caseSensitive": void 0, "hasAction": false, "hasLoader": true, "hasClientAction": false, "hasClientLoader": false, "hasErrorBoundary": false, "module": "/assets/_-l0sNRNKZ.js", "imports": [], "css": [] } }, "url": "/assets/manifest-393982c1.js", "version": "393982c1" };
const mode = "production";
const assetsBuildDirectory = "build\\client";
const basename = "/";
const future = { "v3_fetcherPersist": false, "v3_relativeSplatPath": false, "v3_throwAbortReason": false, "v3_routeConfig": false, "v3_singleFetch": false, "v3_lazyRouteDiscovery": false, "unstable_optimizeDeps": false };
const isSpaMode = false;
const publicPath = "/";
const entry = { module: entryServer };
const routes = {
  "root": {
    id: "root",
    parentId: void 0,
    path: "",
    index: void 0,
    caseSensitive: void 0,
    module: route0
  },
  "routes/webhooks.app_uninstalled": {
    id: "routes/webhooks.app_uninstalled",
    parentId: "root",
    path: "webhooks/app_uninstalled",
    index: void 0,
    caseSensitive: void 0,
    module: route1
  },
  "routes/webhooks.orders_paid": {
    id: "routes/webhooks.orders_paid",
    parentId: "root",
    path: "webhooks/orders_paid",
    index: void 0,
    caseSensitive: void 0,
    module: route2
  },
  "routes/admin.commissions": {
    id: "routes/admin.commissions",
    parentId: "routes/admin",
    path: "commissions",
    index: void 0,
    caseSensitive: void 0,
    module: route3
  },
  "routes/admin.withdrawals": {
    id: "routes/admin.withdrawals",
    parentId: "routes/admin",
    path: "withdrawals",
    index: void 0,
    caseSensitive: void 0,
    module: route4
  },
  "routes/apps.revup.$page": {
    id: "routes/apps.revup.$page",
    parentId: "root",
    path: "apps/revup/:page",
    index: void 0,
    caseSensitive: void 0,
    module: route5
  },
  "routes/admin.products": {
    id: "routes/admin.products",
    parentId: "routes/admin",
    path: "products",
    index: void 0,
    caseSensitive: void 0,
    module: route6
  },
  "routes/admin._index": {
    id: "routes/admin._index",
    parentId: "routes/admin",
    path: void 0,
    index: true,
    caseSensitive: void 0,
    module: route7
  },
  "routes/auth.login": {
    id: "routes/auth.login",
    parentId: "root",
    path: "auth/login",
    index: void 0,
    caseSensitive: void 0,
    module: route8
  },
  "routes/auth.$": {
    id: "routes/auth.$",
    parentId: "root",
    path: "auth/*",
    index: void 0,
    caseSensitive: void 0,
    module: route9
  },
  "routes/_index": {
    id: "routes/_index",
    parentId: "root",
    path: void 0,
    index: true,
    caseSensitive: void 0,
    module: route10
  },
  "routes/admin": {
    id: "routes/admin",
    parentId: "root",
    path: "admin",
    index: void 0,
    caseSensitive: void 0,
    module: route11
  },
  "routes/$": {
    id: "routes/$",
    parentId: "root",
    path: "*",
    index: void 0,
    caseSensitive: void 0,
    module: route12
  }
};
export {
  serverManifest as assets,
  assetsBuildDirectory,
  basename,
  entry,
  future,
  isSpaMode,
  mode,
  publicPath,
  routes
};
