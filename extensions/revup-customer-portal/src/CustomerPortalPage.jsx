import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useState, useEffect } from "preact/hooks";

const APP_URL = "https://finishing-accustom-coauthor.ngrok-free.dev";

export default async () => {
  render(<CustomerPortalPage />, document.body);
};

function formatINR(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

function formatDateTime(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function CustomerPortalPage() {
  const [activeTab, setActiveTab] = useState("earnings"); // "earnings" | "withdrawals" | "banks"
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const [portalData, setPortalData] = useState({
    totalEarnings: 0,
    availableBalance: 0,
    hasPendingRequest: false,
    earningHistory: [],
    withdrawals: [],
    bankAccounts: [],
  });

  // Withdraw panel state
  const [showWithdrawBox, setShowWithdrawBox] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [selectedBankId, setSelectedBankId] = useState("");

  // Bank form state (for Add & Edit)
  const [editingBankId, setEditingBankId] = useState(null);
  const [bankName, setBankName] = useState("");
  const [branchName, setBranchName] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");

  async function fetchPortalData() {
    setLoading(true);
    setError(null);
    try {
      const token = await shopify.sessionToken.get();
      const res = await fetch(`${APP_URL}/api/customer-portal`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load portal data.");
      setPortalData(data);
      if (data.bankAccounts?.length && !selectedBankId) {
        setSelectedBankId(data.bankAccounts[0].id);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPortalData();
  }, []);

  async function postAction(payload, successMessage) {
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const token = await shopify.sessionToken.get();
      const res = await fetch(`${APP_URL}/api/customer-portal`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed.");
      if (successMessage) setSuccessMsg(successMessage);
      await fetchPortalData();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  function handleOpenWithdraw() {
    setError(null);
    setSuccessMsg(null);
    if (portalData.hasPendingRequest) {
      setError(
        "You already have a withdrawal request in Requested status. Please wait until it is processed.",
      );
      return;
    }
    if (portalData.bankAccounts.length > 0 && !selectedBankId) {
      setSelectedBankId(portalData.bankAccounts[0].id);
    }
    setShowWithdrawBox(true);
  }

  async function handleSubmitWithdraw() {
    const parsedAmount = parseFloat(withdrawAmount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError("Please enter a valid amount.");
      return;
    }

    const bankIdToUse = selectedBankId || portalData.bankAccounts[0]?.id;
    if (!bankIdToUse) {
      setError("Please select a bank account.");
      return;
    }

    const ok = await postAction(
      {
        intent: "WITHDRAW",
        amount: parsedAmount,
        bankAccountId: bankIdToUse,
      },
      "Withdrawal request submitted!",
    );
    if (ok) {
      setWithdrawAmount("");
      setShowWithdrawBox(false);
    }
  }

  function resetBankForm() {
    setEditingBankId(null);
    setBankName("");
    setBranchName("");
    setIfscCode("");
    setAccountNumber("");
    setAccountName("");
  }

  function startEditBank(bank) {
    setEditingBankId(bank.id);
    setBankName(bank.bankName);
    setBranchName(bank.branchName);
    setIfscCode(bank.ifscCode);
    setAccountNumber(bank.accountNumber);
    setAccountName(bank.accountName);
    setError(null);
    setSuccessMsg(null);
  }

  async function handleSaveBank() {
    const intent = editingBankId ? "EDIT_BANK" : "ADD_BANK";
    const ok = await postAction(
      {
        intent,
        id: editingBankId,
        bankName,
        branchName,
        ifscCode,
        accountNumber,
        accountName,
      },
      editingBankId ? "Bank account updated." : "Bank account added.",
    );
    if (ok) resetBankForm();
  }

  async function handleDeleteBank(id) {
    await postAction({ intent: "DELETE_BANK", id }, "Bank account deleted.");
  }

  if (loading) {
    return (
      <s-page heading="Rewards & Earnings">
        <s-section>
          <s-text>Loading dashboard...</s-text>
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading="Rewards & Earnings">
      <s-stack direction="block" gap="base">
        {/* Top Dashboard Navigation */}
        <s-stack direction="inline" gap="base">
          <s-button
            variant={activeTab === "earnings" ? "primary" : "secondary"}
            onClick={() => {
              setActiveTab("earnings");
              setShowWithdrawBox(false);
              setError(null);
              setSuccessMsg(null);
            }}
          >
            Earnings
          </s-button>
          <s-button
            variant={activeTab === "withdrawals" ? "primary" : "secondary"}
            onClick={() => {
              setActiveTab("withdrawals");
              setError(null);
              setSuccessMsg(null);
            }}
          >
            Withdrawal History
          </s-button>
          <s-button
            variant={activeTab === "banks" ? "primary" : "secondary"}
            onClick={() => {
              setActiveTab("banks");
              setError(null);
              setSuccessMsg(null);
            }}
          >
            Bank Accounts
          </s-button>
        </s-stack>

        {error && (
          <s-banner tone="critical">
            <s-text>{error}</s-text>
          </s-banner>
        )}
        {successMsg && (
          <s-banner tone="success">
            <s-text>{successMsg}</s-text>
          </s-banner>
        )}

        {/* TAB 1: EARNINGS */}
        {activeTab === "earnings" && (
          <s-stack direction="block" gap="base">
            <s-section heading="Earnings">
              <s-stack direction="block" gap="base">
                <s-stack direction="inline" gap="large">
                  <s-box padding="base" border="base" borderRadius="base">
                    <s-stack direction="block" gap="tight">
                      <s-text appearance="subdued">Total earnings</s-text>
                      <s-heading>
                        {formatINR(portalData.totalEarnings)}
                      </s-heading>
                    </s-stack>
                  </s-box>
                  <s-box padding="base" border="base" borderRadius="base">
                    <s-stack direction="block" gap="tight">
                      <s-text appearance="subdued">Available</s-text>
                      <s-heading>
                        {formatINR(portalData.availableBalance)}
                      </s-heading>
                    </s-stack>
                  </s-box>
                </s-stack>

                <s-stack direction="inline" gap="base">
                  <s-button
                    variant="primary"
                    onClick={handleOpenWithdraw}
                    disabled={
                      portalData.hasPendingRequest ||
                      portalData.availableBalance <= 0
                    }
                  >
                    Withdraw
                  </s-button>
                  {portalData.hasPendingRequest && (
                    <s-text appearance="subdued">
                      Withdrawal disabled while a request is in Requested
                      status.
                    </s-text>
                  )}
                </s-stack>
              </s-stack>
            </s-section>

            {/* Withdraw Box (Conditional on Bank Account availability) */}
            {showWithdrawBox && (
              <s-section heading="Withdraw earnings">
                {portalData.bankAccounts.length === 0 ? (
                  <s-stack direction="block" gap="base">
                    <s-text>Please add bank account first.</s-text>
                    <s-stack direction="inline" gap="base">
                      <s-button
                        variant="primary"
                        onClick={() => {
                          setShowWithdrawBox(false);
                          setActiveTab("banks");
                        }}
                      >
                        Add bank account
                      </s-button>
                      <s-button onClick={() => setShowWithdrawBox(false)}>
                        Cancel
                      </s-button>
                    </s-stack>
                  </s-stack>
                ) : (
                  <s-stack direction="block" gap="base">
                    <s-text-field
                      label="Amount (₹)"
                      type="number"
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                    />
                    <s-select
                      label="Bank account"
                      value={
                        selectedBankId || portalData.bankAccounts[0]?.id || ""
                      }
                      onChange={(e) => setSelectedBankId(e.target.value)}
                    >
                      {portalData.bankAccounts.map((b) => (
                        <s-option key={b.id} value={b.id}>
                          {b.bankName} - {b.accountNumber} - {b.accountName}
                        </s-option>
                      ))}
                    </s-select>

                    <s-text appearance="subdued">
                      Available: {formatINR(portalData.availableBalance)}
                    </s-text>
                    <s-stack direction="inline" gap="base">
                      <s-button
                        variant="primary"
                        onClick={handleSubmitWithdraw}
                        disabled={submitting}
                      >
                        {submitting ? "Submitting..." : "Submit request"}
                      </s-button>
                      <s-button onClick={() => setShowWithdrawBox(false)}>
                        Cancel
                      </s-button>
                    </s-stack>
                  </s-stack>
                )}
              </s-section>
            )}

            {/* Earning History Table (Link | Amount) */}
            <s-section heading="Earning History">
              {portalData.earningHistory.length === 0 ? (
                <s-text appearance="subdued">No earnings yet.</s-text>
              ) : (
                <s-box border="base" borderRadius="base" overflow="hidden">
                  <s-box padding="base" background="subdued">
                    <s-grid
                      gridTemplateColumns="1fr auto"
                      gap="base"
                      alignItems="center"
                    >
                      <s-text emphasis="bold">Link</s-text>
                      <s-text emphasis="bold">Amount</s-text>
                    </s-grid>
                  </s-box>
                  {portalData.earningHistory.map((row) => (
                    <s-box
                      key={row.link}
                      padding="base"
                      borderBlockStart="base"
                    >
                      <s-grid
                        gridTemplateColumns="minmax(0, 1fr) auto"
                        gap="large"
                        alignItems="center"
                      >
                        <s-box minInlineSize="0">
                          <s-link href={row.link}>{row.link}</s-link>
                        </s-box>
                        <s-text emphasis="bold">{formatINR(row.amount)}</s-text>
                      </s-grid>
                    </s-box>
                  ))}
                </s-box>
              )}
            </s-section>
          </s-stack>
        )}

        {/* TAB 2: WITHDRAWAL HISTORY */}
        {activeTab === "withdrawals" && (
          <s-section heading="Withdrawal History">
            {portalData.withdrawals.length === 0 ? (
              <s-text appearance="subdued">No withdrawal requests yet.</s-text>
            ) : (
              <s-box border="base" borderRadius="base" overflow="hidden">
                <s-box padding="base" background="subdued">
                  <s-grid
                    gridTemplateColumns="110px 170px 1fr 110px"
                    gap="base"
                    alignItems="center"
                  >
                    <s-text emphasis="bold">Amount</s-text>
                    <s-text emphasis="bold">Date</s-text>
                    <s-text emphasis="bold">Bank account</s-text>
                    <s-text emphasis="bold">Status</s-text>
                  </s-grid>
                </s-box>
                {portalData.withdrawals.map((w) => {
                  const isProcessed = w.status.toLowerCase() === "processed";
                  return (
                    <s-box key={w.id} padding="base" borderBlockStart="base">
                      <s-grid
                        gridTemplateColumns="110px 170px 1fr 110px"
                        gap="base"
                        alignItems="center"
                      >
                        <s-text emphasis="bold">{formatINR(w.amount)}</s-text>
                        <s-text>{formatDateTime(w.requestedAt)}</s-text>
                        <s-text>
                          {w.bankName} - {w.accountNumber} - {w.accountName}
                        </s-text>
                        <s-badge tone={isProcessed ? "success" : "info"}>
                          {isProcessed ? "Processed" : "Requested"}
                        </s-badge>
                      </s-grid>
                    </s-box>
                  );
                })}
              </s-box>
            )}
          </s-section>
        )}

        {/* TAB 3: BANK ACCOUNTS */}
        {activeTab === "banks" && (
          <s-stack direction="block" gap="base">
            <s-section
              heading={editingBankId ? "Edit bank account" : "Add bank account"}
            >
              <s-stack direction="block" gap="base">
                <s-text-field
                  label="Bank name"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                />
                <s-text-field
                  label="Branch name"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                />
                <s-text-field
                  label="IFSC/IBAN code"
                  value={ifscCode}
                  onInput={(e) => setIfscCode(e.target.value.toUpperCase())}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                />
                <s-text-field
                  label="Account number"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                />
                <s-text-field
                  label="Account name"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                />
                <s-stack direction="inline" gap="base">
                  <s-button
                    variant="primary"
                    onClick={handleSaveBank}
                    disabled={submitting}
                  >
                    {submitting
                      ? "Saving..."
                      : editingBankId
                      ? "Update bank account"
                      : "Add bank account"}
                  </s-button>
                  {editingBankId && (
                    <s-button onClick={resetBankForm}>Cancel</s-button>
                  )}
                </s-stack>
              </s-stack>
            </s-section>

            <s-section heading="Saved Bank Accounts">
              {portalData.bankAccounts.length === 0 ? (
                <s-text appearance="subdued">
                  No bank accounts saved yet.
                </s-text>
              ) : (
                <s-box border="base" borderRadius="base" overflow="hidden">
                  <s-box padding="base" background="subdued">
                    <s-grid
                      gridTemplateColumns="1.2fr 1fr 1fr 1.3fr 1fr auto"
                      gap="base"
                      alignItems="center"
                    >
                      <s-text emphasis="bold">Bank</s-text>
                      <s-text emphasis="bold">Branch</s-text>
                      <s-text emphasis="bold">IFSC/IBAN</s-text>
                      <s-text emphasis="bold">Account number</s-text>
                      <s-text emphasis="bold">Account name</s-text>
                      <s-text emphasis="bold">Action</s-text>
                    </s-grid>
                  </s-box>
                  {portalData.bankAccounts.map((b) => (
                    <s-box key={b.id} padding="base" borderBlockStart="base">
                      <s-grid
                        gridTemplateColumns="1.2fr 1fr 1fr 1.3fr 1fr auto"
                        gap="base"
                        alignItems="center"
                      >
                        <s-text emphasis="bold">{b.bankName}</s-text>
                        <s-text>{b.branchName}</s-text>
                        <s-text>{b.ifscCode}</s-text>
                        <s-text>{b.accountNumber}</s-text>
                        <s-text>{b.accountName}</s-text>
                        <s-stack direction="inline" gap="tight">
                          <s-button onClick={() => startEditBank(b)}>
                            Edit
                          </s-button>
                          <s-button
                            tone="critical"
                            onClick={() => handleDeleteBank(b.id)}
                            disabled={submitting}
                          >
                            Delete
                          </s-button>
                        </s-stack>
                      </s-grid>
                    </s-box>
                  ))}
                </s-box>
              )}
            </s-section>
          </s-stack>
        )}
      </s-stack>
    </s-page>
  );
}
