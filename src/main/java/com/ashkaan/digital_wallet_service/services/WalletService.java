package com.ashkaan.digital_wallet_service.services;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ashkaan.digital_wallet_service.dto.responses.WalletResponse;
import com.ashkaan.digital_wallet_service.entities.Wallet;
import com.ashkaan.digital_wallet_service.exceptions.WalletNotFoundException;
import com.ashkaan.digital_wallet_service.repositories.WalletRepository;

@Service
public class WalletService {
    
    private final WalletRepository walletRepository;

    public WalletService(WalletRepository walletRepository) {
        this.walletRepository = walletRepository;
    }

    @Transactional(readOnly = true)
    public WalletResponse getMyWallet(String email) {
        Wallet wallet = walletRepository.findByUserEmail(email) 
                .orElseThrow(() -> new WalletNotFoundException("Wallet Not Found"));
        return new WalletResponse(wallet.getId(), wallet.getBalance());
    }

}
