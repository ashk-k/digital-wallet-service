package com.ashkaan.digital_wallet_service;

import static org.junit.jupiter.api.Assertions.assertEquals;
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
import org.springframework.web.server.ResponseStatusException;

import com.ashkaan.digital_wallet_service.entities.LedgerEntry;
import com.ashkaan.digital_wallet_service.entities.Transaction;
import com.ashkaan.digital_wallet_service.entities.User;
import com.ashkaan.digital_wallet_service.entities.Wallet;
import com.ashkaan.digital_wallet_service.exceptions.WalletNotFoundException;
import com.ashkaan.digital_wallet_service.repositories.LedgerEntryRepository;
import com.ashkaan.digital_wallet_service.repositories.TransactionRepository;
import com.ashkaan.digital_wallet_service.repositories.WalletRepository;
import com.ashkaan.digital_wallet_service.services.TransferService;

class TransferServiceTests {

    private WalletRepository walletRepository;
    private TransactionRepository transactionRepository;
    private LedgerEntryRepository ledgerEntryRepository;
    private TransferService transferService;

    @BeforeEach
    void setUp() {
        walletRepository = mock(WalletRepository.class);
        transactionRepository = mock(TransactionRepository.class);
        ledgerEntryRepository = mock(LedgerEntryRepository.class);

        transferService = new TransferService(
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
    void shouldRejectMissingIdempotencyKey() {
        assertThrows(IllegalArgumentException.class, () ->
                transferService.transfer(
                        1L, 2L, new BigDecimal("10.00"),
                        "test@example.com", null
                )
        );
    }

    @Test
    void shouldRejectZeroAmount() {
        assertThrows(IllegalArgumentException.class, () ->
                transferService.transfer(
                        1L, 2L, BigDecimal.ZERO,
                        "test@example.com", "test-key-001"
                )
        );
    }

    @Test
    void shouldRejectSameSenderAndReceiver() {
        assertThrows(IllegalArgumentException.class, () ->
                transferService.transfer(
                        1L, 1L, new BigDecimal("10.00"),
                        "test@example.com", "test-key-002"
                )
        );
    }

    @Test
    void shouldTransferSuccessfully() {
        Wallet sender = createWallet("sender@example.com", "100.00");
        Wallet receiver = createWallet("receiver@example.com", "0.00");

        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(sender));
        when(walletRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(receiver));
        when(transactionRepository.findByIdempotencyKey("key-ok-001")).thenReturn(Optional.empty());

        transferService.transfer(
                1L, 2L, new BigDecimal("10.00"),
                "sender@example.com", "key-ok-001"
        );

        assertEquals(0, new BigDecimal("90.00").compareTo(sender.getBalance()));
        assertEquals(0, new BigDecimal("10.00").compareTo(receiver.getBalance()));

        verify(transactionRepository, times(1)).save(any(Transaction.class));
        verify(ledgerEntryRepository, times(2)).save(any(LedgerEntry.class));
        verify(walletRepository).save(sender);
        verify(walletRepository).save(receiver);
    }

    @Test
    void shouldRejectInsufficientBalance() {
        Wallet sender = createWallet("sender@example.com", "5.00");
        Wallet receiver = createWallet("receiver@example.com", "0.00");

        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(sender));
        when(walletRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(receiver));
        when(transactionRepository.findByIdempotencyKey("key-low-001")).thenReturn(Optional.empty());

        assertThrows(IllegalArgumentException.class, () ->
                transferService.transfer(
                        1L, 2L, new BigDecimal("10.00"),
                        "sender@example.com", "key-low-001"
                )
        );

        assertEquals(0, new BigDecimal("5.00").compareTo(sender.getBalance()));
        assertEquals(0, BigDecimal.ZERO.compareTo(receiver.getBalance()));
        verify(transactionRepository, never()).save(any(Transaction.class));
        verify(ledgerEntryRepository, never()).save(any(LedgerEntry.class));
    }

    @Test
    void shouldRejectWhenWalletNotFound() {
        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.empty());

        assertThrows(WalletNotFoundException.class, () ->
                transferService.transfer(
                        1L, 2L, new BigDecimal("10.00"),
                        "sender@example.com", "key-nf-001"
                )
        );

        verify(transactionRepository, never()).save(any(Transaction.class));
    }

    @Test
    void shouldRejectTransferFromSomeoneElsesWallet() {
        Wallet sender = createWallet("owner@example.com", "100.00");
        Wallet receiver = createWallet("receiver@example.com", "0.00");

        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(sender));
        when(walletRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(receiver));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                transferService.transfer(
                        1L, 2L, new BigDecimal("10.00"),
                        "hacker@example.com", "key-403-001"
                )
        );

        assertEquals(403, ex.getStatusCode().value());
        assertEquals(0, new BigDecimal("100.00").compareTo(sender.getBalance()));
        verify(transactionRepository, never()).save(any(Transaction.class));
    }
}