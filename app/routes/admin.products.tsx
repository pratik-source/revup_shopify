import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Form, useLoaderData, useNavigation } from "@remix-run/react";
import { useState } from "react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getProducts } from "../services/shopify-graphql.server";
import { Card, Text, Checkbox, TextField, Button, BlockStack, InlineStack, Grid, Banner } from "@shopify/polaris";

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const products = await getProducts(admin);
  const settings = await prisma.revupProduct.findMany({ where: { shop: session.shop } });
  const settingsByProduct = Object.fromEntries(settings.map((item) => [item.productGid, item]));

  return { products, settingsByProduct };
}

export async function action({ request }: ActionFunctionArgs) {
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
      throughoutCommissionPct,
    },
    update: {
      productTitle,
      isRevup,
      totalCommissionPct: normalizedTotalCommissionPct,
      directCommissionPct,
      throughoutCommissionPct,
    },
  });

  return null;
}

export default function Products() {
  const { products, settingsByProduct } = useLoaderData<typeof loader>();

  return (
    <BlockStack gap="400">
      <Text variant="headingLg" as="h2">Products configuration</Text>
      <Text variant="bodyMd" as="p" tone="subdued">
        Select which products are Revup products and configure referral commission percentages.
      </Text>
      <BlockStack gap="400">
        {products.map((product) => {
          const setting = settingsByProduct[product.id];
          return <ProductSettingsForm key={product.id} product={product} setting={setting} />;
        })}
        {products.length === 0 && (
          <Card>
            <Text variant="bodyMd" as="p" tone="subdued">No products found in your Shopify store.</Text>
          </Card>
        )}
      </BlockStack>
    </BlockStack>
  );
}

function ProductSettingsForm({
  product,
  setting,
}: {
  product: { id: string; title: string };
  setting?: {
    isRevup: boolean;
    totalCommissionPct: number;
    directCommissionPct: number;
    throughoutCommissionPct: number;
  };
}) {
  const [isRevup, setIsRevup] = useState(Boolean(setting?.isRevup));
  const [total, setTotal] = useState(String(setting?.totalCommissionPct || 0));
  const [direct, setDirect] = useState(String(setting?.directCommissionPct || 0));
  const [throughout, setThroughout] = useState(String(setting?.throughoutCommissionPct || 0));
  
  const navigation = useNavigation();
  const isSaving = navigation.state === "submitting";

  const totalNum = Number(total) || 0;
  const directNum = Number(direct) || 0;
  const throughoutNum = Number(throughout) || 0;
  const showWarning = isRevup && (directNum + throughoutNum > totalNum);

  return (
    <Card>
      <Form method="post">
        <input type="hidden" name="productGid" value={product.id} />
        <input type="hidden" name="productTitle" value={product.title} />
        <input type="hidden" name="isRevup" value={String(isRevup)} />

        <BlockStack gap="400">
          <Text variant="headingMd" as="h3">{product.title}</Text>
          
          <Checkbox
            label="Is this a Revup product?"
            checked={isRevup}
            onChange={(val) => setIsRevup(val)}
            helpText="Enable customer sharing and referral chain tracking on this product page."
          />

          {isRevup && (
            <BlockStack gap="300">
              <Grid>
                <Grid.Cell columnSpan={{ xs: 6, sm: 2, md: 4 }}>
                  <TextField
                    label="Total commission"
                    type="number"
                    name="totalCommissionPct"
                    value={total}
                    onChange={(val) => setTotal(val)}
                    suffix="%"
                    autoComplete="off"
                    min={0}
                    max={100}
                    helpText="Maximum total margin for commissions"
                  />
                </Grid.Cell>
                <Grid.Cell columnSpan={{ xs: 6, sm: 2, md: 4 }}>
                  <TextField
                    label="Direct commission"
                    type="number"
                    name="directCommissionPct"
                    value={direct}
                    onChange={(val) => setDirect(val)}
                    suffix="%"
                    autoComplete="off"
                    min={0}
                    max={100}
                    helpText="Paid to the final referrer in the chain"
                  />
                </Grid.Cell>
                <Grid.Cell columnSpan={{ xs: 6, sm: 2, md: 4 }}>
                  <TextField
                    label="Throughout commission"
                    type="number"
                    name="throughoutCommissionPct"
                    value={throughout}
                    onChange={(val) => setThroughout(val)}
                    suffix="%"
                    autoComplete="off"
                    min={0}
                    max={100}
                    helpText="Shared equally among previous referrers"
                  />
                </Grid.Cell>
              </Grid>

              {showWarning && (
                <Banner tone="warning">
                  <p>
                    <strong>Warning:</strong> The sum of Direct ({direct}%) and Throughout ({throughout}%) commission exceeds the Total commission ({total}%).
                    Saving will automatically increase the total commission to {directNum + throughoutNum}%.
                  </p>
                </Banner>
              )}
            </BlockStack>
          )}

          <InlineStack align="end">
            <Button submit variant="primary" loading={isSaving}>
              Save Settings
            </Button>
          </InlineStack>
        </BlockStack>
      </Form>
    </Card>
  );
}

function clampPercent(value: FormDataEntryValue | null) {
  const number = Number(value || 0);
  return Math.max(0, Math.min(100, Number.isFinite(number) ? number : 0));
}
