package com.bankcore360.migration;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

class FlywayMigrationValidationTest {

    @Test
    @DisplayName("V1 baseline migration script must exist and contain DDL for core loan workflow tables")
    void shouldValidateV1BaselineScript() throws Exception {
        ClassPathResource resource = new ClassPathResource("db/migration/V1__baseline_schema.sql");
        assertThat(resource.exists()).isTrue();

        try (InputStream is = resource.getInputStream()) {
            String sql = new String(is.readAllBytes(), StandardCharsets.UTF_8);
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS app_users");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS customers");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS kyc_documents");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS loan_applications");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS loan_documents");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS loan_repayments");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS loan_audit_logs");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS notifications");
        }
    }
}
