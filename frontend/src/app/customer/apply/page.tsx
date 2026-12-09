"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Calculator,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Lock,
  UserCheck,
  Loader2,
  Paperclip,
  Trash2,
  Upload
} from "lucide-react";
import { toast } from "@/components/ui/Toast";
import {
  submitLoanApplication,
  uploadLoanDocument,
  getActiveUser,
  UserSession
} from "@/lib/api";

const PRODUCT_INFO: Record<string, { rate: number; minAmt: number; maxAmt: number; maxTenure: number }> = {
  PERSONAL: { rate: 11.5, minAmt: 25000, maxAmt: 1000000, maxTenure: 60 },
  HOME: { rate: 8.75, minAmt: 500000, maxAmt: 15000000, maxTenure: 360 },
  EDUCATION: { rate: 9.5, minAmt: 50000, maxAmt: 3000000, maxTenure: 120 },
  BUSINESS: { rate: 12.0, minAmt: 100000, maxAmt: 5000000, maxTenure: 84 },
};

const DOC_TYPES = [
  { type: "PAN", label: "PAN Card" },
  { type: "AADHAAR", label: "Aadhaar Card" },
  { type: "INCOME_PROOF", label: "Salary Slip / Income Proof" },
  { type: "BANK_STATEMENT", label: "Bank Statement" },
  { type: "ADDRESS_PROOF", label: "Address Proof" },
];

interface AttachedDoc {
  documentType: string;
  file: File;
}

export default function ApplyLoanPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [loanType, setLoanType] = useState<"PERSONAL" | "HOME" | "EDUCATION" | "BUSINESS">("PERSONAL");
  const [amount, setAmount] = useState<number>(200000);
  const [tenure, setTenure] = useState<number>(24);
  const [purpose, setPurpose] = useState<string>("");

  const [selectedDocType, setSelectedDocType] = useState<string>("PAN");
  const [attachedDocs, setAttachedDocs] = useState<AttachedDoc[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [createdAppRef, setCreatedAppRef] = useState<string | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadedCount, setUploadedCount] = useState<number>(0);

  useEffect(() => {
    const user = getActiveUser();
    if (!user) {
      router.push("/login?role=CUSTOMER");
      return;
    }
    if (user.role !== "CUSTOMER" && user.role !== "ADMIN") {
      router.push("/login");
      return;
    }
    setCurrentUser(user);
    setAuthChecked(true);
  }, [router]);

  const isCustomer = currentUser && (currentUser.role === "CUSTOMER" || currentUser.role === "ADMIN");

  const info = PRODUCT_INFO[loanType];
  const r = info.rate / 1200;
  const factor = Math.pow(1 + r, tenure);
  const emi = Math.round((amount * r * factor) / (factor - 1));
  const totalRepayment = emi * tenure;
  const totalInterest = totalRepayment - amount;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setAttachedDocs((prev) => [...prev, { documentType: selectedDocType, file }]);
    e.target.value = "";
  };

  const removeAttachedDoc = (idx: number) => {
    setAttachedDocs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const user = getActiveUser();
    if (!user) {
      router.push("/login?role=CUSTOMER");
      return;
    }

    const cleanPurpose = purpose.trim() || `${loanType} loan application`;
    if (cleanPurpose.length < 5) {
      setErrorMsg("Loan purpose must be at least 5 characters.");
      toast.error("Purpose Too Short", "Please describe your loan purpose in at least 5 characters.");
      return;
    }

    if (attachedDocs.length === 0 && !createdAppRef) {
      setErrorMsg("Please attach at least one verification document (PAN, Aadhaar, or Income Proof).");
      toast.error("Document Required", "Attach at least 1 supporting document before submitting.");
      return;
    }

    const oversized = attachedDocs.find((d) => d.file.size > 5 * 1024 * 1024);
    if (oversized) {
      const msg = `'${oversized.file.name}' exceeds 5 MB (${(oversized.file.size / (1024 * 1024)).toFixed(1)} MB). Please choose a smaller file.`;
      setErrorMsg(msg);
      toast.error("File Too Large", msg);
      return;
    }

    const allowedExt = [".pdf", ".jpg", ".jpeg", ".png", ".webp"];
    const badType = attachedDocs.find((d) => !allowedExt.some((ext) => d.file.name.toLowerCase().endsWith(ext)));
    if (badType) {
      const msg = `'${badType.file.name}' has an unsupported format. Please attach PDF, JPG, PNG, or WEBP.`;
      setErrorMsg(msg);
      toast.error("Unsupported File", msg);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const toastId = toast.loading("Submitting Loan & Documents...", "Uploading files and sending to Checker");

    try {
      let generatedRef = createdAppRef;
      if (!generatedRef) {
        const app = await submitLoanApplication({
          loanType,
          requestedAmount: amount,
          tenureMonths: tenure,
          purpose: cleanPurpose,
        });
        generatedRef = app.applicationReference;
        setCreatedAppRef(generatedRef);
      }

      const remainingDocs = [...attachedDocs];
      let justUploaded = 0;
      while (remainingDocs.length > 0) {
        const doc = remainingDocs[0];
        await uploadLoanDocument(generatedRef, doc.documentType, doc.file);
        remainingDocs.shift();
        justUploaded += 1;
        setAttachedDocs([...remainingDocs]);
      }
      setUploadedCount((c) => c + justUploaded);

      if (typeof window !== "undefined") {
        localStorage.setItem("bankcore360_active_loan_ref", generatedRef);
      }

      setSuccessRef(generatedRef);
      toast.dismiss(toastId);
      toast.success("Application & Documents Submitted!", `Sent ${generatedRef} to Checker for verification.`);
    } catch (err: any) {
      toast.dismiss(toastId);
      const msg = err.message || "Failed to submit loan application. Please try again.";
      setErrorMsg(msg);
      toast.error("Submission Failed", msg);
      if (msg.toLowerCase().includes("session expired")) {
        setTimeout(() => router.push("/login?role=CUSTOMER"), 1500);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#141414] text-white space-y-6 sm:space-y-8 py-4 sm:py-6 px-3.5 sm:px-6 lg:px-8 max-w-5xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 bg-[#262626] border border-[#333333] px-3 py-1 rounded-full text-[11px] font-semibold text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#CAFF33]"></span>
            <span>Simple 1-Step Loan Application</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Apply for a Loan with Documents</h1>
          <p className="text-xs sm:text-sm text-neutral-400">
            Fill loan details, attach your verification documents, and send directly to Checker.
          </p>
        </div>
        {isCustomer && (
          <Link
            href="/customer/dashboard"
            className="text-xs text-neutral-400 hover:text-white transition self-start sm:self-auto"
          >
            &larr; Back to Dashboard
          </Link>
        )}
      </div>

      {authChecked && !isCustomer && (
        <div className="bg-[#1C1C1C] border border-amber-500/40 rounded-2xl p-5 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-xl">
          <div className="space-y-1.5 text-center sm:text-left">
            <div className="inline-flex items-center space-x-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
              <Lock className="w-4 h-4 text-amber-400" />
              <span>Customer Login Required</span>
            </div>
            <h3 className="text-lg font-bold text-white">Sign in as Customer to apply</h3>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login?role=CUSTOMER"
              className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black px-6 py-3 rounded-full font-bold text-xs flex items-center space-x-2"
            >
              <UserCheck className="w-4 h-4" />
              <span>Login as Customer</span>
            </Link>
          </div>
        </div>
      )}

      {successRef ? (
        <div className="bg-[#1C1C1C] border border-[#262626] rounded-3xl p-6 sm:p-10 text-center space-y-6 max-w-xl mx-auto shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-[#CAFF33]/15 text-[#CAFF33] mx-auto flex items-center justify-center border border-[#CAFF33]/30">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-white">Submitted to Checker!</h2>
            <p className="text-xs text-neutral-400">Your loan reference ID:</p>
            <div className="text-xl font-mono font-bold text-[#CAFF33] bg-[#141414] py-2 px-4 rounded-xl border border-[#262626] inline-block">
              {successRef}
            </div>
          </div>
          <p className="text-xs text-neutral-400 leading-relaxed">
            Your application and {uploadedCount} document(s) are now with the **Checker** for verification.
            You will receive a notification once Checker verifies and Manager approves your loan.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3">
            <Link
              href="/customer/notifications"
              className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black px-6 py-3 rounded-full font-bold text-xs shadow transition"
            >
              View Notifications
            </Link>
            <Link
              href="/customer/dashboard"
              className="bg-[#262626] hover:bg-[#333333] text-white px-6 py-3 rounded-full font-medium text-xs transition border border-[#333333]"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <form onSubmit={handleSubmit} className="lg:col-span-2 bg-[#1C1C1C] border border-[#262626] rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-800/60 text-red-300 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Loan Type */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-neutral-300">Loan Type</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(["PERSONAL", "HOME", "EDUCATION", "BUSINESS"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setLoanType(type);
                      setAmount(PRODUCT_INFO[type].minAmt * 2);
                      setTenure(Math.min(tenure, PRODUCT_INFO[type].maxTenure));
                    }}
                    className={`py-3 px-3 rounded-2xl border text-xs font-bold transition text-center ${
                      loanType === type
                        ? "bg-[#CAFF33] text-black border-[#CAFF33] shadow-md"
                        : "bg-[#141414] text-neutral-300 border-[#262626] hover:border-neutral-500"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {/* Amount */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <label className="font-semibold text-neutral-300">Requested Amount</label>
                <span className="font-mono font-bold text-[#CAFF33] text-sm">₹{amount.toLocaleString()}</span>
              </div>
              <input
                type="range"
                min={info.minAmt}
                max={info.maxAmt}
                step={25000}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full accent-[#CAFF33] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-neutral-500">
                <span>Min: ₹{info.minAmt.toLocaleString()}</span>
                <span>Max: ₹{info.maxAmt.toLocaleString()}</span>
              </div>
            </div>

            {/* Tenure */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <label className="font-semibold text-neutral-300">Tenure</label>
                <span className="font-mono font-bold text-white text-sm">{tenure} Months</span>
              </div>
              <input
                type="range"
                min={6}
                max={info.maxTenure}
                step={6}
                value={tenure}
                onChange={(e) => setTenure(Number(e.target.value))}
                className="w-full accent-[#CAFF33] cursor-pointer"
              />
            </div>

            {/* Purpose */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-neutral-300">Loan Purpose</label>
              <textarea
                rows={2}
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g. Education fees, Home renovation, Business expansion..."
                className="w-full bg-[#141414] border border-[#262626] rounded-2xl p-3.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#CAFF33] transition"
              />
            </div>

            {/* Inline Document Attachment */}
            <div className="space-y-3 pt-2 border-t border-[#262626]">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-white flex items-center space-x-1.5">
                  <Upload className="w-4 h-4 text-[#CAFF33]" />
                  <span>Attach Verification Documents (Required)</span>
                </label>
                <span className="text-[10px] text-neutral-400">PDF, JPG, PNG, WEBP (max 5 MB)</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <select
                  value={selectedDocType}
                  onChange={(e) => setSelectedDocType(e.target.value)}
                  className="bg-[#141414] border border-[#262626] rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#CAFF33]"
                >
                  {DOC_TYPES.map((d) => (
                    <option key={d.type} value={d.type}>
                      {d.label}
                    </option>
                  ))}
                </select>

                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFilePick}
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 bg-[#141414] hover:bg-[#1E1E1E] border border-dashed border-[#333333] hover:border-[#CAFF33] rounded-xl px-4 py-2.5 text-xs text-neutral-300 flex items-center justify-center space-x-2 transition"
                >
                  <Paperclip className="w-4 h-4 text-[#CAFF33]" />
                  <span>Choose &amp; Attach Document</span>
                </button>
              </div>

              {attachedDocs.length > 0 && (
                <div className="space-y-2">
                  {attachedDocs.map((doc, idx) => (
                    <div
                      key={`${doc.file.name}-${idx}`}
                      className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#141414] border border-[#262626] text-xs"
                    >
                      <div className="flex items-center space-x-2 truncate">
                        <span className="px-2 py-0.5 rounded-full bg-[#CAFF33]/15 text-[#CAFF33] font-bold text-[10px]">
                          {doc.documentType}
                        </span>
                        <span className="text-white font-medium truncate">{doc.file.name}</span>
                        <span className="text-neutral-500 text-[10px]">
                          ({(doc.file.size / 1024).toFixed(1)} KB)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAttachedDoc(idx)}
                        className="text-neutral-500 hover:text-red-400 p-1"
                        title="Remove file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#CAFF33] hover:bg-[#b8eb2a] active:scale-[0.99] text-black font-bold py-4 rounded-full text-sm transition shadow-lg flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-black" />
                  <span>Submitting Loan &amp; Documents...</span>
                </>
              ) : (
                <>
                  <span>Submit Loan &amp; Documents</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* EMI Preview */}
          <div className="bg-[#1C1C1C] border border-[#262626] rounded-3xl p-6 sm:p-8 space-y-6 h-fit shadow-xl">
            <div className="flex items-center space-x-2 text-white font-bold text-sm">
              <Calculator className="w-4 h-4 text-[#CAFF33]" />
              <span>EMI Preview</span>
            </div>

            <div className="p-5 rounded-2xl bg-[#141414] border border-[#262626] text-center space-y-1">
              <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">Monthly EMI</span>
              <div className="text-3xl font-extrabold text-[#CAFF33]">₹{emi.toLocaleString()}</div>
              <span className="text-[10px] text-neutral-500">Reducing balance interest</span>
            </div>

            <div className="space-y-3 text-xs border-t border-[#262626] pt-4 text-neutral-300">
              <div className="flex justify-between">
                <span className="text-neutral-400">Indicative Rate:</span>
                <span className="font-semibold text-white">{info.rate}% p.a.</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Principal:</span>
                <span className="font-semibold text-white">₹{amount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Total Interest:</span>
                <span className="font-semibold text-white">₹{totalInterest.toLocaleString()}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#262626] font-bold text-white">
                <span>Total Repayment:</span>
                <span className="text-[#CAFF33]">₹{totalRepayment.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
