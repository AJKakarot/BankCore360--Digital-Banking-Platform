"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { fetchMyApplications, LoanApplication, getActiveUser } from "@/lib/api";

export default function ApplicationsPage() {
  const router = useRouter();
  const [applications, setApplications] = useState<LoanApplication[]>([]);

  useEffect(() => {
    const user = getActiveUser();
    if (!user) {
      router.push("/login?role=CUSTOMER");
      return;
    }
    fetchMyApplications().then(setApplications);
  }, [router]);

  const displayStatus = (status: string) => {
    if (status === "APPROVED" || status === "DISBURSED") return "VERIFIED & APPROVED";
    if (status === "PENDING_MANAGER_APPROVAL" || status === "DOCUMENTS_VERIFIED") return "CHECKER VERIFIED";
    return status;
  };

  return (
    <div className="bg-[#141414] text-white space-y-6 py-4 sm:py-6 px-3.5 sm:px-6 max-w-5xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 bg-[#262626] border border-[#333333] px-3 py-1 rounded-full text-[11px] font-semibold text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#CAFF33]"></span>
            <span>My Loans</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">My Loan Applications</h1>
          <p className="text-xs sm:text-sm text-neutral-400">
            Track Checker verification and Manager approval status.
          </p>
        </div>

        <Link
          href="/customer/apply"
          className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black px-5 py-2.5 rounded-full font-bold text-xs shadow-md transition flex items-center space-x-1.5 self-start sm:self-auto active:scale-95"
        >
          <span>Apply Loan + Docs</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Applications Grid */}
      {applications.length === 0 ? (
        <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl p-10 text-center text-xs text-neutral-400">
          No loan applications submitted yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {applications.map((app) => (
            <div
              key={app.id}
              className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 rounded-xl p-4 sm:p-5 shadow-xl transition space-y-4"
            >
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] font-mono text-neutral-500">REF: {app.applicationReference}</span>
                  <h3 className="text-lg font-bold text-white">{app.loanType} LOAN</h3>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[10px] font-bold border ${
                    app.status === "APPROVED" || app.status === "DISBURSED"
                      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                      : app.status === "REJECTED"
                      ? "bg-red-500/15 text-red-400 border-red-500/30"
                      : "bg-[#141414] text-[#CAFF33] border-[#262626]"
                  }`}
                >
                  {displayStatus(app.status)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-[#262626]">
                <div>
                  <span className="text-neutral-500 block">Requested Amount</span>
                  <strong className="text-sm text-white">₹{app.requestedAmount.toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block">Tenure</span>
                  <strong className="text-sm text-white">{app.tenureMonths} Months</strong>
                </div>
              </div>

              {app.purpose && (
                <div className="p-3 bg-[#141414] rounded-xl border border-[#262626] text-xs">
                  <span className="text-neutral-500 block text-[10px]">Purpose:</span>
                  <p className="text-neutral-300 italic text-[11px] mt-0.5">&quot;{app.purpose}&quot;</p>
                </div>
              )}

              {(app.status === "APPROVED" || app.status === "DISBURSED") && (
                <div className="p-3 bg-emerald-950/30 border border-emerald-500/30 rounded-xl text-xs text-emerald-300">
                  Apka loan verify aur approve ho gaya hai!
                  {app.approvedAmount && ` (Approved: ₹${app.approvedAmount.toLocaleString()} @ ${app.interestRate || 9.5}% p.a.)`}
                </div>
              )}

              {app.status === "REJECTED" && app.rejectionReason && (
                <div className="p-3 bg-red-950/30 border border-red-500/30 rounded-xl text-xs text-red-300">
                  Rejection Reason: {app.rejectionReason}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
