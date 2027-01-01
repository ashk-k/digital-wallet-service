package com.ashkaan.digital_wallet_service.dto.requests;

import java.math.BigDecimal;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public class DepositRequest {

    @NotNull(message = "walletId is required")
    private Long walletId;

    @NotNull(message = "amount is required")
    @Positive(message = "amount must be greater than 0")
    @Digits(integer = 17, fraction = 2, message = "amount allows max 2 decimal places")
    private BigDecimal amount;

    @Size(max = 150, message = "Reason must not exceed 150 characters")
    private String reason;

    public Long getWalletId() {
        return walletId;
    }

    public void setWalletId(Long walletId) {
        this.walletId = walletId;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }
}

// Postmaan se jo data ayega, usko java object mein pakadne ke liye DTO/request
// class use krre h.
