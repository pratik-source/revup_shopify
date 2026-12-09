import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { calculateOrderCommissions } from "../services/revup.server";

export async function action({ request }: ActionFunctionArgs) {
  const { shop, topic, payload } = await authenticate.webhook(request);
  console.log("[REVUP WEBHOOK]", {
    shop,
    topic,
    orderId: payload?.id,
    financialStatus: payload?.financial_status,
  });

  if (topic !== "ORDERS_PAID" || !payload) {
    return new Response("Ignored", { status: 200 });
  }

  // Ensure payment is actually completed (covers both online gateways and COD once marked paid)
  if (payload.financial_status !== "paid") {
    return new Response("Order not paid yet", { status: 200 });
  }

  const orderGid = String(
    payload.admin_graphql_api_id || `gid://shopify/Order/${payload.id}`,
  );
  const currency = String(payload.currency || "INR");

  const orderAttrToken = (payload.note_attributes || []).find(
    (attr: { name?: string; value?: string }) =>
      attr.name === "_revup_share_token",
  )?.value;

  const lineItems = (payload.line_items || []).map((item: any) => {
    const propToken = (item.properties || []).find(
      (p: { name?: string; value?: string }) => p.name === "_revup_share_token",
    )?.value;

    const unitPrice = Number(item.price || 0);
    const discount = Number(item.total_discount || 0);
    const quantity = Number(item.quantity || 1);
    const amount = Math.max(0, unitPrice * quantity - discount);

    return {
      productGid: item.product_id
        ? `gid://shopify/Product/${item.product_id}`
        : "",
      amount,
      revupShareToken: propToken || orderAttrToken || null,
    };
  });

  const buyerCustomerId = String(
    payload.customer?.admin_graphql_api_id || payload.customer?.id || "",
  );

  const created = await calculateOrderCommissions({
    shop,
    orderGid,
    currency,
    buyerCustomerId,
    lineItems,
  });

  console.log("[REVUP COMMISSIONS CREATED]", created);

  return new Response("OK", { status: 200 });
}
