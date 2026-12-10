import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop, payload } = await authenticate.webhook(request);

  switch (topic) {
    case "CUSTOMERS_DATA_REQUEST":
      // Export customer commission/withdrawal data if requested by merchant
      break;

    case "CUSTOMERS_REDACT": {
      const customerNumericId = payload?.customer?.id;
      if (customerNumericId) {
        const customerGid = `gid://shopify/Customer/${customerNumericId}`;
        await prisma.bankAccount.deleteMany({
          where: { shop, customerId: customerGid },
        });
      }
      break;
    }

    case "SHOP_REDACT":
      await prisma.$transaction([
        prisma.commission.deleteMany({ where: { shop } }),
        prisma.withdrawal.deleteMany({ where: { shop } }),
        prisma.bankAccount.deleteMany({ where: { shop } }),
        prisma.revupShare.deleteMany({ where: { shop } }),
        prisma.revupProduct.deleteMany({ where: { shop } }),
        prisma.session.deleteMany({ where: { shop } }),
      ]);
      break;
  }

  return new Response(null, { status: 200 });
};
