package com.bankcore360.security;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class RateLimitingTest {

    @Mock
    private FilterChain filterChain;

    private RateLimitingFilter rateLimitingFilter;

    @BeforeEach
    void setUp() {
        rateLimitingFilter = new RateLimitingFilter();
    }

    @Test
    @DisplayName("Should permit login requests below the in-memory rate limit")
    void testPermitRequestUnderLimit() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/login");
        request.setRemoteAddr("192.168.1.50");
        MockHttpServletResponse response = new MockHttpServletResponse();

        rateLimitingFilter.doFilter(request, response, filterChain);

        assertEquals(200, response.getStatus());
        assertEquals("15", response.getHeader("X-RateLimit-Limit"));
        assertEquals("14", response.getHeader("X-RateLimit-Remaining"));
        verify(filterChain, times(1)).doFilter(request, response);
    }

    @Test
    @DisplayName("Should throttle with HTTP 429 when client exceeds in-memory login limit")
    void testThrottleRequestOverLimit() throws Exception {
        for (int i = 0; i < 15; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
            req.setRemoteAddr("10.0.0.99");
            rateLimitingFilter.doFilter(req, new MockHttpServletResponse(), filterChain);
        }

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/auth/login");
        blockedReq.setRemoteAddr("10.0.0.99");
        MockHttpServletResponse blockedResp = new MockHttpServletResponse();

        rateLimitingFilter.doFilter(blockedReq, blockedResp, filterChain);

        assertEquals(429, blockedResp.getStatus());
        assertEquals("15", blockedResp.getHeader("X-RateLimit-Limit"));
        assertEquals("0", blockedResp.getHeader("X-RateLimit-Remaining"));
        assertEquals("60", blockedResp.getHeader("Retry-After"));
        assertTrue(blockedResp.getContentAsString().contains("Too Many Requests"));
        verify(filterChain, times(15)).doFilter(any(), any());
    }
}
