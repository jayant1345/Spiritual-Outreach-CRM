"use client";

import React, { useState, useEffect, useContext } from "react";
import { CRMContext } from "@/components/layout/RootShell";
import Modal from "@/components/common/Modal";
import ImportExportModal from "@/components/people/ImportExportModal";
import {
  Users,
  Search,
  Filter,
  Plus,
  PhoneCall,
  MessageSquare,
  FileSpreadsheet,
  MapPin,
  Eye,
  CheckSquare,
  UserCheck,
  Send,
  X,
  ArrowRight,
  Download,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import * as XLSX from "xlsx";
import { LIFECYCLE_STAGES, normalizeStage, STAGE_BADGE_CLASSES } from "@/lib/lifecycle";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest added" },
  { value: "oldest", label: "Oldest added" },
  { value: "name_asc", label: "Name A → Z" },
  { value: "name_desc", label: "Name Z → A" },
  { value: "last_call", label: "Recently called" },
  { value: "batch", label: "Batch" },
];

const HIDDEN_TAGS = ["male", "female", "other"];
const splitTags = (raw?: string | null): string[] =>
  (raw || "")
    .split(",")
    .map((t) => t.replace(/^calling batch:\s*/i, "").trim())
    .filter((t) => t && !HIDDEN_TAGS.includes(t.toLowerCase()));

const batchLabel = (e: any) =>
  `${(e.course?.title || "").split("—")[0].trim()}${e.batch?.batchName ? ` › ${e.batch.batchName}` : ""}`;

export default function PeoplePage() {
  const { openPersonModal, openCallModal, openWhatsAppModal, openAddPersonModal, refreshTrigger } = useContext(CRMContext);
  const { hasPermission } = useAuth();

  const [rawPeople, setPeople] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStage, setSelectedStage] = useState("ALL");
  const [selectedBatchId, setSelectedBatchId] = useState("ALL");
  const [selectedTag, setSelectedTag] = useState("ALL");
  const [sortBy, setSortBy] = useState("newest");
  const [selectedVolunteer, setSelectedVolunteer] = useState("ALL");
  const [batchOptions, setBatchOptions] = useState<{ id: string; label: string }[]>([]);
  // Members section: active members vs Inactive / Well Wishers (kept separately)
  const [memberView, setMemberView] = useState<"active" | "inactive">("active");
  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Bulk action states
  const [bulkVolunteerId, setBulkVolunteerId] = useState("");
  const [bulkStage, setBulkStage] = useState("");
  const [bulkActionProcessing, setBulkActionProcessing] = useState(false);
  const [bulkTag, setBulkTag] = useState("");

  // Auto Split & Distribute States
  const [isDistributeModalOpen, setIsDistributeModalOpen] = useState(false);
  const [selectedVolunteersForSplit, setSelectedVolunteersForSplit] = useState<string[]>([]);
  const [distributeBatchTag, setDistributeBatchTag] = useState("");
  const [distributeAlert, setDistributeAlert] = useState<string | null>(null);

  useEffect(() => {
    fetchPeople();
    fetchVolunteers();
  }, [refreshTrigger, searchQuery, selectedStage, selectedBatchId, selectedVolunteer, memberView]);

  // Course › Batch options for the batch filter
  useEffect(() => {
    fetch("/api/courses")
      .then((r) => r.json())
      .then((data) => {
        if (!Array.isArray(data)) return;
        const opts: { id: string; label: string }[] = [];
        data.forEach((c: any) =>
          (c.batches || []).forEach((b: any) =>
            opts.push({ id: b.id, label: `${(c.title || "").split("—")[0].trim()} › ${b.batchName}` })
          )
        );
        setBatchOptions(opts);
      })
      .catch(console.error);
  }, []);

  const fetchPeople = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append("query", searchQuery);
      if (selectedStage !== "ALL") params.append("stage", selectedStage);
      if (selectedBatchId !== "ALL") params.append("batchIds", selectedBatchId);
      if (selectedVolunteer !== "ALL") params.append("volunteerId", selectedVolunteer);
      params.append("status", memberView);

      const res = await fetch(`/api/people?${params.toString()}`);
      const data = await res.json();
      setPeople(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error fetching people:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchVolunteers = async () => {
    try {
      const res = await fetch("/api/volunteers");
      const data = await res.json();
      if (Array.isArray(data)) setVolunteers(data);
    } catch (err) {
      console.error(err);
    }
  };

  // Tag / label options come from the loaded members; tag filter and sort run here
  const tagOptions = React.useMemo(() => {
    const seen = new Map<string, string>();
    rawPeople.forEach((p) => splitTags(p.tags).forEach((t) => {
      const k = t.toLowerCase();
      if (!seen.has(k)) seen.set(k, t);
    }));
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [rawPeople]);

  const people = React.useMemo(() => {
    const tagKey = selectedTag.toLowerCase();
    const list =
      selectedTag === "ALL"
        ? [...rawPeople]
        : rawPeople.filter((p) => splitTags(p.tags).some((t) => t.toLowerCase() === tagKey));
    const lastCall = (p: any) => (p.callLogs?.[0]?.createdAt ? new Date(p.callLogs[0].createdAt).getTime() : 0);
    const firstBatch = (p: any) => (p.courseEnrollments?.[0] ? batchLabel(p.courseEnrollments[0]) : "~");
    list.sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case "name_asc":
          return (a.fullName || "").localeCompare(b.fullName || "");
        case "name_desc":
          return (b.fullName || "").localeCompare(a.fullName || "");
        case "last_call":
          return lastCall(b) - lastCall(a);
        case "batch":
          return firstBatch(a).localeCompare(firstBatch(b)) || (a.fullName || "").localeCompare(b.fullName || "");
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
    return list;
  }, [rawPeople, selectedTag, sortBy]);

  const activeFilterCount =
    [selectedStage, selectedBatchId, selectedTag, selectedVolunteer].filter((v) => v !== "ALL").length +
    (sortBy !== "newest" ? 1 : 0);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(people.map((p) => p.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Bulk Actions
  const handleBulkAssignVolunteer = async () => {
    if (!bulkVolunteerId || selectedIds.length === 0) return;
    setBulkActionProcessing(true);
    try {
      await fetch("/api/people/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selectedIds,
          action: "ASSIGN_VOLUNTEER",
          value: bulkVolunteerId,
        }),
      });
      setSelectedIds([]);
      fetchPeople();
    } catch (err) {
      console.error(err);
    } finally {
      setBulkActionProcessing(false);
    }
  };

  const handleBulkTags = async (action: "ADD_TAGS" | "REMOVE_TAGS") => {
    const value = bulkTag.trim();
    if (!value || selectedIds.length === 0) return;
    setBulkActionProcessing(true);
    try {
      const res = await fetch("/api/people/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, action, value }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Could not update labels");
        return;
      }
      setBulkTag("");
      setSelectedIds([]);
      fetchPeople();
    } catch (err) {
      console.error(err);
    } finally {
      setBulkActionProcessing(false);
    }
  };

  const handleBulkChangeStatus = async () => {
    if (!bulkStage || selectedIds.length === 0) return;
    setBulkActionProcessing(true);
    try {
      await fetch("/api/people/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selectedIds,
          action: "CHANGE_STATUS",
          value: bulkStage,
        }),
      });
      setSelectedIds([]);
      fetchPeople();
    } catch (err) {
      console.error(err);
    } finally {
      setBulkActionProcessing(false);
    }
  };

  const handleAutoDistributeLeads = async () => {
    if (selectedIds.length === 0 || selectedVolunteersForSplit.length === 0) return;
    setBulkActionProcessing(true);
    try {
      const res = await fetch("/api/people/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selectedIds,
          action: "DISTRIBUTE_VOLUNTEERS",
          value: selectedVolunteersForSplit,
          batchTag: distributeBatchTag.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setIsDistributeModalOpen(false);
        setDistributeAlert(
          `Successfully distributed ${selectedIds.length} leads equally across ${selectedVolunteersForSplit.length} callers!${distributeBatchTag ? ` (Batch: ${distributeBatchTag})` : ""}`
        );
        setTimeout(() => setDistributeAlert(null), 6000);
        setSelectedIds([]);
        setSelectedVolunteersForSplit([]);
        setDistributeBatchTag("");
        fetchPeople();
        fetchVolunteers();
      }
    } catch (err) {
      console.error("Distribution error:", err);
    } finally {
      setBulkActionProcessing(false);
    }
  };

  // Instant Filtered Export (Docx Section 1.8 & 1.10)
  const handleExportFiltered = () => {
    const exportData = people.map((p, idx) => ({
      "Sr No": idx + 1,
      "Full Name": p.fullName,
      "Mobile Number": p.mobile,
      "WhatsApp Number": p.whatsappNumber || p.mobile,
      "Area / Locality": p.area || "",
      "Profession": p.profession || "",
      "Source": p.source || "",
      "Status / Stage": p.stage || "",
      "Assigned Calling Sewak": p.assignedVolunteer?.name || "Unassigned",
      "Relationship Steward": p.relationshipVolunteer?.name || "Unassigned",
      "Daily Japa Rounds": p.japaDailyRounds || 0,
      "Notes": p.notes || "",
      "Registered Date": new Date(p.createdAt).toLocaleDateString("en-IN"),
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Filtered Members");

    XLSX.writeFile(
      workbook,
      `Chandkheda_Members_Export_${new Date().toISOString().split("T")[0]}.xlsx`
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header & Main Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#08415C] flex items-center gap-2">
            <Users className="w-5 h-5 sm:w-6 sm:h-6 text-[#D4AF37]" />
            Members & Devotee Directory
          </h2>
          <p className="text-[11px] sm:text-xs text-[#78909C] mt-0.5">
            Central unified member directory across multiple courses, calling activities, and seva
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          {hasPermission("devotees:export") && (
            <button
              onClick={() => setIsImportExportOpen(true)}
              className="px-3 py-1.5 sm:py-2 bg-white border border-[#E5D8B8] hover:border-[#D4AF37] text-xs font-semibold text-[#08415C] rounded-xl shadow-xs flex items-center gap-1.5 transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#00A896]" />
              <span>Import / Export</span>
            </button>
          )}

          {hasPermission("devotees:create") && (
            <button
              onClick={openAddPersonModal}
              className="px-3.5 py-1.5 sm:py-2 bg-[#08415C] hover:bg-[#063349] text-white text-xs font-bold rounded-xl border border-[#D4AF37]/50 shadow-gold flex items-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>+ Add New Members</span>
            </button>
          )}
        </div>
      </div>

      {/* Alert Banner for Distribution */}
      {distributeAlert && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs text-emerald-800 flex items-center justify-between shadow-xs animate-fadeIn">
          <div className="flex items-center gap-2">
            <span className="text-base">✨</span>
            <span className="font-semibold">{distributeAlert}</span>
          </div>
          <button
            onClick={() => setDistributeAlert(null)}
            className="text-stone-400 hover:text-stone-600 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active members / Inactive & Well Wishers switch */}
      <div className="flex items-center gap-1.5 text-xs font-bold">
        <button
          type="button"
          onClick={() => {
            setMemberView("active");
            setSelectedIds([]);
          }}
          className={`px-3 py-1.5 rounded-xl border transition ${
            memberView === "active" ? "bg-[#08415C] text-white border-[#08415C]" : "bg-white text-stone-700 border-stone-200"
          }`}
        >
          Active Members
        </button>
        <button
          type="button"
          onClick={() => {
            setMemberView("inactive");
            setSelectedIds([]);
          }}
          className={`px-3 py-1.5 rounded-xl border transition ${
            memberView === "inactive" ? "bg-stone-700 text-white border-stone-700" : "bg-white text-stone-700 border-stone-200"
          }`}
        >
          🌙 Inactive / Well Wishers
        </button>
      </div>

      {/* Multi-Dimensional Filter Control Bar */}
      <div className="gold-card p-3 sm:p-4 space-y-3 shadow-xs">
        {/* Search Bar & Mobile Filter Button */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#78909C]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, area..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-[#E5D8B8] rounded-xl text-xs text-[#0B192C] focus:outline-none focus:border-[#08415C]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowMobileFilters(!showMobileFilters)}
            className={`sm:hidden px-3 py-2 border rounded-xl text-xs font-semibold flex items-center gap-1.5 transition flex-shrink-0 ${
              activeFilterCount > 0 || showMobileFilters
                ? "bg-[#08415C] text-white border-[#08415C]"
                : "bg-white text-stone-700 border-[#E5D8B8]"
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 rounded-full bg-[#D4AF37] text-[#08415C] text-[10px] font-bold">{activeFilterCount}</span>
            )}
          </button>
        </div>

        {/* Filters: status / batch / tag-label / caller + sort (always visible on tablet/desktop, toggle on mobile) */}
        <div className={`${showMobileFilters ? "grid" : "hidden sm:grid"} grid-cols-2 lg:grid-cols-5 gap-2 pt-1 border-t sm:border-t-0 border-[#E5D8B8]/50`}>
          <select
            value={selectedStage}
            onChange={(e) => setSelectedStage(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-[#E5D8B8] rounded-xl text-xs text-[#0B192C] focus:outline-none focus:border-[#08415C]"
            aria-label="Filter by status"
          >
            <option value="ALL">All statuses</option>
            {LIFECYCLE_STAGES.filter((st) =>
              memberView === "inactive" ? ["Well Wisher", "Inactive"].includes(st) : !["Well Wisher", "Inactive"].includes(st)
            ).map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          <select
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-[#E5D8B8] rounded-xl text-xs text-[#0B192C] focus:outline-none focus:border-[#08415C]"
            aria-label="Filter by batch"
          >
            <option value="ALL">All batches</option>
            {batchOptions.map((b) => (
              <option key={b.id} value={b.id}>{b.label}</option>
            ))}
          </select>

          <select
            value={selectedTag}
            onChange={(e) => setSelectedTag(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-[#E5D8B8] rounded-xl text-xs text-[#0B192C] focus:outline-none focus:border-[#08415C]"
            aria-label="Filter by tag or label"
          >
            <option value="ALL">All tags / labels</option>
            {tagOptions.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            value={selectedVolunteer}
            onChange={(e) => setSelectedVolunteer(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-[#E5D8B8] rounded-xl text-xs text-[#0B192C] focus:outline-none focus:border-[#08415C]"
            aria-label="Filter by caller"
          >
            <option value="ALL">All callers</option>
            <option value="UNASSIGNED">⚠️ Unassigned</option>
            {volunteers.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-[#FAF8F5] border border-[#E5D8B8] rounded-xl text-xs font-semibold text-[#08415C] focus:outline-none focus:border-[#08415C] col-span-2 lg:col-span-1"
            aria-label="Sort members"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>Sort: {o.label}</option>
            ))}
          </select>
        </div>

        {/* Filter Summary Bar */}
        <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#E5D8B8]/50 flex-wrap gap-2">
          <span className="text-[#78909C] flex items-center gap-2">
            <span>
              Showing <strong>{people.length}</strong> matching members
            </span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStage("ALL");
                  setSelectedBatchId("ALL");
                  setSelectedTag("ALL");
                  setSelectedVolunteer("ALL");
                  setSortBy("newest");
                }}
                className="text-[11px] font-bold text-rose-600 hover:underline"
              >
                Clear filters
              </button>
            )}
          </span>

          <div className="flex items-center gap-2">
            {hasPermission("devotees:export") && people.length > 0 && (
              <button
                type="button"
                onClick={handleExportFiltered}
                className="text-[11px] font-bold text-[#08415C] hover:underline flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Filtered List ({people.length})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Floating / Sticky Bulk Action Bar (Docx Section 1.10) */}
      {selectedIds.length > 0 && (
        <div className="p-3 bg-[#08415C] text-white rounded-2xl shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 animate-fadeIn border border-[#D4AF37]/50">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="w-5 h-5 rounded-full bg-[#D4AF37] text-[#08415C] flex items-center justify-center text-[11px]">
              {selectedIds.length}
            </span>
            <span>Members Selected for Bulk Action</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
            {/* Assign Volunteer */}
            {hasPermission("calling:assign") && (
              <div className="flex items-center gap-1">
                <select
                  value={bulkVolunteerId}
                  onChange={(e) => setBulkVolunteerId(e.target.value)}
                  className="bg-white text-stone-800 text-[11px] p-1.5 rounded-lg outline-none font-semibold"
                >
                  <option value="">Assign Caller...</option>
                  {volunteers.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!bulkVolunteerId || bulkActionProcessing}
                  onClick={handleBulkAssignVolunteer}
                  className="px-2.5 py-1.5 bg-[#D4AF37] text-[#08415C] rounded-lg text-[11px] font-bold disabled:opacity-60 hover:bg-[#bfa22f]"
                >
                  Apply
                </button>
              </div>
            )}

            {/* 1-Click Auto Split & Distribute */}
            {hasPermission("calling:assign") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedVolunteersForSplit([]);
                  setIsDistributeModalOpen(true);
                }}
                className="px-3 py-1.5 bg-[#00A896] hover:bg-[#028090] text-white rounded-lg text-[11px] font-bold shadow-xs flex items-center gap-1.5 transition"
                title="Split selected leads equally across multiple callers with round-robin"
              >
                <span>⚡ Auto Split & Distribute</span>
              </button>
            )}

            {/* Change Status */}
            {hasPermission("devotees:edit") && (
              <div className="flex items-center gap-1">
                <select
                  value={bulkStage}
                  onChange={(e) => setBulkStage(e.target.value)}
                  className="bg-white text-stone-800 text-[11px] p-1.5 rounded-lg outline-none font-semibold"
                >
                  <option value="">Set Status...</option>
                  {LIFECYCLE_STAGES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!bulkStage || bulkActionProcessing}
                  onClick={handleBulkChangeStatus}
                  className="px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg text-[11px] font-bold disabled:opacity-60 hover:bg-emerald-700"
                >
                  Update
                </button>
              </div>
            )}

            {/* Add / remove a label or tag */}
            {hasPermission("devotees:edit") && (
              <div className="flex items-center gap-1">
                <input
                  list="bulk-tag-options"
                  value={bulkTag}
                  onChange={(e) => setBulkTag(e.target.value)}
                  placeholder="Label / tag…"
                  className="bg-white text-stone-800 text-[11px] p-1.5 rounded-lg outline-none font-semibold w-28"
                />
                <datalist id="bulk-tag-options">
                  {Array.from(new Set(["Youth", "Chairman", "Senior Citizen", "Life Patron", "Donor", "Volunteer", ...tagOptions])).map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <button
                  type="button"
                  disabled={!bulkTag.trim() || bulkActionProcessing}
                  onClick={() => handleBulkTags("ADD_TAGS")}
                  className="px-2.5 py-1.5 bg-amber-400 text-[#08415C] rounded-lg text-[11px] font-bold disabled:opacity-60"
                  title="Add this label/tag to the selected members"
                >
                  + Add
                </button>
                <button
                  type="button"
                  disabled={!bulkTag.trim() || bulkActionProcessing}
                  onClick={() => handleBulkTags("REMOVE_TAGS")}
                  className="px-2 py-1.5 bg-white/20 text-white rounded-lg text-[11px] font-bold disabled:opacity-60"
                  title="Remove this label/tag from the selected members"
                >
                  − Remove
                </button>
              </div>
            )}

            {/* Export Selected */}
            {hasPermission("devotees:export") && (
              <button
                type="button"
                onClick={() => setIsImportExportOpen(true)}
                className="px-2.5 py-1.5 bg-white/20 hover:bg-white/30 text-white rounded-lg text-[11px] font-bold"
              >
                Export Selected
              </button>
            )}

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="p-1.5 text-stone-300 hover:text-white"
              title="Clear selection"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* MOBILE CARDS VIEW (md:hidden) – Responsive for phones */}
      {/* MOBILE LIST VIEW (md:hidden) – Compact & Minimized for Mobile */}
      <div className="md:hidden space-y-1.5">
        <div className="flex items-center justify-between text-xs px-1">
          <label className="flex items-center gap-2 cursor-pointer font-semibold text-stone-700">
            <input
              type="checkbox"
              onChange={handleSelectAll}
              checked={people.length > 0 && selectedIds.length === people.length}
              className="rounded border-[#E5D8B8]"
            />
            <span>Select All ({people.length})</span>
          </label>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-[#78909C]">
            <div className="inline-block animate-spin text-2xl text-[#D4AF37] mb-2">🪷</div>
            <p>Loading members...</p>
          </div>
        ) : people.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-500 bg-white rounded-xl border border-stone-200">
            No members found matching filter criteria.
          </div>
        ) : (
          people.map((person) => {
            const isSelected = selectedIds.includes(person.id);
            return (
              <div
                key={person.id}
                className={`p-2.5 bg-white border rounded-xl transition shadow-2xs hover:border-[#08415C]/40 ${
                  isSelected ? "border-[#08415C] bg-[#FAF8F5]" : "border-[#E5D8B8]"
                }`}
              >
                {/* Row 1: Checkbox, Name, Mobile & Status Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleSelect(person.id)}
                      className="mt-0.5 rounded border-stone-300 shrink-0"
                    />
                    <div
                      className="cursor-pointer min-w-0"
                      onClick={() => openPersonModal(person.id, people.map((x) => x.id))}
                    >
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <h4 className="font-serif font-bold text-sm text-[#08415C] leading-snug hover:underline">
                          {person.fullName}
                        </h4>
                        <span className="text-[11px] font-mono text-stone-500">
                          +91 {person.mobile}
                        </span>
                      </div>
                      <div className="text-[10px] text-stone-500 mt-0.5 flex flex-wrap gap-x-2">
                        {(person.courseEnrollments || []).length > 0 ? (
                          (person.courseEnrollments || []).map((e: any) => (
                            <span key={e.id} className="text-[#08415C] font-semibold">🎓 {batchLabel(e)}</span>
                          ))
                        ) : (
                          <span className="italic">No batch</span>
                        )}
                        <span>📞 {person.assignedVolunteer?.name || "Unassigned"}</span>
                        {memberView === "inactive" && person.inactiveAt && (
                            <span>
                              🌙 Since {new Date(person.inactiveAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                            </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className={`text-[10px] py-0.5 px-2 shrink-0 leading-tight rounded-full border font-bold ${STAGE_BADGE_CLASSES[normalizeStage(person.stage)] || ""}`}>
                    {normalizeStage(person.stage)}
                  </span>
                </div>

                {/* Row 2: Location/Caller on left + Minimized Action Buttons on right */}
                <div className="flex items-center justify-between gap-1.5 pt-1.5 mt-1 border-t border-stone-100 text-[11px]">
                  <div className="flex items-center gap-1 text-stone-500 truncate min-w-0">
                    <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                    <span className="truncate">{person.area || "Chandkheda"}</span>
                  </div>

                  {/* Minimized Call & WhatsApp & Profile Buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => openCallModal(person)}
                      className="px-2 py-0.5 bg-[#00A896] hover:bg-[#008f80] active:scale-95 text-white rounded-md text-[11px] font-semibold flex items-center gap-1 transition shadow-2xs"
                      title="Call"
                    >
                      <PhoneCall className="w-3 h-3" />
                      <span>Call</span>
                    </button>
                    <button
                      onClick={() => openWhatsAppModal(person)}
                      className="px-2 py-0.5 bg-[#08415C] hover:bg-[#063349] active:scale-95 text-white rounded-md text-[11px] font-semibold flex items-center gap-1 transition shadow-2xs"
                      title="WhatsApp"
                    >
                      <MessageSquare className="w-3 h-3 text-[#D4AF37]" />
                      <span>WhatsApp</span>
                    </button>
                    <button
                      onClick={() => openPersonModal(person.id, people.map((x) => x.id))}
                      className="p-1 bg-stone-100 hover:bg-stone-200 active:scale-95 border border-stone-200 text-stone-700 rounded-md transition"
                      title="Open 360° Profile"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#08415C]" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* DESKTOP TABLE VIEW (hidden md:block) */}
      <div className="hidden md:block gold-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF8F5] border-b border-[#E5D8B8] text-[#78909C] uppercase font-semibold">
              <tr>
                <th className="p-3.5 w-10 text-center">
                  <input
                    type="checkbox"
                    onChange={handleSelectAll}
                    checked={people.length > 0 && selectedIds.length === people.length}
                    className="rounded border-[#E5D8B8]"
                  />
                </th>
                <th className="p-3.5">Member · Batch · Caller</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Last Call</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5D8B8]/60 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-[#78909C]">
                    <div className="inline-block animate-spin text-2xl text-[#D4AF37] mb-2">🪷</div>
                    <p>Loading Member Records...</p>
                  </td>
                </tr>
              ) : people.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-[#78909C]">
                    No members found matching the current filter criteria.
                  </td>
                </tr>
              ) : (
                people.map((person) => {
                  const isSelected = selectedIds.includes(person.id);

                  return (
                    <tr
                      key={person.id}
                      className={`hover:bg-[#FAF8F5] transition ${
                        isSelected ? "bg-[#FAF5E6]" : ""
                      }`}
                    >
                      <td className="p-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(person.id)}
                          className="rounded border-[#E5D8B8]"
                        />
                      </td>

                      {/* Name & Phone */}
                      <td className="p-3.5">
                        <div
                          className="cursor-pointer group"
                          onClick={() => openPersonModal(person.id, people.map((x) => x.id))}
                        >
                          <div className="font-serif font-bold text-sm text-[#08415C] group-hover:text-[#0B4F6C] flex items-center gap-1.5">
                            <span>{person.fullName}</span>
                            {person.japaDailyRounds > 0 && (
                              <span className="text-[10px] text-[#B8860B] bg-[#FAF5E6] px-1 rounded">
                                📿 {person.japaDailyRounds}R
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#78909C] flex items-center gap-1 mt-0.5">
                            <span className="font-mono">+91 {person.mobile}</span>
                            {person.profession && <span>• {person.profession}</span>}
                            {person.area && <span>• {person.area}</span>}
                          </div>
                          <div className="text-[10px] text-stone-500 mt-0.5 flex flex-wrap gap-x-2">
                            {(person.courseEnrollments || []).length > 0 ? (
                              (person.courseEnrollments || []).map((e: any) => (
                                <span key={e.id} className="text-[#08415C] font-semibold">
                                  🎓 {batchLabel(e)} <span className="text-[#00A896]">({e.attendancePercent}%)</span>
                                </span>
                              ))
                            ) : (
                              <span className="italic">No batch</span>
                            )}
                            <span>📞 {person.assignedVolunteer?.name || "Unassigned"}</span>
                          </div>
                          {splitTags(person.tags).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {splitTags(person.tags).slice(0, 4).map((t) => (
                                <span key={t} className="text-[9px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">{t}</span>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Stage Badge */}
                      <td className="p-3.5">
                        <span className={`text-[10px] py-0.5 px-2 rounded-full border font-bold ${STAGE_BADGE_CLASSES[normalizeStage(person.stage)] || ""}`}>
                          {normalizeStage(person.stage)}
                        </span>
                        {memberView === "inactive" && person.inactiveAt && (
                          <div className="text-[10px] text-stone-500 mt-1">
                            Since {new Date(person.inactiveAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                          </div>
                        )}
                      </td>

                      {/* Last call */}
                      <td className="p-3.5 text-[11px] text-stone-600">
                        {person.callLogs?.[0]?.createdAt ? (
                          <>
                            <div>{new Date(person.callLogs[0].createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</div>
                            <div className="text-[10px] text-stone-400">{person.callLogs[0].volunteer?.name || ""}</div>
                          </>
                        ) : (
                          <span className="italic text-stone-400">Not called</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openCallModal(person)}
                            className="p-1.5 bg-[#00A896] hover:bg-[#028090] text-white rounded-lg transition"
                            title="Click to Dial"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => openWhatsAppModal(person)}
                            className="p-1.5 bg-[#08415C] hover:bg-[#0B4F6C] text-white rounded-lg border border-[#D4AF37]/50 transition"
                            title="Send WhatsApp"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-[#D4AF37]" />
                          </button>
                          <button
                            onClick={() => openPersonModal(person.id, people.map((x) => x.id))}
                            className="p-1.5 bg-white border border-[#E5D8B8] hover:border-[#D4AF37] text-[#08415C] rounded-lg transition"
                            title="Open 360° Profile"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Import / Export Modal */}
      <ImportExportModal
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
        filteredPeople={
          selectedIds.length > 0
            ? people.filter((p) => selectedIds.includes(p.id))
            : people
        }
        onImportSuccess={() => {
          fetchPeople();
          setIsImportExportOpen(false);
        }}
      />

      {/* Auto Split & Distribute Leads Modal */}
      <Modal
        isOpen={isDistributeModalOpen}
        onClose={() => setIsDistributeModalOpen(false)}
        title="⚡ Auto Split & Distribute Leads"
        subtitle={`Equally divide ${selectedIds.length} selected leads across chosen callers with round-robin allocation`}
        maxWidth="lg"
      >
        <div className="space-y-4 text-xs">
          {/* Summary Box */}
          <div className="p-3 bg-[#FAF8F5] border border-[#E5D8B8] rounded-xl flex items-center justify-between">
            <span className="font-semibold text-stone-700">Leads to Distribute:</span>
            <span className="font-bold text-sm text-[#08415C] font-mono">{selectedIds.length} Devotees</span>
          </div>

          {/* Batch / Campaign Tag Input */}
          <div>
            <label className="block text-[11px] font-bold text-[#08415C] uppercase mb-1">
              Batch / Campaign Tag (Optional)
            </label>
            <input
              type="text"
              value={distributeBatchTag}
              onChange={(e) => setDistributeBatchTag(e.target.value)}
              placeholder="e.g. Youth Seminar Oct 2026 or Book Dist Batch 1"
              className="w-full px-3 py-2 bg-white border border-[#E5D8B8] rounded-xl text-xs outline-none focus:border-[#08415C]"
            />
            <span className="text-[10px] text-stone-500 mt-0.5 block">
              Tags these leads so callers can isolate this specific batch on the Calling Desk.
            </span>
          </div>

          {/* Volunteer Selection */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold text-[#08415C] uppercase">
                Select Callers to Distribute Between:
              </label>
              <span className="text-[10px] text-stone-500">
                {selectedVolunteersForSplit.length} callers selected
              </span>
            </div>

            <div className="space-y-1.5 max-h-48 overflow-y-auto p-2 bg-[#FAF8F5] border border-[#E5D8B8] rounded-xl">
              {volunteers.map((v) => {
                const isChecked = selectedVolunteersForSplit.includes(v.id);
                return (
                  <label
                    key={v.id}
                    className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition ${
                      isChecked ? "bg-white border border-[#08415C] shadow-xs" : "hover:bg-white/60"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          setSelectedVolunteersForSplit((prev) =>
                            prev.includes(v.id) ? prev.filter((id) => id !== v.id) : [...prev, v.id]
                          );
                        }}
                        className="rounded border-[#E5D8B8] text-[#08415C]"
                      />
                      <span className="font-semibold text-stone-800">{v.name}</span>
                    </div>
                    <span className="text-[10px] text-stone-500">
                      Currently {v._count?.assignedPeople || 0} allotted
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Live Split Preview Box */}
          {selectedVolunteersForSplit.length > 0 && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl space-y-1.5">
              <span className="text-[11px] font-bold text-emerald-900 block">
                Distribution Preview (Equal Split):
              </span>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-emerald-800">
                {selectedVolunteersForSplit.map((vId, idx) => {
                  const vol = volunteers.find((v) => v.id === vId);
                  const count =
                    Math.floor(selectedIds.length / selectedVolunteersForSplit.length) +
                    (idx < selectedIds.length % selectedVolunteersForSplit.length ? 1 : 0);
                  return (
                    <div
                      key={vId}
                      className="flex items-center justify-between bg-white/80 px-2 py-1 rounded border border-emerald-200"
                    >
                      <span className="truncate font-semibold">{vol?.name || "Caller"}</span>
                      <span className="font-bold font-mono">+{count} leads</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setIsDistributeModalOpen(false)}
              className="px-3.5 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedVolunteersForSplit.length === 0 || bulkActionProcessing}
              onClick={handleAutoDistributeLeads}
              className="px-4 py-2 bg-[#00A896] hover:bg-[#028090] text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50 flex items-center gap-1.5 transition"
            >
              <span>
                {bulkActionProcessing
                  ? "Distributing..."
                  : `Confirm & Distribute ${selectedIds.length} Leads`}
              </span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
