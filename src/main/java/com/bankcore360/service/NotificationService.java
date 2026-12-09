package com.bankcore360.service;

import com.bankcore360.dto.NotificationResponse;
import com.bankcore360.entity.AppUser;
import com.bankcore360.entity.Notification;
import com.bankcore360.repository.AppUserRepository;
import com.bankcore360.repository.NotificationRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private AppUserRepository appUserRepository;

    @Autowired
    public NotificationService(NotificationRepository notificationRepository,
                               @Autowired(required = false) AppUserRepository appUserRepository) {
        this.notificationRepository = notificationRepository;
        this.appUserRepository = appUserRepository;
    }

    public NotificationService(NotificationRepository notificationRepository) {
        this(notificationRepository, null);
    }

    @Transactional
    public void notifyUser(String recipientUsername, String title, String message, String relatedReference) {
        notifyUser(recipientUsername, "SYSTEM", title, message, relatedReference);
    }

    @Transactional
    public void notifyUser(String recipientUsername, String notificationType, String title, String message, String relatedReference) {
        notifyUserWithAction(recipientUsername, notificationType, title, message, relatedReference, null, null, null);
    }

    @Transactional
    public void notifyUserWithAction(String recipientUsername, String notificationType, String title,
                                     String message, String relatedReference,
                                     String actionUrl, String actionLabel, String actionPayload) {
        if (recipientUsername == null || recipientUsername.isBlank()) {
            return;
        }
        String canonicalRecipient = resolveCanonicalRecipient(recipientUsername.trim());
        Notification notification = new Notification(
                canonicalRecipient,
                notificationType != null ? notificationType : "SYSTEM",
                title,
                message,
                relatedReference,
                actionUrl,
                actionLabel,
                actionPayload
        );
        notificationRepository.save(notification);
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(String username) {
        Set<String> keys = resolveLookupKeys(username);
        if (keys.size() <= 1) {
            return notificationRepository.countByRecipientUsernameAndReadStatus(username, false);
        }
        return notificationRepository.countByRecipientUsernameInAndReadStatus(keys, false);
    }

    @Transactional(readOnly = true)
    public List<NotificationResponse> getUserNotifications(String username) {
        Set<String> keys = resolveLookupKeys(username);
        List<Notification> list = (keys.size() <= 1)
                ? notificationRepository.findByRecipientUsernameOrderByCreatedAtDesc(username)
                : notificationRepository.findByRecipientUsernameInOrderByCreatedAtDesc(keys);
        return list.stream().map(this::mapToResponse).toList();
    }

    @Transactional
    public boolean markAsRead(Long notificationId, String username) {
        Set<String> keys = resolveLookupKeys(username);
        return notificationRepository.findById(notificationId)
                .filter(n -> keys.stream().anyMatch(k -> k.equalsIgnoreCase(n.getRecipientUsername())))
                .map(n -> {
                    n.setReadStatus(true);
                    notificationRepository.save(n);
                    return true;
                })
                .orElse(false);
    }

    @Transactional
    public void markAllAsRead(String username) {
        Set<String> keys = resolveLookupKeys(username);
        List<Notification> unread = (keys.size() <= 1)
                ? notificationRepository.findByRecipientUsernameAndReadStatusOrderByCreatedAtDesc(username, false)
                : notificationRepository.findByRecipientUsernameInAndReadStatusOrderByCreatedAtDesc(keys, false);
        for (Notification n : unread) {
            n.setReadStatus(true);
        }
        notificationRepository.saveAll(unread);
    }

    private String resolveCanonicalRecipient(String identifier) {
        if (appUserRepository != null && identifier.contains("@")) {
            Optional<AppUser> userOpt = appUserRepository.findByEmail(identifier.toLowerCase());
            if (userOpt.isPresent()) {
                return userOpt.get().getUsername();
            }
        }
        return identifier;
    }

    private Set<String> resolveLookupKeys(String username) {
        Set<String> keys = new LinkedHashSet<>();
        if (username == null || username.isBlank()) {
            return keys;
        }
        String trimmed = username.trim();
        keys.add(trimmed);
        keys.add(trimmed.toLowerCase());
        if (appUserRepository != null) {
            appUserRepository.findByUsername(trimmed)
                    .or(() -> appUserRepository.findByEmail(trimmed.toLowerCase()))
                    .ifPresent(u -> {
                        keys.add(u.getUsername());
                        if (u.getEmail() != null) {
                            keys.add(u.getEmail());
                            keys.add(u.getEmail().toLowerCase());
                        }
                    });
        }
        return keys;
    }

    private NotificationResponse mapToResponse(Notification n) {
        return new NotificationResponse(
                n.getId(),
                n.getRecipientUsername(),
                n.getNotificationType(),
                n.getTitle(),
                n.getMessage(),
                n.isReadStatus(),
                n.getRelatedReference(),
                n.getActionUrl(),
                n.getActionLabel(),
                n.getActionPayload(),
                n.getCreatedAt()
        );
    }
}
