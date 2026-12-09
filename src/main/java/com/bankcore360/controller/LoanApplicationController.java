package com.bankcore360.controller;

import com.bankcore360.dto.LoanApplicationRequest;
import com.bankcore360.dto.LoanApplicationResponse;
import com.bankcore360.dto.LoanDocumentResponse;
import com.bankcore360.dto.LoanEligibilityRequest;
import com.bankcore360.dto.LoanEligibilityResponse;
import com.bankcore360.entity.LoanDocumentType;
import com.bankcore360.service.CustomerLoanService;
import com.bankcore360.service.LoanEligibilityService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/loans")
@Tag(name = "Loan Applications", description = "Endpoints for customer loan applications and supporting documents")
public class LoanApplicationController {

    private final CustomerLoanService customerLoanService;
    private final LoanEligibilityService loanEligibilityService;

    public LoanApplicationController(CustomerLoanService customerLoanService,
                                     LoanEligibilityService loanEligibilityService) {
        this.customerLoanService = customerLoanService;
        this.loanEligibilityService = loanEligibilityService;
    }

    @PostMapping("/calculator")
    @Operation(summary = "Calculate loan eligibility and monthly reducing-balance EMI")
    public ResponseEntity<LoanEligibilityResponse> calculateEligibility(@Valid @RequestBody LoanEligibilityRequest request) {
        LoanEligibilityResponse response = loanEligibilityService.calculateEligibility(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/apply")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    @Operation(summary = "Submit a new loan application")
    public ResponseEntity<LoanApplicationResponse> applyLoan(@Valid @RequestBody LoanApplicationRequest request,
                                                             Authentication authentication) {
        LoanApplicationResponse response = customerLoanService.applyLoan(request, authentication);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/my-applications")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    @Operation(summary = "View my loan applications")
    public ResponseEntity<List<LoanApplicationResponse>> getMyApplications(Authentication authentication) {
        List<LoanApplicationResponse> applications = customerLoanService.getMyApplications(authentication);
        return ResponseEntity.ok(applications);
    }

    @GetMapping("/{applicationReference}")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'CHECKER', 'MANAGER', 'ADMIN')")
    @Operation(summary = "Get loan application details by reference")
    public ResponseEntity<LoanApplicationResponse> getApplicationByReference(@PathVariable String applicationReference,
                                                                             Authentication authentication) {
        LoanApplicationResponse response = customerLoanService.getApplicationByReference(applicationReference, authentication);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/{applicationReference}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    @Operation(summary = "Upload supporting document for a loan application")
    public ResponseEntity<LoanDocumentResponse> uploadDocument(@PathVariable String applicationReference,
                                                               @RequestParam("documentType") LoanDocumentType documentType,
                                                               @RequestParam("file") MultipartFile file,
                                                               Authentication authentication) {
        LoanDocumentResponse response = customerLoanService.uploadDocument(applicationReference, documentType, file, authentication);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/{applicationReference}/documents")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'CHECKER', 'MANAGER', 'ADMIN')")
    @Operation(summary = "List documents attached to a loan application")
    public ResponseEntity<List<LoanDocumentResponse>> getDocumentsForApplication(@PathVariable String applicationReference,
                                                                                 Authentication authentication) {
        List<LoanDocumentResponse> documents = customerLoanService.getDocumentsForApplication(applicationReference, authentication);
        return ResponseEntity.ok(documents);
    }

    @GetMapping("/{applicationReference}/documents/{documentId}/download")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'CHECKER', 'MANAGER', 'ADMIN')")
    @Operation(summary = "Download a document file")
    public ResponseEntity<Resource> downloadDocument(@PathVariable String applicationReference,
                                                     @PathVariable Long documentId,
                                                     Authentication authentication) {
        Resource fileResource = customerLoanService.downloadDocument(applicationReference, documentId, authentication);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileResource.getFilename() + "\"")
                .body(fileResource);
    }
}
