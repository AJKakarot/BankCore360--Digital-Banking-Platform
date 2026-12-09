"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Sparkles,
  BookOpen,
  RefreshCw,
  Copy,
  Check,
  ArrowUp,
  FileText,
  X,
  PanelRightOpen
} from "lucide-react";
import {
  askAiAssistant,
  fetchAiVectors,
  getActiveUser,
  AiChatResponse,
  SourceCitation,
  VectorPoint
} from "@/lib/api";
import VectorConstellation from "@/components/VectorConstellation";

const SUGGESTED_QUESTIONS = [
  {
    title: "Required Loan Documents",
    desc: "PAN, Aadhaar, salary slips & bank proofs",
    query: "What documents are required to apply for a loan?",
  },
  {
    title: "Loan Eligibility & Salary",
    desc: "Minimum income & FOIR debt ratio policy",
    query: "What is the minimum monthly salary and FOIR requirement for loan eligibility?",
  },
  {
    title: "Interest Rates & EMI",
    desc: "Reducing-balance rates across loan products",
    query: "What are the interest rates for Personal, Home, and Education loans?",
  },
  {
    title: "Checker & Manager Approval",
    desc: "How document verification and loan sanction works",
    query: "How does Checker document verification and Manager approval work?",
  },
];

interface MessageItem {
  id: string;
  sender: "user" | "assistant";
  text: string;
  data?: AiChatResponse;
  timestamp: string;
  isTyping?: boolean;
}

function renderCleanInline(text: string): React.ReactNode[] {
  const cleaned = text.replace(/\*\s+\*/g, "").replace(/\*\*\*/g, "**");
  const regex = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      const raw = cleaned.substring(lastIndex, match.index).replace(/\*/g, "");
      if (raw) parts.push(raw);
    }
    if (match[2]) {
      parts.push(
        <strong key={`b-${key++}`} className="font-semibold text-white">
          {match[2].trim()}
        </strong>
      );
    } else if (match[3]) {
      parts.push(
        <span key={`i-${key++}`} className="text-[#CAFF33] font-medium">
          {match[3].trim()}
        </span>
      );
    } else if (match[4]) {
      parts.push(
        <code key={`c-${key++}`} className="px-1.5 py-0.5 rounded bg-[#202020] border border-[#2C2C2C] font-mono text-[#CAFF33] text-xs">
          {match[4]}
        </code>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < cleaned.length) {
    const trailing = cleaned.substring(lastIndex).replace(/\*/g, "");
    if (trailing) parts.push(trailing);
  }

  return parts.length > 0 ? parts : [text.replace(/\*/g, "")];
}

function renderCleanMarkdown(content: string) {
  return content.split("\n").map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={`sp-${idx}`} className="h-2" />;

    if (trimmed.startsWith("### ")) {
      return (
        <h4 key={`h3-${idx}`} className="font-bold text-[#CAFF33] text-sm mt-3 mb-1">
          {renderCleanInline(trimmed.replace(/^###\s+/, ""))}
        </h4>
      );
    }
    if (trimmed.startsWith("## ")) {
      return (
        <h3 key={`h2-${idx}`} className="font-bold text-white text-base mt-3.5 mb-1.5 border-b border-[#262626] pb-1">
          {renderCleanInline(trimmed.replace(/^##\s+/, ""))}
        </h3>
      );
    }
    if (/^[\*\-]\s+/.test(trimmed)) {
      return (
        <div key={`li-${idx}`} className="flex items-start space-x-2.5 my-1 pl-1">
          <span className="w-1.5 h-1.5 rounded-full bg-[#CAFF33] mt-2 shrink-0" />
          <span className="text-neutral-200 text-sm leading-relaxed">
            {renderCleanInline(trimmed.replace(/^[\*\-]\s+/, ""))}
          </span>
        </div>
      );
    }
    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (numMatch) {
      return (
        <div key={`num-${idx}`} className="flex items-start space-x-2.5 my-1 pl-1">
          <span className="font-mono text-xs font-bold text-[#CAFF33] mt-0.5 shrink-0 bg-[#1A1A1A] px-1.5 py-0.5 rounded border border-[#2B2B2B]">
            {numMatch[1]}
          </span>
          <span className="text-neutral-200 text-sm leading-relaxed">
            {renderCleanInline(numMatch[2])}
          </span>
        </div>
      );
    }
    return (
      <p key={`p-${idx}`} className="text-neutral-200 text-sm leading-relaxed">
        {renderCleanInline(trimmed)}
      </p>
    );
  });
}

export default function AiAssistantPage() {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [inputQuery, setInputQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedSource, setExpandedSource] = useState<SourceCitation | null>(null);
  const [vectorPoints, setVectorPoints] = useState<VectorPoint[]>([]);
  const [activeQueryPoint, setActiveQueryPoint] = useState<{ x: number; y: number } | null>(null);
  const [activeMatchedChunkIds, setActiveMatchedChunkIds] = useState<number[]>([]);
  const [activeQueryLabel, setActiveQueryLabel] = useState<string>("");
  const [showVectorSlide, setShowVectorSlide] = useState<boolean>(false);
  const [userClosedSlide, setUserClosedSlide] = useState<boolean>(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const user = getActiveUser();
    const token = user?.accessToken || user?.token;
    if (!user || !token) {
      router.replace("/login?redirect=/customer/ai-assistant");
      return;
    }
    setAuthReady(true);
    fetchAiVectors().then((vs) => {
      if (vs?.points) setVectorPoints(vs.points);
    });
  }, [router]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSend = async (overrideQuery?: string) => {
    const query = (overrideQuery ?? inputQuery).trim();
    if (!query || loading) return;

    const userMsg: MessageItem = {
      id: Date.now().toString(),
      sender: "user",
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideQuery) setInputQuery("");
    setLoading(true);
    setExpandedSource(null);

    try {
      const res = await askAiAssistant(query);
      const fullText = res.response || res.answer || "No answer received from the policy assistant.";
      const aiMsgId = (Date.now() + 1).toString();
      const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      setActiveQueryPoint(res.queryPoint ?? null);
      setActiveMatchedChunkIds(res.matchedChunkIds ?? []);
      setActiveQueryLabel(query);
      if (vectorPoints.length === 0) {
        fetchAiVectors().then((vs) => {
          if (vs?.points) setVectorPoints(vs.points);
        });
      }
      if (!userClosedSlide && (res.queryPoint || (res.matchedChunkIds && res.matchedChunkIds.length > 0))) {
        setShowVectorSlide(true);
      }

      setMessages((prev) => [
        ...prev,
        { id: aiMsgId, sender: "assistant", text: "", data: res, timestamp, isTyping: true },
      ]);

      let currentIndex = 0;
      const step = Math.max(2, Math.floor(fullText.length / 45));
      const interval = setInterval(() => {
        currentIndex += step;
        if (currentIndex >= fullText.length) {
          clearInterval(interval);
          setMessages((prev) =>
            prev.map((m) => (m.id === aiMsgId ? { ...m, text: fullText, isTyping: false } : m))
          );
          setLoading(false);
          setTimeout(() => inputRef.current?.focus(), 50);
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId ? { ...m, text: fullText.substring(0, currentIndex) } : m
            )
          );
        }
      }, 15);
    } catch (err: any) {
      const msg = err?.message || "AI Policy Assistant could not be reached. Please try again in a moment.";
      if (msg.toLowerCase().includes("sign in")) {
        router.replace("/login?redirect=/customer/ai-assistant");
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 2).toString(),
          sender: "assistant",
          text: msg,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setLoading(false);
    }
  };

  if (!authReady) {
    return (
      <div className="bg-[#0D0D0D] text-neutral-400 h-[calc(100vh-5rem)] flex items-center justify-center text-xs">
        Checking sign-in session...
      </div>
    );
  }

  return (
    <div className="bg-[#0D0D0D] text-white h-[calc(100vh-5rem)] flex overflow-hidden relative">
      {/* Left Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Main Scroll Area */}
        <main className="flex-1 overflow-y-auto px-4 py-6 scroll-smooth">
          <div className="max-w-3xl mx-auto w-full">
            <div className="flex justify-end items-center gap-2 mb-4">
              <button
                onClick={() => {
                  const next = !showVectorSlide;
                  setShowVectorSlide(next);
                  setUserClosedSlide(!next);
                }}
                className={`text-xs border px-3 py-1.5 rounded-xl flex items-center space-x-1.5 transition ${
                  showVectorSlide
                    ? "bg-[#CAFF33]/15 border-[#CAFF33]/50 text-[#CAFF33]"
                    : "bg-[#1A1A1A] hover:bg-[#252525] border-[#2B2B2B] text-neutral-300"
                }`}
              >
                <PanelRightOpen className="w-3.5 h-3.5 text-[#CAFF33]" />
                <span>Vector Map</span>
              </button>
              {messages.length > 0 && (
                <button
                  onClick={() => {
                    setMessages([]);
                    setExpandedSource(null);
                    setActiveQueryPoint(null);
                    setActiveMatchedChunkIds([]);
                    setActiveQueryLabel("");
                  }}
                  className="text-xs bg-[#1A1A1A] hover:bg-[#252525] border border-[#2B2B2B] text-neutral-300 px-3 py-1.5 rounded-xl flex items-center space-x-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#CAFF33]" />
                  <span>New Chat</span>
                </button>
              )}
            </div>
            {messages.length === 0 ? (
            <div className="min-h-[55vh] flex flex-col items-center justify-center text-center space-y-6 px-2 my-auto">
              <div className="w-14 h-14 rounded-2xl bg-[#CAFF33]/15 text-[#CAFF33] flex items-center justify-center border border-[#CAFF33]/30">
                <Sparkles className="w-7 h-7" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  Ask About Any Bank Policy
                </h2>
                <p className="text-xs sm:text-sm text-neutral-400 max-w-md mx-auto">
                  Every answer is grounded in uploaded BankCore360 policy documents with clickable context chunks.
                </p>
              </div>

              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 text-left">
                {SUGGESTED_QUESTIONS.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(item.query)}
                    className="group p-3.5 rounded-2xl bg-[#141414] hover:bg-[#1A1A1A] border border-[#242424] hover:border-[#CAFF33]/40 transition text-left space-y-1"
                  >
                    <div className="flex items-center space-x-2">
                      <BookOpen className="w-4 h-4 text-[#CAFF33]" />
                      <span className="text-xs font-semibold text-white group-hover:text-[#CAFF33] transition">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 line-clamp-1">{item.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6 pb-4">
              {messages.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"}`}>
                  {m.sender === "user" ? (
                    <div className="max-w-[85%] bg-[#222222] text-white border border-[#303030] rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed">
                      {m.text}
                    </div>
                  ) : (
                    <div className="w-full flex items-start space-x-3 text-sm">
                      <div className="w-7 h-7 rounded-lg bg-[#CAFF33]/15 text-[#CAFF33] flex items-center justify-center border border-[#CAFF33]/30 shrink-0 mt-0.5">
                        <Bot className="w-4 h-4" />
                      </div>

                      <div className="flex-1 space-y-2 text-neutral-200 min-w-0">
                        <div className="flex items-center justify-between pb-1 text-xs">
                          <span className="font-semibold text-white flex items-center space-x-1.5">
                            <span>BankCore360 AI</span>
                            <span className="text-neutral-500">•</span>
                            <span className="text-[#CAFF33] font-mono text-[11px]">Policy RAG</span>
                          </span>

                          {!m.isTyping && (
                            <button
                              onClick={() => handleCopy(m.text, m.id)}
                              className="text-neutral-500 hover:text-white p-1 rounded transition"
                              title="Copy response"
                            >
                              {copiedId === m.id ? (
                                <Check className="w-3.5 h-3.5 text-[#CAFF33]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>

                        <div className="space-y-1">
                          {renderCleanMarkdown(m.text)}
                          {m.isTyping && (
                            <span className="inline-block w-2 h-4 bg-[#CAFF33] ml-1 animate-pulse align-middle" />
                          )}
                        </div>

                        {/* Context Chips (VectorDB style: click chip to inspect retrieved chunk) */}
                        {m.data?.sources && m.data.sources.length > 0 && !m.isTyping && (
                          <div className="pt-2 mt-2 border-t border-[#202020] space-y-2">
                            <span className="text-[10px] uppercase font-bold text-neutral-400 tracking-wider block">
                              Retrieved Context Chips (click to inspect):
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {m.data.sources.map((s, idx) => (
                                <button
                                  type="button"
                                  key={"src-" + idx}
                                  onClick={() =>
                                    setExpandedSource(
                                      expandedSource?.excerpt === s.excerpt &&
                                        expandedSource?.documentName === s.documentName
                                        ? null
                                        : s
                                    )
                                  }
                                  className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-[#161616] hover:bg-[#222222] border border-[#2B2B2B] hover:border-[#CAFF33]/50 text-[10px] font-mono text-[#CAFF33] transition"
                                >
                                  <FileText className="w-3 h-3" />
                                  <span>{s.documentName || s.documentTitle || "Policy"}</span>
                                  {typeof s.similarityScore === "number" && (
                                    <span className="text-neutral-400">
                                      ({Math.round(s.similarityScore * 100)}%)
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>

                            {expandedSource && (
                              <div className="p-3 rounded-xl bg-[#161616] border border-[#CAFF33]/30 text-xs text-neutral-300 space-y-1">
                                <div className="text-[11px] font-bold text-[#CAFF33]">
                                  {expandedSource.documentName || expandedSource.documentTitle} —{" "}
                                  {expandedSource.policyCategory}
                                </div>
                                <p className="leading-relaxed whitespace-pre-wrap">
                                  {expandedSource.content || expandedSource.excerpt}
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {m.data?.disclaimer && !m.isTyping && (
                          <p className="text-[10px] text-neutral-500 italic mt-1">{m.data.disclaimer}</p>
                        )}
                      </div>
                    </div>
                  )}
                  <span className="text-[10px] text-neutral-600 mt-1 px-2">{m.timestamp}</span>
                </div>
              ))}
            </div>
          )}

          {loading && !messages.some((m) => m.isTyping) && (
            <div className="flex items-center space-x-3 text-neutral-400 text-xs py-2">
              <div className="w-7 h-7 rounded-lg bg-[#CAFF33]/15 text-[#CAFF33] flex items-center justify-center border border-[#CAFF33]/30 shrink-0">
                <Bot className="w-4 h-4 animate-spin" />
              </div>
              <span className="animate-pulse">Searching vector store &amp; generating grounded answer...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </main>

        {/* Pinned Input Bar */}
        <footer className="shrink-0 px-4 py-3 sm:pb-4 sm:pt-2 bg-[#0D0D0D] border-t border-[#1F1F1F] z-10">
          <div className="max-w-3xl mx-auto w-full space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="relative flex items-center rounded-2xl bg-[#161616] border border-[#2B2B2B] focus-within:border-[#CAFF33]/70 transition"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputQuery}
                disabled={loading}
                onChange={(e) => setInputQuery(e.target.value)}
                placeholder="Ask any question about loan policies, documents, eligibility, or interest rates..."
                className="w-full px-4 py-3.5 bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none disabled:opacity-50 pr-12"
              />
              <button
                type="submit"
                disabled={loading || !inputQuery.trim()}
                className="absolute right-2.5 p-2 rounded-xl bg-[#CAFF33] hover:bg-[#b8eb2a] text-black transition active:scale-95 disabled:opacity-20 shadow-md"
                title="Send message"
              >
                <ArrowUp className="w-4 h-4 stroke-[2.5]" />
              </button>
            </form>
          </div>
        </footer>
      </div>

      {/* Collapsible 2D Semantic Star-Map Side Slide */}
      {showVectorSlide && (
        <aside className="absolute inset-y-0 right-0 z-30 w-full sm:w-[360px] lg:static lg:w-[390px] border-l border-[#262626] bg-[#121212] p-4 overflow-y-auto shrink-0 flex flex-col gap-3 shadow-2xl lg:shadow-none">
          <div className="flex items-center justify-between border-b border-[#222222] pb-2.5">
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#CAFF33]" />
                <span>2D Semantic Vector Constellation</span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Query vector star &amp; matched policy chunks
              </p>
            </div>
            <button
              onClick={() => {
                setShowVectorSlide(false);
                setUserClosedSlide(true);
              }}
              className="p-1.5 rounded-lg bg-[#1C1C1C] hover:bg-[#262626] text-neutral-400 hover:text-white transition"
              title="Close Vector Map"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <VectorConstellation
            points={vectorPoints}
            matchedChunkIds={activeMatchedChunkIds}
            queryPoint={activeQueryPoint}
            queryLabel={activeQueryLabel}
            heightClass="h-[290px]"
          />
        </aside>
      )}
    </div>
  );
}
