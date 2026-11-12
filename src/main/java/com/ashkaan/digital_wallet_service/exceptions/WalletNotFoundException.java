package com.ashkaan.digital_wallet_service.exceptions;

public class WalletNotFoundException extends RuntimeException{
    public WalletNotFoundException(String message) {
        super(message);
    }
    
}
