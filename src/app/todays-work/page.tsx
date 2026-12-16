"use client";

import React, { useState, useEffect, useContext, useMemo } from "react";
import Link from "next/link";
import { CRMContext } from "@/components/layout/RootShell";
import { CheckSquare, Phone, PenLine, MessageSquare, CheckCircle2, Repeat, ArrowRight, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const initials = (name: string) =>
  (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

// IST calendar-day key for grouping (Overdue / Today / Upcoming)
const dayKey = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export default function TodaysWorkPage() {
  const { openPersonModal, openCallModal, openWhatsAppModal, refreshTrigger } = useContext(CRMContext);
  const { user } = useAuth();
  const [followups, setFollowups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"TODAY" | "PENDING" | "COMPLETED">("TODAY");
  const [scope, setScope] = useState<"me" | "all">("me");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchFollowups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger, view, scope]);

  const fetchFollowups = async () => {
    setLoading(true);
    try {
      const status = view === "COMPLETED" ? "COMPLETED" : "PENDING";
      const due = view === "TODAY" ? "&due=today" : "";
      const res = await fetch(`/api/followups?status=${status}&scope=${scope}${due}`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      if (view === "COMPLETED") list.sort((a, b) => +new Date(b.completedAt || b.updatedAt) - +new Date(a.completedAt || a.updatedAt));
      setFollowups(list);
      setSelectedIds([]);
    } catch (err) {
      console.error("Error loading followups:", err);
    } finally {
      setLoading(false);
    }
  };

  const markDone = async (ids: string[]) => {
    if (ids.length === 0) return;
    setBusy(true);
    try {
      await fetch("/api/followups", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, status: "COMPLETED" }),
      });
      await fetchFollowups();
    } finally {
      setBusy(false);
    }
  };

  const todayKey = dayKey(new Date());
  const queue = useMemo(() => followups.map((f) => f.person?.id).filter(Boolean), [followups]);
  const allSelected = followups.length > 0 && selectedIds.length === followups.length;
  const toggle = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const copyNumbers = () => {
    const nums = followups
      .filter((f) => selectedIds.includes(f.id))
      .map((f) => `${f.person.fullName} - ${f.person.mobile}`)
      .join("\n");
    navigator.clipboard?.writeText(nums);
    alert(`Copied ${selectedIds.length} contact(s)`);
  };

  const canSeeTeam = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN" || user?.role === "COORDINATOR";

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-lg sm:text-2xl font-serif font-bold text-[#08415C] flex items-center gap-2">
          <CheckSquare className="w-5 h-5 text-[#D4AF37]" />
          Today&apos;s Work
        </h2>
        <Link
          href="/calling-sewa?tab=followups"
          className="text-xs font-semibold text-[#08415C] flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50"
        >
          Open calling desk <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="flex items-center gap-2 flex-wrap text-xs font-semibold">
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E5D8B8] rounded-xl">
          {([
            ["TODAY", "Due today"],
            ["PENDING", "All pending"],
            ["COMPLETED", "Done"],
          ] as const).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3 py-1.5 rounded-lg ${view === v ? "bg-[#08415C] text-white" : "text-[#37474F] hover:bg-[#FAF8F5]"}`}
            >
              {label}
              {view === v && !loading ? ` (${followups.length})` : ""}
            </button>
          ))}
        </div>
        {canSeeTeam && (
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl">
            <button
              type="button"
              onClick={() => setScope("me")}
              className={`px-3 py-1.5 rounded-lg ${scope === "me" ? "bg-white text-[#08415C] shadow-xs" : "text-stone-600"}`}
            >
              Mine
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`px-3 py-1.5 rounded-lg ${scope === "all" ? "bg-white text-[#08415C] shadow-xs" : "text-stone-600"}`}
            >
              Team
            </button>
          </div>
        )}
      </div>

      {/* Select all + bulk actions */}
      {followups.length > 0 && view !== "COMPLETED" && (
        <div className="flex items-center gap-2 flex-wrap text-xs bg-white border border-stone-200 rounded-xl px-3 py-2 sticky top-0 z-20">
          <label className="flex items-center gap-2 font-bold text-stone-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => setSelectedIds(allSelected ? [] : followups.map((f) => f.id))}
              className="w-4 h-4 rounded accent-[#08415C]"
            />
            {selectedIds.length > 0 ? `${selectedIds.length} selected` : "Select all"}
          </label>
          {selectedIds.length > 0 && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => markDone(selectedIds)}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold flex items-center gap-1 disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Mark done
              </button>
              <button type="button" onClick={copyNumbers} className="px-2.5 py-1.5 rounded-lg border border-stone-200 font-semibold">
                Copy numbers
              </button>
              <button type="button" onClick={() => setSelectedIds([])} className="p-1.5 text-stone-400 hover:text-stone-700" title="Clear">
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      )}

      {/* List */}
      <div className="space-y-1.5">
        {loading ? (
          <div className="py-16 text-center text-[#78909C]">
            <div className="inline-block animate-spin text-2xl text-[#D4AF37] mb-2">🪷</div>
            <p>Loading…</p>
          </div>
        ) : followups.length === 0 ? (
          <div className="gold-card p-10 text-center text-xs text-[#78909C]">
            <CheckCircle2 className="w-9 h-9 text-[#00A896] mx-auto mb-2" />
            <h4 className="font-serif font-bold text-base text-[#08415C]">
              {view === "COMPLETED" ? "Nothing completed yet" : "All clear for today!"}
            </h4>
          </div>
        ) : (
          followups.map((task) => {
            const p = task.person || {};
            const k = dayKey(task.dueDate);
            const dueLabel =
              k < todayKey ? "Overdue" : k === todayKey ? "Today" : new Date(task.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
            const labels = [
              ...(p.courseEnrollments || []).map((e: any) => e.batch?.batchName).filter(Boolean),
              ...String(p.tags || "")
                .split(",")
                .map((t: string) => t.trim())
                .filter((t: string) => t && !["male", "female", "other"].includes(t.toLowerCase())),
            ];
            const done = task.status !== "PENDING";
            return (
              <div
                key={task.id}
                className={`px-2 py-2 sm:px-3 rounded-xl border flex items-center gap-2 sm:gap-3 ${
                  done ? "bg-emerald-50/60 border-emerald-200/70" : k < todayKey ? "bg-rose-50/40 border-rose-200" : "bg-white border-stone-200"
                }`}
              >
                {!done && (
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(task.id)}
                    onChange={() => toggle(task.id)}
                    className="w-4 h-4 rounded accent-[#08415C] flex-shrink-0"
                  />
                )}
                <div className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer" onClick={() => openPersonModal(p.id, queue)}>
                  <div className="w-10 h-10 rounded-full bg-[#E0F2F1] text-[#08415C] font-bold text-xs flex items-center justify-center flex-shrink-0">
                    {initials(p.fullName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-[13px] sm:text-sm text-stone-900 truncate">{p.fullName}</span>
                      {labels.slice(0, 2).map((l: string) => (
                        <span
                          key={l}
                          className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] border border-amber-200/60 leading-none truncate max-w-[90px] flex-shrink-0"
                        >
                          {l}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-stone-500 mt-0.5 min-w-0">
                      <span className={`font-semibold flex-shrink-0 ${k < todayKey && !done ? "text-rose-600" : "text-stone-700"}`}>
                        {done ? "✓ Done" : dueLabel}
                      </span>
                      {task.recurWeekday !== null && task.recurWeekday !== undefined && (
                        <span className="flex items-center gap-0.5 text-[#08415C] flex-shrink-0" title="Weekly reminder">
                          <Repeat className="w-2.5 h-2.5" /> {WEEKDAYS[task.recurWeekday]}
                        </span>
                      )}
                      <span className="text-stone-300">·</span>
                      <span className="truncate">{task.remarks || task.type}</span>
                    </div>
                    {scope === "all" && task.volunteer?.name && (
                      <div className="text-[10px] text-stone-400 truncate">Caller: {task.volunteer.name}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <a
                    href={`tel:${p.mobile}`}
                    className="w-8 h-8 rounded-full bg-[#ECFDF5] text-[#059669] flex items-center justify-center border border-emerald-200/60"
                    title="Call"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => openCallModal(p)}
                    className="w-8 h-8 rounded-full bg-[#08415C] text-white flex items-center justify-center"
                    title="Add call response (completes this task)"
                  >
                    <PenLine className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openWhatsAppModal(p)}
                    className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center"
                    title="WhatsApp"
                  >
                    <MessageSquare className="w-3.5 h-3.5 fill-current" />
                  </button>
                  {!done && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => markDone([task.id])}
                      className="w-8 h-8 rounded-full text-[#00A896] hover:bg-emerald-50 flex items-center justify-center"
                      title="Mark done"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
