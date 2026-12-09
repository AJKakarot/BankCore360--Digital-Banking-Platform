"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import {
  fetchManagerPendingApplications,
  approveManagerApplication,
  rejectManagerApplication,
  getActiveUser,
  clearSession
} from "@/lib/api";

interface ManagerQueueItem {
  id: number;
  ref: string;
  applicant: string;
  loanType: string;
  requestedAmount: number;
  tenure: number;
  purpose: string;
  verifiedDocs: string[];
  status?: string;
}

export default function ManagerDashboard() {
  const router = useRouter();
  const [queue, setQueue] = useState<ManagerQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState<ManagerQueueItem | null>(null);
  const [approvedAmount, setApprovedAmount] = useState<number>(0);
  const [interestRate, setInterestRate] = useState<number>(9.5);
  const [approvedTenure, setApprovedTenure] = useState<number>(24);
  const [remarks, setRemarks] = useState("Verified and accepted by Manager");
  const [rejectionReason, setRejectionReason] = useState("");
  const [hasSanctioned, setHasSanctioned] = useState(false);

  const loadManagerData = async () => {
    setLoading(true);
    try {
      const pendingApps = await fetchManagerPendingApplications().catch(() => []);
      const items: ManagerQueueItem[] = (pendingApps || []).map((a) => ({
        id: a.id,
        ref: a.applicationReference,
        applicant: `${a.customerFullName || "Customer"} (${a.customerEmail || "customer@bankcore360.com"})`,
        loanType: a.loanType,
        requestedAmount: a.requestedAmount,
        tenure: a.tenureMonths,
        purpose: a.purpose || "Loan application",
        verifiedDocs: ["Documents Verified by Checker"],
        status: a.status,
      }));
      setQueue(items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const user = getActiveUser();
    if (!user || (user.role !== "MANAGER" && user.role !== "ADMIN")) {
      router.push("/login?role=MANAGER");
      return;
    }
    loadManagerData();
  }, [router]);

  const openApproveModal = (app: ManagerQueueItem) => {
    setSelectedApp(app);
    setApprovedAmount(app.requestedAmount);
    setApprovedTenure(app.tenure);
    if (app.loanType === "HOME") setInterestRate(8.75);
    else if (app.loanType === "EDUCATION") setInterestRate(9.25);
    else if (app.loanType === "PERSONAL") setInterestRate(11.5);
    else setInterestRate(12.0);
  };

  const handleApprove = async () => {
    if (!selectedApp) return;
    try {
      await approveManagerApplication(selectedApp.id, {
        approvedAmount,
        interestRate,
        approvedTenureMonths: approvedTenure,
        managerRemarks: remarks,
      });
      toast.success(
        "Loan Verified & Approved!",
        `Customer notified: ${selectedApp.ref} verified & accepted!`
      );
      await loadManagerData();
      setHasSanctioned(true);
      setSelectedApp(null);
    } catch (err: any) {
      toast.error("Approval Failed", err.message || "Could not approve loan application");
    }
  };

  const handleReject = async () => {
    if (!selectedApp || !rejectionReason.trim()) return;
    try {
      await rejectManagerApplication(selectedApp.id, rejectionReason.trim());
      toast.info("Loan Rejected", `Customer notified for ${selectedApp.ref}`);
      setQueue((prev) => prev.filter((a) => a.id !== selectedApp.id));
      setSelectedApp(null);
      setRejectionReason("");
    } catch (err: any) {
      toast.error("Rejection Failed", err.message || "Could not reject loan application");
    }
  };

  return (
    <div className="bg-[#141414] text-white space-y-6 py-6 px-4 sm:px-6 max-w-5xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 bg-[#262626] border border-[#333333] px-3.5 py-1 rounded-full text-xs font-semibold text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#CAFF33]"></span>
            <span>Manager Final Approval</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Manager Loan Approvals</h1>
          <p className="text-xs sm:text-sm text-neutral-400">
            Verify Checker-reviewed loan applications and send final acceptance notifications to customers.
          </p>
        </div>
      </div>

      {hasSanctioned && (
        <div className="bg-[#1C1C1C] border border-[#CAFF33]/40 rounded-3xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl animate-fade-in">
          <div className="flex items-center space-x-3">
            <CheckCircle2 className="w-6 h-6 text-[#CAFF33]" />
            <div>
              <h3 className="text-sm font-bold text-white">Loan Verified &amp; Customer Notified</h3>
              <p className="text-xs text-neutral-400">Customer received &quot;Loan Verified &amp; Approved!&quot; notification.</p>
            </div>
          </div>
          <button
            onClick={() => {
              clearSession();
              router.push("/login?role=CUSTOMER");
            }}
            className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black px-5 py-2.5 rounded-full font-bold text-xs flex items-center space-x-1.5"
          >
            <span>Switch to Customer View</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pending Queue */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl shadow-xl overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-[#262626] flex justify-between items-center">
          <h3 className="text-base font-bold text-white">Verified Applications Queue ({queue.length})</h3>
          <span className="text-[11px] text-neutral-400">Forwarded by Checker</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-neutral-400">Loading applications...</div>
        ) : queue.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No applications pending Manager approval right now.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[550px]">
              <thead className="bg-[#141414] text-neutral-400 border-b border-[#262626]">
                <tr>
                  <th className="p-4 font-semibold">Reference</th>
                  <th className="p-4 font-semibold">Applicant</th>
                  <th className="p-4 font-semibold">Product</th>
                  <th className="p-4 font-semibold">Requested</th>
                  <th className="p-4 font-semibold">Checker Status</th>
                  <th className="p-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626] text-neutral-300">
                {queue.map((item) => (
                  <tr key={item.id} className="hover:bg-[#222222] transition">
                    <td className="p-4 font-mono font-bold text-white">{item.ref}</td>
                    <td className="p-4 font-medium text-white">{item.applicant}</td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full bg-[#262626] text-neutral-200 font-semibold border border-[#333333]">
                        {item.loanType}
                      </span>
                    </td>
                    <td className="p-4 font-bold text-white">₹{item.requestedAmount.toLocaleString()}</td>
                    <td className="p-4 text-[#CAFF33] font-medium">{item.verifiedDocs.join(", ")}</td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => openApproveModal(item)}
                        className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black px-4 py-2 rounded-full text-xs font-semibold shadow transition active:scale-95"
                      >
                        Verify &amp; Decide
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Decision Modal */}
      {selectedApp && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#1C1C1C] border border-[#262626] rounded-3xl max-w-xl w-[94vw] sm:w-full p-5 sm:p-8 space-y-6 shadow-2xl">
            <div className="flex justify-between items-start border-b border-[#262626] pb-4">
              <div>
                <span className="text-[11px] font-mono text-neutral-500">REF: {selectedApp.ref}</span>
                <h3 className="text-xl font-bold text-white">Verify Loan: {selectedApp.applicant}</h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Product: {selectedApp.loanType} | Purpose: {selectedApp.purpose}
                </p>
              </div>
              <button
                onClick={() => setSelectedApp(null)}
                className="text-xs text-neutral-400 hover:text-white px-3 py-1.5 rounded-full bg-[#262626]"
              >
                Close
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-neutral-300 font-semibold mb-1">Approved Amount (₹)</label>
                <input
                  type="number"
                  value={approvedAmount}
                  onChange={(e) => setApprovedAmount(Number(e.target.value))}
                  className="w-full bg-[#141414] border border-[#262626] rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-[#CAFF33]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-neutral-300 font-semibold mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    step="0.25"
                    value={interestRate}
                    onChange={(e) => setInterestRate(Number(e.target.value))}
                    className="w-full bg-[#141414] border border-[#262626] rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-[#CAFF33]"
                  />
                </div>
                <div>
                  <label className="block text-neutral-300 font-semibold mb-1">Tenure (Months)</label>
                  <input
                    type="number"
                    value={approvedTenure}
                    onChange={(e) => setApprovedTenure(Number(e.target.value))}
                    className="w-full bg-[#141414] border border-[#262626] rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-[#CAFF33]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-300 font-semibold mb-1">Manager Remarks</label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full bg-[#141414] border border-[#262626] rounded-xl p-3 text-white focus:outline-none focus:border-[#CAFF33]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 pt-4 border-t border-[#262626]">
              <div className="w-full sm:flex-1 sm:mr-4">
                <input
                  type="text"
                  placeholder="Reason if rejecting..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full bg-[#141414] border border-[#262626] rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500"
                />
              </div>

              <div className="flex space-x-2 justify-end w-full sm:w-auto">
                <button
                  onClick={handleReject}
                  disabled={!rejectionReason.trim()}
                  className="px-4 py-2.5 bg-red-950/60 hover:bg-red-900 text-red-300 rounded-full text-xs font-bold transition disabled:opacity-40 border border-red-800"
                >
                  Reject
                </button>
                <button
                  onClick={handleApprove}
                  className="px-5 py-2.5 bg-[#CAFF33] hover:bg-[#b8eb2a] text-black rounded-full text-xs font-bold transition shadow active:scale-95"
                >
                  Verify &amp; Accept Loan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
