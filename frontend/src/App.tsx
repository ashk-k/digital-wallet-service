import { useEffect, useState, useRef } from "react";
import type { FormEvent, PointerEvent, ReactNode } from "react";
import {
  Wallet,
  House,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  History,
  Settings,
  ChevronRight,
  Search,
  Eye,
  EyeOff,
  RefreshCw,
  Sun,
  Moon,
  Monitor,
  LogOut,
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  X,
  ArrowLeft,
  Mail,
  Lock,
  User,
  ChevronDown,
  CreditCard,
  Check,
  WifiOff,
} from "lucide-react";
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
type Theme = "system" | "light" | "dark";
const VIEWS = [
  { id: "home", Icon: House, label: "Overview", mobile: "Home" },
  { id: "add", Icon: Plus, label: "Add money", mobile: "Add" },
  { id: "send", Icon: ArrowUpRight, label: "Send money", mobile: "Send" },
  { id: "history", Icon: History, label: "Activity", mobile: "Activity" },
  { id: "settings", Icon: Settings, label: "Settings", mobile: "Settings" },
] as const;
const titles: Record<View, string> = {
  home: "Overview",
  add: "Add money",
  send: "Send money",
  history: "Transaction history",
  settings: "Settings",
};
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatMoney = (amount: number) => money.format(amount);
function formatDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value.replace("T", " ");
  return (
    date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }) +
    " · " +
    date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
  );
}
function readTheme(): Theme {
  try {
    const value = localStorage.getItem("wallet_theme");
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}
function readMotion() {
  try {
    return localStorage.getItem("wallet_motion") !== "off";
  } catch {
    return true;
  }
}
function tilt(e: PointerEvent<HTMLDivElement>) {
  if (e.pointerType !== "mouse") return;
  const rect = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width - 0.5;
  const y = (e.clientY - rect.top) / rect.height - 0.5;
  e.currentTarget.style.setProperty("--rx", `${-y * 7}deg`);
  e.currentTarget.style.setProperty("--ry", `${x * 9}deg`);
  e.currentTarget.style.setProperty("--shine-x", `${(x + 0.5) * 100}%`);
  e.currentTarget.style.setProperty("--shine-y", `${(y + 0.5) * 100}%`);
}
function resetTilt(e: PointerEvent<HTMLDivElement>) {
  e.currentTarget.style.setProperty("--rx", "0deg");
  e.currentTarget.style.setProperty("--ry", "0deg");
  e.currentTarget.style.setProperty("--shine-x", "30%");
  e.currentTarget.style.setProperty("--shine-y", "20%");
}
function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Wallet size={23} strokeWidth={2.1} />
      </span>
      <span>
        digital<span className="brand-accent">wallet</span>
        <small>PERSONAL WALLET</small>
      </span>
    </div>
  );
}
function Notice({
  children,
  kind = "bad",
  dismiss,
}: {
  children: ReactNode;
  kind?: "bad" | "good" | "info";
  dismiss?: () => void;
}) {
  const Icon =
    kind === "good" ? CheckCircle : kind === "info" ? ShieldCheck : AlertCircle;
  return (
    <div
      className={`notice ${kind}`}
      role={kind === "bad" ? "alert" : "status"}
    >
      <Icon size={19} />
      <span>{children}</span>
      {dismiss && (
        <button
          className="icon-btn dismiss"
          type="button"
          aria-label="Dismiss message"
          onClick={dismiss}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
function ThemeChoices({
  theme,
  setTheme,
}: {
  theme: Theme;
  setTheme: (value: Theme) => void;
}) {
  const options = [
    { value: "system", label: "System", Icon: Monitor },
    { value: "light", label: "Light", Icon: Sun },
    { value: "dark", label: "Dark", Icon: Moon },
  ] as const;
  return (
    <div className="theme-choices" aria-label="Appearance">
      {options.map(({ value, label, Icon }) => (
        <button
          type="button"
          key={value}
          className={`theme-choice ${theme === value ? "selected" : ""}`}
          aria-pressed={theme === value}
          onClick={() => setTheme(value)}
        >
          <Icon size={20} />
          <span>{label}</span>
          {theme === value && <Check className="selected-check" size={14} />}
        </button>
      ))}
    </div>
  );
}
function AmountPresets({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="presets" aria-label="Quick amounts">
      {["100", "250", "500", "1000"].map((amount) => (
        <button
          key={amount}
          type="button"
          className={`chip ${value === amount ? "selected" : ""}`}
          aria-pressed={value === amount}
          disabled={disabled}
          onClick={() => onChange(amount)}
        >
          ₹{Number(amount).toLocaleString("en-IN")}
        </button>
      ))}
    </div>
  );
}

function App() {
  const operationLock = useRef(false);
  const authLock = useRef(false);
  const [walletVersion, setWalletVersion] = useState(0);
  const [review, setReview] = useState(false);
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [motionEnabled, setMotionEnabled] = useState(readMotion);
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
  }, [token, walletVersion]);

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
    if (authLock.current || !navigator.onLine) return;
    authLock.current = true;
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
      authLock.current = false;
      setLoading(false);
    }
  }
  async function handleDeposit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      !navigator.onLine ||
      operationLock.current ||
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

    operationLock.current = true;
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
      operationLock.current = false;
      setDepositLoading(false);
    }
  }

  // NEW: Transfer handler yahan add karna hai
  async function handleTransfer(
    event?: FormEvent<HTMLFormElement>,
    confirmed = false,
  ) {
    event?.preventDefault();

    if (
      !navigator.onLine ||
      operationLock.current ||
      !token ||
      !wallet ||
      transferLoading ||
      depositLoading
    )
      return;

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
    if (!pendingTransfer && !confirmed) {
      setReview(true);
      return;
    }
    setReview(false);
    if (!pendingTransfer && typeof crypto.randomUUID !== "function") {
      setTransferError("Use localhost or HTTPS to send money securely.");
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

    operationLock.current = true;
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
      operationLock.current = false;
      setTransferLoading(false);
    }
  }

  // NEW: logout par storage saaf karo
  function handleLogout() {
    if (operationLock.current || depositLoading || transferLoading) return;

    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);

    setReview(false);
    setToken(null);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setMode("login");
    setError("");
    setMessage("");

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
  const [theme, setTheme] = useState<Theme>(readTheme);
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

  useEffect(() => {
    document.documentElement.dataset.motion = motionEnabled ? "on" : "off";
    try {
      localStorage.setItem("wallet_motion", motionEnabled ? "on" : "off");
    } catch {
      /* preference only */
    }
  }, [motionEnabled]);

  useEffect(() => {
    const dialog = reviewDialog.current;
    if (!dialog) return;
    if (review && !dialog.open) dialog.showModal();
    if (!review && dialog.open) dialog.close();
  }, [review]);

  const busy = depositLoading || transferLoading;
  const blocked = busy || pendingTransfer !== null || !online || walletLoading;
  const initial = email.trim().charAt(0).toUpperCase() || "W";
  const offline = !online && (
    <Notice kind="info">
      <WifiOff size={15} className="inline-icon" /> You're offline. Connect to
      use your wallet.
    </Notice>
  );
  const navigate = (next: View) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const logOut = () => {
    handleLogout();
    setView("home");
    setQuery("");
    setFilter("ALL");
    setHidden(false);
  };
  const q = query.trim().toLowerCase();
  const shown = transactions.filter(
    (t) =>
      (filter === "ALL" || t.entryType === filter) &&
      `${t.transactionId} ${t.transactionType} ${t.entryType} ${t.amount.toFixed(2)} ${t.createdAt.replace("T", " ")} ${t.counterpartyName ?? ""} ${t.counterpartyWalletId ?? ""} ${t.reason ?? ""}`
        .toLowerCase()
        .includes(q),
  );
  const history = (items: TransactionHistoryResponse[]) => (
    <div className="activity-list" aria-busy={historyLoading}>
      {historyLoading && (
        <div className="skeleton" aria-label="Loading transactions" />
      )}
      {historyError && (
        <Notice>
          {historyError}{" "}
          <button
            type="button"
            className="inline-link"
            disabled={!online || historyLoading}
            onClick={() => setHistoryVersion((v) => v + 1)}
          >
            Retry
          </button>
        </Notice>
      )}
      {!historyLoading && !historyError && items.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon">
            <History size={26} />
          </span>
          <strong>
            {transactions.length
              ? "No matching transactions"
              : "No transactions yet"}
          </strong>
          <p>
            {transactions.length
              ? "Try another search or filter."
              : "Your wallet activity will appear here."}
          </p>
          {!transactions.length && (
            <button
              type="button"
              className="secondary"
              onClick={() => navigate("add")}
            >
              Add money <Plus size={17} />
            </button>
          )}
        </div>
      )}
      {!historyError &&
        items.map((t, index) => {
          const credit = t.entryType === "CREDIT";
          const deposit = t.transactionType === "DEPOSIT";
          const Icon = deposit ? Plus : credit ? ArrowDownLeft : ArrowUpRight;
          const other =
            t.counterpartyName?.trim() ||
            (t.counterpartyWalletId != null
              ? `Wallet #${t.counterpartyWalletId}`
              : "Unknown wallet");
          const label = deposit
            ? "Money added"
            : credit
              ? `Received from ${other}`
              : `Sent to ${other}`;
          const sign = credit ? "+" : t.entryType === "DEBIT" ? "−" : "";
          return (
            <details
              className="transaction"
              key={`${t.transactionId}-${t.entryType}`}
              style={{ animationDelay: `${Math.min(index, 6) * 35}ms` }}
            >
              <summary>
                <span
                  className={`txn-icon ${credit ? "incoming" : "outgoing"}`}
                >
                  <Icon size={22} strokeWidth={2} />
                </span>
                <span className="txn-text">
                  <strong>{label}</strong>
                  <span className="txn-sub">
                    {t.reason ||
                      (deposit ? "Wallet top-up" : "Wallet transfer")}
                    <span className="txn-dot"> · </span>
                    <span className="txn-date">{formatDate(t.createdAt)}</span>
                  </span>
                </span>
                <span className={`txn-amount ${credit ? "credit" : "debit"}`}>
                  {sign}
                  {hidden ? "₹••••" : formatMoney(t.amount)}
                </span>
                <ChevronDown className="txn-chevron" size={18} />
              </summary>
              <div className="txn-detail">
                <div>
                  <span>Transaction ID</span>
                  <strong>#{t.transactionId}</strong>
                </div>
                {t.counterpartyWalletId != null && (
                  <div>
                    <span>{credit ? "Sender wallet" : "Receiver wallet"}</span>
                    <strong>#{t.counterpartyWalletId}</strong>
                  </div>
                )}
                <div>
                  <span>Reason</span>
                  <strong>{t.reason || "Not provided"}</strong>
                </div>
                <div>
                  <span>Date and time</span>
                  <strong>{formatDate(t.createdAt)}</strong>
                </div>
              </div>
            </details>
          );
        })}
    </div>
  );

  if (!token) {
    return (
      <div className="auth-layout">
        <section className="auth-visual" aria-hidden="true">
          <div className="auth-visual-top">
            <Brand />
          </div>
          <div className="auth-art">
            <div className="art-ring ring-one" />
            <div className="art-ring ring-two" />
            <div className="orb orb-peach" />
            <div className="orb orb-lilac" />
            <div className="orb orb-mint" />
            <div className="art-card art-card-back" />
            <div className="art-card art-card-front">
              <Wallet size={36} />
              <span>₹</span>
              <div className="art-card-bottom">
                <span>Digital Wallet</span>
                <CreditCard size={27} />
              </div>
            </div>
          </div>
          <div className="auth-visual-copy">
            <h2>
              Your wallet.
              <br />
              In your hands.
            </h2>
            <p>
              Track every transaction, add balance and send money in one place.
            </p>
          </div>
        </section>
        <main className="auth-main">
          <div className="auth-mobile-brand">
            <Brand />
          </div>
          <div className="auth-theme">
            <button
              type="button"
              className="icon-btn glass"
              title="Cycle appearance"
              aria-label={`Appearance: ${theme}. Change theme`}
              onClick={() =>
                setTheme(
                  theme === "system"
                    ? "light"
                    : theme === "light"
                      ? "dark"
                      : "system",
                )
              }
            >
              {theme === "system" ? (
                <Monitor size={21} />
              ) : theme === "light" ? (
                <Sun size={21} />
              ) : (
                <Moon size={21} />
              )}
            </button>
          </div>
          <div className="auth-content">
            <div className="auth-heading">
              <h1>
                {mode === "login" ? "Welcome back" : "Create your wallet"}
              </h1>
              <p>
                {mode === "login"
                  ? "Log in to manage your digital wallet."
                  : "Get started with your personal demo wallet."}
              </p>
            </div>
            {offline}
            <form onSubmit={handleSubmit} className="auth-form">
              {mode === "register" && (
                <label>
                  Full name
                  <div className="field-wrap">
                    <User size={19} />
                    <input
                      autoComplete="name"
                      placeholder="Your name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      disabled={loading}
                    />
                  </div>
                </label>
              )}
              <label>
                Email address
                <div className="field-wrap">
                  <Mail size={19} />
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={loading}
                  />
                </div>
              </label>
              <label>
                Password
                <div className="field-wrap">
                  <Lock size={19} />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="icon-btn field-end"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>
              {error && <Notice>{error}</Notice>}
              {message && <Notice kind="good">{message}</Notice>}
              <button
                className="primary auth-submit"
                disabled={loading || !online}
              >
                {loading ? (
                  <>
                    <span className="spinner" /> Please wait…
                  </>
                ) : (
                  <>
                    {mode === "login" ? "Log in" : "Create account"}
                    <ArrowUpRight size={20} />
                  </>
                )}
              </button>
            </form>
            <p className="auth-switch">
              {mode === "login" ? "New here?" : "Already have an account?"}{" "}
              <button
                type="button"
                className="inline-link"
                disabled={loading}
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setError("");
                  setMessage("");
                  setPassword("");
                  setShowPassword(false);
                }}
              >
                {mode === "login" ? "Create an account" : "Log in"}
              </button>
            </p>
            <p className="simulation">
              <ShieldCheck size={17} /> Simulated wallet · No real money moves
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar glass">
        <Brand />
        <nav className="nav-list" aria-label="Main navigation">
          {VIEWS.map(({ id, Icon, label, mobile }) => (
            <button
              key={id}
              type="button"
              className={`nav-item ${view === id ? "active" : ""}`}
              aria-current={view === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={22} strokeWidth={1.9} />
              <span className="nav-desktop-label">{label}</span>
              <span className="nav-mobile-label">{mobile}</span>
              {view === id && <span className="nav-active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <span className="avatar">{initial}</span>
            <span>
              <strong>Your account</strong>
              <small title={email}>{email}</small>
            </span>
          </div>
          <button
            className="nav-item logout"
            type="button"
            disabled={busy}
            onClick={logOut}
          >
            <LogOut size={20} /> Log out
          </button>
          <p className="sidebar-disclaimer">
            <ShieldCheck size={15} /> Demo wallet
          </p>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="mobile-brand">
              <Brand />
            </div>
            <p className="page-context">Your personal wallet</p>
            <h1>{titles[view]}</h1>
          </div>
          <div className="topbar-actions">
            <button
              className="icon-btn glass"
              type="button"
              aria-label={`Appearance: ${theme}. Change theme`}
              title="Change appearance"
              onClick={() =>
                setTheme(
                  theme === "system"
                    ? "light"
                    : theme === "light"
                      ? "dark"
                      : "system",
                )
              }
            >
              {theme === "system" ? (
                <Monitor size={21} />
              ) : theme === "light" ? (
                <Sun size={21} />
              ) : (
                <Moon size={21} />
              )}
            </button>
            <button
              type="button"
              className="avatar profile-button"
              title="Account settings"
              aria-label="Account settings"
              onClick={() => navigate("settings")}
            >
              {initial}
            </button>
          </div>
        </header>
        <div className="notices">
          {offline}
          {walletError && (
            <Notice>
              {walletError}{" "}
              <button
                type="button"
                className="inline-link"
                disabled={busy || walletLoading || !online}
                onClick={() => setWalletVersion((v) => v + 1)}
              >
                Refresh wallet
              </button>
            </Notice>
          )}
          {transferError && <Notice>{transferError}</Notice>}
          {depositError && (
            <Notice dismiss={() => setDepositError("")}>{depositError}</Notice>
          )}
          {transferMessage && (
            <Notice kind="good" dismiss={() => setTransferMessage("")}>
              {transferMessage}
            </Notice>
          )}
          {depositMessage && (
            <Notice kind="good" dismiss={() => setDepositMessage("")}>
              {depositMessage}
            </Notice>
          )}
          {pendingTransfer && (
            <div className="pending-banner glass" role="status">
              <AlertCircle size={21} />
              <div>
                <strong>
                  {transferLoading
                    ? "Transfer processing"
                    : "Unconfirmed transfer"}
                </strong>
                <span>
                  {hidden ? "₹••••" : `₹${pendingTransfer.amount}`} to wallet #
                  {pendingTransfer.receiverWalletId}.{" "}
                  {transferLoading
                    ? "Please wait."
                    : "Retry the same request to avoid a duplicate debit."}
                </span>
              </div>
              {view !== "send" && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => navigate("send")}
                >
                  View <ChevronRight size={16} />
                </button>
              )}
            </div>
          )}
        </div>
        {walletLoading && (
          <div
            className="glass skeleton wallet-skeleton"
            aria-label="Loading wallet"
          />
        )}
        {!wallet && !walletLoading && view !== "settings" && (
          <div className="glass empty-state">
            <Wallet size={32} />
            <strong>Wallet unavailable</strong>
            <p>Refresh to reconnect to your wallet.</p>
            <button
              className="secondary"
              type="button"
              disabled={!online || busy}
              onClick={() => setWalletVersion((v) => v + 1)}
            >
              <RefreshCw size={18} /> Refresh wallet
            </button>
          </div>
        )}
        <section key={view} className="screen" aria-label={titles[view]}>
          {view === "home" && wallet && (
            <>
              <div
                className="balance-perspective"
                onPointerMove={tilt}
                onPointerLeave={resetTilt}
              >
                <div className="balance-card glass">
                  <div className="balance-copy">
                    <div className="balance-label">
                      <span className="mini-icon">
                        <Wallet size={18} />
                      </span>{" "}
                      Available balance{" "}
                      <button
                        className="icon-btn balance-eye"
                        type="button"
                        aria-label={hidden ? "Show balance" : "Hide balance"}
                        aria-pressed={hidden}
                        onClick={() => setHidden((v) => !v)}
                      >
                        {hidden ? <EyeOff size={21} /> : <Eye size={21} />}
                      </button>
                    </div>
                    <div
                      className="balance-amount"
                      key={hidden ? "hidden" : wallet.balance}
                    >
                      {hidden ? "₹ ••••••" : formatMoney(wallet.balance)}
                    </div>
                    <div className="balance-bottom">
                      <span className="balance-id">
                        Wallet ID <strong>#{wallet.walletId}</strong>
                      </span>
                      <button
                        className="icon-btn balance-refresh"
                        type="button"
                        title="Refresh wallet balance"
                        aria-label="Refresh wallet balance"
                        disabled={busy || walletLoading || !online}
                        onClick={() => {
                          setWalletVersion((v) => v + 1);
                          setHistoryVersion((v) => v + 1);
                        }}
                      >
                        <RefreshCw size={17} />
                      </button>
                    </div>
                  </div>
                  <div className="balance-art" aria-hidden="true">
                    <div className="orb orb-peach" />
                    <div className="orb orb-lilac" />
                    <div className="orb orb-mint" />
                    <div className="mini-wallet mini-wallet-back" />
                    <div className="mini-wallet mini-wallet-front">
                      <Wallet size={26} />
                      <span>₹</span>
                      <div>
                        <span>Digital Wallet</span>
                        <CreditCard size={23} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="section-heading">
                <h2>Quick actions</h2>
              </div>
              <div className="quick-actions">
                <button
                  type="button"
                  className="action-card glass"
                  onClick={() => navigate("add")}
                >
                  <span className="action-icon add-icon">
                    <Plus size={25} />
                  </span>
                  <span>
                    <strong>Add money</strong>
                    <small>Top up your wallet</small>
                  </span>
                  <ChevronRight size={20} className="action-chevron" />
                </button>
                <button
                  type="button"
                  className="action-card glass"
                  onClick={() => navigate("send")}
                >
                  <span className="action-icon send-icon">
                    <ArrowUpRight size={25} />
                  </span>
                  <span>
                    <strong>Send money</strong>
                    <small>Transfer to another wallet</small>
                  </span>
                  <ChevronRight size={20} className="action-chevron" />
                </button>
              </div>
              <div className="glass activity-panel">
                <div className="section-heading">
                  <h2>Recent activity</h2>
                  <button
                    type="button"
                    className="inline-link"
                    onClick={() => navigate("history")}
                  >
                    View all <ChevronRight size={16} />
                  </button>
                </div>
                {history(transactions.slice(0, 4))}
              </div>
            </>
          )}
          {view === "add" && wallet && (
            <div className="operation-layout">
              <form
                className="glass panel operation-form"
                onSubmit={handleDeposit}
              >
                <div className="operation-title">
                  <span className="action-icon add-icon">
                    <Plus size={26} />
                  </span>
                  <div>
                    <h2>Top up wallet</h2>
                    <p>Add simulated funds to your balance.</p>
                  </div>
                </div>
                <label>
                  Amount
                  <div className="amount-field">
                    <span>₹</span>
                    <input
                      inputMode="decimal"
                      placeholder="0.00"
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      disabled={blocked}
                      required
                    />
                  </div>
                </label>
                <AmountPresets
                  value={depositAmount}
                  onChange={setDepositAmount}
                  disabled={blocked}
                />
                <label>
                  Reason <span className="optional">(optional)</span>
                  <textarea
                    rows={3}
                    maxLength={150}
                    placeholder="What are you adding money for?"
                    value={depositReason}
                    onChange={(e) => setDepositReason(e.target.value)}
                    disabled={blocked}
                  />
                  <small className="char-count">
                    {depositReason.length}/150
                  </small>
                </label>
                {pendingTransfer && (
                  <Notice kind="info">
                    Resolve your unconfirmed transfer first.{" "}
                    <button
                      className="inline-link"
                      type="button"
                      onClick={() => navigate("send")}
                    >
                      View transfer
                    </button>
                  </Notice>
                )}
                <button className="primary" disabled={blocked}>
                  {depositLoading ? (
                    <>
                      <span className="spinner" /> Processing…
                    </>
                  ) : (
                    <>
                      Add money <Plus size={20} />
                    </>
                  )}
                </button>
              </form>
              <aside className="glass operation-summary">
                <div className="summary-icon">
                  <Wallet size={24} />
                </div>
                <h3>Destination wallet</h3>
                <span className="muted">Wallet #{wallet.walletId}</span>
                <div className="summary-rule" />
                <span className="muted">Current balance</span>
                <strong className="summary-balance">
                  {hidden ? "₹••••" : formatMoney(wallet.balance)}
                </strong>
                <p className="summary-note">
                  <ShieldCheck size={17} /> This is a simulated top-up. No bank
                  account is charged.
                </p>
              </aside>
            </div>
          )}
          {view === "send" && wallet && (
            <div className="operation-layout">
              <form
                className="glass panel operation-form"
                onSubmit={handleTransfer}
              >
                <div className="operation-title">
                  <span className="action-icon send-icon">
                    <ArrowUpRight size={26} />
                  </span>
                  <div>
                    <h2>
                      {pendingTransfer ? "Retry transfer" : "Send to a wallet"}
                    </h2>
                    <p>
                      {pendingTransfer
                        ? "Your original request is locked for safe retry."
                        : "Move balance to another registered wallet."}
                    </p>
                  </div>
                </div>
                <label>
                  Receiver wallet ID
                  <div className="field-wrap">
                    <User size={19} />
                    <input
                      inputMode="numeric"
                      placeholder="Enter wallet ID"
                      value={receiverWalletId}
                      onChange={(e) => setReceiverWalletId(e.target.value)}
                      disabled={blocked}
                      required
                    />
                  </div>
                </label>
                <label>
                  Amount
                  <div className="amount-field">
                    <span>₹</span>
                    <input
                      inputMode="decimal"
                      placeholder="0.00"
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      disabled={blocked}
                      required
                    />
                  </div>
                </label>
                <AmountPresets
                  value={transferAmount}
                  onChange={setTransferAmount}
                  disabled={blocked}
                />
                <label>
                  Reason <span className="optional">(optional)</span>
                  <textarea
                    rows={3}
                    maxLength={150}
                    placeholder="What is this transfer for?"
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    disabled={blocked}
                  />
                  <small className="char-count">
                    {transferReason.length}/150
                  </small>
                </label>
                <button
                  className="primary"
                  disabled={!online || busy || walletLoading}
                >
                  {transferLoading ? (
                    <>
                      <span className="spinner" /> Processing…
                    </>
                  ) : (
                    <>
                      {pendingTransfer
                        ? "Retry same transfer"
                        : "Review transfer"}
                      <ArrowUpRight size={20} />
                    </>
                  )}
                </button>
              </form>
              <aside className="glass operation-summary">
                <div className="summary-icon">
                  <Wallet size={24} />
                </div>
                <h3>From your wallet</h3>
                <span className="muted">Wallet #{wallet.walletId}</span>
                <div className="summary-rule" />
                <span className="muted">Available balance</span>
                <strong className="summary-balance">
                  {hidden ? "₹••••" : formatMoney(wallet.balance)}
                </strong>
                <p className="summary-note">
                  <ShieldCheck size={17} /> Check the receiver wallet ID before
                  confirming. Retries reuse the original transfer key.
                </p>
              </aside>
            </div>
          )}
          {view === "history" && wallet && (
            <div className="glass activity-panel history-panel">
              <div className="history-toolbar">
                <div className="field-wrap search-field">
                  <Search size={20} />
                  <input
                    type="search"
                    aria-label="Search transactions"
                    placeholder="Search name, reason, amount or ID"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      className="icon-btn field-end"
                      aria-label="Clear search"
                      onClick={() => setQuery("")}
                    >
                      <X size={17} />
                    </button>
                  )}
                </div>
                <button
                  className="secondary refresh-button"
                  type="button"
                  aria-label="Refresh transaction history"
                  disabled={historyLoading || !online}
                  onClick={() => setHistoryVersion((v) => v + 1)}
                >
                  <RefreshCw
                    size={18}
                    className={historyLoading ? "rotating" : ""}
                  />
                  <span>Refresh</span>
                </button>
              </div>
              <div className="history-filters">
                <div className="filter-group" aria-label="Filter transactions">
                  {[
                    { id: "ALL", text: "All" },
                    { id: "CREDIT", text: "Money in" },
                    { id: "DEBIT", text: "Money out" },
                  ].map(({ id, text }) => (
                    <button
                      className={`chip ${filter === id ? "selected" : ""}`}
                      type="button"
                      aria-pressed={filter === id}
                      key={id}
                      onClick={() => setFilter(id)}
                    >
                      {text}
                    </button>
                  ))}
                </div>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={hidden ? "Show amounts" : "Hide amounts"}
                  aria-pressed={hidden}
                  onClick={() => setHidden((v) => !v)}
                >
                  {hidden ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              {!historyLoading && !historyError && (
                <p className="results-count">
                  {shown.length}{" "}
                  {shown.length === 1 ? "transaction" : "transactions"}
                </p>
              )}
              {history(shown)}
            </div>
          )}
          {view === "settings" && (
            <div className="settings-grid">
              <section className="glass panel settings-panel">
                <h2>Account</h2>
                <div className="account-row">
                  <span className="avatar account-avatar">{initial}</span>
                  <div>
                    <strong>Your wallet</strong>
                    <p>{email}</p>
                    {wallet && <small>Wallet #{wallet.walletId}</small>}
                  </div>
                </div>
                <button
                  className="secondary"
                  type="button"
                  disabled={busy}
                  onClick={logOut}
                >
                  <LogOut size={19} /> Log out
                </button>
              </section>
              <section className="glass panel settings-panel">
                <h2>Appearance</h2>
                <p>Match your device or choose a theme.</p>
                <ThemeChoices theme={theme} setTheme={setTheme} />
                <div className="setting-row">
                  <div>
                    <strong>Interface animations</strong>
                    <p>Motion, depth and transitions</p>
                  </div>
                  <button
                    className={`toggle ${motionEnabled ? "on" : ""}`}
                    role="switch"
                    aria-label="Interface animations"
                    aria-checked={motionEnabled}
                    type="button"
                    onClick={() => setMotionEnabled((v) => !v)}
                  >
                    <span />
                  </button>
                </div>
                <div className="setting-row">
                  <div>
                    <strong>Hide amounts</strong>
                    <p>Keep balances and activity private</p>
                  </div>
                  <button
                    className={`toggle ${hidden ? "on" : ""}`}
                    role="switch"
                    aria-label="Hide amounts"
                    aria-checked={hidden}
                    type="button"
                    onClick={() => setHidden((v) => !v)}
                  >
                    <span />
                  </button>
                </div>
              </section>
              <section className="glass panel settings-panel about-panel">
                <span className="summary-icon">
                  <ShieldCheck size={24} />
                </span>
                <div>
                  <h2>About this wallet</h2>
                  <p>
                    Digital Wallet is a portfolio demo. Deposits and transfers
                    use simulated balances, not real money.
                  </p>
                </div>
              </section>
            </div>
          )}
        </section>
        <footer className="main-footer">
          <ShieldCheck size={15} /> Demo wallet · No real money moves
        </footer>
      </main>
      <dialog
        className="review-dialog glass"
        ref={reviewDialog}
        onCancel={() => setReview(false)}
        aria-labelledby="review-title"
      >
        {wallet && (
          <div className="review-content">
            <div className="review-top">
              <span className="action-icon send-icon">
                <ArrowUpRight size={25} />
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close review"
                onClick={() => setReview(false)}
              >
                <X size={21} />
              </button>
            </div>
            <h2 id="review-title">Review transfer</h2>
            <p>Confirm the recipient and amount.</p>
            <strong className="review-amount">₹{transferAmount.trim()}</strong>
            <dl>
              <div>
                <dt>From</dt>
                <dd>Wallet #{wallet.walletId}</dd>
              </div>
              <div>
                <dt>To</dt>
                <dd>Wallet #{receiverWalletId.trim()}</dd>
              </div>
              <div>
                <dt>Reason</dt>
                <dd>{transferReason.trim() || "Not provided"}</dd>
              </div>
            </dl>
            <button
              className="primary"
              type="button"
              disabled={busy || !online}
              onClick={() => void handleTransfer(undefined, true)}
            >
              Confirm transfer <ArrowUpRight size={20} />
            </button>
            <button
              className="secondary"
              type="button"
              onClick={() => setReview(false)}
            >
              <ArrowLeft size={18} /> Edit transfer
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}

export default App;
