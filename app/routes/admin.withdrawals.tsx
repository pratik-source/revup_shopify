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
import { getCustomers } from "../services/shopify-graphql.server";
import {
  Card,
  Text,
  BlockStack,
  IndexTable,
  Badge,
  Button,
  Box,
  InlineStack,
  Select,
} from "@shopify/polaris";

const ALLOWED_LIMITS = [10, 20, 50, 75, 100, 200, 500];

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const requestedLimit = Number(url.searchParams.get("limit")) || 10;
  const limit = ALLOWED_LIMITS.includes(requestedLimit) ? requestedLimit : 10;
  const requestedPage = Math.max(1, Number(url.searchParams.get("page")) || 1);

  const totalCount = await prisma.withdrawal.count({
    where: { shop: session.shop },
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(requestedPage, totalPages);

  const withdrawals = await prisma.withdrawal.findMany({
    where: { shop: session.shop },
    orderBy: { requestedAt: "desc" },
    skip: (page - 1) * limit,
    take: limit,
  });

  const customerIds = [...new Set(withdrawals.map((item) => item.customerId))];
  const customerMap = await getCustomers(admin, customerIds);

  return { withdrawals, customerMap, page, limit, totalCount, totalPages };
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const id = String(form.get("id") || "");

  await prisma.withdrawal.updateMany({
    where: { id, shop: session.shop, status: "requested" },
    data: { status: "processed", processedAt: new Date() },
  });

  return null;
}

export default function Withdrawals() {
  const { withdrawals, customerMap, page, limit, totalCount, totalPages } =
    useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  const resourceName = {
    singular: "withdrawal request",
    plural: "withdrawal requests",
  };

  function updatePagination(nextPage: number, nextLimit: number) {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextPage));
    next.set("limit", String(nextLimit));
    setSearchParams(next);
  }

  const startItem = totalCount === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, totalCount);

  const rowMarkup = withdrawals.map((row, index) => {
    const customer = customerMap[row.customerId] || {
      name: `Customer #${row.customerId}`,
      email: "",
    };

    return (
      <IndexTable.Row id={row.id} key={row.id} position={index}>
        <IndexTable.Cell>
          <BlockStack>
            <Text variant="bodyMd" fontWeight="bold" as="span">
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
          <BlockStack gap="100">
            <Text variant="bodyMd" as="span">
              <strong>Bank:</strong> {row.bankName}
            </Text>
            <Text variant="bodySm" tone="subdued" as="span">
              <strong>Branch:</strong> {row.branchName} | <strong>IFSC:</strong>{" "}
              {row.ifscCode}
            </Text>
            <Text variant="bodySm" tone="subdued" as="span">
              <strong>Account:</strong> {row.accountNumber} |{" "}
              <strong>Name:</strong> {row.accountName}
            </Text>
          </BlockStack>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text variant="bodyMd" fontWeight="bold" as="span">
            {formatMoney(row.amount, row.currency)}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          {new Date(row.requestedAt).toLocaleString()}
        </IndexTable.Cell>
        <IndexTable.Cell>
          {row.status === "processed" ? (
            <BlockStack gap="100">
              <Badge tone="success">Processed</Badge>
              {row.processedAt && (
                <Text variant="bodySm" tone="subdued" as="span">
                  {new Date(row.processedAt).toLocaleDateString()}
                </Text>
              )}
            </BlockStack>
          ) : (
            <Form method="post">
              <input type="hidden" name="id" value={row.id} />
              <Button
                submit
                size="slim"
                variant="primary"
                loading={isSubmitting}
              >
                Requested
              </Button>
            </Form>
          )}
        </IndexTable.Cell>
      </IndexTable.Row>
    );
  });

  return (
    <BlockStack gap="400">
      <InlineStack align="space-between" blockAlign="center">
        <BlockStack gap="100">
          <Text variant="headingLg" as="h2">
            Withdraw Requests
          </Text>
          <Text variant="bodyMd" as="p" tone="subdued">
            Manage payout requests submitted by storefront referrers.
          </Text>
        </BlockStack>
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
      </InlineStack>

      <Card padding="0">
        <IndexTable
          resourceName={resourceName}
          itemCount={withdrawals.length}
          headings={[
            { title: "User" },
            { title: "Bank details" },
            { title: "Amount" },
            { title: "Date" },
            { title: "Status" },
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

        {withdrawals.length === 0 && (
          <Box padding="400" align="center">
            <Text variant="bodyMd" tone="subdued" as="span">
              No withdrawal requests found.
            </Text>
          </Box>
        )}
      </Card>
    </BlockStack>
  );
}
