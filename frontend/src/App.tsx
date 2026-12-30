import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  ApiError,
  depositMoney,
  getMyWallet,
  login,
  register,
  transferMoney,
  getTransactionHistory,
} from "./api";

import type { WalletResponse, TransactionHistoryResponse } from "./api";

type Mode = "login" | "register";
type PendingTransfer = {
  senderWalletId: number;
  receiverWalletId: number;
  amount: string;
  idempotencyKey: string;
};

// NEW: storage keys
const TOKEN_KEY = "wallet_token";
const EMAIL_KEY = "wallet_email";
const PENDING_TRANSFER_KEY = "wallet_pending_transfer";

function App() {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  function pendingTransferKey(walletId: number) {
    return `${PENDING_TRANSFER_KEY}_${walletId}`;
  }

  // CHANGED: refresh ke baad storage se value uthao
  const [email, setEmail] = useState(
    () => sessionStorage.getItem(EMAIL_KEY) ?? "",
  );
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState<string | null>(() =>
    sessionStorage.getItem(TOKEN_KEY),
  );

  // CHANGED
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState("");

  // TRANSACTION HISTORY STATES
  const [transactions, setTransactions] = useState<
    TransactionHistoryResponse[]
  >([]);

  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyVersion, setHistoryVersion] = useState(0);

  const walletId = wallet?.walletId;

  //DEPOSIT STATES
  const [depositAmount, setDepositAmount] = useState("");
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState("");
  const [depositMessage, setDepositMessage] = useState("");

  // TRANSFER STATES
  const [receiverWalletId, setReceiverWalletId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferError, setTransferError] = useState("");
  const [transferMessage, setTransferMessage] = useState("");

  const [pendingTransfer, setPendingTransfer] =
    useState<PendingTransfer | null>(null);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;

    async function fetchWallet() {
      setWalletLoading(true);
      setWalletError("");
      setWallet(null);

      try {
        const result = await getMyWallet(token!);

        if (!cancelled) {
          setWallet(result);

          const savedTransfer = sessionStorage.getItem(
            pendingTransferKey(result.walletId),
          );

          if (savedTransfer) {
            try {
              const pending: PendingTransfer = JSON.parse(savedTransfer);

              if (
                pending.senderWalletId === result.walletId &&
                Number.isSafeInteger(pending.receiverWalletId) &&
                pending.receiverWalletId > 0 &&
                pending.receiverWalletId !== result.walletId &&
                typeof pending.amount === "string" &&
                /^\d{1,17}(\.\d{1,2})?$/.test(pending.amount) &&
                Number(pending.amount) > 0 &&
                typeof pending.idempotencyKey === "string" &&
                pending.idempotencyKey.trim().length > 0 &&
                pending.idempotencyKey.length <= 255
              ) {
                setPendingTransfer(pending);
                setReceiverWalletId(String(pending.receiverWalletId));
                setTransferAmount(pending.amount);

                setTransferError(
                  "An unconfirmed transfer was recovered. Retry the same request.",
                );
              } else {
                setTransferError(
                  "Saved transfer could not be safely restored.",
                );
              }
            } catch {
              setTransferError("Could not restore saved transfer.");
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setWalletError(
            err instanceof ApiError ? err.message : "Could not load wallet",
          );
        }
      } finally {
        if (!cancelled) {
          setWalletLoading(false);
        }
      }
    }

    fetchWallet();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // FETCH TRANSACTION HISTORY
  useEffect(() => {
    if (!token || walletId === undefined) return;

    let cancelled = false;

    async function fetchHistory() {
      setHistoryLoading(true);
      setHistoryError("");

      try {
        const result = await getTransactionHistory(walletId!, token!);

        if (!cancelled) {
          setTransactions(result);
        }
      } catch (err) {
        if (!cancelled) {
          setHistoryError(
            err instanceof ApiError
              ? err.message
              : "Could not load transaction history.",
          );
        }
      } finally {
        if (!cancelled) {
          setHistoryLoading(false);
        }
      }
    }

    fetchHistory();

    return () => {
      cancelled = true;
    };
  }, [token, walletId, historyVersion]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      if (mode === "register") {
        const user = await register(name, email, password);
        setMessage(`Registered as ${user.name}. You can log in now.`);
        setMode("login");
        setPassword("");
      } else {
        const result = await login(email, password);

        // NEW: token aur email save karo
        sessionStorage.setItem(TOKEN_KEY, result.token);
        sessionStorage.setItem(EMAIL_KEY, email);
        setToken(result.token);
        setPassword("");
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not reach the server",
      );
    } finally {
      setLoading(false);
    }
  }
  async function handleDeposit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      !token ||
      !wallet ||
      depositLoading ||
      transferLoading ||
      pendingTransfer
    )
      return;

    setDepositError("");
    setDepositMessage("");

    const amount = depositAmount.trim();

    if (!/^\d{1,17}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
      setDepositError(
        "Enter a valid positive amount with max 2 decimal places.",
      );
      return;
    }

    setDepositLoading(true);

    try {
      const result = await depositMoney(wallet.walletId, amount, token);

      setDepositMessage(result);
      setHistoryVersion((previous) => previous + 1);
      setDepositAmount("");

      try {
        const updatedWallet = await getMyWallet(token);
        setWallet(updatedWallet);
        setWalletError("");
      } catch {
        setWalletError("Deposit successful, but balance could not refresh.");
      }
    } catch (err) {
      setDepositError(
        err instanceof ApiError
          ? err.message
          : "Could not confirm deposit. Check your balance before retrying.",
      );
    } finally {
      setDepositLoading(false);
    }
  }

  // NEW: Transfer handler yahan add karna hai
  async function handleTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token || !wallet || transferLoading || depositLoading) return;

    setTransferError("");
    setTransferMessage("");

    const receiver = Number(receiverWalletId.trim());
    const amount = transferAmount.trim();

    if (
      !/^\d+$/.test(receiverWalletId.trim()) ||
      !Number.isSafeInteger(receiver) ||
      receiver <= 0
    ) {
      setTransferError("Enter a valid receiver wallet ID.");
      return;
    }

    if (receiver === wallet.walletId) {
      setTransferError("You cannot transfer money to your own wallet.");
      return;
    }

    if (!/^\d{1,17}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
      setTransferError(
        "Enter a valid positive amount with max 2 decimal places.",
      );
      return;
    }

    if (
      pendingTransfer &&
      (pendingTransfer.senderWalletId !== wallet.walletId ||
        pendingTransfer.receiverWalletId !== receiver ||
        pendingTransfer.amount !== amount)
    ) {
      setTransferError(
        "Resolve the previous transfer before starting a new one.",
      );
      return;
    }

    if (!pendingTransfer && Number(amount) > wallet.balance) {
      setTransferError("Insufficient balance.");
      return;
    }

    if (
      !pendingTransfer &&
      sessionStorage.getItem(pendingTransferKey(wallet.walletId)) !== null
    ) {
      setTransferError(
        "An unresolved transfer exists. Check your transaction history before proceeding.",
      );
      return;
    }
    const transfer = pendingTransfer ?? {
      senderWalletId: wallet.walletId,
      receiverWalletId: receiver,
      amount,
      idempotencyKey: crypto.randomUUID(),
    };

    try {
      sessionStorage.setItem(
        pendingTransferKey(transfer.senderWalletId),
        JSON.stringify(transfer),
      );
    } catch {
      setTransferError("Could not save transfer safely. Please try again.");
      return;
    }

    setPendingTransfer(transfer);
    setTransferLoading(true);

    try {
      const result = await transferMoney(
        transfer.senderWalletId,
        transfer.receiverWalletId,
        transfer.amount,
        token,
        transfer.idempotencyKey,
      );

      setTransferMessage(result);
      setHistoryVersion((previous) => previous + 1);
      sessionStorage.removeItem(pendingTransferKey(transfer.senderWalletId));
      setPendingTransfer(null);
      setReceiverWalletId("");
      setTransferAmount("");

      try {
        const updatedWallet = await getMyWallet(token);
        setWallet(updatedWallet);
        setWalletError("");
      } catch {
        setWalletError("Transfer successful, but balance could not refresh.");
      }
    } catch (err) {
      if (
        err instanceof ApiError &&
        [400, 401, 403, 404, 422].includes(err.status) &&
        !pendingTransfer
      ) {
        sessionStorage.removeItem(pendingTransferKey(transfer.senderWalletId));
        setPendingTransfer(null);
        setTransferError(err.message);
      } else {
        setTransferError(
          "Transfer could not be confirmed. Retry the same request to avoid duplicate transfers.",
        );
      }
    } finally {
      setTransferLoading(false);
    }
  }

  // NEW: logout par storage saaf karo
  function handleLogout() {
    if (depositLoading || transferLoading) return;

    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);

    setToken(null);
    setEmail("");

    setWallet(null);
    setWalletError("");
    setWalletLoading(false);
    setTransactions([]);
    setHistoryLoading(false);
    setHistoryError("");
    setHistoryVersion(0);

    setDepositAmount("");
    setDepositError("");
    setDepositMessage("");

    setReceiverWalletId("");
    setTransferAmount("");
    setTransferError("");
    setTransferMessage("");
    setPendingTransfer(null);
  }

  if (token) {
    return (
      <div style={{ maxWidth: 400, margin: "80px auto", padding: 20 }}>
        <h1>Digital Wallet Dashboard</h1>

        <p>Logged in as {email}.</p>

        <h2>My Wallet</h2>

        {walletLoading && <p>Loading wallet...</p>}

        {walletError && <p style={{ color: "crimson" }}>{walletError}</p>}

        {wallet && (
          <div>
            <p>
              <strong>Wallet ID:</strong> {wallet.walletId}
            </p>

            <p>
              <strong>Balance:</strong> ₹{wallet.balance.toFixed(2)}
            </p>
            <h3>Add Money</h3>

            <form onSubmit={handleDeposit} style={{ display: "grid", gap: 12 }}>
              <label htmlFor="depositAmount">Amount (₹)</label>

              <input
                id="depositAmount"
                type="text"
                inputMode="decimal"
                placeholder="Enter amount"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                disabled={
                  depositLoading || transferLoading || pendingTransfer !== null
                }
                required
              />

              <button
                type="submit"
                disabled={
                  depositLoading || transferLoading || pendingTransfer !== null
                }
              >
                {depositLoading ? "Processing..." : "Add Money"}
              </button>
            </form>

            {depositError && <p style={{ color: "crimson" }}>{depositError}</p>}

            {depositMessage && (
              <p style={{ color: "seagreen" }}>{depositMessage}</p>
            )}
            <hr style={{ margin: "24px 0" }} />

            <h3>Transfer Money</h3>

            <form
              onSubmit={handleTransfer}
              style={{ display: "grid", gap: 12 }}
            >
              <label htmlFor="receiverWalletId">Receiver Wallet ID</label>

              <input
                id="receiverWalletId"
                type="text"
                inputMode="numeric"
                placeholder="Enter receiver wallet ID"
                value={receiverWalletId}
                onChange={(e) => setReceiverWalletId(e.target.value)}
                disabled={
                  transferLoading || depositLoading || pendingTransfer !== null
                }
                required
              />

              <label htmlFor="transferAmount">Amount (₹)</label>

              <input
                id="transferAmount"
                type="text"
                inputMode="decimal"
                placeholder="Enter transfer amount"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                disabled={
                  transferLoading || depositLoading || pendingTransfer !== null
                }
                required
              />

              <button
                type="submit"
                disabled={transferLoading || depositLoading}
              >
                {transferLoading
                  ? "Processing..."
                  : pendingTransfer
                    ? "Retry Transfer"
                    : "Transfer Money"}
              </button>
            </form>

            {transferError && (
              <p style={{ color: "crimson" }}>{transferError}</p>
            )}

            {transferMessage && (
              <p style={{ color: "seagreen" }}>{transferMessage}</p>
            )}
            <hr style={{ margin: "24px 0" }} />

            <h3>Transaction History</h3>

            <button
              type="button"
              disabled={historyLoading}
              onClick={() => setHistoryVersion((previous) => previous + 1)}
            >
              Refresh History
            </button>

            {historyLoading && <p>Loading transactions...</p>}

            {historyError && <p style={{ color: "crimson" }}>{historyError}</p>}

            {!historyLoading && !historyError && transactions.length === 0 && (
              <p>No transactions yet.</p>
            )}

            {!historyError &&
              transactions.map((transaction) => (
                <div
                  key={`${transaction.transactionId}-${transaction.entryType}`}
                  style={{
                    border: "1px solid #555",
                    borderRadius: 8,
                    padding: 12,
                    marginTop: 12,
                    textAlign: "left",
                  }}
                >
                  <p>
                    <strong>{transaction.transactionType}</strong>
                  </p>

                  <p
                    style={{
                      color:
                        transaction.entryType === "CREDIT"
                          ? "seagreen"
                          : transaction.entryType === "DEBIT"
                            ? "crimson"
                            : "inherit",
                    }}
                  >
                    <strong>
                      {transaction.entryType === "CREDIT"
                        ? "+"
                        : transaction.entryType === "DEBIT"
                          ? "-"
                          : ""}
                      ₹{transaction.amount.toFixed(2)}
                    </strong>
                  </p>

                  <p>{transaction.entryType}</p>

                  <small>Transaction ID: {transaction.transactionId}</small>

                  <p>
                    <small>{transaction.createdAt.replace("T", " ")}</small>
                  </p>
                </div>
              ))}
          </div>
        )}

        <button
          onClick={handleLogout}
          disabled={depositLoading || transferLoading}
        >
          Log out
        </button>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 360, margin: "80px auto", padding: 16 }}>
      <h1>Digital Wallet</h1>
      <h2>{mode === "login" ? "Log in" : "Create account"}</h2>

      <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
        {mode === "register" && (
          <input
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        )}
        <input
          type="email"
          placeholder="Email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit" disabled={loading}>
          {loading
            ? "Please wait..."
            : mode === "login"
              ? "Log in"
              : "Register"}
        </button>
      </form>

      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {message && <p style={{ color: "seagreen" }}>{message}</p>}

      <p>
        {mode === "login" ? "New here? " : "Already have an account? "}
        <button
          type="button"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError("");
            setMessage("");
          }}
        >
          {mode === "login" ? "Create account" : "Log in"}
        </button>
      </p>
    </div>
  );
}

export default App;
