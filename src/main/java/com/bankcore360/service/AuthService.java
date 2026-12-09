package com.bankcore360.service;

import com.bankcore360.dto.CreateUserRequest;
import com.bankcore360.dto.LoginRequest;
import com.bankcore360.dto.LoginResponse;
import com.bankcore360.dto.RegisterRequest;
import com.bankcore360.dto.UserResponse;
import com.bankcore360.entity.AppUser;
import com.bankcore360.entity.Customer;
import com.bankcore360.entity.KycStatus;
import com.bankcore360.entity.UserRole;
import com.bankcore360.exception.DuplicateUserException;
import com.bankcore360.repository.AppUserRepository;
import com.bankcore360.repository.CustomerRepository;
import com.bankcore360.security.JwtTokenProvider;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class AuthService {

    private final AppUserRepository appUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final CustomerRepository customerRepository;
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    public AuthService(AppUserRepository appUserRepository,
                       PasswordEncoder passwordEncoder,
                       AuthenticationManager authenticationManager,
                       @Autowired(required = false) CustomerRepository customerRepository,
                       @Autowired(required = false) JwtTokenProvider jwtTokenProvider) {
        this.appUserRepository = appUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.customerRepository = customerRepository;
        this.jwtTokenProvider = jwtTokenProvider;
    }

    public AuthService(AppUserRepository appUserRepository,
                       PasswordEncoder passwordEncoder,
                       AuthenticationManager authenticationManager) {
        this(appUserRepository, passwordEncoder, authenticationManager, null, null);
    }

    @Autowired(required = false)
    public void setJwtTokenProvider(JwtTokenProvider jwtTokenProvider) {
        this.jwtTokenProvider = jwtTokenProvider;
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        String trimmedUsername = request.getUsername().trim();
        String trimmedEmail = request.getEmail().trim().toLowerCase();

        if (appUserRepository.existsByUsername(trimmedUsername)) {
            throw new DuplicateUserException("Username '" + trimmedUsername + "' is already taken");
        }

        if (appUserRepository.existsByEmail(trimmedEmail)) {
            throw new DuplicateUserException("Email '" + trimmedEmail + "' is already registered");
        }

        AppUser user = new AppUser();
        user.setUsername(trimmedUsername);
        user.setEmail(trimmedEmail);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(UserRole.CUSTOMER);
        user.setEnabled(true);

        AppUser savedUser = appUserRepository.save(user);

        if (customerRepository != null && customerRepository.findByEmail(trimmedEmail).isEmpty()) {
            Customer customer = new Customer();
            customer.setFullName(trimmedUsername);
            customer.setEmail(trimmedEmail);
            customer.setKycStatus(KycStatus.PENDING);
            customerRepository.save(customer);
        }

        return mapToUserResponse(savedUser);
    }

    public LoginResponse login(LoginRequest request) {
        return login(request, null);
    }

    public LoginResponse login(LoginRequest request, HttpServletRequest httpRequest) {
        String trimmedUsername = request.getUsername().trim();
        String rawPassword = request.getPassword();

        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(trimmedUsername, rawPassword)
        );
        SecurityContextHolder.getContext().setAuthentication(authentication);

        AppUser user = appUserRepository.findByUsername(trimmedUsername)
                .or(() -> appUserRepository.findByEmail(trimmedUsername.toLowerCase()))
                .orElseThrow(() -> new UsernameNotFoundException("User not found: " + trimmedUsername));

        String accessToken = jwtTokenProvider != null ? jwtTokenProvider.generateAccessToken(user) : null;

        return new LoginResponse(
                "Login successful",
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getRole(),
                accessToken
        );
    }

    @Transactional
    public UserResponse createPrivilegedUser(CreateUserRequest request) {
        String trimmedUsername = request.getUsername().trim();
        String trimmedEmail = request.getEmail().trim().toLowerCase();

        if (appUserRepository.existsByUsername(trimmedUsername)) {
            throw new DuplicateUserException("Username '" + trimmedUsername + "' is already taken");
        }

        if (appUserRepository.existsByEmail(trimmedEmail)) {
            throw new DuplicateUserException("Email '" + trimmedEmail + "' is already registered");
        }

        AppUser user = new AppUser();
        user.setUsername(trimmedUsername);
        user.setEmail(trimmedEmail);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(request.getRole());
        user.setEnabled(true);

        AppUser savedUser = appUserRepository.save(user);
        return mapToUserResponse(savedUser);
    }

    @Transactional
    public UserResponse updateUserRole(Long userId, UserRole newRole) {
        AppUser user = appUserRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found with id: " + userId));
        user.setRole(newRole);
        AppUser savedUser = appUserRepository.save(user);
        return mapToUserResponse(savedUser);
    }

    @Transactional(readOnly = true)
    public List<UserResponse> getAllUsers() {
        return appUserRepository.findAll()
                .stream()
                .map(this::mapToUserResponse)
                .toList();
    }

    private UserResponse mapToUserResponse(AppUser user) {
        return new UserResponse(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getRole(),
                user.isEnabled(),
                user.getCreatedAt()
        );
    }
}
