package com.bankcore360.controller;

import com.bankcore360.dto.LoanApplicationResponse;
import com.bankcore360.dto.ManagerDecisionRequest;
import com.bankcore360.service.ManagerLoanService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/manager")
@Tag(name = "Manager Workflow", description = "Endpoints for final Manager verification and loan approval/rejection")
@PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
public class ManagerLoanController {

    private final ManagerLoanService managerLoanService;

    public ManagerLoanController(ManagerLoanService managerLoanService) {
        this.managerLoanService = managerLoanService;
    }

    @GetMapping("/loans/pending")
    @Operation(summary = "Get applications pending manager decision")
    public ResponseEntity<List<LoanApplicationResponse>> getPendingApplications() {
        return ResponseEntity.ok(managerLoanService.getPendingApplications());
    }

    @GetMapping("/loans/approved")
    @Operation(summary = "Get approved applications")
    public ResponseEntity<List<LoanApplicationResponse>> getApprovedApplications() {
        return ResponseEntity.ok(managerLoanService.getApprovedApplications());
    }

    @GetMapping("/loans/{applicationId}")
    @Operation(summary = "Get loan application details for manager review")
    public ResponseEntity<LoanApplicationResponse> getApplicationById(@PathVariable Long applicationId,
                                                                      Authentication authentication) {
        return ResponseEntity.ok(managerLoanService.getApplicationById(applicationId, authentication));
    }

    @PatchMapping("/loans/{applicationId}/approve")
    @Operation(summary = "Verify and approve a loan application")
    public ResponseEntity<LoanApplicationResponse> approveApplication(@PathVariable Long applicationId,
                                                                      @Valid @RequestBody ManagerDecisionRequest request,
                                                                      Authentication authentication) {
        return ResponseEntity.ok(managerLoanService.approveApplication(applicationId, request, authentication));
    }

    @PatchMapping("/loans/{applicationId}/reject")
    @Operation(summary = "Reject a loan application")
    public ResponseEntity<LoanApplicationResponse> rejectApplication(@PathVariable Long applicationId,
                                                                      @Valid @RequestBody ManagerDecisionRequest request,
                                                                      Authentication authentication) {
        return ResponseEntity.ok(managerLoanService.rejectApplication(applicationId, request, authentication));
    }
}
