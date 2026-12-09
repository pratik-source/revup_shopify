import { json } from "@remix-run/node";
import { jwtVerify } from "jose";
import db from "../db.server";

async function authenticateCustomerExtension(request) {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Response("Missing session token", { status: 401 });
  }

  const token = authHeader.replace("Bearer ", "");
  const secret = new TextEncoder().encode(process.env.SHOPIFY_API_SECRET);

  const { payload } = await jwtVerify(token, secret, {
    algorithms: ["HS256"],
    clockTolerance: 30,
  });

  const shop = payload.dest.replace(/^https?:\/\//, "").split("/")[0];
  const customerId = payload.sub;

  return { shop, customerId };
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://extensions.shopifycdn.com",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, ngrok-skip-browser-warning",
};

export async function loader({ request }) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    const { shop, customerId } = await authenticateCustomerExtension(request);

    const [commissions, withdrawals, bankAccounts] = await Promise.all([
      db.commission.findMany({
        where: { shop, customerId },
        include: { sourceShare: true },
        orderBy: { createdAt: "desc" },
      }),
      db.withdrawal.findMany({
        where: { shop, customerId },
        orderBy: { requestedAt: "desc" },
      }),
      db.bankAccount.findMany({
        where: { shop, customerId },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const totalEarnings = commissions.reduce((sum, c) => sum + c.amount, 0);

    const committedWithdrawals = withdrawals
      .filter((w) => w.status.toLowerCase() !== "rejected")
      .reduce((sum, w) => sum + w.amount, 0);

    const availableBalance = Math.max(0, totalEarnings - committedWithdrawals);
    const hasPendingRequest = withdrawals.some(
      (w) => w.status.toLowerCase() === "requested",
    );

    // Group earnings by share link
    const linkMap = new Map();
    for (const c of commissions) {
      const share = c.sourceShare;
      const link = share?.productHandle
        ? `https://${shop}/products/${share.productHandle}?revup_share=${share.token}`
        : `https://${shop}?revup_share=${share?.token || ""}`;
      linkMap.set(link, (linkMap.get(link) || 0) + c.amount);
    }

    const earningHistory = Array.from(linkMap.entries()).map(
      ([link, amount]) => ({
        link,
        amount,
      }),
    );

    return json(
      {
        totalEarnings,
        availableBalance,
        hasPendingRequest,
        earningHistory,
        withdrawals,
        bankAccounts,
      },
      { headers: corsHeaders },
    );
  } catch (error) {
    return json(
      { error: error.message || "Unauthorized" },
      { status: 401, headers: corsHeaders },
    );
  }
}

export async function action({ request }) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    const { shop, customerId } = await authenticateCustomerExtension(request);
    const body = await request.json();
    const { intent } = body;

    if (intent === "ADD_BANK") {
      const { bankName, branchName, ifscCode, accountNumber, accountName } =
        body;
      if (
        !bankName?.trim() ||
        !branchName?.trim() ||
        !ifscCode?.trim() ||
        !accountNumber?.trim() ||
        !accountName?.trim()
      ) {
        return json(
          { error: "All bank account fields are required." },
          { status: 400, headers: corsHeaders },
        );
      }

      const bankAccount = await db.bankAccount.create({
        data: {
          shop,
          customerId,
          bankName: bankName.trim(),
          branchName: branchName.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
          accountNumber: accountNumber.trim(),
          accountName: accountName.trim(),
        },
      });
      return json({ success: true, bankAccount }, { headers: corsHeaders });
    }

    if (intent === "EDIT_BANK") {
      const { id, bankName, branchName, ifscCode, accountNumber, accountName } =
        body;
      const existing = await db.bankAccount.findFirst({
        where: { id, shop, customerId },
      });
      if (!existing) {
        return json(
          { error: "Bank account not found." },
          { status: 404, headers: corsHeaders },
        );
      }

      const bankAccount = await db.bankAccount.update({
        where: { id },
        data: {
          bankName: bankName.trim(),
          branchName: branchName.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
          accountNumber: accountNumber.trim(),
          accountName: accountName.trim(),
        },
      });
      return json({ success: true, bankAccount }, { headers: corsHeaders });
    }

    if (intent === "DELETE_BANK") {
      const { id } = body;
      const existing = await db.bankAccount.findFirst({
        where: { id, shop, customerId },
      });
      if (!existing) {
        return json(
          { error: "Bank account not found." },
          { status: 404, headers: corsHeaders },
        );
      }

      const linkedWithdrawals = await db.withdrawal.count({
        where: { bankAccountId: id },
      });
      if (linkedWithdrawals > 0) {
        return json(
          {
            error:
              "Cannot delete a bank account used in existing withdrawal records.",
          },
          { status: 400, headers: corsHeaders },
        );
      }

      await db.bankAccount.delete({ where: { id } });
      return json({ success: true }, { headers: corsHeaders });
    }

    if (intent === "WITHDRAW") {
      const amount = Number(body.amount);
      const { bankAccountId } = body;

      if (!amount || amount <= 0) {
        return json(
          { error: "Enter a valid withdrawal amount greater than ₹0." },
          { status: 400, headers: corsHeaders },
        );
      }
      if (!bankAccountId) {
        return json(
          { error: "Please select a bank account." },
          { status: 400, headers: corsHeaders },
        );
      }

      const withdrawal = await db.$transaction(async (tx) => {
        const [commissionAgg, existingWithdrawals, bank] = await Promise.all([
          tx.commission.aggregate({
            where: { shop, customerId },
            _sum: { amount: true },
          }),
          tx.withdrawal.findMany({
            where: { shop, customerId },
            select: { amount: true, status: true },
          }),
          tx.bankAccount.findFirst({
            where: { id: bankAccountId, shop, customerId },
          }),
        ]);

        if (!bank) {
          throw new Error("Please add a bank account first.");
        }

        const hasPending = existingWithdrawals.some(
          (w) => w.status.toLowerCase() === "requested",
        );
        if (hasPending) {
          throw new Error(
            "You already have a withdrawal request in Requested status.",
          );
        }

        const totalEarned = commissionAgg._sum.amount ?? 0;
        const committed = existingWithdrawals
          .filter((w) => w.status.toLowerCase() !== "rejected")
          .reduce((sum, w) => sum + w.amount, 0);
        const available = totalEarned - committed;

        if (amount > available) {
          throw new Error("Amount exceeds your available balance.");
        }

        return tx.withdrawal.create({
          data: {
            shop,
            customerId,
            bankAccountId: bank.id,
            amount,
            currency: "INR",
            status: "requested",
            bankName: bank.bankName,
            branchName: bank.branchName,
            ifscCode: bank.ifscCode,
            accountNumber: bank.accountNumber,
            accountName: bank.accountName,
          },
        });
      });

      return json({ success: true, withdrawal }, { headers: corsHeaders });
    }

    return json(
      { error: "Unsupported action." },
      { status: 400, headers: corsHeaders },
    );
  } catch (error) {
    return json(
      { error: error.message || "Request failed" },
      { status: 400, headers: corsHeaders },
    );
  }
}
