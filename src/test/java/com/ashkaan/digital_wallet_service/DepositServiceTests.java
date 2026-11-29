package com.ashkaan.digital_wallet_service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.server.ResponseStatusException;

import com.ashkaan.digital_wallet_service.entities.LedgerEntry;
import com.ashkaan.digital_wallet_service.entities.LedgerEntryType;
import com.ashkaan.digital_wallet_service.entities.Transaction;
import com.ashkaan.digital_wallet_service.entities.TransactionType;
import com.ashkaan.digital_wallet_service.entities.User;
import com.ashkaan.digital_wallet_service.entities.Wallet;
import com.ashkaan.digital_wallet_service.exceptions.WalletNotFoundException;
import com.ashkaan.digital_wallet_service.repositories.LedgerEntryRepository;
import com.ashkaan.digital_wallet_service.repositories.TransactionRepository;
import com.ashkaan.digital_wallet_service.repositories.WalletRepository;
import com.ashkaan.digital_wallet_service.services.DepositService;

class DepositServiceTests {

    private WalletRepository walletRepository;
    private TransactionRepository transactionRepository;
    private LedgerEntryRepository ledgerEntryRepository;
    private DepositService depositService;

    @BeforeEach
    void setUp() {
        walletRepository = mock(WalletRepository.class);
        transactionRepository = mock(TransactionRepository.class);
        ledgerEntryRepository = mock(LedgerEntryRepository.class);

        depositService = new DepositService(
                walletRepository,
                transactionRepository,
                ledgerEntryRepository
        );
    }

    private Wallet createWallet(String email, String balance) {
        User user = new User();
        user.setEmail(email);

        Wallet wallet = new Wallet();
        wallet.setUser(user);
        wallet.setBalance(new BigDecimal(balance));
        return wallet;
    }

    @Test
    void shouldDepositSuccessfully() {
        Wallet wallet = createWallet("owner@example.com", "50.00");
        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(wallet));

        depositService.deposit(1L, new BigDecimal("10.00"), "owner@example.com");

        assertEquals(0, new BigDecimal("60.00").compareTo(wallet.getBalance()));

        ArgumentCaptor<Transaction> txCaptor = ArgumentCaptor.forClass(Transaction.class);
        verify(transactionRepository, times(1)).save(txCaptor.capture());
        assertEquals(TransactionType.DEPOSIT, txCaptor.getValue().getType());
        assertEquals(0, new BigDecimal("10.00").compareTo(txCaptor.getValue().getAmount()));

        ArgumentCaptor<LedgerEntry> entryCaptor = ArgumentCaptor.forClass(LedgerEntry.class);
        verify(ledgerEntryRepository, times(1)).save(entryCaptor.capture());
        assertEquals(LedgerEntryType.CREDIT, entryCaptor.getValue().getEntryType());
        assertEquals(0, new BigDecimal("10.00").compareTo(entryCaptor.getValue().getAmount()));
        assertSame(wallet, entryCaptor.getValue().getWallet());
        assertSame(txCaptor.getValue(), entryCaptor.getValue().getTransaction());

        verify(walletRepository).save(wallet);
    }

    @Test
    void shouldRejectZeroAmount() {
        assertThrows(IllegalArgumentException.class, () ->
                depositService.deposit(1L, BigDecimal.ZERO, "owner@example.com")
        );
        verify(transactionRepository, never()).save(any(Transaction.class));
    }

    @Test
    void shouldRejectNegativeAmount() {
        assertThrows(IllegalArgumentException.class, () ->
                depositService.deposit(1L, new BigDecimal("-5.00"), "owner@example.com")
        );
        verify(transactionRepository, never()).save(any(Transaction.class));
    }

    @Test
    void shouldRejectNullAmount() {
        assertThrows(IllegalArgumentException.class, () ->
                depositService.deposit(1L, null, "owner@example.com")
        );
        verify(transactionRepository, never()).save(any(Transaction.class));
    }

    @Test
    void shouldRejectWhenWalletNotFound() {
        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.empty());

        assertThrows(WalletNotFoundException.class, () ->
                depositService.deposit(1L, new BigDecimal("10.00"), "owner@example.com")
        );
        verify(transactionRepository, never()).save(any(Transaction.class));
    }

    @Test
    void shouldRejectDepositToSomeoneElsesWallet() {
        Wallet wallet = createWallet("owner@example.com", "50.00");
        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(wallet));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                depositService.deposit(1L, new BigDecimal("10.00"), "hacker@example.com")
        );

        assertEquals(403, ex.getStatusCode().value());
        assertEquals(0, new BigDecimal("50.00").compareTo(wallet.getBalance()));
        verify(transactionRepository, never()).save(any(Transaction.class));
        verify(ledgerEntryRepository, never()).save(any(LedgerEntry.class));
    }
}