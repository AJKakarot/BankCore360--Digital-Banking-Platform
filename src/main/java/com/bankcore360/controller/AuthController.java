package com.bankcore360.controller;

import com.bankcore360.dto.LoginRequest;
import com.bankcore360.dto.LoginResponse;
import com.bankcore360.dto.RegisterRequest;
import com.bankcore360.dto.UserResponse;
import com.bankcore360.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentication", description = "Endpoints for customer registration, login, and logout")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Register new customer user", description = "Self-service onboarding for loan customers")
    public UserResponse register(@Valid @RequestBody RegisterRequest request) {
        return authService.register(request);
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate user", description = "Verifies credentials and issues an RS256 JWT access token")
    public LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
        return authService.login(request, httpRequest);
    }

    @PostMapping("/logout")
    @Operation(summary = "Logout user", description = "Stateless logout acknowledgement")
    public ResponseEntity<Void> logout() {
        return ResponseEntity.noContent().build();
    }
}
