package com.ashkaan.digital_wallet_service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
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

    private Wallet createWalletWithId(Long id, String email, String balance) {
        Wallet wallet = createWallet(email, balance);
        ReflectionTestUtils.setField(wallet, "id", id);
        return wallet;
    }

    private Transaction createExistingTransaction(Long id, String key, String amount) {
        Transaction transaction = new Transaction();
        transaction.setType(TransactionType.TRANSFER);
        transaction.setAmount(new BigDecimal(amount));
        transaction.setIdempotencyKey(key);
        ReflectionTestUtils.setField(transaction, "id", id);
        return transaction;
    }

    private LedgerEntry createEntry(Transaction transaction, Wallet wallet,
                                    LedgerEntryType type, String amount) {
        LedgerEntry entry = new LedgerEntry();
        entry.setTransaction(transaction);
        entry.setWallet(wallet);
        entry.setEntryType(type);
        entry.setAmount(new BigDecimal(amount));
        return entry;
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

    @Test
    void shouldReturnWithoutDuplicateWhenSameRequestRetried() {
        Wallet sender = createWalletWithId(1L, "sender@example.com", "90.00");
        Wallet receiver = createWalletWithId(2L, "receiver@example.com", "10.00");

        Transaction existing = createExistingTransaction(100L, "key-retry-001", "10.00");
        LedgerEntry debit = createEntry(existing, sender, LedgerEntryType.DEBIT, "10.00");
        LedgerEntry credit = createEntry(existing, receiver, LedgerEntryType.CREDIT, "10.00");

        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(sender));
        when(walletRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(receiver));
        when(transactionRepository.findByIdempotencyKey("key-retry-001")).thenReturn(Optional.of(existing));
        when(ledgerEntryRepository.findByTransactionId(100L)).thenReturn(List.of(debit, credit));

        assertDoesNotThrow(() ->
                transferService.transfer(
                        1L, 2L, new BigDecimal("10.00"),
                        "sender@example.com", "key-retry-001"
                )
        );

        assertEquals(0, new BigDecimal("90.00").compareTo(sender.getBalance()));
        assertEquals(0, new BigDecimal("10.00").compareTo(receiver.getBalance()));
        verify(transactionRepository, never()).save(any(Transaction.class));
        verify(ledgerEntryRepository, never()).save(any(LedgerEntry.class));
        verify(walletRepository, never()).save(any(Wallet.class));
    }

    @Test
    void shouldReturn409WhenSameKeyUsedWithDifferentAmount() {
        Wallet sender = createWalletWithId(1L, "sender@example.com", "90.00");
        Wallet receiver = createWalletWithId(2L, "receiver@example.com", "10.00");

        Transaction existing = createExistingTransaction(100L, "key-conflict-001", "10.00");
        LedgerEntry debit = createEntry(existing, sender, LedgerEntryType.DEBIT, "10.00");
        LedgerEntry credit = createEntry(existing, receiver, LedgerEntryType.CREDIT, "10.00");

        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(sender));
        when(walletRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(receiver));
        when(transactionRepository.findByIdempotencyKey("key-conflict-001")).thenReturn(Optional.of(existing));
        when(ledgerEntryRepository.findByTransactionId(100L)).thenReturn(List.of(debit, credit));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                transferService.transfer(
                        1L, 2L, new BigDecimal("20.00"),
                        "sender@example.com", "key-conflict-001"
                )
        );

        assertEquals(409, ex.getStatusCode().value());
        assertEquals(0, new BigDecimal("90.00").compareTo(sender.getBalance()));
        verify(transactionRepository, never()).save(any(Transaction.class));
        verify(ledgerEntryRepository, never()).save(any(LedgerEntry.class));
    }

    @Test
    void shouldReturn409WhenSameKeyUsedWithDifferentReceiver() {
        Wallet sender = createWalletWithId(1L, "sender@example.com", "90.00");
        Wallet receiver = createWalletWithId(2L, "receiver@example.com", "10.00");
        Wallet otherReceiver = createWalletWithId(3L, "other@example.com", "0.00");

        Transaction existing = createExistingTransaction(100L, "key-conflict-002", "10.00");
        LedgerEntry debit = createEntry(existing, sender, LedgerEntryType.DEBIT, "10.00");
        LedgerEntry credit = createEntry(existing, receiver, LedgerEntryType.CREDIT, "10.00");

        when(walletRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(sender));
        when(walletRepository.findByIdForUpdate(3L)).thenReturn(Optional.of(otherReceiver));
        when(transactionRepository.findByIdempotencyKey("key-conflict-002")).thenReturn(Optional.of(existing));
        when(ledgerEntryRepository.findByTransactionId(100L)).thenReturn(List.of(debit, credit));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                transferService.transfer(
                        1L, 3L, new BigDecimal("10.00"),
                        "sender@example.com", "key-conflict-002"
                )
        );

        assertEquals(409, ex.getStatusCode().value());
        verify(transactionRepository, never()).save(any(Transaction.class));
        verify(ledgerEntryRepository, never()).save(any(LedgerEntry.class));
    }
}