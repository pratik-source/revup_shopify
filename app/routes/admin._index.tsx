import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { formatMoney } from "../utils/money";
import {
  Card,
  Grid,
  Text,
  BlockStack,
  Icon,
  InlineStack,
  Banner,
  Button,
} from "@shopify/polaris";
import {
  ProductIcon,
  OrderIcon,
  AlertBubbleIcon,
  CheckCircleIcon,
} from "@shopify/polaris-icons";

interface MenuItemNode {
  title: string;
  url: string;
  type: string;
}

interface MenuNode {
  id: string;
  handle: string;
  items: MenuItemNode[];
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const apiKey = process.env.SHOPIFY_API_KEY || "";
  const storeHandle = session.shop.replace(".myshopify.com", "");

  const [products, commissions, withdrawals, shopRes] = await Promise.all([
    prisma.revupProduct.count({
      where: { shop: session.shop, isRevup: true },
    }),
    prisma.commission.findMany({ where: { shop: session.shop } }),
    prisma.withdrawal.count({
      where: { shop: session.shop, status: "requested" },
    }),
    admin.graphql(`
      #graphql
      query ShopCurrency {
        shop {
          currencyCode
        }
      }
    `),
  ]);

  const shopJson = await shopRes.json();
  const shopCurrency = shopJson?.data?.shop?.currencyCode || "INR";
  const total = commissions.reduce((sum, row) => sum + row.amount, 0);
  const currency = commissions[0]?.currency || shopCurrency;

  let step1Done = false;
  let step2Done = false;
  let customerAccountMenuUrl = `https://admin.shopify.com/store/${storeHandle}/content/menus`;

  try {
    const setupRes = await admin.graphql(`
      #graphql
      query StorefrontSetupStatus {
        themes(first: 1, roles: [MAIN]) {
          nodes {
            id
            files(filenames: ["templates/product.json", "config/settings_data.json"]) {
              nodes {
                filename
                body {
                  ... on OnlineStoreThemeFileBodyText {
                    content
                  }
                }
              }
            }
          }
        }
        menus(first: 25) {
          nodes {
            id
            handle
            items {
              title
              url
              type
            }
          }
        }
      }
    `);

    const setupJson = await setupRes.json();

    if (setupJson?.errors?.length) {
      console.warn("[REVUP SETUP GRAPHQL ERRORS]", setupJson.errors);
    }

    const themeFiles = setupJson?.data?.themes?.nodes?.[0]?.files?.nodes || [];

    const hasActiveRevupBlock = (node: unknown): boolean => {
      if (!node || typeof node !== "object") return false;
      const record = node as Record<string, unknown>;
      if (typeof record.type === "string") {
        const typeLower = record.type.toLowerCase();
        const isRevupBlock =
          typeLower.includes("revup-share") ||
          typeLower.includes("eece9976-4fa8-e5c8-83b1-895831d8a82f4ab81227") ||
          (apiKey && typeLower.includes(apiKey.toLowerCase()));
        if (isRevupBlock && record.disabled !== true) {
          return true;
        }
      }
      return Object.values(record).some((val) => hasActiveRevupBlock(val));
    };

    step1Done = themeFiles.some(
      (file: { filename: string; body?: { content?: string } }) => {
        const raw = file?.body?.content;
        if (!raw) return false;
        try {
          const cleaned = raw.replace(/\/\*[\s\S]*?\*\//g, "").trim();
          return hasActiveRevupBlock(JSON.parse(cleaned));
        } catch {
          return (
            raw.includes("revup-share") ||
            raw.includes("eece9976-4fa8-e5c8-83b1-895831d8a82f4ab81227")
          );
        }
      },
    );

    const menus: MenuNode[] = setupJson?.data?.menus?.nodes || [];
    const customerMenu = menus.find(
      (m) => m.handle === "customer-account-main-menu",
    );
    const numericMenuId = customerMenu?.id?.split("/").pop();
    if (numericMenuId) {
      customerAccountMenuUrl = `https://admin.shopify.com/store/${storeHandle}/content/menus/${numericMenuId}`;
    }

    step2Done = Boolean(
      customerMenu?.items?.some((item) => {
        const title = (item.title || "").toLowerCase();
        const url = (item.url || "").toLowerCase();
        return (
          title.includes("reward") ||
          title.includes("revup") ||
          url.includes("revup") ||
          (apiKey && url.includes(apiKey.toLowerCase()))
        );
      }),
    );
  } catch (err) {
    console.warn("[REVUP SETUP STATUS QUERY SKIPPED]", err);
  }

  return {
    products,
    total,
    currency,
    withdrawals,
    storeHandle,
    apiKey,
    customerAccountMenuUrl,
    step1Done,
    step2Done,
  };
}

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();

  const blockHandle = "revup-share";
  const themeEditorUrl = `https://admin.shopify.com/store/${data.storeHandle}/themes/current/editor?template=product&addAppBlockId=${data.apiKey}/${blockHandle}`;
  const isSetupComplete = data.step1Done && data.step2Done;

  return (
    <BlockStack gap="500">
      {!isSetupComplete && (
        <Banner title="Quick Storefront Setup" tone="info">
          <BlockStack gap="300">
            <Text variant="bodyMd" as="p">
              Complete these two steps so customers can share products and view
              their Rewards &amp; Earnings dashboard:
            </Text>
            <InlineStack gap="300">
              <Button
                url={data.step1Done ? undefined : themeEditorUrl}
                target={data.step1Done ? undefined : "_top"}
                disabled={data.step1Done}
                icon={data.step1Done ? CheckCircleIcon : undefined}
              >
                {data.step1Done
                  ? "1. Theme Sharing Enabled"
                  : "1. Enable Theme Sharing"}
              </Button>
              <Button
                url={data.step2Done ? undefined : data.customerAccountMenuUrl}
                target={data.step2Done ? undefined : "_top"}
                disabled={data.step2Done}
                icon={data.step2Done ? CheckCircleIcon : undefined}
              >
                {data.step2Done
                  ? "2. Rewards Menu Added"
                  : "2. Add Rewards Menu to Customer Accounts"}
              </Button>
            </InlineStack>
          </BlockStack>
        </Banner>
      )}

      <Text variant="headingLg" as="h2">
        Overview Dashboard
      </Text>
      <Grid>
        <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 4 }}>
          <Card>
            <BlockStack gap="200">
              <InlineStack align="space-between">
                <Text variant="headingMd" as="h3">
                  Revup Products
                </Text>
                <Icon source={ProductIcon} tone="base" />
              </InlineStack>
              <Text variant="heading2xl" as="p">
                {data.products}
              </Text>
              <Text variant="bodySm" as="span" tone="subdued">
                Active products with sharing enabled
              </Text>
            </BlockStack>
          </Card>
        </Grid.Cell>
        <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 4 }}>
          <Card>
            <BlockStack gap="200">
              <InlineStack align="space-between">
                <Text variant="headingMd" as="h3">
                  Total Commissions
                </Text>
                <Icon source={OrderIcon} tone="base" />
              </InlineStack>
              <Text variant="heading2xl" as="p">
                {formatMoney(data.total, data.currency)}
              </Text>
              <Text variant="bodySm" as="span" tone="subdued">
                Accumulated referral commissions
              </Text>
            </BlockStack>
          </Card>
        </Grid.Cell>
        <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 4 }}>
          <Card>
            <BlockStack gap="200">
              <InlineStack align="space-between">
                <Text variant="headingMd" as="h3">
                  Pending Withdrawals
                </Text>
                <Icon source={AlertBubbleIcon} tone="base" />
              </InlineStack>
              <Text variant="heading2xl" as="p">
                {data.withdrawals}
              </Text>
              <Text variant="bodySm" as="span" tone="subdued">
                Withdrawal requests waiting for payout
              </Text>
            </BlockStack>
          </Card>
        </Grid.Cell>
      </Grid>
    </BlockStack>
  );
}
