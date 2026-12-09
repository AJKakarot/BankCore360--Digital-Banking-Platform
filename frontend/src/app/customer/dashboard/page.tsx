"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, ArrowRight, Bell, CheckCircle2, Clock } from "lucide-react";
import {
  getActiveUser,
  fetchMyApplications,
  fetchUnreadNotificationCount,
  LoanApplication,
  UserSession
} from "@/lib/api";

export default function CustomerDashboard() {
  const router = useRouter();
  const [session, setSession] = useState<UserSession | null>(null);
  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const user = getActiveUser();
    if (!user) {
      router.push("/login?role=CUSTOMER");
      return;
    }
    setSession(user);

    Promise.all([
      fetchMyApplications().catch(() => []),
      fetchUnreadNotificationCount().catch(() => 0),
    ])
      .then(([apps, unread]) => {
        setApplications(apps || []);
        setUnreadCount(unread || 0);
      })
      .finally(() => setLoading(false));
  }, [router]);

  const approvedLoans = applications.filter((a) => a.status === "APPROVED" || a.status === "DISBURSED");
  const checkerVerifiedLoans = applications.filter(
    (a) => a.status === "DOCUMENTS_VERIFIED" || a.status === "PENDING_MANAGER_APPROVAL"
  );

  const displayStatus = (status: string) => {
    if (status === "APPROVED" || status === "DISBURSED") return "VERIFIED & APPROVED";
    if (status === "PENDING_MANAGER_APPROVAL" || status === "DOCUMENTS_VERIFIED") return "CHECKER VERIFIED";
    return status;
  };

  return (
    <div className="bg-[#141414] text-white space-y-6 sm:space-y-8 py-4 sm:py-6 px-3.5 sm:px-6 max-w-5xl mx-auto animate-fade-in">
      {/* Welcome Banner */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-xl">
        <div className="space-y-1.5">
          <div className="inline-flex items-center space-x-2 bg-[#262626] border border-[#333333] px-3 py-1 rounded-full text-[11px] font-semibold text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#CAFF33]"></span>
            <span>Customer Portal</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Welcome back, {session?.username || "Customer"}
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 max-w-lg">
            Apply for a loan with documents, get notified when Checker &amp; Manager verify it, or ask our AI Policy Chatbot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <Link
            href="/customer/apply"
            className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black px-5 py-2.5 rounded-full font-bold text-xs shadow-md transition flex items-center space-x-1.5 active:scale-95"
          >
            <span>Apply Loan + Docs</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/customer/ai-assistant"
            className="bg-[#262626] hover:bg-[#333333] text-white px-4 py-2.5 rounded-full font-medium text-xs transition border border-[#333333] flex items-center space-x-1.5 active:scale-95"
          >
            <Bot className="w-3.5 h-3.5 text-[#CAFF33]" />
            <span>AI Policy Chatbot</span>
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#1C1C1C] border border-[#262626] p-4 sm:p-5 rounded-xl">
          <div className="text-xs text-neutral-400 font-medium">Total Applications</div>
          <div className="text-2xl font-bold text-white mt-1">{loading ? "..." : applications.length}</div>
          <div className="text-[11px] text-[#CAFF33] mt-1">Submitted online</div>
        </div>

        <div className="bg-[#1C1C1C] border border-[#262626] p-4 sm:p-5 rounded-xl">
          <div className="text-xs text-neutral-400 font-medium">Checker Verified</div>
          <div className="text-2xl font-bold text-white mt-1">{loading ? "..." : checkerVerifiedLoans.length}</div>
          <div className="text-[11px] text-neutral-400 mt-1 flex items-center space-x-1">
            <Clock className="w-3 h-3 text-[#CAFF33]" />
            <span>With Manager</span>
          </div>
        </div>

        <div className="bg-[#1C1C1C] border border-[#262626] p-4 sm:p-5 rounded-xl">
          <div className="text-xs text-neutral-400 font-medium">Verified &amp; Approved</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1 flex items-center space-x-2">
            <span>{loading ? "..." : approvedLoans.length}</span>
            {approvedLoans.length > 0 && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          </div>
          <div className="text-[11px] text-neutral-400 mt-1">Manager verified</div>
        </div>

        <Link
          href="/customer/notifications"
          className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 p-4 sm:p-5 rounded-xl transition"
        >
          <div className="text-xs text-neutral-400 font-medium flex items-center justify-between">
            <span>Notifications</span>
            <Bell className="w-4 h-4 text-[#CAFF33]" />
          </div>
          <div className="text-2xl font-bold text-[#CAFF33] mt-1">{unreadCount}</div>
          <div className="text-[11px] text-neutral-400 mt-1">Checker &amp; Manager alerts</div>
        </Link>
      </div>

      {/* Applications Table */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl overflow-hidden shadow-lg">
        <div className="p-4 sm:p-5 border-b border-[#262626] flex items-center justify-between">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white">Your Loan Applications</h3>
            <p className="text-[11px] sm:text-xs text-neutral-400 mt-0.5">
              Submitted → Checker Verification → Manager Verified &amp; Approved
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[500px]">
            <thead className="bg-[#141414] text-neutral-400 border-b border-[#262626]">
              <tr>
                <th className="p-3.5 font-semibold">Reference</th>
                <th className="p-3.5 font-semibold">Loan Type</th>
                <th className="p-3.5 font-semibold">Amount</th>
                <th className="p-3.5 font-semibold">Tenure</th>
                <th className="p-3.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626] text-neutral-300">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-neutral-400">
                    Loading your loan applications...
                  </td>
                </tr>
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-neutral-500">
                    No loan applications yet. Click &quot;Apply Loan + Docs&quot; above to begin.
                  </td>
                </tr>
              ) : (
                applications.map((app) => (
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
                        {displayStatus(app.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
