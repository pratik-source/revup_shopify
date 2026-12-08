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
} from "@shopify/polaris";
import {
  ProductIcon,
  OrderIcon,
  AlertBubbleIcon,
} from "@shopify/polaris-icons";

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const [products, commissions, withdrawals, shopRes] = await Promise.all([
    prisma.revupProduct.count({ where: { shop: session.shop, isRevup: true } }),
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

  return { products, total, currency, withdrawals };
}

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();

  return (
    <BlockStack gap="500">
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
