package com.ashkaan.digital_wallet_service.repositories;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;

import com.ashkaan.digital_wallet_service.entities.LedgerEntry;

public interface LedgerEntryRepository extends JpaRepository<LedgerEntry, Long> {

    // to get all the entries of a wallet, latest one at top (used by transaction
    // history)
    List<LedgerEntry> findByWalletIdOrderByCreatedAtDesc(Long walletId);

    // to get both ledger entries (debit and credit) of one transaction (used for
    // idempotency check)
    List<LedgerEntry> findByTransactionId(Long transactionId);

    @EntityGraph(attributePaths = { "transaction", "wallet", "wallet.user" })
    List<LedgerEntry> findByTransactionIdIn(List<Long> transactionIds);
}
