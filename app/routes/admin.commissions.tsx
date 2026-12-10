import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import {
  Form,
  useLoaderData,
  useNavigation,
  useSearchParams,
} from "@remix-run/react";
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
  Select,
} from "@shopify/polaris";

const ALLOWED_LIMITS = [10, 20, 50, 75, 100, 200, 500];

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const requestedLimit = Number(url.searchParams.get("limit")) || 10;
  const limit = ALLOWED_LIMITS.includes(requestedLimit) ? requestedLimit : 10;
  const requestedPage = Math.max(1, Number(url.searchParams.get("page")) || 1);

  const totalCount = await prisma.commission.count({
    where: { shop: session.shop },
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(requestedPage, totalPages);

  const commissions = await prisma.commission.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * limit,
    take: limit,
    include: { sourceShare: true },
  });

  const customerIds = [...new Set(commissions.map((item) => item.customerId))];
  const productGids = [...new Set(commissions.map((item) => item.productGid))];

  const [customerMap, productMap] = await Promise.all([
    getCustomers(admin, customerIds),
    getProductTitles(admin, productGids),
  ]);

  const storeHandle = session.shop.replace(".myshopify.com", "");

  return {
    commissions,
    customerMap,
    productMap,
    storeHandle,
    page,
    limit,
    totalCount,
    totalPages,
  };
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
  const {
    commissions,
    customerMap,
    productMap,
    storeHandle,
    page,
    limit,
    totalCount,
    totalPages,
  } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigation = useNavigation();
  const isSyncing = navigation.state === "submitting";

  const resourceName = {
    singular: "commission",
    plural: "commissions",
  };

  function updatePagination(nextPage: number, nextLimit: number) {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextPage));
    next.set("limit", String(nextLimit));
    setSearchParams(next);
  }

  const startItem = totalCount === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, totalCount);

  const rowMarkup = commissions.map((row, index) => {
    const customer = customerMap[row.customerId] || {
      name: `Customer #${row.customerId}`,
      email: "",
    };
    const productTitle =
      productMap[row.productGid] ||
      `Product #${row.productGid.split("/").pop()}`;
    const orderId = row.orderGid.split("/").pop();
    const orderAdminUrl = `https://admin.shopify.com/store/${storeHandle}/orders/${orderId}`;
    const refUrl = `/apps/revup/ref?token=${row.sourceShare.token}`;
    const createdDate = new Date(row.createdAt);

    return (
      <IndexTable.Row id={row.id} key={row.id} position={index}>
        <IndexTable.Cell>
          <Link url={orderAdminUrl} target="_top">
            <Text variant="bodyMd" fontWeight="bold" as="span">
              #{orderId}
            </Text>
          </Link>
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
        <IndexTable.Cell>{createdDate.toLocaleDateString()}</IndexTable.Cell>
        <IndexTable.Cell>
          {createdDate.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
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
        <InlineStack gap="300" blockAlign="center">
          <Select
            label="Rows per page"
            labelInline
            options={ALLOWED_LIMITS.map((val) => ({
              label: String(val),
              value: String(val),
            }))}
            value={String(limit)}
            onChange={(val) => updatePagination(1, Number(val))}
          />
          <Form method="post">
            <Button submit loading={isSyncing}>
              Sync Paid Orders
            </Button>
          </Form>
        </InlineStack>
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
            { title: "Time" },
          ]}
          selectable={false}
          pagination={{
            hasPrevious: page > 1,
            onPrevious: () => updatePagination(page - 1, limit),
            hasNext: page < totalPages,
            onNext: () => updatePagination(page + 1, limit),
            label: `${startItem}-${endItem} of ${totalCount} (Page ${page} of ${totalPages})`,
          }}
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
