import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { createShare } from "../services/revup.server";

async function getProductStatus(shop: string, productGid: string) {
  const product = await prisma.revupProduct.findFirst({
    where: {
      shop,
      productGid,
      isRevup: true,
    },
  });

  return json({
    isRevup: Boolean(product),
    directCommissionPct: product?.directCommissionPct ?? 0,
    throughoutCommissionPct: product?.throughoutCommissionPct ?? 0,
  });
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { session } = await authenticate.public.appProxy(request);
  if (!session) {
    return json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);

  if (params.page === "product-status") {
    const productGid =
      url.searchParams.get("product_gid") ||
      url.searchParams.get("productGid") ||
      "";
    return getProductStatus(session.shop, productGid);
  }

  return json({ error: "Not found" }, { status: 404 });
}

export async function action({ request, params }: ActionFunctionArgs) {
  const { session } = await authenticate.public.appProxy(request);
  if (!session) {
    return json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const proxyCustomerId = url.searchParams.get("logged_in_customer_id");

  if (params.page === "product-status") {
    const formData = await request.formData();
    const productGid = String(
      formData.get("product_gid") || formData.get("productGid") || "",
    );
    return getProductStatus(session.shop, productGid);
  }

  if (params.page === "share") {
    const formData = await request.formData();
    const rawCustomerId =
      proxyCustomerId || String(formData.get("customer_id") || "");

    if (!rawCustomerId) {
      return json({ ok: false, message: "Login to continue" }, { status: 401 });
    }

    const sharerCustomerId = rawCustomerId.startsWith("gid://")
      ? rawCustomerId
      : `gid://shopify/Customer/${rawCustomerId}`;

    const productGid = String(formData.get("product_gid") || "");
    const productHandle = String(formData.get("product_handle") || "");
    const title = String(formData.get("product_title") || "");
    const description = String(formData.get("product_description") || "");
    const parentToken = String(formData.get("parent_token") || "") || null;

    const share = await createShare({
      shop: session.shop,
      productGid,
      productHandle: productHandle || null,
      sharerCustomerId,
      parentToken,
    });

    const sharePath = productHandle
      ? `/products/${productHandle}?revup_ref=${share.token}`
      : `/?revup_ref=${share.token}`;

    return json({
      ok: true,
      token: share.token,
      url: sharePath,
      title,
      description,
    });
  }

  return json({ error: "Not found" }, { status: 404 });
}
