package com.ashkaan.digital_wallet_service.services;

import com.ashkaan.digital_wallet_service.entities.LedgerEntry;
import com.ashkaan.digital_wallet_service.entities.LedgerEntryType;
import com.ashkaan.digital_wallet_service.entities.Transaction;
import com.ashkaan.digital_wallet_service.entities.TransactionType;
import com.ashkaan.digital_wallet_service.entities.Wallet;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.ashkaan.digital_wallet_service.repositories.LedgerEntryRepository;
import com.ashkaan.digital_wallet_service.repositories.TransactionRepository;
import com.ashkaan.digital_wallet_service.repositories.WalletRepository;
import com.ashkaan.digital_wallet_service.exceptions.WalletNotFoundException;

import java.math.BigDecimal;

@Service
public class DepositService {

    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;
    private final LedgerEntryRepository ledgerEntryRepository;

    public DepositService(
            WalletRepository walletRepository,
            TransactionRepository transactionRepository,
            LedgerEntryRepository ledgerEntryRepository) {

        this.walletRepository = walletRepository;
        this.transactionRepository = transactionRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
    }

    @Transactional
    public void deposit(Long walletId, BigDecimal amount, String email) {
        deposit(walletId, amount, email, null);
    }

    @Transactional
    public void deposit(Long walletId, BigDecimal amount, String email, String reason) {

        reason = reason == null || reason.isBlank() ? null : reason.strip();

        if (reason != null && reason.length() > 150) {
            throw new IllegalArgumentException("Reason must not exceed 150 characters");
        }

        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Deposit should be more than 0");
        }

        Wallet wallet = walletRepository.findByIdForUpdate(walletId)
                .orElseThrow(() -> new WalletNotFoundException("No Wallet Found"));

        if (!wallet.getUser().getEmail().equals(email)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your wallet");
        }

        Transaction transaction = new Transaction();
        transaction.setType(TransactionType.DEPOSIT);
        transaction.setAmount(amount);
        transaction.setReason(reason);

        transactionRepository.save(transaction);

        LedgerEntry ledgerEntry = new LedgerEntry();
        ledgerEntry.setTransaction(transaction);
        ledgerEntry.setWallet(wallet);
        ledgerEntry.setEntryType(LedgerEntryType.CREDIT);
        ledgerEntry.setAmount(amount);

        ledgerEntryRepository.save(ledgerEntry);

        wallet.setBalance(wallet.getBalance().add(amount));

        walletRepository.save(wallet);
    }
}
