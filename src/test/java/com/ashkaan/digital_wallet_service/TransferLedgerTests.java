package com.ashkaan.digital_wallet_service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.ashkaan.digital_wallet_service.entities.LedgerEntry;
import com.ashkaan.digital_wallet_service.entities.LedgerEntryType;
import com.ashkaan.digital_wallet_service.entities.Transaction;
import com.ashkaan.digital_wallet_service.entities.TransactionType;
import com.ashkaan.digital_wallet_service.entities.User;
import com.ashkaan.digital_wallet_service.entities.Wallet;
import com.ashkaan.digital_wallet_service.repositories.LedgerEntryRepository;
import com.ashkaan.digital_wallet_service.repositories.TransactionRepository;
import com.ashkaan.digital_wallet_service.repositories.WalletRepository;
import com.ashkaan.digital_wallet_service.services.TransferService;

class TransferLedgerTests {

    private Wallet createWallet(String email, String balance) {
        User user = new User();
        user.setEmail(email);

        Wallet wallet = new Wallet();
        wallet.setUser(user);
        wallet.setBalance(new BigDecimal(balance));
        return wallet;
    }

    @Test
    void transferShouldCreateOneDebitAndOneCreditLinkedToSameTransaction() {
        WalletRepository walletRepository = mock(WalletRepository.class);
        TransactionRepository transactionRepository = mock(TransactionRepository.class);
        LedgerEntryRepository ledgerEntryRepository = mock(LedgerEntryRepository.class);

        TransferService transferService = new TransferService(
                walletRepository, transactionRepository, ledgerEntryRepository);

        Wallet sender = createWallet("sender@example.com", "100.00");
        Wallet receiver = createWallet("receiver@example.com", "0.00");

        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(sender));
        when(walletRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(receiver));
        when(transactionRepository.findByIdempotencyKey("ledger-key-001")).thenReturn(Optional.empty());

        transferService.transfer(
                1L, 2L, new BigDecimal("25.00"),
                "sender@example.com", "ledger-key-001"
        );

        ArgumentCaptor<Transaction> txCaptor = ArgumentCaptor.forClass(Transaction.class);
        verify(transactionRepository, times(1)).save(txCaptor.capture());
        Transaction savedTransaction = txCaptor.getValue();

        assertEquals(TransactionType.TRANSFER, savedTransaction.getType());
        assertEquals(0, new BigDecimal("25.00").compareTo(savedTransaction.getAmount()));
        assertEquals("ledger-key-001", savedTransaction.getIdempotencyKey());

        ArgumentCaptor<LedgerEntry> entryCaptor = ArgumentCaptor.forClass(LedgerEntry.class);
        verify(ledgerEntryRepository, times(2)).save(entryCaptor.capture());
        List<LedgerEntry> entries = entryCaptor.getAllValues();

        LedgerEntry debit = entries.stream()
                .filter(e -> e.getEntryType() == LedgerEntryType.DEBIT)
                .findFirst()
                .orElseThrow(() -> new AssertionError("No DEBIT entry saved"));
        LedgerEntry credit = entries.stream()
                .filter(e -> e.getEntryType() == LedgerEntryType.CREDIT)
                .findFirst()
                .orElseThrow(() -> new AssertionError("No CREDIT entry saved"));

        assertSame(sender, debit.getWallet());
        assertSame(receiver, credit.getWallet());

        assertEquals(0, new BigDecimal("25.00").compareTo(debit.getAmount()));
        assertEquals(0, debit.getAmount().compareTo(credit.getAmount()));

        assertSame(savedTransaction, debit.getTransaction());
        assertSame(savedTransaction, credit.getTransaction());
    }
}