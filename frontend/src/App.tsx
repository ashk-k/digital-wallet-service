import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ApiError, depositMoney, getMyWallet, login, register } from "./api";
import type { WalletResponse } from "./api";

type Mode = "login" | "register";

// NEW: storage keys
const TOKEN_KEY = "wallet_token";
const EMAIL_KEY = "wallet_email";

function App() {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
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
  //DEPOSIT STATES
  const [depositAmount, setDepositAmount] = useState("");
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState("");
  const [depositMessage, setDepositMessage] = useState("");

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

    if (!token || !wallet || depositLoading) return;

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
  // NEW: logout par storage saaf karo
  function handleLogout() {
    if (depositLoading) return;

    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);

    setToken(null);
    setEmail("");

    setWallet(null);
    setWalletError("");
    setWalletLoading(false);

    setDepositAmount("");
    setDepositError("");
    setDepositMessage("");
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
                disabled={depositLoading}
                required
              />

              <button type="submit" disabled={depositLoading}>
                {depositLoading ? "Processing..." : "Add Money"}
              </button>
            </form>

            {depositError && <p style={{ color: "crimson" }}>{depositError}</p>}

            {depositMessage && (
              <p style={{ color: "seagreen" }}>{depositMessage}</p>
            )}
          </div>
        )}

        <button onClick={handleLogout} disabled={depositLoading}>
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
