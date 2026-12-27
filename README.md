# Digital Wallet Service

A Spring Boot REST API for a digital wallet: user registration and login with JWT, deposits, wallet-to-wallet transfers, and transaction history, built on a double-entry ledger with idempotent transfers and pessimistic locking.

## Tech stack

- Java 21, Spring Boot 4.1
- Spring Data JPA / Hibernate, PostgreSQL 17
- Spring Security, JWT (JJWT), BCrypt
- JUnit 5, Mockito
- Maven, Docker, Docker Compose

## Features

- Registration (a wallet is created with the user) and login with JWT authentication
- Deposits into your own wallet
- Wallet-to-wallet transfers with balance and ownership checks
- Transaction history per wallet
- Double-entry ledger: every transaction has ledger entries (a deposit is one `CREDIT`; a transfer is one `DEBIT` plus one `CREDIT`)
- Idempotent transfers using the `Idempotency-Key` header
- Global exception handling and request validation

## Design decisions

- **Money is `BigDecimal`**, stored as `numeric(19,2)`, never floating point.
- **Pessimistic locking:** both wallets in a transfer are locked with `SELECT ... FOR UPDATE`, always in ascending wallet ID order, so two opposite transfers cannot deadlock.
- **Idempotency:** a repeated request with the same key and the same payload returns success without moving money again. The same key with a different amount or receiver returns `409 Conflict`. A unique index on `transactions.idempotency_key` is the database-level safeguard.
- **Ownership checks:** you can only deposit into or transfer from a wallet that belongs to the authenticated user (`403` otherwise).

## API

All endpoints except `/auth/*` need the header `Authorization: Bearer <token>`.

| Method | Path | Body / header | Success |
|--------|------|---------------|---------|
| POST | `/auth/register` | `{ "name", "email", "password" }` | 200, `{ userId, name, email }` |
| POST | `/auth/login` | `{ "email", "password" }` | 200, `{ token }` |
| POST | `/wallets/deposit` | `{ "walletId", "amount" }` | 200 |
| POST | `/wallets/transfer` | `{ "senderWalletId", "receiverWalletId", "amount" }` + header `Idempotency-Key` (1 to 255 chars) | 200 |
| GET | `/wallets/{walletId}/transactions` | none | 200, list of `{ transactionId, transactionType, entryType, amount, createdAt }` |

Error responses use a JSON body such as `{ "error": "Not your wallet" }`. Common statuses: `400` (validation, insufficient balance), `401` (bad login), `403` (not your wallet), `404` (wallet not found), `409` (duplicate email, or idempotency key reused with a different request).

## Run with Docker

Requires Docker Desktop.

```bash
cp .env.example .env        # then edit .env and set real values
docker compose up --build -d
```

The API is then available at `http://localhost:8080`. PostgreSQL runs in its own container with a persistent volume. Stop with `docker compose down` (add `-v` only if you want to delete the data).

`.env` holds `DB_PASSWORD` and `JWT_SECRET` and is excluded from Git.

## Run locally (without Docker)

Requires Java 21 and a local PostgreSQL with a database named `wallet_db`.

```bash
# set DB_PASSWORD and JWT_SECRET as environment variables first
./mvnw spring-boot:run
```

## Tests

```bash
./mvnw test
```

18 automated tests: 17 Mockito unit tests (transfer validation, success, insufficient balance, wallet not found, ownership, idempotent retry, `409` conflicts, ledger correctness, deposits) and 1 Spring context-load test. The context test needs PostgreSQL on `localhost:5432` plus the two environment variables above; the unit tests need no database.

## Known limitations

- Concurrent requests with the same idempotency key but different wallet pairs are not fully hardened. The unique index prevents a duplicate from being stored, but the losing request is not yet translated into a clean `409`.
- Deposits do not use idempotency keys yet.
- There are no automated API-level integration tests against a real database yet.

## Roadmap

- React (TypeScript) frontend
- Cloud deployment