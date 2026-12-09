import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Form, useLoaderData, useNavigation } from "@remix-run/react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { formatMoney } from "../utils/money";
import {
  getCustomers,
  getProductTitles,
} from "../services/shopify-graphql.server";
import { calculateOrderCommissions } from "../services/revup.server";
import {
  Card,
  Text,
  BlockStack,
  IndexTable,
  Badge,
  Link,
  Box,
  InlineStack,
  Button,
} from "@shopify/polaris";

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const commissions = await prisma.commission.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
    take: 300,
    include: { sourceShare: true },
  });

  const customerIds = [...new Set(commissions.map((item) => item.customerId))];
  const productGids = [...new Set(commissions.map((item) => item.productGid))];

  const [customerMap, productMap] = await Promise.all([
    getCustomers(admin, customerIds),
    getProductTitles(admin, productGids),
  ]);

  return { commissions, customerMap, productMap };
}

export async function action({ request }: ActionFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);

  const response = await admin.graphql(`
    #graphql
    query RecentPaidOrders {
      orders(first: 20, sortKey: CREATED_AT, reverse: true, query: "financial_status:paid") {
        nodes {
          id
          currencyCode
          customer {
            id
          }
          customAttributes {
            key
            value
          }
          lineItems(first: 50) {
            nodes {
              product {
                id
              }
              discountedTotalSet {
                shopMoney {
                  amount
                }
              }
              customAttributes {
                key
                value
              }
            }
          }
        }
      }
    }
  `);

  const payload = await response.json();
  const orders = payload?.data?.orders?.nodes || [];

  for (const order of orders) {
    const orderAttrToken = (order.customAttributes || []).find(
      (attr: { key?: string; value?: string }) =>
        attr.key === "_revup_share_token",
    )?.value;

    const lineItems = (order.lineItems?.nodes || []).map((item: any) => {
      const propToken = (item.customAttributes || []).find(
        (attr: { key?: string; value?: string }) =>
          attr.key === "_revup_share_token",
      )?.value;

      return {
        productGid: item.product?.id || "",
        amount: Number(item.discountedTotalSet?.shopMoney?.amount || 0),
        revupShareToken: propToken || orderAttrToken || null,
      };
    });

    await calculateOrderCommissions({
      shop: session.shop,
      orderGid: order.id,
      currency: order.currencyCode || "INR",
      buyerCustomerId: order.customer?.id || "",
      lineItems,
    });
  }

  return null;
}

export default function Commissions() {
  const { commissions, customerMap, productMap } =
    useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const isSyncing = navigation.state === "submitting";

  const resourceName = {
    singular: "commission",
    plural: "commissions",
  };

  const rowMarkup = commissions.map((row, index) => {
    const customer = customerMap[row.customerId] || {
      name: `Customer #${row.customerId}`,
      email: "",
    };
    const productTitle =
      productMap[row.productGid] ||
      `Product #${row.productGid.split("/").pop()}`;
    const orderId = row.orderGid.split("/").pop();
    const refUrl = `/apps/revup/ref?token=${row.sourceShare.token}`;

    return (
      <IndexTable.Row id={row.id} key={row.id} position={index}>
        <IndexTable.Cell>
          <Text variant="bodyMd" fontWeight="bold" as="span">
            #{orderId}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>{productTitle}</IndexTable.Cell>
        <IndexTable.Cell>
          <BlockStack>
            <Text variant="bodyMd" as="span">
              {customer.name}
            </Text>
            {customer.email && (
              <Text variant="bodySm" tone="subdued" as="span">
                {customer.email}
              </Text>
            )}
          </BlockStack>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Badge
            tone={row.commissionType === "direct" ? "success" : "attention"}
          >
            {row.commissionType === "direct" ? "Direct" : "Throughout"}
          </Badge>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Link url={refUrl} target="_blank">
            {row.sourceShare.token.slice(0, 8)}...
          </Link>
        </IndexTable.Cell>
        <IndexTable.Cell>
          {formatMoney(row.amount, row.currency)}
        </IndexTable.Cell>
        <IndexTable.Cell>
          {new Date(row.createdAt).toLocaleDateString()}
        </IndexTable.Cell>
      </IndexTable.Row>
    );
  });

  return (
    <BlockStack gap="400">
      <InlineStack align="space-between" blockAlign="center">
        <BlockStack gap="100">
          <Text variant="headingLg" as="h2">
            Revup Commissions
          </Text>
          <Text variant="bodyMd" as="p" tone="subdued">
            View and track commissions generated by customer referrals.
          </Text>
        </BlockStack>
        <Form method="post">
          <Button submit loading={isSyncing}>
            Sync Paid Orders
          </Button>
        </Form>
      </InlineStack>

      <Card padding="0">
        <IndexTable
          resourceName={resourceName}
          itemCount={commissions.length}
          headings={[
            { title: "Order" },
            { title: "Product" },
            { title: "User (Sharer)" },
            { title: "Type" },
            { title: "Referral Token" },
            { title: "Amount" },
            { title: "Date" },
          ]}
          selectable={false}
        >
          {rowMarkup}
        </IndexTable>

        {commissions.length === 0 && (
          <Box padding="400" align="center">
            <Text variant="bodyMd" tone="subdued" as="span">
              No commissions found.
            </Text>
          </Box>
        )}
      </Card>
    </BlockStack>
  );
}
