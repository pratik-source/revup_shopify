import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Form, useLoaderData, useNavigation } from "@remix-run/react";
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
} from "@shopify/polaris";

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const withdrawals = await prisma.withdrawal.findMany({
    where: { shop: session.shop },
    orderBy: { requestedAt: "desc" },
    take: 300,
  });

  const customerIds = [...new Set(withdrawals.map((item) => item.customerId))];
  const customerMap = await getCustomers(admin, customerIds);

  return { withdrawals, customerMap };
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
  const { withdrawals, customerMap } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  const resourceName = {
    singular: "withdrawal request",
    plural: "withdrawal requests",
  };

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
          <Badge tone={row.status === "processed" ? "success" : "attention"}>
            {row.status === "processed" ? "Processed" : "Requested"}
          </Badge>
        </IndexTable.Cell>
        <IndexTable.Cell>
          {row.status === "processed" ? (
            <Badge tone="success">Processed</Badge>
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
      <Text variant="headingLg" as="h2">
        Withdraw Requests
      </Text>
      <Text variant="bodyMd" as="p" tone="subdued">
        Manage payout requests submitted by storefront referrers.
      </Text>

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
            { title: "Action" },
          ]}
          selectable={false}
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
