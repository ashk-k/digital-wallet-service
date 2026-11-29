package com.ashkaan.digital_wallet_service.services;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.ashkaan.digital_wallet_service.dto.requests.LoginRequest;
import com.ashkaan.digital_wallet_service.dto.requests.RegisterRequest;
import com.ashkaan.digital_wallet_service.entities.User;
import com.ashkaan.digital_wallet_service.entities.Wallet;
import com.ashkaan.digital_wallet_service.repositories.UserRepository;
import com.ashkaan.digital_wallet_service.repositories.WalletRepository;

import org.springframework.transaction.annotation.Transactional;

@Service 
public class AuthService {
    
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final WalletRepository walletRepository;

    public AuthService(UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        WalletRepository walletRepository) {
            this.userRepository = userRepository;
            this.passwordEncoder = passwordEncoder;
            this.walletRepository = walletRepository;
        }
@Transactional 
public User register(RegisterRequest request) {
if (userRepository.findByEmail(request.getEmail()).isPresent()) {
    throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered");
}

            User user = new User();

            user.setName(request.getName());
            user.setEmail(request.getEmail());

            String hashedPassword = passwordEncoder.encode(request.getPassword()); //most important

            user.setPassword(hashedPassword);

            User savedUser = userRepository.save(user);

            Wallet wallet = new Wallet();
            wallet.setUser(savedUser);

            walletRepository.save(wallet);

            return savedUser;
        }

public User login(LoginRequest request) {

    User user = userRepository.findByEmail(request.getEmail())
            .orElseThrow(() -> new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED, "Invalid email or password"));

    if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
        throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Invalid email or password");
    }

    return user;
}

}
