"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Upload,
  CheckCircle2,
  Trash2,
  FileCheck,
  Paperclip,
  FileText,
  RefreshCw,
  Bot,
  Power,
  Layers,
  Sparkles,
  X
} from "lucide-react";
import { toast } from "@/components/ui/Toast";
import {
  getActiveUser,
  AiPolicyItem,
  AiPolicyDetail,
  VectorPoint,
  fetchAiPolicies,
  fetchAiPolicyDetail,
  fetchAiVectors,
  addAiPolicyText,
  uploadAiPolicyFile,
  toggleAiPolicyStatus,
  deleteAiPolicy,
  deleteAllAiPolicies
} from "@/lib/api";
import VectorConstellation from "@/components/VectorConstellation";

const CATEGORIES = [
  "Personal Loan Policy",
  "Home Loan Policy",
  "Education Loan Policy",
  "Business Loan Policy",
  "KYC and Document Policy",
  "Interest Rate Policy",
  "Repayment and EMI Policy",
  "Loan Eligibility Policy",
  "General Banking Policy",
];

export default function AdminPoliciesPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"TEXT" | "FILE">("TEXT");
  const [policies, setPolicies] = useState<AiPolicyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [policyText, setPolicyText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [inspectedPolicy, setInspectedPolicy] = useState<AiPolicyDetail | null>(null);
  const [vectorPoints, setVectorPoints] = useState<VectorPoint[]>([]);
  const [isNewlyAddedBanner, setIsNewlyAddedBanner] = useState(false);

  const inspectPolicyChunks = async (docId: number, newlyAdded: boolean) => {
    const [detail, vs] = await Promise.all([
      fetchAiPolicyDetail(docId),
      fetchAiVectors(docId),
    ]);
    if (vs?.points) setVectorPoints(vs.points);
    if (detail) {
      setInspectedPolicy(detail);
      setIsNewlyAddedBanner(newlyAdded);
    }
  };

  const loadPolicies = async () => {
    setLoading(true);
    try {
      const [data, vs] = await Promise.all([fetchAiPolicies(), fetchAiVectors()]);
      setPolicies(data || []);
      if (vs?.points) setVectorPoints(vs.points);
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
    loadPolicies();
  }, [router]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      if (!title) {
        setTitle(file.name.replace(/\.[^/.]+$/, "").replace(/_/g, " "));
      }
    }
  };

  const handleAddTextPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || policyText.trim().length < 10) {
      toast.error("Invalid Policy", "Please provide a title and at least 10 characters of policy text.");
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading("Embedding & Indexing Policy...", `Chunking '${title.trim()}' into Vector Store`);
    try {
      const created = await addAiPolicyText({
        title: title.trim(),
        text: policyText.trim(),
        policyCategory: category,
      });
      setPolicies((prev) => [created, ...prev]);
      setTitle("");
      setPolicyText("");
      await inspectPolicyChunks(created.id, true);
      toast.dismiss(toastId);
      toast.success("Policy Added to Chatbot!", `'${created.title}' (${created.chunkCount} chunks) is now live for Q&A.`);
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error("Failed to Add Policy", err.message || "Could not reach AI service.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error("No File Selected", "Please select a .txt, .md, or .pdf policy file.");
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading("Uploading & Indexing Policy...", `Parsing chunks for ${selectedFile.name}`);
    try {
      const created = await uploadAiPolicyFile(
        selectedFile,
        title.trim() || selectedFile.name,
        category
      );
      setPolicies((prev) => [created, ...prev]);
      setTitle("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await inspectPolicyChunks(created.id, true);
      toast.dismiss(toastId);
      toast.success("Policy File Indexed!", `'${created.title}' (${created.chunkCount} chunks) is now searchable.`);
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error("Upload Failed", err.message || "Could not index file.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (item: AiPolicyItem) => {
    try {
      const updated = await toggleAiPolicyStatus(item.id, !item.isActive);
      setPolicies((prev) => prev.map((p) => (p.id === item.id ? updated : p)));
      toast.info(
        updated.isActive ? "Policy Activated" : "Policy Deactivated",
        `'${updated.title}' is now ${updated.isActive ? "active in RAG chatbot" : "hidden from chatbot"}.`
      );
    } catch (err: any) {
      toast.error("Action Failed", err.message || "Could not update policy status");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteAiPolicy(id);
      setPolicies((prev) => prev.filter((p) => p.id !== id));
      if (inspectedPolicy?.id === id) setInspectedPolicy(null);
      fetchAiVectors().then((vs) => {
        if (vs?.points) setVectorPoints(vs.points);
      });
      toast.info("Policy Removed", "Removed from vector index.");
    } catch (err: any) {
      toast.error("Delete Failed", err.message || "Could not remove policy");
    }
  };

  const handleDeleteAll = async () => {
    if (policies.length === 0) return;
    if (!window.confirm(`Delete all ${policies.length} indexed policies from AI vector store?`)) return;
    try {
      await deleteAllAiPolicies();
      setPolicies([]);
      setInspectedPolicy(null);
      setVectorPoints([]);
      toast.info("All Policies Deleted", "Vector store cleared. Add your new policies above.");
    } catch (err: any) {
      toast.error("Delete Failed", err.message || "Could not clear policies");
    }
  };

  return (
    <div className="bg-[#141414] text-white space-y-6 py-6 px-4 sm:px-6 max-w-6xl mx-auto animate-fade-in">
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 bg-[#262626] border border-[#333333] px-3.5 py-1 rounded-full text-xs font-semibold text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#CAFF33]"></span>
            <span>RAG Policy Vector Store</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Banking Policies</h1>
          <p className="text-xs sm:text-sm text-neutral-400">
            Add new policy text or upload PDF/TXT files. Every indexed policy is immediately answerable by the AI Chatbot.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={loadPolicies}
            disabled={loading}
            className="bg-[#262626] hover:bg-[#333333] text-white px-4 py-2.5 rounded-full text-xs font-semibold border border-[#333333] flex items-center space-x-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#CAFF33] ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          {policies.length > 0 && (
            <button
              onClick={handleDeleteAll}
              className="bg-red-950/50 hover:bg-red-900/70 text-red-300 px-4 py-2.5 rounded-full text-xs font-semibold border border-red-800/50 flex items-center space-x-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All</span>
            </button>
          )}
          <Link
            href="/customer/ai-assistant"
            className="bg-[#CAFF33] hover:bg-[#b8eb2a] text-black px-5 py-2.5 rounded-full text-xs font-bold flex items-center space-x-1.5"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Test Chatbot</span>
          </Link>
        </div>
      </div>

      {/* Add New Policy Card (VectorDB-style Paste Text OR Upload File) */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-3xl p-6 sm:p-8 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#262626] pb-4">
          <div className="flex items-center space-x-2 text-white font-bold text-base">
            {mode === "TEXT" ? (
              <FileText className="w-5 h-5 text-[#CAFF33]" />
            ) : (
              <Upload className="w-5 h-5 text-[#CAFF33]" />
            )}
            <span>Add New Policy to AI Vector Store</span>
          </div>

          <div className="flex bg-[#141414] p-1 rounded-full border border-[#262626] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setMode("TEXT")}
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${
                mode === "TEXT" ? "bg-[#CAFF33] text-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              Paste Policy Text
            </button>
            <button
              type="button"
              onClick={() => setMode("FILE")}
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${
                mode === "FILE" ? "bg-[#CAFF33] text-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              Upload PDF / TXT
            </button>
          </div>
        </div>

        <form onSubmit={mode === "TEXT" ? handleAddTextPolicy : handleUploadFile} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Policy Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-4 py-3 bg-[#141414] border border-[#262626] rounded-xl text-xs text-white focus:outline-none focus:border-[#CAFF33]"
                placeholder="e.g. Green Solar Loan Scheme 2026"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-4 py-3 bg-[#141414] border border-[#262626] rounded-xl text-xs text-white focus:outline-none focus:border-[#CAFF33]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {mode === "TEXT" ? (
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                Policy Content (automatically chunked & embedded)
              </label>
              <textarea
                rows={6}
                required
                value={policyText}
                onChange={(e) => setPolicyText(e.target.value)}
                placeholder="Paste your banking policy rules, interest rates, eligibility criteria, or required documents..."
                className="w-full px-4 py-3 bg-[#141414] border border-[#262626] rounded-2xl text-xs text-white focus:outline-none focus:border-[#CAFF33] leading-relaxed"
              />
            </div>
          ) : (
            <>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".txt,.pdf,.md"
                className="hidden"
              />
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[#262626] hover:border-[#CAFF33] bg-[#141414] hover:bg-[#181818] rounded-2xl p-6 text-center cursor-pointer transition"
              >
                {selectedFile ? (
                  <div className="flex items-center justify-center space-x-2 text-xs text-white">
                    <FileCheck className="w-4 h-4 text-[#CAFF33]" />
                    <span className="font-bold">{selectedFile.name}</span>
                    <span className="text-neutral-500">({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center space-y-2">
                    <Paperclip className="w-5 h-5 text-[#CAFF33]" />
                    <span className="text-xs text-neutral-300">
                      Click to choose a .txt, .md, or .pdf policy file from your device
                    </span>
                  </div>
                )}
              </div>
            </>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || (mode === "FILE" && !selectedFile)}
              className="bg-[#CAFF33] hover:bg-[#b8eb2a] disabled:opacity-40 text-black px-8 py-3.5 rounded-full font-bold text-xs shadow transition active:scale-95"
            >
              {submitting ? "Embedding & Indexing..." : "⚡ Embed & Insert Policy"}
            </button>
          </div>
        </form>
      </div>

      {/* Newly Added Policy Chunks & Vector Constellation Inspector */}
      {inspectedPolicy && (
        <div className="bg-[#1C1C1C] border border-[#CAFF33]/40 rounded-3xl p-6 space-y-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#262626] pb-4">
            <div className="space-y-1">
              <div className="inline-flex items-center space-x-2 text-xs font-bold text-[#CAFF33]">
                <Sparkles className="w-4 h-4" />
                <span>
                  {isNewlyAddedBanner
                    ? `New Policy Indexed — ${inspectedPolicy.chunks.length} Chunks Added to Vector Store`
                    : `Indexed Policy Chunks — ${inspectedPolicy.chunks.length} Vectors`}
                </span>
              </div>
              <h2 className="text-lg font-bold text-white">
                {inspectedPolicy.title}{" "}
                <span className="text-xs font-normal text-neutral-400">({inspectedPolicy.category})</span>
              </h2>
            </div>
            <button
              onClick={() => setInspectedPolicy(null)}
              className="self-start sm:self-auto p-1.5 rounded-xl bg-[#141414] hover:bg-[#262626] border border-[#262626] text-neutral-400 hover:text-white transition"
              title="Close Chunk Inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {inspectedPolicy.chunks.map((chunk) => (
                <div
                  key={chunk.chunkId}
                  className="p-3.5 rounded-2xl bg-[#141414] border border-[#262626] space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-bold text-[#CAFF33]">
                      Chunk #{chunk.chunkIndex} · Vector ID #{chunk.chunkId}
                    </span>
                    <span className="text-emerald-400 font-semibold">Indexed</span>
                  </div>
                  <p className="text-xs text-neutral-300 leading-relaxed whitespace-pre-wrap">
                    {chunk.content}
                  </p>
                </div>
              ))}
            </div>

            <div>
              <div className="text-xs font-semibold text-neutral-300 mb-2 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#CAFF33]" />
                <span>Vector Constellation (New Chunks Highlighted Green)</span>
              </div>
              <VectorConstellation
                points={vectorPoints}
                highlightDocId={inspectedPolicy.id}
                heightClass="h-[290px]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Live Indexed Policies Table */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl shadow-xl overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[640px]">
          <thead className="bg-[#141414] text-neutral-400 border-b border-[#262626]">
            <tr>
              <th className="p-4 font-semibold">Policy Title</th>
              <th className="p-4 font-semibold">Category</th>
              <th className="p-4 font-semibold">Source File</th>
              <th className="p-4 font-semibold">Chunks</th>
              <th className="p-4 font-semibold">Status</th>
              <th className="p-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#262626] text-neutral-300">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-neutral-500">
                  Loading vector store policies...
                </td>
              </tr>
            ) : policies.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-neutral-500">
                  No policies indexed yet. Add a policy above so users can query it in the AI Chatbot.
                </td>
              </tr>
            ) : (
              policies.map((p) => (
                <tr key={p.id} className="hover:bg-[#222222] transition">
                  <td className="p-4 font-bold text-white">{p.title}</td>
                  <td className="p-4 text-neutral-400">{p.category}</td>
                  <td className="p-4 font-mono text-[11px] text-neutral-400">{p.filename}</td>
                  <td className="p-4 text-white font-mono">{p.chunkCount}</td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center space-x-1 border ${
                        p.isActive
                          ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                          : "bg-[#141414] text-neutral-500 border-[#262626]"
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{p.isActive ? "ACTIVE" : "INACTIVE"}</span>
                    </span>
                  </td>
                  <td className="p-4 text-right space-x-2">
                    <button
                      onClick={() => inspectPolicyChunks(p.id, false)}
                      className="p-1.5 text-neutral-400 hover:text-[#CAFF33] transition"
                      title="View Chunks & Vector Stars"
                    >
                      <Layers className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleToggleActive(p)}
                      className="p-1.5 text-neutral-400 hover:text-[#CAFF33] transition"
                      title={p.isActive ? "Deactivate from Chatbot" : "Publish to Chatbot"}
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(p.id)}
                      className="p-1.5 text-neutral-500 hover:text-red-400 transition"
                      title="Delete Policy"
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
