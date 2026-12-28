import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, login, register } from './api'

type Mode = 'login' | 'register'

// NEW: storage keys
const TOKEN_KEY = 'wallet_token'
const EMAIL_KEY = 'wallet_email'

function App() {
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  // CHANGED: refresh ke baad storage se value uthao
  const [email, setEmail] = useState(() => sessionStorage.getItem(EMAIL_KEY) ?? '')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // CHANGED
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem(TOKEN_KEY))

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)
    try {
      if (mode === 'register') {
        const user = await register(name, email, password)
        setMessage(`Registered as ${user.name}. You can log in now.`)
        setMode('login')
        setPassword('')
      } else {
        const result = await login(email, password)
        // NEW: token aur email save karo
        sessionStorage.setItem(TOKEN_KEY, result.token)
        sessionStorage.setItem(EMAIL_KEY, email)
        setToken(result.token)
        setPassword('')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server')
    } finally {
      setLoading(false)
    }
  }

  // NEW: logout par storage saaf karo
  function handleLogout() {
    sessionStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(EMAIL_KEY)
    setToken(null)
    setEmail('')
  }

  if (token) {
    return (
      <div style={{ maxWidth: 360, margin: '80px auto', padding: 16 }}>
        <h1>Digital Wallet</h1>
        <p>Logged in as {email}.</p>
        <button onClick={handleLogout}>Log out</button>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 360, margin: '80px auto', padding: 16 }}>
      <h1>Digital Wallet</h1>
      <h2>{mode === 'login' ? 'Log in' : 'Create account'}</h2>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
        {mode === 'register' && (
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
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Register'}
        </button>
      </form>

      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      {message && <p style={{ color: 'seagreen' }}>{message}</p>}

      <p>
        {mode === 'login' ? 'New here? ' : 'Already have an account? '}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login')
            setError('')
            setMessage('')
          }}
        >
          {mode === 'login' ? 'Create account' : 'Log in'}
        </button>
      </p>
    </div>
  )
}

export default App
