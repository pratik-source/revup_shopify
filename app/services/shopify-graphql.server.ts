export async function getProducts(
  admin: any,
  {
    limit = 10,
    cursor = null,
  }: { limit?: number; cursor?: string | null } = {},
) {
  const response = await admin.graphql(
    `#graphql
    query GetProductsPage($first: Int!, $after: String) {
      products(first: $first, after: $after, sortKey: TITLE) {
        nodes {
          id
          title
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }`,
    {
      variables: {
        first: limit,
        after: cursor,
      },
    },
  );

  const payload = await response.json();
  const connection = payload?.data?.products;

  return {
    products: connection?.nodes || [],
    pageInfo: {
      hasNextPage: Boolean(connection?.pageInfo?.hasNextPage),
      endCursor: connection?.pageInfo?.endCursor || null,
    },
  };
}

export async function getCustomers(
  admin: { graphql: (query: string, options?: unknown) => Promise<Response> },
  customerIds: string[],
) {
  if (customerIds.length === 0) return {};
  const gids = customerIds.map((id) =>
    id.startsWith("gid://") ? id : `gid://shopify/Customer/${id}`,
  );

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
      { variables: { ids: gids } },
    );

    const json = await response.json();
    const nodes = json.data?.nodes || [];
    const mapping: Record<string, { name: string; email: string }> = {};
    for (const node of nodes) {
      if (node) {
        const parts = node.id.split("/");
        const shortId = parts[parts.length - 1];
        const data = {
          name: node.displayName || "Unknown Customer",
          email: node.email || "No email",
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

export async function getProductTitles(
  admin: { graphql: (query: string, options?: unknown) => Promise<Response> },
  productGids: string[],
) {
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
      { variables: { ids: uniqGids } },
    );

    const json = await response.json();
    const nodes = json.data?.nodes || [];
    const mapping: Record<string, string> = {};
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
