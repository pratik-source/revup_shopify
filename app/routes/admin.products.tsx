import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useFetcher } from "@remix-run/react";
import { useState, useEffect, useRef } from "react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getProducts } from "../services/shopify-graphql.server";
import {
  Card,
  Text,
  Checkbox,
  TextField,
  Button,
  BlockStack,
  InlineStack,
  Grid,
  Banner,
  Spinner,
  Box,
} from "@shopify/polaris";

const PAGE_LIMIT = 10;

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const cursor = url.searchParams.get("cursor");

  const [{ products, pageInfo }, settings] = await Promise.all([
    getProducts(admin, { limit: PAGE_LIMIT, cursor }),
    prisma.revupProduct.findMany({ where: { shop: session.shop } }),
  ]);

  const settingsByProduct = Object.fromEntries(
    settings.map((item) => [item.productGid, item]),
  );

  return { products, pageInfo, settingsByProduct };
}

export async function action({ request }: ActionFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "SINGLE");

  const isRevup = form.get("isRevup") === "true";
  const totalCommissionPct = clampPercent(form.get("totalCommissionPct"));
  const directCommissionPct = clampPercent(form.get("directCommissionPct"));
  const throughoutCommissionPct = clampPercent(
    form.get("throughoutCommissionPct"),
  );
  const normalizedTotalCommissionPct = Math.max(
    totalCommissionPct,
    directCommissionPct + throughoutCommissionPct,
  );

  if (intent === "BULK_ALL") {
    let cursor: string | null = null;
    let hasNext = true;

    while (hasNext) {
      const page = await getProducts(admin, { limit: 50, cursor });
      for (const p of page.products) {
        await prisma.revupProduct.upsert({
          where: { shop_productGid: { shop: session.shop, productGid: p.id } },
          create: {
            shop: session.shop,
            productGid: p.id,
            productTitle: p.title,
            isRevup,
            totalCommissionPct: normalizedTotalCommissionPct,
            directCommissionPct,
            throughoutCommissionPct,
          },
          update: {
            productTitle: p.title,
            isRevup,
            totalCommissionPct: normalizedTotalCommissionPct,
            directCommissionPct,
            throughoutCommissionPct,
          },
        });
      }
      hasNext = page.pageInfo.hasNextPage;
      cursor = page.pageInfo.endCursor;
    }

    return { ok: true, bulkApplied: true };
  }

  const productGid = String(form.get("productGid") || "");
  const productTitle = String(form.get("productTitle") || "");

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

  return { ok: true };
}

export default function Products() {
  const initialData = useLoaderData<typeof loader>();
  const paginationFetcher = useFetcher<typeof loader>();

  const [items, setItems] = useState(initialData.products);
  const [settingsMap, setSettingsMap] = useState(initialData.settingsByProduct);
  const [pageInfo, setPageInfo] = useState(initialData.pageInfo);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Sync if initial loader revalidates after a single or bulk save
  useEffect(() => {
    setSettingsMap((prev) => ({
      ...prev,
      ...initialData.settingsByProduct,
    }));
  }, [initialData.settingsByProduct]);

  // Append next 10 products when paginationFetcher resolves
  useEffect(() => {
    if (!paginationFetcher.data || paginationFetcher.state !== "idle") return;

    const incoming = paginationFetcher.data.products || [];
    setItems((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const uniqueNext = incoming.filter((p) => !existingIds.has(p.id));
      return [...prev, ...uniqueNext];
    });
    setSettingsMap((prev) => ({
      ...prev,
      ...paginationFetcher.data!.settingsByProduct,
    }));
    setPageInfo(paginationFetcher.data.pageInfo);
  }, [paginationFetcher.data, paginationFetcher.state]);

  // Trigger next page fetch when scrolling reaches the bottom sentinel
  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !pageInfo.hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (
          first?.isIntersecting &&
          pageInfo.hasNextPage &&
          pageInfo.endCursor &&
          paginationFetcher.state === "idle"
        ) {
          paginationFetcher.load(
            `/admin/products?cursor=${encodeURIComponent(pageInfo.endCursor)}`,
          );
        }
      },
      {
        root,
        rootMargin: "150px",
        threshold: 0.1,
      },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [pageInfo, paginationFetcher]);

  return (
    <BlockStack gap="400">
      <BlockStack gap="100">
        <Text variant="headingLg" as="h2">
          Products configuration
        </Text>
        <Text variant="bodyMd" as="p" tone="subdued">
          Select which products are Revup products and configure referral
          commission percentages.
        </Text>
      </BlockStack>

      {/* One-Click Storewide Bulk Setup Card */}
      <BulkStorewideForm />

      <div
        ref={scrollContainerRef}
        style={{
          maxHeight: "70vh",
          overflowY: "auto",
          paddingRight: "4px",
        }}
      >
        <BlockStack gap="400">
          {items.map((product) => (
            <ProductSettingsForm
              key={product.id}
              product={product}
              setting={settingsMap[product.id]}
            />
          ))}

          {items.length === 0 && (
            <Card>
              <Text variant="bodyMd" as="p" tone="subdued">
                No products found in your Shopify store.
              </Text>
            </Card>
          )}

          {/* Bottom scroll sentinel */}
          <div ref={sentinelRef} style={{ height: "1px" }} />

          {paginationFetcher.state === "loading" && (
            <Box padding="400">
              <InlineStack align="center" gap="200">
                <Spinner size="small" />
                <Text variant="bodySm" tone="subdued" as="span">
                  Loading more products...
                </Text>
              </InlineStack>
            </Box>
          )}

          {!pageInfo.hasNextPage && items.length > 0 && (
            <Box paddingBlockEnd="400">
              <InlineStack align="center">
                <Text variant="bodySm" tone="subdued" as="span">
                  Showing all {items.length} products
                </Text>
              </InlineStack>
            </Box>
          )}
        </BlockStack>
      </div>
    </BlockStack>
  );
}

function BulkStorewideForm() {
  const bulkFetcher = useFetcher<{ ok?: boolean; bulkApplied?: boolean }>();
  const [isRevup, setIsRevup] = useState(true);
  const [total, setTotal] = useState("10");
  const [direct, setDirect] = useState("7");
  const [throughout, setThroughout] = useState("3");

  const isSaving = bulkFetcher.state !== "idle";
  const totalNum = Number(total) || 0;
  const directNum = Number(direct) || 0;
  const throughoutNum = Number(throughout) || 0;
  const showWarning = isRevup && directNum + throughoutNum > totalNum;

  return (
    <Card>
      <bulkFetcher.Form method="post">
        <input type="hidden" name="intent" value="BULK_ALL" />
        <input type="hidden" name="isRevup" value={String(isRevup)} />

        <BlockStack gap="400">
          <BlockStack gap="100">
            <Text variant="headingMd" as="h3">
              Apply Storewide Defaults (All Products)
            </Text>
            <Text variant="bodySm" as="p" tone="subdued">
              Enable or disable Revup across every product in your catalog in
              one click. You can still customize individual products below.
            </Text>
          </BlockStack>

          {bulkFetcher.data?.bulkApplied && !isSaving && (
            <Banner tone="success">
              <p>Storewide settings applied to all products.</p>
            </Banner>
          )}

          <Checkbox
            label="Enable Revup sharing on all products"
            checked={isRevup}
            onChange={(val) => setIsRevup(val)}
          />

          {isRevup && (
            <BlockStack gap="300">
              <Grid>
                <Grid.Cell columnSpan={{ xs: 6, sm: 2, md: 4 }}>
                  <TextField
                    label="Default total commission"
                    type="number"
                    name="totalCommissionPct"
                    value={total}
                    onChange={(val) => setTotal(val)}
                    suffix="%"
                    autoComplete="off"
                    min={0}
                    max={100}
                  />
                </Grid.Cell>
                <Grid.Cell columnSpan={{ xs: 6, sm: 2, md: 4 }}>
                  <TextField
                    label="Default direct commission"
                    type="number"
                    name="directCommissionPct"
                    value={direct}
                    onChange={(val) => setDirect(val)}
                    suffix="%"
                    autoComplete="off"
                    min={0}
                    max={100}
                  />
                </Grid.Cell>
                <Grid.Cell columnSpan={{ xs: 6, sm: 2, md: 4 }}>
                  <TextField
                    label="Default throughout commission"
                    type="number"
                    name="throughoutCommissionPct"
                    value={throughout}
                    onChange={(val) => setThroughout(val)}
                    suffix="%"
                    autoComplete="off"
                    min={0}
                    max={100}
                  />
                </Grid.Cell>
              </Grid>

              {showWarning && (
                <Banner tone="warning">
                  <p>
                    <strong>Warning:</strong> Direct ({direct}%) + Throughout (
                    {throughout}%) exceeds Total ({total}%). Applying will set
                    Total to {directNum + throughoutNum}%.
                  </p>
                </Banner>
              )}
            </BlockStack>
          )}

          <InlineStack align="end">
            <Button submit variant="primary" loading={isSaving}>
              Apply to All Products
            </Button>
          </InlineStack>
        </BlockStack>
      </bulkFetcher.Form>
    </Card>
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
  const saveFetcher = useFetcher();
  const [isRevup, setIsRevup] = useState(Boolean(setting?.isRevup));
  const [total, setTotal] = useState(String(setting?.totalCommissionPct || 0));
  const [direct, setDirect] = useState(
    String(setting?.directCommissionPct || 0),
  );
  const [throughout, setThroughout] = useState(
    String(setting?.throughoutCommissionPct || 0),
  );

  // Keep local card inputs in sync when storewide bulk settings are applied
  useEffect(() => {
    setIsRevup(Boolean(setting?.isRevup));
    setTotal(String(setting?.totalCommissionPct || 0));
    setDirect(String(setting?.directCommissionPct || 0));
    setThroughout(String(setting?.throughoutCommissionPct || 0));
  }, [
    setting?.isRevup,
    setting?.totalCommissionPct,
    setting?.directCommissionPct,
    setting?.throughoutCommissionPct,
  ]);

  const isSaving = saveFetcher.state !== "idle";

  const totalNum = Number(total) || 0;
  const directNum = Number(direct) || 0;
  const throughoutNum = Number(throughout) || 0;
  const showWarning = isRevup && directNum + throughoutNum > totalNum;

  return (
    <Card>
      <saveFetcher.Form method="post">
        <input type="hidden" name="intent" value="SINGLE" />
        <input type="hidden" name="productGid" value={product.id} />
        <input type="hidden" name="productTitle" value={product.title} />
        <input type="hidden" name="isRevup" value={String(isRevup)} />

        <BlockStack gap="400">
          <Text variant="headingMd" as="h3">
            {product.title}
          </Text>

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
                    <strong>Warning:</strong> The sum of Direct ({direct}%) and
                    Throughout ({throughout}%) commission exceeds the Total
                    commission ({total}%). Saving will automatically increase
                    the total commission to {directNum + throughoutNum}%.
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
      </saveFetcher.Form>
    </Card>
  );
}

function clampPercent(value: FormDataEntryValue | null) {
  const number = Number(value || 0);
  return Math.max(0, Math.min(100, Number.isFinite(number) ? number : 0));
}
