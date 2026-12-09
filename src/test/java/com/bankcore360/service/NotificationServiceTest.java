package com.bankcore360.service;

import com.bankcore360.dto.NotificationResponse;
import com.bankcore360.entity.AppUser;
import com.bankcore360.entity.Notification;
import com.bankcore360.entity.UserRole;
import com.bankcore360.repository.AppUserRepository;
import com.bankcore360.repository.NotificationRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private AppUserRepository appUserRepository;

    @InjectMocks
    private NotificationService notificationService;

    @Test
    @DisplayName("Should resolve customer email to canonical username when storing notifications")
    void shouldResolveCustomerEmailToUsernameWhenNotifying() {
        AppUser user = new AppUser("alice_cust", "alice@example.com", "hashed", UserRole.CUSTOMER);
        when(appUserRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(user));

        notificationService.notifyUser(
                "alice@example.com",
                "LOAN_APPROVED",
                "You Got Accepted! Loan Approved",
                "Congratulations!",
                "LN-2026-0001"
        );

        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(captor.capture());
        assertThat(captor.getValue().getRecipientUsername()).isEqualTo("alice_cust");
        assertThat(captor.getValue().getTitle()).contains("You Got Accepted");
    }

    @Test
    @DisplayName("Should retrieve notifications matching either username or user email")
    void shouldFetchNotificationsByUsernameAndEmail() {
        AppUser user = new AppUser("alice_cust", "alice@example.com", "hashed", UserRole.CUSTOMER);
        when(appUserRepository.findByUsername("alice_cust")).thenReturn(Optional.of(user));

        Notification n = new Notification("alice@example.com", "CHECKER_VERIFIED", "Verified", "Docs ok", "LN-1", null, null, null);
        when(notificationRepository.findByRecipientUsernameInOrderByCreatedAtDesc(any()))
                .thenReturn(List.of(n));

        List<NotificationResponse> results = notificationService.getUserNotifications("alice_cust");

        assertThat(results).hasSize(1);
        assertThat(results.get(0).getTitle()).isEqualTo("Verified");
        verify(notificationRepository).findByRecipientUsernameInOrderByCreatedAtDesc(Set.of("alice_cust", "alice@example.com"));
    }
}
