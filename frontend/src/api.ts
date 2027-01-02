const BASE = '/api'

export interface LoginResponse {
  token: string
}

export interface RegisterResponse {
  userId: number
  name: string
  email: string
}

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(
  path: string,
  method: string,
  body?: unknown,
  token?: string,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const response = await fetch(`${BASE}${path}`, {
    method,
    // Never let the browser HTTP cache retain wallet API responses.
    cache: 'no-store',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  const text = await response.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${response.status})`
    throw new ApiError(response.status, message)
  }

  return data as T
}

export function login(email: string, password: string) {
  return request<LoginResponse>('/auth/login', 'POST', { email, password })
}

export function register(name: string, email: string, password: string) {
  return request<RegisterResponse>('/auth/register', 'POST', { name, email, password })
}
export interface WalletResponse {
  walletId: number
  balance: number
}

export function getMyWallet(token: string) {
  return request<WalletResponse>('/wallets/me', 'GET', undefined, token)
}
export function depositMoney(
  walletId: number,
  amount: string,
  token: string,
  reason?: string
) {
  return request<string>(
    '/wallets/deposit',
    'POST',
    { walletId, amount, reason },
    token
  )
}
export function transferMoney(
  senderWalletId: number,
  receiverWalletId: number,
  amount: string,
  token: string,
  idempotencyKey: string,
  reason?: string
) {
  return request<string>(
    '/wallets/transfer',
    'POST',
    { senderWalletId, receiverWalletId, amount, reason },
    token,
    { 'Idempotency-Key': idempotencyKey }
  )
}
export interface TransactionHistoryResponse {
  transactionId: number
  transactionType: string
  entryType: string
  amount: number
  createdAt: string
  reason: string | null
  counterpartyWalletId: number | null
  counterpartyName: string | null
}

export function getTransactionHistory(
  walletId: number,
  token: string,
) {
  return request<TransactionHistoryResponse[]>(
    `/wallets/${walletId}/transactions`,
    'GET',
    undefined,
    token,
  )
}
