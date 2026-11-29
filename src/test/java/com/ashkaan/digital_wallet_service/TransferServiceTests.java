package com.ashkaan.digital_wallet_service;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;

import java.math.BigDecimal;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.ashkaan.digital_wallet_service.repositories.LedgerEntryRepository;
import com.ashkaan.digital_wallet_service.repositories.TransactionRepository;
import com.ashkaan.digital_wallet_service.repositories.WalletRepository;
import com.ashkaan.digital_wallet_service.services.TransferService;

class TransferServiceTests {

    private TransferService transferService;

    @BeforeEach
    void setUp() {
        WalletRepository walletRepository = mock(WalletRepository.class);
        TransactionRepository transactionRepository = mock(TransactionRepository.class);
        LedgerEntryRepository ledgerEntryRepository = mock(LedgerEntryRepository.class);

        transferService = new TransferService(
                walletRepository,
                transactionRepository,
                ledgerEntryRepository
        );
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
}