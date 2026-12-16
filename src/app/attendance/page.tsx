"use client";

import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { CRMContext } from "@/components/layout/RootShell";
import { AddPersonModal } from "@/components/people/AddPersonModal";
import { Modal } from "@/components/common/Modal";
import { Search, UserPlus, FileText, Share2, Copy, Check, TableProperties, Plus } from "lucide-react";

type Filter = "ALL" | "PRESENT" | "ABSENT" | "UNMARKED";

const STORAGE_KEY = "chandkheda_attendance_selection";
const istDay = (d: Date) => new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const fmtDate = (d: string | Date) =>
  new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

/**
 * Attendance: pick course & batch -> search, devotee list, add contact,
 * present / absent counts, and a shareable report. Only the selected batch's data is shown.
 */
export default function AttendancePage() {
  const { courses, loadingCourses, selectedCourseId: wsCourseId, selectedBatchIds: wsBatchIds } = useWorkspace();
  const { openPersonModal } = useContext(CRMContext);

  const [courseId, setCourseId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [course, setCourse] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [saving, setSaving] = useState<string | null>(null);
  const [globalResults, setGlobalResults] = useState<any[]>([]);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportScope, setReportScope] = useState<"present" | "both">("present");
  const [copied, setCopied] = useState(false);
  // Call responses for this session: who said Yes and how many they said would come
  const [expected, setExpected] = useState<{ expected: number; yesContacts: number; yes: { personId: string; count: number }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [lastMarked, setLastMarked] = useState<string | null>(null);

  // Initial course/batch: last used here, else the header workspace selection, else the first course
  useEffect(() => {
    if (loadingCourses || courseId || courses.length === 0) return;
    let saved: { courseId?: string; batchId?: string } = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {}
    const pick =
      courses.find((c) => c.id === saved.courseId) ||
      courses.find((c) => c.id === wsCourseId) ||
      courses.find((c) => c.batches.some((b) => b.active !== false)) ||
      courses[0];
    setCourseId(pick.id);
    const bIds = pick.batches.map((b) => b.id);
    setBatchId(
      [saved.batchId, wsBatchIds.length === 1 ? wsBatchIds[0] : undefined].find((id) => id && bIds.includes(id)) ||
        pick.batches.find((b) => b.active !== false)?.id ||
        bIds[0] ||
        ""
    );
  }, [loadingCourses, courses, courseId, wsCourseId, wsBatchIds]);

  const loadCourse = async (id: string, silent = false) => {
    if (!id) return;
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/courses/${id}`);
      const data = await res.json();
      if (res.ok) setCourse(data);
      return res.ok ? data : null;
    } catch (err) {
      console.error(err);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (courseId) loadCourse(courseId);
  }, [courseId]);

  useEffect(() => {
    if (courseId && batchId) localStorage.setItem(STORAGE_KEY, JSON.stringify({ courseId, batchId }));
  }, [courseId, batchId]);

  const batch = course?.batches?.find((b: any) => b.id === batchId) || null;
  const sessions: any[] = batch?.sessions || [];
  const enrollments: any[] = batch?.enrollments || [];

  // Default session: the most recent one on or before today, else the first upcoming
  useEffect(() => {
    if (sessions.length === 0) {
      setSessionId("");
      return;
    }
    if (sessions.some((s) => s.id === sessionId)) return;
    const today = istDay(new Date());
    const past = sessions.filter((s) => istDay(new Date(s.sessionDate)) <= today);
    setSessionId((past.length > 0 ? past[past.length - 1] : sessions[0]).id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId, sessions.length]);

  const session = sessions.find((s) => s.id === sessionId) || null;

  useEffect(() => {
    setExpected(null);
    if (!sessionId) return;
    fetch(`/api/courses/attendance/expected?sessionId=${sessionId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setExpected(d))
      .catch(() => {});
  }, [sessionId]);

  const statusOf = (enr: any): "PRESENT" | "ABSENT" | null =>
    enr.attendances?.find((a: any) => a.sessionId === sessionId)?.status || null;

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    enrollments.forEach((e) => {
      const st = statusOf(e);
      if (st === "PRESENT") present++;
      else if (st === "ABSENT") absent++;
    });
    return { present, absent, unmarked: enrollments.length - present - absent, total: enrollments.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollments, sessionId]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrollments
      .filter((e) => {
        const p = e.person || {};
        if (q && !(p.fullName || "").toLowerCase().includes(q) && !(p.mobile || "").includes(q)) return false;
        const st = statusOf(e);
        if (filter === "PRESENT") return st === "PRESENT";
        if (filter === "ABSENT") return st === "ABSENT";
        if (filter === "UNMARKED") return !st;
        return true;
      })
      .sort((a, b) => (a.person?.fullName || "").localeCompare(b.person?.fullName || ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollments, search, filter, sessionId]);

  // Search contacts not yet in this batch, so they can be added straight away
  useEffect(() => {
    const q = search.trim();
    if (q.length < 2 || !batchId) {
      setGlobalResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/people?query=${encodeURIComponent(q)}`);
        const data = await res.json();
        const inBatch = new Set(enrollments.map((e) => e.personId));
        setGlobalResults((Array.isArray(data) ? data : []).filter((p: any) => !inBatch.has(p.id)).slice(0, 4));
      } catch {
        setGlobalResults([]);
      }
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, batchId, enrollments.length]);

  const mark = async (enr: any, status: "PRESENT" | "ABSENT") => {
    if (!sessionId) return;
    const prev = statusOf(enr);
    if (prev === status) return;
    setSaving(enr.id);
    setError(null);
    // Optimistic update – no page reload
    const apply = (st: string | null) =>
      setCourse((c: any) => ({
        ...c,
        batches: c.batches.map((b: any) =>
          b.id !== batchId
            ? b
            : {
                ...b,
                enrollments: b.enrollments.map((e: any) =>
                  e.id !== enr.id
                    ? e
                    : {
                        ...e,
                        attendances: [
                          ...(e.attendances || []).filter((a: any) => a.sessionId !== sessionId),
                          ...(st ? [{ sessionId, status: st }] : []),
                        ],
                      }
                ),
              }
        ),
      }));
    apply(status);
    try {
      const res = await fetch("/api/courses/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, enrollmentId: enr.id, personId: enr.personId, status }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Could not save");
    } catch (err: any) {
      apply(prev);
      setError(`${enr.person?.fullName}: ${err.message}`);
    } finally {
      setSaving(null);
    }
  };

  // Fast attendance: mark present, then clear the search for the next person
  const quickPresent = async (enr: any) => {
    await mark(enr, "PRESENT");
    setLastMarked(enr.person?.fullName || "Marked");
    setSearch("");
    searchRef.current?.focus();
  };

  // Attendance so far for a member: sessions held up to today vs present
  const today = istDay(new Date());
  const heldSessions = sessions.filter((s) => istDay(new Date(s.sessionDate)) <= today);
  const attendanceSoFar = (enr: any) => {
    const present = heldSessions.filter((s) => enr.attendances?.find((a: any) => a.sessionId === s.id)?.status === "PRESENT").length;
    return { present, held: heldSessions.length };
  };

  const enrollExisting = async (personId: string, markPresent = false) => {
    setEnrollingId(personId);
    try {
      const res = await fetch("/api/courses/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personId, batchId }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Could not add");
      setSearch("");
      setGlobalResults([]);
      const data = await loadCourse(courseId, true);
      if (markPresent && data) {
        const enr = data.batches?.find((b: any) => b.id === batchId)?.enrollments?.find((e: any) => e.personId === personId);
        if (enr) await quickPresent(enr);
      }
      searchRef.current?.focus();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setEnrollingId(null);
    }
  };

  const reportText = useMemo(() => {
    if (!batch || !session) return "";
    const byName = (a: any, b: any) => (a.person?.fullName || "").localeCompare(b.person?.fullName || "");
    const present = enrollments.filter((e) => statusOf(e) === "PRESENT").sort(byName);
    const notPresent = enrollments.filter((e) => statusOf(e) !== "PRESENT").sort(byName);
    const lines = [
      `🙏 *${course?.title || "Course"} – ${batch.batchName}*`,
      `📅 Session ${session.sessionNumber} · ${fmtDate(session.sessionDate)}`,
      `✅ Present: ${counts.present}   ❌ Absent: ${counts.absent + counts.unmarked}   👥 Total: ${counts.total}`,
      ...(expected && expected.yesContacts > 0
        ? [
            `📞 Expected (said Yes on call): ${expected.expected} from ${expected.yesContacts} contact(s)   🙋 Actually came: ${counts.present}`,
          ]
        : []),
      "",
      `*Present (${present.length})*`,
      ...present.map((e, i) => `${i + 1}. ${e.person?.fullName || "—"}`),
    ];
    if (reportScope === "both") {
      lines.push("", `*Absent / not marked (${notPresent.length})*`, ...notPresent.map((e, i) => `${i + 1}. ${e.person?.fullName || "—"}`));
    }
    if (expected && expected.yes.length > 0) {
      const yesIds = new Set(expected.yes.map((y) => y.personId));
      const saidYesAbsent = notPresent.filter((e) => yesIds.has(e.personId || e.person?.id));
      if (saidYesAbsent.length > 0) {
        lines.push("", `*Said Yes but did not come (${saidYesAbsent.length})*`, ...saidYesAbsent.map((e, i) => `${i + 1}. ${e.person?.fullName || "—"}`));
      }
    }
    lines.push("", "Hare Krishna 🙏");
    return lines.join("\n");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, session, enrollments, reportScope, counts, expected]);

  const shareReport = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text: reportText });
        return;
      } catch {
        /* cancelled – fall through to WhatsApp */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(reportText)}`, "_blank");
  };

  const copyReport = async () => {
    await navigator.clipboard.writeText(reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const selectedCourse = courses.find((c) => c.id === courseId);

  return (
    <div className="space-y-3">
      {/* Course & batch selection */}
      <div className="gold-card p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <TableProperties className="w-4 h-4 text-[#D4AF37]" />
          <h2 className="font-serif font-bold text-lg text-[#08415C]">Attendance</h2>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={courseId}
            onChange={(e) => {
              const c = courses.find((x) => x.id === e.target.value);
              setCourseId(e.target.value);
              setBatchId(c?.batches.find((b) => b.active !== false)?.id || c?.batches[0]?.id || "");
              setCourse(null);
            }}
            className="w-full px-2.5 py-2 bg-white border border-[#E5D8B8] rounded-xl text-xs font-semibold text-[#08415C]"
            aria-label="Course"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
          <select
            value={batchId}
            onChange={(e) => setBatchId(e.target.value)}
            className="w-full px-2.5 py-2 bg-white border border-[#E5D8B8] rounded-xl text-xs font-semibold text-[#08415C]"
            aria-label="Batch"
          >
            {(selectedCourse?.batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.batchName}{b.active === false ? " (inactive)" : ""}
              </option>
            ))}
          </select>
        </div>

        {/* Sessions */}
        {sessions.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSessionId(s.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border transition ${
                  s.id === sessionId ? "bg-[#08415C] text-white border-[#08415C]" : "bg-[#FAF8F5] text-stone-700 border-stone-200"
                }`}
              >
                S{s.sessionNumber} · {new Date(s.sessionDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading || loadingCourses ? (
        <div className="py-16 text-center text-xs text-[#78909C]">
          <div className="inline-block animate-spin text-2xl text-[#D4AF37] mb-2">🪷</div>
          <p>Loading batch…</p>
        </div>
      ) : !batch ? (
        <div className="p-6 text-center text-xs text-stone-500 bg-white rounded-xl border border-stone-200">
          No batch found for this course.
        </div>
      ) : (
        <>
          {/* Counts (tap to filter) */}
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {(
              [
                ["PRESENT", "Present", counts.present, "bg-emerald-50 border-emerald-300 text-emerald-800"],
                ["ABSENT", "Absent", counts.absent, "bg-rose-50 border-rose-200 text-rose-800"],
                ["UNMARKED", "Not marked", counts.unmarked, "bg-amber-50 border-amber-200 text-amber-800"],
                ["ALL", "Total", counts.total, "bg-white border-[#E5D8B8] text-[#08415C]"],
              ] as [Filter, string, number, string][]
            ).map(([key, label, n, cls]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`py-1.5 rounded-xl border ${cls} ${filter === key ? "ring-2 ring-[#08415C]/40" : ""}`}
              >
                <div className="text-base font-bold leading-tight">{n}</div>
                <div className="text-[10px] font-semibold">{label}</div>
              </button>
            ))}
          </div>

          {expected && expected.yesContacts > 0 && (
            <div className="text-[11px] text-stone-600 px-1">
              📞 Expected (said Yes): <strong>{expected.expected}</strong> from {expected.yesContacts} contact(s) · 🙋 Came:{" "}
              <strong>{counts.present}</strong>
            </div>
          )}

          {/* Search + add contact + report (stays on top while scrolling) */}
          <div className="sticky top-16 z-10 -mx-1 px-1 py-1.5 bg-[#FAF8F5]/95 backdrop-blur flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#08415C]" />
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setLastMarked(null);
                }}
                onKeyDown={(e) => {
                  // Enter marks the top match present
                  if (e.key === "Enter" && search.trim() && visible.length > 0 && session) {
                    e.preventDefault();
                    quickPresent(visible[0]);
                  }
                }}
                placeholder="Search name or mobile to mark present…"
                className="w-full pl-8 pr-2 py-2 bg-sky-50/60 border border-sky-300 rounded-xl text-xs focus:outline-none focus:border-[#08415C]"
              />
            </div>
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="px-2.5 py-2 bg-[#08415C] text-white rounded-xl text-xs font-bold flex items-center gap-1 shrink-0"
              title="Add a new contact to this batch"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="hidden sm:inline">Add contact</span>
            </button>
            <button
              type="button"
              onClick={() => setIsReportOpen(true)}
              disabled={!session}
              className="px-2.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 disabled:opacity-50"
              title="Generate & share attendance report"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Report</span>
            </button>
          </div>

          {lastMarked && !search && (
            <div className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-800 font-semibold">
              ✓ {lastMarked} marked present — search the next person
            </div>
          )}

          {/* Fast attendance: top match with a big Present button */}
          {search.trim() && session && visible.length > 0 && (() => {
            const enr = visible[0];
            const p = enr.person || {};
            const st = statusOf(enr);
            const so = attendanceSoFar(enr);
            return (
              <div className="p-3 bg-white border-2 border-emerald-300 rounded-2xl shadow-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => openPersonModal(p.id)} className="min-w-0 text-left">
                    <div className="text-sm font-bold text-[#08415C] truncate">{p.fullName}</div>
                    <div className="text-[11px] text-stone-500 font-mono">{p.mobile}</div>
                    <div className="text-[11px] text-stone-600 mt-0.5">
                      Attended {so.present}/{so.held} sessions
                      {st && <span className={st === "PRESENT" ? "text-emerald-700" : "text-rose-700"}> · today: {st === "PRESENT" ? "Present" : "Absent"}</span>}
                    </div>
                  </button>
                  {visible.length > 1 && <span className="text-[10px] text-stone-400 shrink-0">+{visible.length - 1} more below</span>}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={saving === enr.id}
                    onClick={() => quickPresent(enr)}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm disabled:opacity-60"
                  >
                    ✓ Present
                  </button>
                  <button
                    type="button"
                    disabled={saving === enr.id}
                    onClick={() => mark(enr, "ABSENT")}
                    className="px-4 py-2.5 rounded-xl border border-rose-300 text-rose-700 font-bold text-sm"
                  >
                    Absent
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Existing contacts not yet in this batch */}
          {globalResults.length > 0 && (
            <div className="p-2 bg-white border border-sky-200 rounded-xl space-y-1">
              <div className="text-[10px] font-bold text-stone-500 uppercase">Not in this batch yet</div>
              {globalResults.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-1.5 text-xs">
                  <div className="min-w-0 truncate flex-1">
                    <strong className="text-[#08415C]">{p.fullName}</strong>{" "}
                    <span className="text-stone-500 font-mono">{p.mobile}</span>
                    {p.courseEnrollments?.[0]?.batch?.batchName && (
                      <span className="text-stone-400"> · {p.courseEnrollments[0].batch.batchName}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => enrollExisting(p.id)}
                    disabled={enrollingId === p.id}
                    className="px-2 py-1 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-lg text-[11px] font-bold flex items-center gap-0.5 shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    {enrollingId === p.id ? "Adding…" : "Add"}
                  </button>
                  {session && (
                    <button
                      type="button"
                      onClick={() => enrollExisting(p.id, true)}
                      disabled={enrollingId === p.id}
                      className="px-2 py-1 bg-emerald-600 text-white rounded-lg text-[11px] font-bold shrink-0"
                      title="Add to this batch and mark present"
                    >
                      Add + Present
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="p-2 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex justify-between">
              <span>⚠️ {error}</span>
              <button type="button" onClick={() => setError(null)}>✕</button>
            </div>
          )}

          {!session ? (
            <div className="p-6 text-center text-xs text-stone-500 bg-white rounded-xl border border-stone-200">
              This batch has no sessions yet. Add sessions from Courses › Customize Batch.
            </div>
          ) : (
            <div className="bg-white border border-[#E5D8B8] rounded-xl divide-y divide-stone-100">
              {visible.length === 0 ? (
                <div className="p-6 text-center text-xs text-stone-500">No devotees match.</div>
              ) : (
                visible.map((enr) => {
                  const st = statusOf(enr);
                  const p = enr.person || {};
                  return (
                    <div key={enr.id} className="flex items-center gap-2 px-2.5 py-2">
                      <button
                        type="button"
                        onClick={() => openPersonModal(p.id, visible.map((e) => e.personId))}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="text-xs font-bold text-[#08415C] truncate">{p.fullName}</div>
                        <div className="text-[10px] text-stone-500 font-mono">{p.mobile}</div>
                      </button>
                      <div className="flex rounded-lg border border-stone-200 overflow-hidden shrink-0 text-[11px] font-bold">
                        <button
                          type="button"
                          disabled={saving === enr.id}
                          onClick={() => mark(enr, "PRESENT")}
                          className={`px-3 py-1.5 transition ${st === "PRESENT" ? "bg-emerald-600 text-white" : "bg-white text-emerald-700 hover:bg-emerald-50"}`}
                          aria-label={`Mark ${p.fullName} present`}
                        >
                          P
                        </button>
                        <button
                          type="button"
                          disabled={saving === enr.id}
                          onClick={() => mark(enr, "ABSENT")}
                          className={`px-3 py-1.5 border-l border-stone-200 transition ${st === "ABSENT" ? "bg-rose-600 text-white" : "bg-white text-rose-700 hover:bg-rose-50"}`}
                          aria-label={`Mark ${p.fullName} absent`}
                        >
                          A
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}

      {/* Add new contact straight into this batch */}
      <AddPersonModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onPersonAdded={() => loadCourse(courseId, true)}
        initialCourseId={courseId}
        initialBatchId={batchId}
      />

      {/* Report */}
      <Modal isOpen={isReportOpen} onClose={() => setIsReportOpen(false)} title="Attendance report" maxWidth="md">
        <div className="space-y-2.5 text-xs">
          <div className="flex gap-1.5">
            {(
              [
                ["present", "Present only"],
                ["both", "Present + absent"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setReportScope(k)}
                className={`px-2.5 py-1 rounded-lg border font-bold ${
                  reportScope === k ? "bg-[#08415C] text-white border-[#08415C]" : "bg-white text-stone-600 border-stone-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <pre className="whitespace-pre-wrap font-sans p-2.5 bg-[#FAF8F5] border border-[#E5D8B8] rounded-lg max-h-72 overflow-y-auto">
            {reportText}
          </pre>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={copyReport}
              className="px-3 py-1.5 border border-stone-300 rounded-lg font-semibold text-stone-700 flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              onClick={shareReport}
              className="px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg font-bold flex items-center gap-1"
            >
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
