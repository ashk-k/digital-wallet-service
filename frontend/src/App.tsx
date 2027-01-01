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
  reason?: string;
};

// NEW: storage keys
const TOKEN_KEY = "wallet_token";
const EMAIL_KEY = "wallet_email";
const PENDING_TRANSFER_KEY = "wallet_pending_transfer";

type View = "home" | "add" | "send" | "history" | "settings";
const VIEWS: [View, string, string][] = [
  ["home", "⌂", "Home"],
  ["add", "+", "Add"],
  ["send", "↗", "Send"],
  ["history", "≡", "History"],
  ["settings", "⚙", "Settings"],
];
function readTheme() {
  try {
    return localStorage.getItem("wallet_theme") ?? "system";
  } catch {
    return "system";
  }
}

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
  const [depositReason, setDepositReason] = useState("");
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState("");
  const [depositMessage, setDepositMessage] = useState("");

  // TRANSFER STATES
  const [receiverWalletId, setReceiverWalletId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferReason, setTransferReason] = useState("");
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
                pending.idempotencyKey.length <= 255 &&
                (pending.reason === undefined ||
                  (typeof pending.reason === "string" &&
                    pending.reason.length <= 150))
              ) {
                setPendingTransfer(pending);
                setReceiverWalletId(String(pending.receiverWalletId));
                setTransferAmount(pending.amount);
                setTransferReason(pending.reason ?? "");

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
      const result = await depositMoney(
        wallet.walletId,
        amount,
        token,
        depositReason.trim() || undefined,
      );

      setDepositMessage(result);
      setHistoryVersion((previous) => previous + 1);
      setDepositAmount("");
      setDepositReason("");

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
    const reason = transferReason.trim() || undefined;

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
        pendingTransfer.amount !== amount ||
        pendingTransfer.reason !== reason)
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
      reason,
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
        transfer.reason,
      );

      setTransferMessage(result);
      setHistoryVersion((previous) => previous + 1);
      sessionStorage.removeItem(pendingTransferKey(transfer.senderWalletId));
      setPendingTransfer(null);
      setReceiverWalletId("");
      setTransferAmount("");
      setTransferReason("");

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
    setDepositReason("");
    setDepositError("");
    setDepositMessage("");

    setReceiverWalletId("");
    setTransferAmount("");
    setTransferReason("");
    setTransferError("");
    setTransferMessage("");
    setPendingTransfer(null);
  }

  const [view, setView] = useState<View>("home");
  const [theme, setTheme] = useState(readTheme);
  const [hidden, setHidden] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("wallet_theme", theme);
    } catch {
      /* preference only */
    }
  }, [theme]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const busy = depositLoading || transferLoading;
  const offline = !online && (
    <p className="note bad" role="status">
      You are offline. Payments need a connection.
    </p>
  );

  if (!token) {
    return (
      <main className="auth">
        <h1>Digital Wallet</h1>
        <p className="muted">A simulated wallet. No real money moves.</p>
        {offline}
        <form onSubmit={handleSubmit} className="panel">
          <h2>{mode === "login" ? "Log in" : "Create account"}</h2>
          {mode === "register" && (
            <label>
              Name
              <input
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button className="primary" disabled={loading || !online}>
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Log in"
                : "Register"}
          </button>
          {error && (
            <p className="note bad" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="note good" role="status">
              {message}
            </p>
          )}
          <button
            type="button"
            className="link"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError("");
              setMessage("");
            }}
          >
            {mode === "login"
              ? "New here? Create account"
              : "Have an account? Log in"}
          </button>
        </form>
      </main>
    );
  }

  const q = query.trim().toLowerCase();
  const shown = transactions.filter(
    (t) =>
      (filter === "ALL" || t.entryType === filter) &&
      `${t.transactionId} ${t.transactionType} ${t.entryType} ${t.amount.toFixed(2)} ${t.createdAt.replace("T", " ")} ${t.counterpartyName ?? ""} ${t.counterpartyWalletId ?? ""} ${t.reason ?? ""}`
        .toLowerCase()
        .includes(q),
  );

  const history = (items: TransactionHistoryResponse[]) => (
    <>
      {historyLoading && (
        <div className="skeleton" aria-label="Loading transactions" />
      )}
      {historyError && (
        <p className="note bad" role="alert">
          {historyError}
        </p>
      )}
      {!historyLoading && !historyError && items.length === 0 && (
        <p className="muted">
          {transactions.length
            ? "No matching transactions."
            : "No transactions yet. Add money to get started."}
        </p>
      )}
      {!historyError &&
        items.map((t) => {
          const sign =
            t.entryType === "CREDIT" ? "+" : t.entryType === "DEBIT" ? "-" : "";
          return (
            <details key={`${t.transactionId}-${t.entryType}`}>
              <summary>
                <span>
                  {t.transactionType === "DEPOSIT"
                    ? "Money added"
                    : t.entryType === "CREDIT"
                      ? `Received from ${t.counterpartyName ?? "Unknown wallet"}`
                      : `Sent to ${t.counterpartyName ?? "Unknown wallet"}`}
                </span>
                <strong className={t.entryType.toLowerCase()}>
                  {sign}
                  {hidden ? "₹••••" : `₹${t.amount.toFixed(2)}`}
                </strong>
              </summary>
              <p className="muted">
                Transaction ID: {t.transactionId}
                <br />
                {t.counterpartyWalletId !== null && (
                  <>
                    Counterparty wallet: #{t.counterpartyWalletId}
                    <br />
                  </>
                )}
                Reason: {t.reason || "Not provided"}
                <br />
                {t.createdAt.replace("T", " ")}
              </p>
            </details>
          );
        })}
    </>
  );

  return (
    <div className="shell">
      <nav aria-label="Main">
        {VIEWS.map(([id, icon, label]) => (
          <button
            key={id}
            aria-current={view === id ? "page" : undefined}
            onClick={() => setView(id)}
          >
            <span aria-hidden="true">{icon}</span>
            {label}
          </button>
        ))}
      </nav>
      <main>
        {offline}
        {walletError && (
          <p className="note bad" role="alert">
            {walletError}
          </p>
        )}
        {transferError && (
          <p className="note bad" role="alert">
            {transferError}
          </p>
        )}
        {depositError && (
          <p className="note bad" role="alert">
            {depositError}
          </p>
        )}
        {transferMessage && (
          <p className="note good" role="status">
            ✓ {transferMessage}
          </p>
        )}
        {depositMessage && (
          <p className="note good" role="status">
            ✓ {depositMessage}
          </p>
        )}
        {pendingTransfer && view !== "send" && (
          <button className="note pending" onClick={() => setView("send")}>
            {transferLoading
              ? "Transfer processing."
              : "Transfer not confirmed."}{" "}
            ₹{pendingTransfer.amount} to wallet{" "}
            {pendingTransfer.receiverWalletId}. View
          </button>
        )}
        {walletLoading && (
          <div className="skeleton tall" aria-label="Loading wallet" />
        )}

        <section key={view} className="screen">
          {view === "home" && wallet && (
            <>
              <div className="balance">
                <p>Wallet {wallet.walletId}</p>
                <strong key={wallet.balance}>
                  {hidden ? "₹ ••••••" : `₹${wallet.balance.toFixed(2)}`}
                </strong>
                <button
                  onClick={() => setHidden(!hidden)}
                  aria-pressed={hidden}
                >
                  {hidden ? "Show balance" : "Hide balance"}
                </button>
              </div>
              <div className="quick">
                <button className="primary" onClick={() => setView("add")}>
                  Add money
                </button>
                <button className="secondary" onClick={() => setView("send")}>
                  Send money
                </button>
              </div>
              <h2>Recent activity</h2>
              {history(transactions.slice(0, 3))}
            </>
          )}

          {view === "add" && wallet && (
            <form onSubmit={handleDeposit} className="panel">
              <h2>Add money</h2>
              <label>
                Amount (₹)
                <input
                  inputMode="decimal"
                  placeholder="0.00"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  disabled={busy || pendingTransfer !== null}
                  required
                />
              </label>
              <label>
                Reason (optional)
                <textarea
                  placeholder="What are you adding money for?"
                  value={depositReason}
                  onChange={(e) => setDepositReason(e.target.value)}
                  maxLength={150}
                  rows={3}
                  disabled={busy || pendingTransfer !== null}
                />
                <small className="muted">
                  {depositReason.length}/150 characters
                </small>
              </label>
              <button
                className="primary"
                disabled={!online || busy || pendingTransfer !== null}
              >
                {depositLoading ? "Processing..." : "Add money"}
              </button>
              {pendingTransfer && (
                <p className="muted">Resolve the unconfirmed transfer first.</p>
              )}
            </form>
          )}

          {view === "send" && wallet && (
            <form onSubmit={handleTransfer} className="panel">
              <h2>Send money</h2>
              <label>
                Receiver wallet ID
                <input
                  inputMode="numeric"
                  value={receiverWalletId}
                  onChange={(e) => setReceiverWalletId(e.target.value)}
                  disabled={busy || pendingTransfer !== null}
                  required
                />
              </label>
              <label>
                Amount (₹)
                <input
                  inputMode="decimal"
                  placeholder="0.00"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  disabled={busy || pendingTransfer !== null}
                  required
                />
              </label>
              <label>
                Reason (optional)
                <textarea
                  placeholder="What is this transfer for?"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  maxLength={150}
                  rows={3}
                  disabled={busy || pendingTransfer !== null}
                />
                <small className="muted">
                  {transferReason.length}/150 characters
                </small>
              </label>
              <button className="primary" disabled={!online || busy}>
                {transferLoading
                  ? "Processing..."
                  : pendingTransfer
                    ? "Retry transfer"
                    : "Send money"}
              </button>
            </form>
          )}

          {view === "history" && wallet && (
            <>
              <h2>History</h2>
              <input
                aria-label="Search transactions"
                type="search"
                placeholder="Search name, reason, amount or ID"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="quick">
                <select
                  aria-label="Filter by entry"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="ALL">All entries</option>
                  <option value="CREDIT">Money in</option>
                  <option value="DEBIT">Money out</option>
                </select>
                <button
                  className="secondary"
                  disabled={historyLoading || !online}
                  onClick={() => setHistoryVersion((v) => v + 1)}
                >
                  Refresh
                </button>
              </div>
              {history(shown)}
            </>
          )}

          {view === "settings" && (
            <div className="panel">
              <h2>Settings</h2>
              <p className="muted">Logged in as {email}</p>
              <label>
                Appearance
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                >
                  <option value="system">System default</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  handleLogout();
                  setView("home");
                  setQuery("");
                  setFilter("ALL");
                  setHidden(false);
                }}
              >
                Log out
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
