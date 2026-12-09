package com.bankcore360.service;

import com.bankcore360.dto.LoanApplicationResponse;
import com.bankcore360.dto.ManagerDecisionRequest;
import com.bankcore360.entity.AppUser;
import com.bankcore360.entity.Customer;
import com.bankcore360.entity.LoanApplication;
import com.bankcore360.entity.LoanStatus;
import com.bankcore360.exception.InvalidLoanStateException;
import com.bankcore360.exception.LoanApplicationNotFoundException;
import com.bankcore360.repository.AppUserRepository;
import com.bankcore360.repository.LoanApplicationRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
public class ManagerLoanService {

    private final LoanApplicationRepository loanApplicationRepository;
    private final LoanAuditService loanAuditService;
    private final NotificationService notificationService;
    private final AppUserRepository appUserRepository;

    public ManagerLoanService(LoanApplicationRepository loanApplicationRepository,
                              LoanAuditService loanAuditService,
                              NotificationService notificationService,
                              AppUserRepository appUserRepository) {
        this.loanApplicationRepository = loanApplicationRepository;
        this.loanAuditService = loanAuditService;
        this.notificationService = notificationService;
        this.appUserRepository = appUserRepository;
    }

    @Transactional(readOnly = true)
    public List<LoanApplicationResponse> getPendingApplications() {
        return loanApplicationRepository.findByStatusOrderBySubmittedAtAsc(LoanStatus.PENDING_MANAGER_APPROVAL)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<LoanApplicationResponse> getApprovedApplications() {
        return loanApplicationRepository.findByStatusOrderBySubmittedAtAsc(LoanStatus.APPROVED)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public LoanApplicationResponse getApplicationById(Long applicationId, Authentication auth) {
        LoanApplication app = loanApplicationRepository.findById(applicationId)
                .orElseThrow(() -> new LoanApplicationNotFoundException("Loan application with ID " + applicationId + " not found"));

        validateNotSelfReview(auth, app.getCustomer());
        return mapToResponse(app);
    }

    @Transactional
    public LoanApplicationResponse approveApplication(Long applicationId, ManagerDecisionRequest request, Authentication auth) {
        LoanApplication app = loanApplicationRepository.findById(applicationId)
                .orElseThrow(() -> new LoanApplicationNotFoundException("Loan application with ID " + applicationId + " not found"));

        validateNotSelfReview(auth, app.getCustomer());

        if (app.getStatus() != LoanStatus.PENDING_MANAGER_APPROVAL) {
            throw new InvalidLoanStateException("Application is in status " + app.getStatus()
                    + ". Only applications in PENDING_MANAGER_APPROVAL can be approved by Manager.");
        }

        if (request == null || request.getApprovedAmount() == null || request.getInterestRate() == null || request.getApprovedTenureMonths() == null) {
            throw new InvalidLoanStateException("Approved amount, interest rate, and approved tenure months are mandatory for approval.");
        }

        if (request.getApprovedAmount().compareTo(app.getRequestedAmount()) > 0) {
            throw new InvalidLoanStateException("Approved amount (" + request.getApprovedAmount()
                    + ") cannot exceed requested amount (" + app.getRequestedAmount() + ").");
        }

        LoanStatus prevStatus = app.getStatus();
        app.setStatus(LoanStatus.APPROVED);
        app.setApprovedAmount(request.getApprovedAmount());
        app.setInterestRate(request.getInterestRate());
        app.setApprovedTenureMonths(request.getApprovedTenureMonths());
        app.setManagerRemarks(request.getManagerRemarks() != null ? request.getManagerRemarks().trim() : "Verified & Approved by Manager");

        String managerName = auth != null ? auth.getName() : "MANAGER";
        app.setReviewedBy(managerName);
        app.setDecisionTimestamp(LocalDateTime.now());

        LoanApplication savedApp = loanApplicationRepository.save(app);

        loanAuditService.logAction(
                app.getApplicationReference(),
                managerName,
                "ROLE_MANAGER",
                "LOAN_APPROVED",
                prevStatus.name(),
                LoanStatus.APPROVED.name(),
                "Verified & approved ₹" + app.getApprovedAmount() + " at " + app.getInterestRate()
                        + "% for " + app.getApprovedTenureMonths() + "m. Remarks: " + app.getManagerRemarks()
        );

        notificationService.notifyUser(
                app.getCustomer().getEmail(),
                "LOAN_APPROVED",
                "Loan Verified & Approved!",
                "Congratulations! Your loan is verified and approved! Application " + app.getApplicationReference()
                        + " for ₹" + app.getApprovedAmount() + " at "
                        + app.getInterestRate() + "% p.a. (" + app.getApprovedTenureMonths() + " months) has been ACCEPTED.",
                app.getApplicationReference()
        );

        return mapToResponse(savedApp);
    }

    @Transactional
    public LoanApplicationResponse rejectApplication(Long applicationId, ManagerDecisionRequest request, Authentication auth) {
        LoanApplication app = loanApplicationRepository.findById(applicationId)
                .orElseThrow(() -> new LoanApplicationNotFoundException("Loan application with ID " + applicationId + " not found"));

        validateNotSelfReview(auth, app.getCustomer());

        if (app.getStatus() == LoanStatus.APPROVED || app.getStatus() == LoanStatus.REJECTED) {
            throw new InvalidLoanStateException("Cannot reject a loan application in status: " + app.getStatus());
        }

        if (request == null || request.getRejectionReason() == null || request.getRejectionReason().trim().isBlank()) {
            throw new InvalidLoanStateException("Rejection reason is mandatory when rejecting a loan application.");
        }

        LoanStatus prevStatus = app.getStatus();
        app.setStatus(LoanStatus.REJECTED);
        app.setRejectionReason(request.getRejectionReason().trim());
        String managerName = auth != null ? auth.getName() : "MANAGER";
        app.setRejectedBy(managerName);
        app.setRejectedAt(LocalDateTime.now());

        LoanApplication savedApp = loanApplicationRepository.save(app);

        loanAuditService.logAction(
                app.getApplicationReference(),
                managerName,
                "ROLE_MANAGER",
                "LOAN_REJECTED",
                prevStatus.name(),
                LoanStatus.REJECTED.name(),
                "Rejected by Manager. Reason: " + app.getRejectionReason()
        );

        notificationService.notifyUser(
                app.getCustomer().getEmail(),
                "LOAN_REJECTED",
                "Loan Application Rejected",
                "Your loan application " + app.getApplicationReference()
                        + " was rejected. Reason: " + app.getRejectionReason(),
                app.getApplicationReference()
        );

        return mapToResponse(savedApp);
    }

    private void validateNotSelfReview(Authentication auth, Customer customer) {
        if (auth != null && isSamePerson(auth.getName(), customer.getEmail())) {
            throw new AccessDeniedException("Reviewers are not permitted to inspect or decide their own loan applications");
        }
    }

    private boolean isSamePerson(String principalName, String customerEmail) {
        if (principalName == null || customerEmail == null) {
            return false;
        }
        String p = principalName.trim().toLowerCase();
        String c = customerEmail.trim().toLowerCase();

        if (p.equals(c)) {
            return true;
        }

        int atIndex = c.indexOf('@');
        if (atIndex > 0 && p.equals(c.substring(0, atIndex))) {
            return true;
        }

        int pAtIndex = p.indexOf('@');
        if (pAtIndex > 0) {
            String principalLocalPart = p.substring(0, pAtIndex);
            if (principalLocalPart.equals(c)) {
                return true;
            }
            if (atIndex > 0 && principalLocalPart.equals(c.substring(0, atIndex))) {
                return true;
            }
        }

        Optional<AppUser> userOpt = appUserRepository.findByUsername(principalName);
        if (userOpt.isPresent() && userOpt.get().getEmail() != null) {
            return userOpt.get().getEmail().trim().equalsIgnoreCase(c);
        }

        return false;
    }

    private LoanApplicationResponse mapToResponse(LoanApplication app) {
        LoanApplicationResponse res = new LoanApplicationResponse();
        res.setId(app.getId());
        res.setApplicationReference(app.getApplicationReference());
        res.setCustomerId(app.getCustomer().getId());
        res.setCustomerFullName(app.getCustomer().getFullName());
        res.setCustomerEmail(app.getCustomer().getEmail());
        res.setLoanType(app.getLoanType());
        res.setRequestedAmount(app.getRequestedAmount());
        res.setTenureMonths(app.getTenureMonths());
        res.setPurpose(app.getPurpose());
        res.setStatus(app.getStatus());
        res.setSubmittedAt(app.getSubmittedAt());
        res.setUpdatedAt(app.getUpdatedAt());

        res.setApprovedAmount(app.getApprovedAmount());
        res.setInterestRate(app.getInterestRate());
        res.setApprovedTenureMonths(app.getApprovedTenureMonths());
        res.setManagerRemarks(app.getManagerRemarks());
        res.setReviewedBy(app.getReviewedBy());
        res.setDecisionTimestamp(app.getDecisionTimestamp());

        res.setRejectionReason(app.getRejectionReason());
        res.setRejectedBy(app.getRejectedBy());
        res.setRejectedAt(app.getRejectedAt());

        return res;
    }
}
