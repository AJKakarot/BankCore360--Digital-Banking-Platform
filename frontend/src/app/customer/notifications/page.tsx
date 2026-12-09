"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCheck, Clock, RefreshCw, Inbox, CheckCircle2, XCircle, ShieldCheck, ArrowRight } from "lucide-react";
import {
  NotificationItem,
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  getActiveUser
} from "@/lib/api";
import { toast } from "@/components/ui/Toast";

export default function NotificationsPage() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const live = await fetchNotifications();
      setNotifications(live || []);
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
    loadNotifications();
  }, [router]);

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, readStatus: true })));
    await markAllNotificationsAsRead();
    toast.success("All Caught Up!", "All notifications marked as read");
  };

  const handleMarkSingleRead = async (id: number) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, readStatus: true } : n))
    );
    await markNotificationAsRead(id);
  };

  const unreadCount = notifications.filter((n) => !n.readStatus).length;

  const getBadgeStyle = (item: NotificationItem) => {
    const type = (item.notificationType || "").toUpperCase();
    const title = (item.title || "").toLowerCase();
    if (type.includes("APPROVED") || title.includes("accepted") || title.includes("approved")) {
      return {
        label: "ACCEPTED",
        classes: "bg-emerald-500/20 text-emerald-400 border-emerald-500/40",
        icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
      };
    }
    if (type.includes("VERIFIED") || title.includes("verified")) {
      return {
        label: "VERIFIED",
        classes: "bg-[#CAFF33]/15 text-[#CAFF33] border-[#CAFF33]/40",
        icon: <ShieldCheck className="w-4 h-4 text-[#CAFF33] shrink-0" />,
      };
    }
    if (type.includes("REJECTED") || title.includes("rejected")) {
      return {
        label: "REJECTED",
        classes: "bg-red-500/20 text-red-400 border-red-500/40",
        icon: <XCircle className="w-4 h-4 text-red-400 shrink-0" />,
      };
    }
    return {
      label: "UPDATE",
      classes: "bg-[#262626] text-neutral-300 border-[#333333]",
      icon: <Clock className="w-4 h-4 text-neutral-400 shrink-0" />,
    };
  };

  return (
    <div className="bg-[#141414] text-white space-y-6 py-4 sm:py-6 px-3.5 sm:px-6 lg:px-8 max-w-4xl mx-auto min-h-[80vh] animate-fade-in">
      {/* Header */}
      <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 bg-[#262626] border border-[#333333] px-3 py-1 rounded-full text-[11px] font-semibold text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#CAFF33] animate-pulse"></span>
            <span>Loan Verification &amp; Decision Alerts</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-3">
            Notifications
            {unreadCount > 0 && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#CAFF33] text-black font-semibold">
                {unreadCount} new
              </span>
            )}
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400">
            Live updates when Checker verifies your documents and Manager approves your loan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={loadNotifications}
            disabled={loading}
            className="p-2.5 rounded-full bg-[#262626] border border-[#333333] hover:border-[#CAFF33] text-neutral-300 hover:text-white transition disabled:opacity-50"
            title="Refresh notifications"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#CAFF33]" : ""}`} />
          </button>

          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="px-4 py-2 rounded-full bg-[#CAFF33] hover:bg-[#b8eb2a] text-black font-bold text-xs flex items-center space-x-1.5 transition"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark All Read</span>
            </button>
          )}
        </div>
      </div>

      {/* Feed */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl p-10 text-center text-xs text-neutral-400">
            Loading your notifications...
          </div>
        ) : notifications.length === 0 ? (
          <div className="bg-[#1C1C1C] border border-[#262626] rounded-2xl p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#262626] text-[#CAFF33] flex items-center justify-center mx-auto">
              <Inbox className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-white">No Notifications Yet</h3>
              <p className="text-xs text-neutral-400 max-w-md mx-auto">
                Apply for a loan and upload your documents. You will get notified here as soon as Checker verifies and Manager approves.
              </p>
            </div>
            <Link
              href="/customer/apply"
              className="inline-flex items-center space-x-1.5 px-5 py-2.5 rounded-full bg-[#CAFF33] text-black text-xs font-bold"
            >
              <span>Apply for Loan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          notifications.map((item) => {
            const badge = getBadgeStyle(item);
            return (
              <div
                key={item.id}
                onClick={() => !item.readStatus && handleMarkSingleRead(item.id)}
                className={`p-5 rounded-2xl border transition cursor-pointer ${
                  item.readStatus
                    ? "bg-[#181818] border-[#242424] opacity-80"
                    : "bg-[#1C1C1C] border-[#CAFF33]/40 shadow-lg"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start space-x-3">
                    <div className="mt-0.5">{badge.icon}</div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-white">{item.title}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.classes}`}>
                          {badge.label}
                        </span>
                        {!item.readStatus && (
                          <span className="w-2 h-2 rounded-full bg-[#CAFF33]" title="Unread" />
                        )}
                      </div>
                      <p className="text-xs text-neutral-300 leading-relaxed">{item.message}</p>
                      <div className="flex items-center space-x-3 text-[10px] text-neutral-500 font-mono pt-1">
                        {item.relatedReference && <span>Ref: {item.relatedReference}</span>}
                        <span>{new Date(item.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
