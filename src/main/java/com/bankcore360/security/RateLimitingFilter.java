package com.bankcore360.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Lightweight in-memory rate limiting filter for authentication endpoints.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RateLimitingFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RateLimitingFilter.class);
    private static final int LOGIN_LIMIT = 15;
    private static final int WINDOW_SECONDS = 60;

    private final Map<String, AtomicInteger> localCounters = new ConcurrentHashMap<>();
    private final Map<String, Long> localExpiries = new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String uri = request.getRequestURI();
        String method = request.getMethod();

        if (!("POST".equalsIgnoreCase(method) && "/api/auth/login".equals(uri))) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = extractClientIp(request);
        String clientKey = "rl:auth_login:" + clientIp;

        long currentCount = incrementAndGet(clientKey, WINDOW_SECONDS);
        long remaining = Math.max(0, LOGIN_LIMIT - currentCount);

        response.setHeader("X-RateLimit-Limit", String.valueOf(LOGIN_LIMIT));
        response.setHeader("X-RateLimit-Remaining", String.valueOf(remaining));

        if (currentCount > LOGIN_LIMIT) {
            log.warn("Rate limit breached for client {} on endpoint {}. Count: {}, Limit: {}",
                    clientIp, uri, currentCount, LOGIN_LIMIT);

            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setHeader("Retry-After", String.valueOf(WINDOW_SECONDS));

            String jsonResponse = "{\"status\":429,\"error\":\"Too Many Requests\",\"message\":\"Too many login attempts. Please try again in "
                    + WINDOW_SECONDS + " seconds.\",\"path\":\"" + uri + "\"}";
            response.getWriter().write(jsonResponse);
            return;
        }

        filterChain.doFilter(request, response);
    }

    private long incrementAndGet(String key, int windowSeconds) {
        long now = System.currentTimeMillis();
        Long expiry = localExpiries.get(key);
        if (expiry == null || now > expiry) {
            localExpiries.put(key, now + (windowSeconds * 1000L));
            localCounters.put(key, new AtomicInteger(1));
            return 1;
        }
        return localCounters.computeIfAbsent(key, k -> new AtomicInteger(0)).incrementAndGet();
    }

    private String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
