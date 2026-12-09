"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  FileText,
  ShieldCheck,
  BookOpen,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle
} from "lucide-react";
import {
  getActiveUser,
  clearSession,
  fetchAdminApplications,
  fetchAiPolicies,
  LoanApplication
} from "@/lib/api";

export default function AdminDashboard() {
  const router = useRouter();
  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [policyCount, setPolicyCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [apps, policies] = await Promise.all([
        fetchAdminApplications().catch(() => []),
        fetchAiPolicies().catch(() => []),
      ]);
      setApplications(apps || []);
      setPolicyCount((policies || []).filter((p) => p.isActive).length);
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
    loadData();
  }, [router]);

  const handleSwitchCustomer = () => {
    clearSession();
    router.push("/login?role=CUSTOMER");
  };

  const pendingVerification = applications.filter(
    (a) => a.status === "SUBMITTED" || a.status === "UNDER_REVIEW"
  ).length;
  const pendingManager = applications.filter(
    (a) => a.status === "PENDING_MANAGER_APPROVAL"
  ).length;
  const acceptedCount = applications.filter(
    (a) => a.status === "APPROVED" || a.status === "DISBURSED"
  ).length;
  const rejectedCount = applications.filter((a) => a.status === "REJECTED").length;

  return (
    <div className="bg-[#141414] text-white space-y-6 sm:space-y-8 py-4 sm:py-6 px-3.5 sm:px-6 max-w-6xl mx-auto animate-fade-in">
      {/* Banner */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 bg-[#262626] border border-[#333333] px-3 py-1 rounded-full text-[11px] font-semibold text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#CAFF33]"></span>
            <span>Admin Console</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Admin Overview & Policy Hub
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400">
            Manage loan applications, user roles, audit logs, and AI banking policies.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 sm:gap-3">
          <Link
            href="/admin/policies"
            className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black px-4 sm:px-5 py-2.5 rounded-full font-bold text-xs shadow-md transition flex items-center space-x-1.5 active:scale-95"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Add AI Policy</span>
          </Link>
          <button
            onClick={loadData}
            disabled={loading}
            className="bg-[#262626] hover:bg-[#333333] text-white px-4 py-2.5 rounded-full font-medium text-xs transition border border-[#333333] flex items-center space-x-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#CAFF33] ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleSwitchCustomer}
            className="bg-[#262626] hover:bg-[#333333] text-white px-4 py-2.5 rounded-full font-medium text-xs transition border border-[#333333] flex items-center space-x-1.5 active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#CAFF33]" />
            <span>Switch User</span>
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-[#1C1C1C] border border-[#262626] p-5 rounded-2xl">
          <div className="text-xs text-neutral-400 flex items-center justify-between">
            <span>Checker Queue</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1.5">{pendingVerification}</div>
          <div className="text-[11px] text-neutral-400 mt-1">Awaiting document verification</div>
        </div>

        <div className="bg-[#1C1C1C] border border-[#262626] p-5 rounded-2xl">
          <div className="text-xs text-neutral-400 flex items-center justify-between">
            <span>Manager Queue</span>
            <Clock className="w-4 h-4 text-[#CAFF33]" />
          </div>
          <div className="text-2xl font-bold text-white mt-1.5">{pendingManager}</div>
          <div className="text-[11px] text-[#CAFF33] mt-1">Verified & pending decision</div>
        </div>

        <div className="bg-[#1C1C1C] border border-[#262626] p-5 rounded-2xl">
          <div className="text-xs text-neutral-400 flex items-center justify-between">
            <span>Accepted Loans</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-1.5">{acceptedCount}</div>
          <div className="text-[11px] text-neutral-400 mt-1">{rejectedCount} rejected</div>
        </div>

        <div className="bg-[#1C1C1C] border border-[#262626] p-5 rounded-2xl">
          <div className="text-xs text-neutral-400 flex items-center justify-between">
            <span>Active AI Policies</span>
            <BookOpen className="w-4 h-4 text-[#CAFF33]" />
          </div>
          <div className="text-2xl font-bold text-[#CAFF33] mt-1.5">{policyCount}</div>
          <div className="text-[11px] text-neutral-400 mt-1 flex items-center space-x-1">
            <XCircle className="w-3 h-3 hidden" />
            <span>Indexed in RAG Vector Store</span>
          </div>
        </div>
      </div>

      {/* Navigation Quick Links Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <Link
          href="/admin/policies"
          className="bg-[#1C1C1C] border border-[#CAFF33]/40 hover:border-[#CAFF33] p-5 rounded-2xl space-y-2.5 transition hover:-translate-y-0.5"
        >
          <div className="w-9 h-9 rounded-xl bg-[#CAFF33]/15 flex items-center justify-center text-[#CAFF33]">
            <BookOpen className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-white text-xs sm:text-sm">Policy Knowledge Base</h3>
          <p className="text-[11px] text-neutral-400">
            Add or upload banking policies for the AI Assistant chatbot.
          </p>
        </Link>

        <Link
          href="/admin/users"
          className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 p-5 rounded-2xl space-y-2.5 transition hover:-translate-y-0.5"
        >
          <div className="w-9 h-9 rounded-xl bg-[#262626] flex items-center justify-center text-[#CAFF33]">
            <Users className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-white text-xs sm:text-sm">User Directory</h3>
          <p className="text-[11px] text-neutral-400">View users and assign Customer, Checker, Manager, or Admin roles.</p>
        </Link>

        <Link
          href="/admin/applications"
          className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 p-5 rounded-2xl space-y-2.5 transition hover:-translate-y-0.5"
        >
          <div className="w-9 h-9 rounded-xl bg-[#262626] flex items-center justify-center text-[#CAFF33]">
            <FileText className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-white text-xs sm:text-sm">Loan Registry</h3>
          <p className="text-[11px] text-neutral-400">Inspect all customer loan applications across stages.</p>
        </Link>

        <Link
          href="/admin/audit"
          className="bg-[#1C1C1C] border border-[#262626] hover:border-[#CAFF33]/50 p-5 rounded-2xl space-y-2.5 transition hover:-translate-y-0.5"
        >
          <div className="w-9 h-9 rounded-xl bg-[#262626] flex items-center justify-center text-[#CAFF33]">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-white text-xs sm:text-sm">Audit Trail</h3>
          <p className="text-[11px] text-neutral-400">Review Checker verification & Manager decision logs.</p>
        </Link>
      </div>
    </div>
  );
}
