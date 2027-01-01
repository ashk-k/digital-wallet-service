package com.ashkaan.digital_wallet_service.dto.responses;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.ashkaan.digital_wallet_service.entities.LedgerEntryType;
import com.ashkaan.digital_wallet_service.entities.TransactionType;

public class TransactionHistoryResponse {

    private Long transactionId;
    private TransactionType transactionType;
    private LedgerEntryType entryType;
    private BigDecimal amount;
    private LocalDateTime createdAt;

    private String reason;
    private Long counterpartyWalletId;
    private String counterpartyName;

    public TransactionHistoryResponse(
            Long transactionId,
            TransactionType transactionType,
            LedgerEntryType entryType,
            BigDecimal amount,
            LocalDateTime createdAt,
            String reason,
            Long counterpartyWalletId,
            String counterpartyName) {

        this.transactionId = transactionId;
        this.transactionType = transactionType;
        this.entryType = entryType;
        this.amount = amount;
        this.createdAt = createdAt;
        this.reason = reason;
        this.counterpartyWalletId = counterpartyWalletId;
        this.counterpartyName = counterpartyName;
    }

    public Long getTransactionId() {
        return transactionId;
    }

    public TransactionType getTransactionType() {
        return transactionType;
    }

    public LedgerEntryType getEntryType() {
        return entryType;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public String getReason() {
        return reason;
    }

    public Long getCounterpartyWalletId() {
        return counterpartyWalletId;
    }

    public String getCounterpartyName() {
        return counterpartyName;
    }
}