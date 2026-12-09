"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText,
  Upload,
  Bot,
  ArrowRight,
  FolderKanban,
  CheckCircle2,
  Bell,
  ArrowDownLeft,
  Clock
} from "lucide-react";
import {
  getActiveUser,
  fetchMyApplications,
  fetchUnreadNotificationCount,
  disburseCustomerLoan,
  LoanApplication,
  UserSession
} from "@/lib/api";
import { toast } from "@/components/ui/Toast";

export default function CustomerDashboard() {
  const router = useRouter();
  const [session, setSession] = useState<UserSession | null>(null);
  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [disbursingLoanRef, setDisbursingLoanRef] = useState<string | null>(null);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [apps, unread] = await Promise.all([
        fetchMyApplications().catch(() => []),
        fetchUnreadNotificationCount().catch(() => 0),
      ]);
      setApplications(apps || []);
      setUnreadCount(unread || 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const user = getActiveUser();
    if (!user) {
      router.push("/login?role=CUSTOMER");
      return;
    }
    setSession(user);
    loadDashboardData();
  }, [router]);

  const approvedLoans = applications.filter((a) => a.status === "APPROVED");
  const verifiedLoans = applications.filter(
    (a) => a.status === "DOCUMENTS_VERIFIED" || a.status === "PENDING_MANAGER_APPROVAL"
  );

  const handleDisburseApprovedLoan = async (ref: string, appId?: number) => {
    setDisbursingLoanRef(ref);
    try {
      await disburseCustomerLoan(ref, appId);
      toast.success("Loan Accepted & Disbursed!", `Application ${ref} has been finalized.`);
      setApplications((prev) =>
        prev.map((a) => (a.applicationReference === ref ? { ...a, status: "DISBURSED" } : a))
      );
      await loadDashboardData();
    } catch (err: any) {
      toast.error("Disbursement Failed", err.message || "Could not complete disbursement");
    } finally {
      setDisbursingLoanRef(null);
    }
  };

  return (
    <div className="bg-[#141414] text-white space-y-6 sm:space-y-8 py-4 sm:py-6 px-3.5 sm:px-6 max-w-5xl mx-auto animate-fade-in">
      {/* Welcome Banner */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-xl">
        <div className="space-y-1.5">
          <div className="inline-flex items-center space-x-2 bg-[#262626] border border-[#333333] px-3 py-1 rounded-full text-[11px] font-semibold text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#CAFF33]"></span>
            <span>Customer Loan Portal</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Welcome back, {session?.username || "Customer"}
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 max-w-lg">
            Apply for a loan with documents, track Checker verification &amp; Manager approval notifications, or ask our AI Policy Chatbot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <Link
            href="/customer/apply"
            className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black px-5 py-2.5 rounded-full font-bold text-xs shadow-md transition flex items-center space-x-1.5 active:scale-95"
          >
            <span>Apply for Loan</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/customer/ai-assistant"
            className="bg-[#262626] hover:bg-[#333333] text-white px-4 py-2.5 rounded-full font-medium text-xs transition border border-[#333333] flex items-center space-x-1.5 active:scale-95"
          >
            <Bot className="w-3.5 h-3.5 text-[#CAFF33]" />
            <span>Ask AI Chatbot</span>
          </Link>
        </div>
      </div>

      {/* Approved Loan Callout */}
      {approvedLoans.length > 0 && (
        <div className="bg-gradient-to-r from-emerald-950/60 via-[#1C1C1C] to-emerald-950/40 border border-emerald-500/60 p-5 rounded-2xl shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start space-x-3.5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/40">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                    You Got Accepted! Approved by Manager
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-1">
                  {approvedLoans[0].loanType} Loan ({approvedLoans[0].applicationReference}) — ₹
                  {(approvedLoans[0].approvedAmount || approvedLoans[0].requestedAmount).toLocaleString()}
                </h3>
                <p className="text-xs text-neutral-300 mt-0.5">
                  Interest Rate: <strong className="text-white">{approvedLoans[0].interestRate || 9.5}% p.a.</strong> • Tenure:{" "}
                  <strong className="text-white">{approvedLoans[0].approvedTenureMonths || approvedLoans[0].tenureMonths} Months</strong>
                </p>
              </div>
            </div>

            <button
              onClick={() => handleDisburseApprovedLoan(approvedLoans[0].applicationReference, approvedLoans[0].id)}
              disabled={disbursingLoanRef === approvedLoans[0].applicationReference}
              className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black font-extrabold text-xs px-6 py-3 rounded-full shadow-lg transition flex items-center justify-center space-x-2 shrink-0 active:scale-95 disabled:opacity-50"
            >
              <ArrowDownLeft className="w-4 h-4 text-black" />
              <span>
                {disbursingLoanRef === approvedLoans[0].applicationReference
                  ? "Finalizing..."
                  : "Accept & Disburse Loan"}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#1C1C1C] border border-[#262626] p-4 sm:p-5 rounded-xl">
          <div className="text-xs text-neutral-400 font-medium">Total Applications</div>
          <div className="text-2xl font-bold text-white mt-1">{loading ? "..." : applications.length}</div>
          <div className="text-[11px] text-[#CAFF33] mt-1">Submitted online</div>
        </div>

        <div className="bg-[#1C1C1C] border border-[#262626] p-4 sm:p-5 rounded-xl">
          <div className="text-xs text-neutral-400 font-medium">Checker Verified</div>
          <div className="text-2xl font-bold text-white mt-1">{loading ? "..." : verifiedLoans.length}</div>
          <div className="text-[11px] text-neutral-400 mt-1 flex items-center space-x-1">
            <Clock className="w-3 h-3 text-[#CAFF33]" />
            <span>Awaiting Manager</span>
          </div>
        </div>

        <div className="bg-[#1C1C1C] border border-[#262626] p-4 sm:p-5 rounded-xl">
          <div className="text-xs text-neutral-400 font-medium">Approved / Disbursed</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            {loading ? "..." : applications.filter((a) => a.status === "APPROVED" || a.status === "DISBURSED").length}
          </div>
          <div className="text-[11px] text-neutral-400 mt-1">Sanctioned loans</div>
        </div>

        <Link
          href="/customer/notifications"
          className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 p-4 sm:p-5 rounded-xl transition"
        >
          <div className="text-xs text-neutral-400 font-medium flex items-center justify-between">
            <span>Unread Alerts</span>
            <Bell className="w-4 h-4 text-[#CAFF33]" />
          </div>
          <div className="text-2xl font-bold text-[#CAFF33] mt-1">{unreadCount}</div>
          <div className="text-[11px] text-neutral-400 mt-1">Verification &amp; approval updates</div>
        </Link>
      </div>

      {/* Applications Table */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl overflow-hidden shadow-lg">
        <div className="p-4 sm:p-5 border-b border-[#262626] flex items-center justify-between">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white">Your Loan Applications</h3>
            <p className="text-[11px] sm:text-xs text-neutral-400 mt-0.5">
              Status flow: Submitted → Checker Verification → Manager Approval
            </p>
          </div>
          <Link href="/customer/applications" className="text-xs font-semibold text-[#CAFF33] hover:underline flex items-center gap-1">
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[540px]">
            <thead className="bg-[#141414] text-neutral-400 border-b border-[#262626]">
              <tr>
                <th className="p-3.5 font-semibold">Reference</th>
                <th className="p-3.5 font-semibold">Loan Type</th>
                <th className="p-3.5 font-semibold">Amount</th>
                <th className="p-3.5 font-semibold">Tenure</th>
                <th className="p-3.5 font-semibold">Status</th>
                <th className="p-3.5 font-semibold text-right">Next Step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626] text-neutral-300">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-neutral-400">
                    Loading your loan applications...
                  </td>
                </tr>
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-neutral-500">
                    No loan applications yet. Click &quot;Apply for Loan&quot; above to begin.
                  </td>
                </tr>
              ) : (
                applications.slice(0, 6).map((app) => (
                  <tr key={app.id} className="hover:bg-[#222222] transition">
                    <td className="p-3.5 font-mono font-semibold text-white">{app.applicationReference}</td>
                    <td className="p-3.5 font-medium text-white">{app.loanType}</td>
                    <td className="p-3.5 font-semibold text-white">₹{app.requestedAmount.toLocaleString()}</td>
                    <td className="p-3.5">{app.tenureMonths} Mo</td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                          app.status === "APPROVED" || app.status === "DISBURSED"
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : app.status === "REJECTED"
                            ? "bg-red-500/15 text-red-400 border-red-500/30"
                            : "bg-[#262626] text-[#CAFF33] border-[#333333]"
                        }`}
                      >
                        {app.status}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      {app.status === "SUBMITTED" ? (
                        <Link
                          href={`/customer/documents?ref=${app.applicationReference}`}
                          className="text-xs font-semibold text-[#CAFF33] hover:underline"
                        >
                          Upload Docs &rarr;
                        </Link>
                      ) : (
                        <Link
                          href={`/customer/applications?ref=${app.applicationReference}`}
                          className="text-xs font-semibold text-neutral-300 hover:text-[#CAFF33]"
                        >
                          Details &rarr;
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <Link
          href="/customer/apply"
          className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 p-4 rounded-2xl flex items-start space-x-3 transition hover:-translate-y-0.5"
        >
          <div className="w-9 h-9 rounded-xl bg-[#262626] flex items-center justify-center text-[#CAFF33] shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-xs sm:text-sm text-white">Apply Loan</h4>
            <p className="text-[11px] text-neutral-400 mt-0.5">Submit a new loan request.</p>
          </div>
        </Link>

        <Link
          href="/customer/documents"
          className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 p-4 rounded-2xl flex items-start space-x-3 transition hover:-translate-y-0.5"
        >
          <div className="w-9 h-9 rounded-xl bg-[#262626] flex items-center justify-center text-[#CAFF33] shrink-0">
            <Upload className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-xs sm:text-sm text-white">Upload Documents</h4>
            <p className="text-[11px] text-neutral-400 mt-0.5">Attach PAN, Aadhaar &amp; income proofs.</p>
          </div>
        </Link>

        <Link
          href="/customer/notifications"
          className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 p-4 rounded-2xl flex items-start space-x-3 transition hover:-translate-y-0.5"
        >
          <div className="w-9 h-9 rounded-xl bg-[#262626] flex items-center justify-center text-[#CAFF33] shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-xs sm:text-sm text-white">Notifications</h4>
            <p className="text-[11px] text-neutral-400 mt-0.5">See Verified &amp; Accepted alerts.</p>
          </div>
        </Link>

        <Link
          href="/customer/ai-assistant"
          className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 p-4 rounded-2xl flex items-start space-x-3 transition hover:-translate-y-0.5"
        >
          <div className="w-9 h-9 rounded-xl bg-[#262626] flex items-center justify-center text-[#CAFF33] shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-xs sm:text-sm text-white">AI Policy Chatbot</h4>
            <p className="text-[11px] text-neutral-400 mt-0.5">Ask questions on uploaded policies.</p>
          </div>
        </Link>
      </div>
    </div>
  );
}
