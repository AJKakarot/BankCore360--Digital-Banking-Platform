package com.bankcore360.controller;

import com.bankcore360.dto.AiChatRequest;
import com.bankcore360.dto.AiChatResponse;
import com.bankcore360.dto.AiDocumentAnalysisRequest;
import com.bankcore360.dto.AiDocumentAnalysisResponse;
import com.bankcore360.service.AiAssistantService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.util.Map;

@RestController
@RequestMapping("/api/ai")
@Tag(name = "AI Banking Assistant", description = "Endpoints for loan policy RAG guidance, EMI financial explanation, and document analysis")
public class AiAssistantController {

    private final AiAssistantService aiAssistantService;

    public AiAssistantController(AiAssistantService aiAssistantService) {
        this.aiAssistantService = aiAssistantService;
    }

    @PostMapping("/chat")
    @Operation(summary = "Ask AI Banking Assistant", description = "RAG-powered conversational policy and process guidance. Safe and compliant; cannot make loan decisions.")
    public ResponseEntity<AiChatResponse> chat(@Valid @RequestBody AiChatRequest request, Authentication authentication) {
        String authenticatedUser = (authentication != null && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken))
                ? authentication.getName()
                : null;
        AiChatResponse response = aiAssistantService.chat(request, authenticatedUser);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/explain-emi")
    @Operation(summary = "Explain reducing-balance EMI calculation", description = "Returns mathematical comparison of reducing-balance vs flat-rate interest")
    public ResponseEntity<Map<String, Object>> explainEmi(
            @RequestParam(required = false, defaultValue = "100000.00") BigDecimal amount,
            @RequestParam(required = false, defaultValue = "10.50") BigDecimal rate,
            @RequestParam(required = false, defaultValue = "12") Integer tenure
    ) {
        Map<String, Object> explanation = aiAssistantService.explainEmi(amount, rate, tenure);
        return ResponseEntity.ok(explanation);
    }

    @PostMapping("/analyze-document")
    @Operation(summary = "AI Document pre-screening assistant", description = "Pre-screens test documents for format compliance and highlights potential concerns for human review")
    public ResponseEntity<AiDocumentAnalysisResponse> analyzeDocument(@Valid @RequestBody AiDocumentAnalysisRequest request) {
        AiDocumentAnalysisResponse response = aiAssistantService.analyzeDocument(request);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/admin/policies")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "List all indexed AI policies")
    public ResponseEntity<Object> listPolicies() {
        return ResponseEntity.ok(aiAssistantService.listPolicies());
    }

    @PostMapping("/admin/policies/text")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Add new banking policy by text paste", description = "Chunks, embeds, and indexes raw policy text into the AI RAG vector store")
    public ResponseEntity<Object> addTextPolicy(@RequestBody Map<String, Object> body, Authentication auth) {
        if (auth != null && !body.containsKey("adminUsername")) {
            body.put("adminUsername", auth.getName());
        }
        return ResponseEntity.ok(aiAssistantService.addTextPolicy(body));
    }

    @PostMapping(value = "/admin/policies/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Upload new banking policy document", description = "Uploads PDF/TXT/MD policy file and indexes chunks in the AI RAG vector store")
    public ResponseEntity<Object> uploadPolicy(
            @RequestParam("file") MultipartFile file,
            @RequestParam("title") String title,
            @RequestParam("policyCategory") String policyCategory,
            @RequestParam(value = "loanType", required = false) String loanType,
            @RequestParam(value = "version", defaultValue = "1.0") String version,
            Authentication auth
    ) {
        String adminUsername = auth != null ? auth.getName() : "ADMIN";
        return ResponseEntity.ok(aiAssistantService.uploadPolicyFile(file, title, policyCategory, loanType, version, adminUsername));
    }

    @PatchMapping("/admin/policies/{docId}/publish")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Object> publishPolicy(@PathVariable Long docId) {
        return ResponseEntity.ok(aiAssistantService.togglePolicyStatus(docId, true));
    }

    @PatchMapping("/admin/policies/{docId}/deactivate")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Object> deactivatePolicy(@PathVariable Long docId) {
        return ResponseEntity.ok(aiAssistantService.togglePolicyStatus(docId, false));
    }

    @DeleteMapping("/admin/policies/{docId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Object> deletePolicy(@PathVariable Long docId) {
        return ResponseEntity.ok(aiAssistantService.deletePolicy(docId));
    }

    @DeleteMapping("/admin/policies")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Delete all indexed AI policies")
    public ResponseEntity<Object> deleteAllPolicies() {
        return ResponseEntity.ok(aiAssistantService.deleteAllPolicies());
    }
}

