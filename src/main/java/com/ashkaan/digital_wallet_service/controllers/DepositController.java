package com.ashkaan.digital_wallet_service.controllers;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.security.core.Authentication;

import com.ashkaan.digital_wallet_service.dto.requests.DepositRequest;
import com.ashkaan.digital_wallet_service.services.DepositService;

import jakarta.validation.Valid;

@RestController
public class DepositController {

    private final DepositService depositService;

    public DepositController(DepositService depositService) {
        this.depositService = depositService;
    }

    @PostMapping("/wallets/deposit")
    public ResponseEntity<String> deposit(@Valid @RequestBody DepositRequest request,
            Authentication authentication) {
        depositService.deposit(
                request.getWalletId(),
                request.getAmount(),
                authentication.getName(),
                request.getReason());
        return ResponseEntity.ok("Deposit successful");
    }
}
