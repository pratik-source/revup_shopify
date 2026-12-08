import crypto from "node:crypto";
import prisma from "../db.server";

type ChainShare = {
  id: string;
  sharerCustomerId: string;
  parentShareId: string | null;
};

export async function createShare({
  shop,
  productGid,
  productHandle,
  sharerCustomerId,
  parentToken,
}: {
  shop: string;
  productGid: string;
  productHandle?: string | null;
  sharerCustomerId: string;
  parentToken?: string | null;
}) {
  const parent = parentToken
    ? await prisma.revupShare.findFirst({
        where: { shop, token: parentToken, productGid },
      })
    : null;

  return prisma.revupShare.create({
    data: {
      shop,
      productGid,
      productHandle,
      sharerCustomerId,
      parentShareId: parent?.id,
      token: crypto.randomBytes(24).toString("hex"),
    },
  });
}

export async function markShareClick(
  shop: string,
  token: string,
  customerId?: string | null,
) {
  const share = await prisma.revupShare.findFirst({ where: { shop, token } });

  if (!share) {
    return null;
  }

  return prisma.revupShare.update({
    where: { id: share.id },
    data: {
      clickedCustomerId: customerId || null,
      clickedAt: new Date(),
    },
  });
}

export async function getShareChain(shop: string, shareTokenOrId: string) {
  const first =
    (await prisma.revupShare.findFirst({
      where: { shop, token: shareTokenOrId },
    })) ||
    (await prisma.revupShare.findFirst({
      where: { shop, id: shareTokenOrId },
    }));
  const chain: ChainShare[] = [];
  const seen = new Set<string>();
  let current = first;

  while (current && !seen.has(current.id)) {
    chain.push({
      id: current.id,
      sharerCustomerId: current.sharerCustomerId,
      parentShareId: current.parentShareId,
    });
    seen.add(current.id);
    current = current.parentShareId
      ? await prisma.revupShare.findFirst({
          where: { shop, id: current.parentShareId },
        })
      : null;
  }

  return chain;
}

export async function calculateOrderCommissions({
  shop,
  orderGid,
  currency,
  lineItems,
}: {
  shop: string;
  orderGid: string;
  currency: string;
  lineItems: Array<{
    productGid: string;
    amount: number;
    revupShareToken?: string | null;
  }>;
}) {
  const existing = await prisma.commission.count({ where: { shop, orderGid } });
  if (existing > 0) {
    return 0;
  }

  let created = 0;
  const groups = new Map<string, { amount: number; chains: ChainShare[][] }>();

  for (const item of lineItems) {
    if (!item.revupShareToken || !item.productGid || item.amount <= 0) {
      continue;
    }

    const product = await prisma.revupProduct.findFirst({
      where: { shop, productGid: item.productGid, isRevup: true },
    });

    if (!product) {
      continue;
    }

    const chain = await getShareChain(shop, item.revupShareToken);
    if (!chain.length) {
      continue;
    }

    if (!groups.has(item.productGid)) {
      groups.set(item.productGid, { amount: 0, chains: [] });
    }

    const group = groups.get(item.productGid)!;
    group.amount += item.amount;
    group.chains.push(chain);
  }

  for (const [productGid, group] of groups) {
    const product = await prisma.revupProduct.findFirst({
      where: { shop, productGid, isRevup: true },
    });

    if (!product) {
      continue;
    }

    const directUsers = uniqueDirectUsers(group.chains);
    const throughoutUsers = uniqueThroughoutUsers(
      group.chains,
      Object.keys(directUsers),
    );
    const directPool = percentage(group.amount, product.directCommissionPct);
    const throughoutPool = percentage(
      group.amount,
      product.throughoutCommissionPct,
    );

    if (directPool > 0 && Object.keys(directUsers).length > 0) {
      const split = roundMoney(directPool / Object.keys(directUsers).length);
      for (const [customerId, sourceShareId] of Object.entries(directUsers)) {
        await createCommission(
          shop,
          orderGid,
          productGid,
          customerId,
          "direct",
          split,
          currency,
          sourceShareId,
        );
        created++;
      }
    }

    if (throughoutPool > 0 && Object.keys(throughoutUsers).length > 0) {
      const split = roundMoney(
        throughoutPool / Object.keys(throughoutUsers).length,
      );
      for (const [customerId, sourceShareId] of Object.entries(
        throughoutUsers,
      )) {
        await createCommission(
          shop,
          orderGid,
          productGid,
          customerId,
          "throughout",
          split,
          currency,
          sourceShareId,
        );
        created++;
      }
    }
  }

  return created;
}

function uniqueDirectUsers(chains: ChainShare[][]) {
  const users: Record<string, string> = {};

  for (const chain of chains) {
    const direct = chain[0];
    if (direct && !users[direct.sharerCustomerId]) {
      users[direct.sharerCustomerId] = direct.id;
    }
  }

  return users;
}

function uniqueThroughoutUsers(
  chains: ChainShare[][],
  directCustomerIds: string[],
) {
  const users: Record<string, string> = {};

  for (const chain of chains) {
    for (const share of chain.slice(1)) {
      if (
        !directCustomerIds.includes(share.sharerCustomerId) &&
        !users[share.sharerCustomerId]
      ) {
        users[share.sharerCustomerId] = share.id;
      }
    }
  }

  return users;
}

function percentage(amount: number, pct: number) {
  return roundMoney((amount * pct) / 100);
}

function roundMoney(amount: number) {
  return Math.round(amount * 100) / 100;
}

async function createCommission(
  shop: string,
  orderGid: string,
  productGid: string,
  customerId: string,
  commissionType: string,
  amount: number,
  currency: string,
  sourceShareId: string,
) {
  return prisma.commission.create({
    data: {
      shop,
      orderGid,
      productGid,
      customerId,
      commissionType,
      amount,
      currency,
      sourceShareId,
    },
  });
}
