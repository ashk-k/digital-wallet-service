package com.ashkaan.digital_wallet_service.services;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import com.ashkaan.digital_wallet_service.dto.responses.TransactionHistoryResponse;
import com.ashkaan.digital_wallet_service.entities.LedgerEntry;
import com.ashkaan.digital_wallet_service.entities.TransactionType;
import com.ashkaan.digital_wallet_service.entities.Wallet;
import com.ashkaan.digital_wallet_service.repositories.LedgerEntryRepository;
import com.ashkaan.digital_wallet_service.repositories.WalletRepository;

@Service
public class TransactionsHistoryService {

    private final LedgerEntryRepository ledgerEntryRepository;
    private final WalletRepository walletRepository;

    public TransactionsHistoryService(
            LedgerEntryRepository ledgerEntryRepository,
            WalletRepository walletRepository) {

        this.ledgerEntryRepository = ledgerEntryRepository;
        this.walletRepository = walletRepository;
    }

    @Transactional(readOnly = true)
    public List<TransactionHistoryResponse> getHistory(
            Long walletId, String email) {

        Wallet wallet = walletRepository.findById(walletId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Wallet not found"));

        if (!wallet.getUser().getEmail().equals(email)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Not your wallet");
        }

        List<LedgerEntry> entries =
                ledgerEntryRepository.findByWalletIdOrderByCreatedAtDesc(walletId);

        List<Long> transferIds = entries.stream()
                .filter(entry -> entry.getTransaction().getType()
                        == TransactionType.TRANSFER)
                .map(entry -> entry.getTransaction().getId())
                .distinct()
                .toList();

        Map<Long, List<LedgerEntry>> transferEntries =
                transferIds.isEmpty()
                        ? Map.of()
                        : ledgerEntryRepository.findByTransactionIdIn(transferIds)
                                .stream()
                                .collect(Collectors.groupingBy(
                                        entry -> entry.getTransaction().getId()));

        return entries.stream().map(entry -> {

            Long counterpartyWalletId = null;
            String counterpartyName = null;

            if (entry.getTransaction().getType() == TransactionType.TRANSFER) {

                LedgerEntry counterparty = transferEntries
                        .getOrDefault(entry.getTransaction().getId(), List.of())
                        .stream()
                        .filter(other ->
                                !other.getWallet().getId().equals(walletId)
                                && other.getEntryType() != entry.getEntryType())
                        .findFirst()
                        .orElse(null);

                if (counterparty != null) {
                    counterpartyWalletId = counterparty.getWallet().getId();
                    counterpartyName = counterparty.getWallet().getUser().getName();
                }
            }

            return new TransactionHistoryResponse(
                    entry.getTransaction().getId(),
                    entry.getTransaction().getType(),
                    entry.getEntryType(),
                    entry.getAmount(),
                    entry.getCreatedAt(),
                    entry.getTransaction().getReason(),
                    counterpartyWalletId,
                    counterpartyName
            );

        }).toList();
    }
}