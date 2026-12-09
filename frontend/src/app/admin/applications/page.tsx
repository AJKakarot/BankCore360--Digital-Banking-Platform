"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Search, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import {
  fetchAdminApplications,
  deleteAdminApplication,
  LoanApplication,
  getActiveUser
} from "@/lib/api";

export default function AdminApplicationsPage() {
  const router = useRouter();
  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [filter, setFilter] = useState("");

  const loadApplications = async () => {
    setLoading(true);
    try {
      const data = await fetchAdminApplications();
      setApplications(data || []);
    } catch (err: any) {
      toast.error("Failed to Load Loans", err.message || "Could not load loan registry.");
      setApplications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const user = getActiveUser();
    if (!user || user.role !== "ADMIN") {
      router.push("/login?role=ADMIN");
      return;
    }
    loadApplications();
  }, [router]);

  const handleDeleteApplication = async (app: LoanApplication) => {
    if (!window.confirm(`Delete loan application ${app.applicationReference} for ${app.customerFullName || "this customer"}?`)) {
      return;
    }
    setDeletingId(app.id);
    try {
      await deleteAdminApplication(app.id, app.applicationReference);
      setApplications((prev) => prev.filter((a) => a.id !== app.id));
      toast.info("Loan Deleted", `Removed ${app.applicationReference} from registry.`);
    } catch (err: any) {
      toast.error("Delete Failed", err.message || "Could not delete loan application.");
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = applications.filter(
    (a) =>
      a.applicationReference?.toLowerCase().includes(filter.toLowerCase()) ||
      a.customerFullName?.toLowerCase().includes(filter.toLowerCase()) ||
      a.loanType?.toLowerCase().includes(filter.toLowerCase()) ||
      a.status?.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="bg-[#141414] text-white space-y-6 py-6 px-4 sm:px-6 max-w-6xl mx-auto">
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-3xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 bg-[#262626] border border-[#333333] px-3.5 py-1 rounded-full text-xs font-semibold text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#CAFF33]"></span>
            <span>Master Registry</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Loan Applications</h1>
          <p className="text-xs sm:text-sm text-neutral-400">
            Complete registry of all customer applications. Admin can review or delete any loan application.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Search reference, name..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="pl-9 pr-4 py-2.5 bg-[#141414] border border-[#262626] rounded-full text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#CAFF33]"
            />
          </div>
          <button
            onClick={loadApplications}
            disabled={loading}
            className="p-3 rounded-full border border-[#262626] bg-[#141414] text-neutral-400 hover:text-white transition"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl shadow-xl overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[640px]">
          <thead className="bg-[#141414] text-neutral-400 border-b border-[#262626]">
            <tr>
              <th className="p-4 font-semibold">Reference</th>
              <th className="p-4 font-semibold">Customer</th>
              <th className="p-4 font-semibold">Product</th>
              <th className="p-4 font-semibold">Amount</th>
              <th className="p-4 font-semibold">Tenure</th>
              <th className="p-4 font-semibold">Status</th>
              <th className="p-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#262626] text-neutral-300">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-neutral-500">
                  Loading loan applications...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-neutral-500">
                  No loan applications found.
                </td>
              </tr>
            ) : (
              filtered.map((app) => (
                <tr key={app.id} className="hover:bg-[#222222] transition">
                  <td className="p-4 font-mono font-bold text-white">{app.applicationReference}</td>
                  <td className="p-4">{app.customerFullName || "Customer"}</td>
                  <td className="p-4 font-semibold text-white">{app.loanType}</td>
                  <td className="p-4 font-bold text-white">₹{app.requestedAmount?.toLocaleString()}</td>
                  <td className="p-4 text-neutral-400">{app.tenureMonths} Months</td>
                  <td className="p-4">
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#141414] text-[#CAFF33] border border-[#262626]">
                      {app.status}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => handleDeleteApplication(app)}
                      disabled={deletingId === app.id}
                      className="p-1.5 text-neutral-400 hover:text-red-400 disabled:opacity-40 transition"
                      title="Delete Loan Application"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
