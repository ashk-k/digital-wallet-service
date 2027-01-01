package com.ashkaan.digital_wallet_service.services;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Objects;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.ashkaan.digital_wallet_service.entities.LedgerEntry;
import com.ashkaan.digital_wallet_service.entities.LedgerEntryType;
import com.ashkaan.digital_wallet_service.entities.Transaction;
import com.ashkaan.digital_wallet_service.entities.TransactionType;
import com.ashkaan.digital_wallet_service.entities.Wallet;
import com.ashkaan.digital_wallet_service.exceptions.WalletNotFoundException;
import com.ashkaan.digital_wallet_service.repositories.LedgerEntryRepository;
import com.ashkaan.digital_wallet_service.repositories.TransactionRepository;
import com.ashkaan.digital_wallet_service.repositories.WalletRepository;

@Service
public class TransferService {

    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;
    private final LedgerEntryRepository ledgerEntryRepository;

    public TransferService(
            WalletRepository walletRepository,
            TransactionRepository transactionRepository,
            LedgerEntryRepository ledgerEntryRepository) {

        this.walletRepository = walletRepository;
        this.transactionRepository = transactionRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
    }

    @Transactional
    public void transfer(Long senderWalletId, Long receiverWalletId, BigDecimal amount,
            String email, String idempotencyKey) {

        transfer(senderWalletId, receiverWalletId, amount, email, idempotencyKey, null);
    }

    @Transactional
    public void transfer(Long senderWalletId, Long receiverWalletId, BigDecimal amount,
            String email, String idempotencyKey, String reason) {

        reason = reason == null || reason.isBlank() ? null : reason.strip();

        if (reason != null && reason.length() > 150) {
            throw new IllegalArgumentException("Reason must not exceed 150 characters");
        }

        if (idempotencyKey == null || idempotencyKey.isBlank() || idempotencyKey.length() > 255) {
            throw new IllegalArgumentException("Idempotency-Key must be 1 to 255 characters");
        }

        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Transfer amount must be greater than zero");
        }

        if (senderWalletId.equals(receiverWalletId)) {
            throw new IllegalArgumentException("Sender and receiver wallets must be different");
        }

        Long firstId = Math.min(senderWalletId, receiverWalletId);
        Long secondId = Math.max(senderWalletId, receiverWalletId);

        Wallet first = walletRepository.findByIdForUpdate(firstId)
                .orElseThrow(() -> new WalletNotFoundException("Wallet not found"));
        Wallet second = walletRepository.findByIdForUpdate(secondId)
                .orElseThrow(() -> new WalletNotFoundException("Wallet not found"));

        Wallet senderWallet = senderWalletId.equals(firstId) ? first : second;
        Wallet receiverWallet = senderWalletId.equals(firstId) ? second : first;

        if (!senderWallet.getUser().getEmail().equals(email)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your wallet");
        }

        Optional<Transaction> existing = transactionRepository.findByIdempotencyKey(idempotencyKey);
        if (existing.isPresent()) {
            List<LedgerEntry> entries = ledgerEntryRepository.findByTransactionId(existing.get().getId());

            boolean sameRequest = existing.get().getType() == TransactionType.TRANSFER
                    && existing.get().getAmount().compareTo(amount) == 0
                    && Objects.equals(existing.get().getReason(), reason)
                    && entries.stream().anyMatch(e -> e.getEntryType() == LedgerEntryType.DEBIT
                            && e.getWallet().getId().equals(senderWalletId))
                    && entries.stream().anyMatch(e -> e.getEntryType() == LedgerEntryType.CREDIT
                            && e.getWallet().getId().equals(receiverWalletId));

            if (!sameRequest) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Idempotency key already used with a different request");
            }
            return;
        }

        if (senderWallet.getBalance().compareTo(amount) < 0) {
            throw new IllegalArgumentException("Insufficient balance");
        }

        Transaction transaction = new Transaction();
        transaction.setType(TransactionType.TRANSFER);
        transaction.setAmount(amount);
        transaction.setIdempotencyKey(idempotencyKey);
        transaction.setReason(reason);
        transactionRepository.save(transaction);

        LedgerEntry debitEntry = new LedgerEntry();
        debitEntry.setTransaction(transaction);
        debitEntry.setWallet(senderWallet);
        debitEntry.setEntryType(LedgerEntryType.DEBIT);
        debitEntry.setAmount(amount);
        ledgerEntryRepository.save(debitEntry);

        LedgerEntry creditEntry = new LedgerEntry();
        creditEntry.setTransaction(transaction);
        creditEntry.setWallet(receiverWallet);
        creditEntry.setEntryType(LedgerEntryType.CREDIT);
        creditEntry.setAmount(amount);
        ledgerEntryRepository.save(creditEntry);

        senderWallet.setBalance(senderWallet.getBalance().subtract(amount));
        receiverWallet.setBalance(receiverWallet.getBalance().add(amount));

        walletRepository.save(senderWallet);
        walletRepository.save(receiverWallet);
    }
}