package com.medcbme.security;

import com.medcbme.security.JwtService.JwtUserPrincipal;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtAndPasswordTest {

    private static final String TEST_SECRET = "medcbme-dev-jwt-secret-change-in-prod-32bytes";

    @Test
    void argon2idHashAndVerifyMatchesSharedContract() {
        Argon2PasswordEncoder encoder = new Argon2PasswordEncoder(16, 32, 1, 19456, 2);

        String hash = encoder.encode("Dean@MedCBME2026!");

        assertNotNull(hash);
        assertTrue(hash.startsWith("$argon2id$v=19$m=19456,t=2,p=1$"));
        assertTrue(encoder.matches("Dean@MedCBME2026!", hash));
        assertFalse(encoder.matches("WrongPassword123", hash));
    }

    @Test
    void jwtIssueAndVerifyRoundTrip() {
        JwtService jwtService = new JwtService(TEST_SECRET, 3600L);

        String token = jwtService.generateToken(
                "11111111-2222-3333-4444-555555555555",
                "dean@medcbme.edu",
                "DEAN_ADMIN"
        );

        Claims claims = jwtService.parseAndVerify(token);
        assertEquals("11111111-2222-3333-4444-555555555555", claims.getSubject());
        assertEquals("dean@medcbme.edu", claims.get("email", String.class));
        assertEquals("DEAN_ADMIN", claims.get("role", String.class));
        assertNotNull(claims.getIssuedAt());
        assertNotNull(claims.getExpiration());

        Optional<JwtUserPrincipal> principal = jwtService.tryAuthenticate(token);
        assertTrue(principal.isPresent());
        assertEquals("DEAN_ADMIN", principal.get().role());
        assertEquals("dean@medcbme.edu", principal.get().email());
    }

    @Test
    void jwtRejectsTamperedAndWrongSecretAndExpiredTokens() {
        JwtService jwtService = new JwtService(TEST_SECRET, 3600L);
        String token = jwtService.generateToken("user-1", "hod@medcbme.edu", "HOD");

        // Tamper signature character
        String[] parts = token.split("\\.");
        assertEquals(3, parts.length);
        char lastChar = parts[2].charAt(parts[2].length() - 1);
        char flipped = lastChar == 'A' ? 'B' : 'A';
        String tamperedToken = parts[0] + "." + parts[1] + "."
                + parts[2].substring(0, parts[2].length() - 1) + flipped;

        assertThrows(JwtException.class, () -> jwtService.parseAndVerify(tamperedToken));
        assertTrue(jwtService.tryAuthenticate(tamperedToken).isEmpty());

        // Different secret
        JwtService otherSecretService = new JwtService("another-secret-key-at-least-32-bytes-long", 3600L);
        assertThrows(JwtException.class, () -> otherSecretService.parseAndVerify(token));
        assertTrue(otherSecretService.tryAuthenticate(token).isEmpty());

        // Expired token
        JwtService expiredService = new JwtService(TEST_SECRET, -60L);
        String expiredToken = expiredService.generateToken("user-1", "hod@medcbme.edu", "HOD");
        assertThrows(JwtException.class, () -> jwtService.parseAndVerify(expiredToken));
        assertTrue(jwtService.tryAuthenticate(expiredToken).isEmpty());
    }
}
