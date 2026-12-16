"use client";

import React, { useState, useEffect, useContext } from "react";
import { Modal } from "../common/Modal";
import {
  User,
  Users,
  AlertTriangle,
  ExternalLink,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Layers,
  Tag,
  Plus,
  X,
  Bookmark,
  Camera,
  Upload,
  Sliders,
  Trash2,
} from "lucide-react";
import { CRMContext } from "../layout/RootShell";

interface AddPersonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPersonAdded: () => void;
  initialCourseId?: string;
  initialBatchId?: string;
}

const SUGGESTED_LABELS = [
  "Youth",
  "Chairman",
  "Senior Citizen",
  "Life Patron",
  "Donor",
  "Volunteer",
  "Sunday Feast",
  "Book Reader",
];

const SUGGESTED_TAGS = [
  "Interested",
  "Not Interested",
  "Connected",
  "Regular",
  "New Seeker",
  "Follow-up Required",
];

export const AddPersonModal: React.FC<AddPersonModalProps> = ({
  isOpen,
  onClose,
  onPersonAdded,
  initialCourseId,
  initialBatchId,
}) => {
  const { openPersonModal } = useContext(CRMContext);

  // Selection: Individual vs Family
  const [memberType, setMemberType] = useState<"individual" | "family">("individual");

  // Form Fields
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState("Male");
  const [dob, setDob] = useState("");
  const [calculatedAge, setCalculatedAge] = useState<number | null>(null);
  const [area, setArea] = useState("Chandkheda");
  const [city, setCity] = useState("Ahmedabad");
  const [profession, setProfession] = useState("");
  const [source, setSource] = useState("Book Distribution");
  const [referredBy, setReferredBy] = useState("");
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [assignedVolunteerId, setAssignedVolunteerId] = useState("");
  const [notes, setNotes] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string>("");

  // Course & Batch enrollment options
  const [coursesList, setCoursesList] = useState<any[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(initialCourseId || "");
  const [selectedBatchId, setSelectedBatchId] = useState<string>(initialBatchId || "");

  // Member Labels (Youth, Chairman, Senior Citizen, etc.)
  const [labels, setLabels] = useState<string[]>([]);
  const [newLabelInput, setNewLabelInput] = useState<string>("");

  // Status & Outreach Tags (Interested, Not Interested, Connected, Regular, etc.)
  const [tags, setTags] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState<string>("");

  // Custom Fields (Add Manually Field: Key & Value)
  const [customFields, setCustomFields] = useState<{ key: string; value: string }[]>([]);
  const [newCustomKey, setNewCustomKey] = useState<string>("");
  const [newCustomVal, setNewCustomVal] = useState<string>("");

  // Family specific fields
  const [familyMembersCount, setFamilyMembersCount] = useState(2);
  const [familyDetails, setFamilyDetails] = useState("");

  // Duplicate warning state
  const [existingPerson, setExistingPerson] = useState<any>(null);
  const [checkingMobile, setCheckingMobile] = useState(false);

  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto calculate age when DOB changes
  useEffect(() => {
    if (!dob) {
      setCalculatedAge(null);
      return;
    }
    const birthDate = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    if (age >= 0 && age < 120) {
      setCalculatedAge(age);
    } else {
      setCalculatedAge(null);
    }
  }, [dob]);

  // Check duplicate phone on mobile change
  useEffect(() => {
    const clean = mobile.replace(/[^0-9]/g, "").slice(-10);
    if (clean.length < 10) {
      setExistingPerson(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setCheckingMobile(true);
        const res = await fetch(`/api/people/check-mobile?mobile=${clean}`);
        if (res.ok) {
          const data = await res.json();
          if (data.exists && data.person) {
            setExistingPerson(data.person);
          } else {
            setExistingPerson(null);
          }
        }
      } catch (err) {
        console.error("Duplicate check error:", err);
      } finally {
        setCheckingMobile(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [mobile]);

  useEffect(() => {
    if (isOpen) {
      fetch("/api/volunteers")
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setVolunteers(data);
            if (data.length > 0) {
              setAssignedVolunteerId(data[0].id);
            }
          }
        })
        .catch(console.error);

      // Load active courses for batch enrollment option
      fetch("/api/courses")
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setCoursesList(data);
          }
        })
        .catch(console.error);

      if (initialCourseId) setSelectedCourseId(initialCourseId);
      if (initialBatchId) setSelectedBatchId(initialBatchId);
    }
  }, [isOpen, initialCourseId, initialBatchId]);

  const handleAddLabel = (labelToAdd?: string) => {
    const val = (labelToAdd || newLabelInput).trim();
    if (!val) return;
    if (!labels.includes(val)) {
      setLabels((prev) => [...prev, val]);
    }
    setNewLabelInput("");
  };

  const handleRemoveLabel = (labelToRemove: string) => {
    setLabels((prev) => prev.filter((l) => l !== labelToRemove));
  };

  const handleAddTag = (tagToAdd?: string) => {
    const val = (tagToAdd || newTagInput).trim();
    if (!val) return;
    if (!tags.includes(val)) {
      setTags((prev) => [...prev, val]);
    }
    setNewTagInput("");
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleAddCustomField = () => {
    if (!newCustomKey.trim() || !newCustomVal.trim()) return;
    setCustomFields((prev) => [
      ...prev.filter((f) => f.key.toLowerCase() !== newCustomKey.trim().toLowerCase()),
      { key: newCustomKey.trim(), value: newCustomVal.trim() },
    ]);
    setNewCustomKey("");
    setNewCustomVal("");
  };

  const handleRemoveCustomField = (indexToRemove: number) => {
    setCustomFields((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxDim = 360;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.82);
        setPhotoUrl(compressed);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const missing = [
      !fullName.trim() && "Name",
      !mobile.trim() && "Mobile Number",
      !area.trim() && "Area",
      !profession.trim() && "Profession",
    ].filter(Boolean);
    if (missing.length > 0) {
      setError(`Please fill in mandatory fields: ${missing.join(", ")}.`);
      return;
    }

    setSaving(true);

    try {
      const combinedNotes = memberType === "family"
        ? `[Family Registration - ${familyMembersCount} Members: ${familyDetails}] ${notes}`.trim()
        : (referredBy ? `[Referred By: ${referredBy}] ${notes}`.trim() : notes);

      // Build customData object with custom fields, photo, and labels
      const customDataObj: any = {};
      if (photoUrl) customDataObj.photoUrl = photoUrl;
      if (labels.length > 0) customDataObj.labels = labels;
      if (customFields.length > 0) {
        customFields.forEach((cf) => {
          if (cf.key.trim() && cf.value.trim()) {
            customDataObj[cf.key.trim()] = cf.value.trim();
          }
        });
      }

      // Status is automatic (New Contact -> Pipeline after a call -> Member after attending)
      if (dob) customDataObj.dob = dob;

      const allTags = memberType === "family"
        ? ["Family", gender, ...labels, ...tags]
        : [gender, ...labels, ...tags];
      const uniqueTags = Array.from(new Set(allTags.filter(Boolean))).join(", ");

      const res = await fetch("/api/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          mobile,
          whatsappNumber: whatsappNumber || mobile,
          email,
          area: `${area}${city ? `, ${city}` : ""}`,
          ageGroup: calculatedAge ? `${calculatedAge} yrs` : undefined,
          profession,
          source: referredBy ? `Referral (${referredBy})` : source,
          stage: "New Contact",
          assignedVolunteerId: assignedVolunteerId || null,
          notes: combinedNotes,
          tags: uniqueTags,
          photoUrl: photoUrl || undefined,
          customData: Object.keys(customDataObj).length > 0 ? customDataObj : undefined,
          courseId: selectedCourseId || undefined,
          batchId: selectedBatchId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create contact");
      }

      onPersonAdded();
      onClose();

      // Reset form
      setFullName("");
      setMobile("");
      setEmail("");
      setNotes("");
      setDob("");
      setProfession("");
      setReferredBy("");
      setPhotoUrl("");
      setSelectedCourseId("");
      setSelectedBatchId("");
      setLabels([]);
      setNewLabelInput("");
      setTags([]);
      setNewTagInput("");
      setCustomFields([]);
      setNewCustomKey("");
      setNewCustomVal("");
      setExistingPerson(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add New Contact"
      subtitle="Name, mobile, area & profession are required"
      maxWidth="2xl"
      headerAction={
        <button
          type="button"
          onClick={() => {
            const form = document.getElementById("add-member-form") as HTMLFormElement;
            if (form) form.requestSubmit();
          }}
          disabled={saving}
          className="px-3 sm:px-4 py-1.5 sm:py-2 bg-[#08415C] hover:bg-[#063349] text-white rounded-xl text-xs font-bold shadow-gold disabled:opacity-60 transition flex items-center gap-1.5 flex-shrink-0"
          title="Save Member immediately"
        >
          <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
          <span>{saving ? "Saving..." : "Save Contact"}</span>
        </button>
      }
    >
      <form id="add-member-form" onSubmit={handleSubmit} className="space-y-3">
        {/* Individual / Family – compact switch */}
        <div className="flex items-center gap-1.5 text-xs font-bold">
          {(["individual", "family"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setMemberType(t)}
              className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition ${
                memberType === t ? "bg-[#08415C] text-white border-[#08415C]" : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
              }`}
            >
              {t === "individual" ? <User className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
              <span>{t === "individual" ? "Individual" : "Family"}</span>
            </button>
          ))}
        </div>

        {error && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium animate-fadeIn">
            ⚠️ {error}
          </div>
        )}

        {/* Duplicate Contact Detection Alert */}
        {existingPerson && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 flex items-start justify-between gap-3 animate-fadeIn">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-amber-950">This contact already exists</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  <strong>{existingPerson.fullName}</strong> ({existingPerson.mobile}) · {existingPerson.stage}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                openPersonModal(existingPerson.id);
              }}
              className="px-2.5 py-1.5 bg-[#08415C] text-white rounded-lg text-xs font-semibold hover:bg-[#063349] flex items-center gap-1 flex-shrink-0"
            >
              <span>Open Profile</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* GROUP 1: Required details, side by side */}
        <div className="p-3 bg-[#FAF8F5] rounded-xl border border-[#D4AF37]/60">
          <div className="text-[11px] font-bold text-[#08415C] uppercase tracking-wider mb-2">Required details</div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">{memberType === "family" ? "Family head name *" : "Name *"}</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Rahul Patel" className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Mobile *</label>
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="98250 XXXXX"
                className={`w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white ${existingPerson ? "!border-amber-500 !bg-amber-50/40" : ""}`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Area *</label>
              <input type="text" required value={area} onChange={(e) => setArea(e.target.value)} placeholder="Chandkheda, Motera..." className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Profession *</label>
              <input type="text" required value={profession} onChange={(e) => setProfession(e.target.value)} placeholder="Student, Business..." className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
            </div>
          </div>
        </div>

        {/* GROUP 2: Contact & personal */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="col-span-2 sm:col-span-1">
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Gender</label>
            <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white">
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5 flex items-center justify-between">
              <span>Date of birth</span>
              {calculatedAge !== null && <span className="text-emerald-700 normal-case">{calculatedAge} yrs</span>}
            </label>
            <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Source of contact</label>
            <select value={source} onChange={(e) => setSource(e.target.value)} className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white">
              <option value="Book Distribution">Book Distribution</option>
              <option value="Temple Visit">Temple Visit</option>
              <option value="Society Outreach">Society Outreach</option>
              <option value="Sunday Feast">Sunday Feast</option>
              <option value="Festival">Festival</option>
              <option value="Youth Seminar">Youth Seminar</option>
              <option value="Social Media">Social Media / WhatsApp</option>
              <option value="Reference">Reference / Friend</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Team leader / caller</label>
            <select value={assignedVolunteerId} onChange={(e) => setAssignedVolunteerId(e.target.value)} className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white">
              <option value="">— Unassigned —</option>
              {volunteers.map((vol) => (
                <option key={vol.id} value={vol.id}>
                  {vol.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Referred by</label>
            <input type="text" value={referredBy} onChange={(e) => setReferredBy(e.target.value)} placeholder="Devotee / friend" className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
          </div>
        </div>

        {memberType === "family" && (
          <div className="grid grid-cols-3 gap-2.5 p-2.5 bg-blue-50/60 border border-blue-200 rounded-xl">
            <div>
              <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Family size</label>
              <input type="number" min={1} value={familyMembersCount} onChange={(e) => setFamilyMembersCount(parseInt(e.target.value) || 2)} className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Family details</label>
              <input type="text" value={familyDetails} onChange={(e) => setFamilyDetails(e.target.value)} placeholder="Spouse: Anita (27), Son: Aarav (4)" className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
            </div>
          </div>
        )}

        {/* GROUP 3: Course batch */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5 flex items-center gap-1"><GraduationCap className="w-3 h-3" /> Course</label>
            <select
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                setSelectedBatchId("");
              }}
              className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white"
            >
              <option value="">— No course —</option>
              {coursesList.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5 flex items-center gap-1"><Layers className="w-3 h-3" /> Batch</label>
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              disabled={!selectedCourseId}
              className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white disabled:bg-stone-100 disabled:text-stone-400"
            >
              <option value="">{selectedCourseId ? "— Choose batch —" : "Select course first"}</option>
              {coursesList
                .find((c) => c.id === selectedCourseId)
                ?.batches?.map((b: any) => (
                  <option key={b.id} value={b.id}>{b.batchName}</option>
                ))}
            </select>
          </div>
        </div>

        {/* GROUP 4: Labels & tags */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="p-2.5 bg-[#FAF8F5] rounded-xl border border-[#E5D8B8] space-y-1.5">
            <label className="text-[11px] font-bold text-[#08415C] uppercase tracking-wide flex items-center gap-1">
              <Bookmark className="w-3 h-3 text-[#D4AF37]" /> Labels
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newLabelInput}
                onChange={(e) => setNewLabelInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddLabel();
                  }
                }}
                placeholder="Add label..."
                className="flex-1 min-w-0 text-xs p-1.5 border border-stone-300 rounded-lg outline-none bg-white"
              />
              <button type="button" onClick={() => handleAddLabel()} className="px-2 bg-[#08415C] text-white rounded-lg" aria-label="Add label">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {Array.from(new Set([...labels, ...SUGGESTED_LABELS])).map((l) => {
                const on = labels.includes(l);
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => (on ? handleRemoveLabel(l) : handleAddLabel(l))}
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border transition ${
                      on ? "bg-[#08415C] text-white border-[#08415C]" : "bg-white text-stone-600 border-stone-200"
                    }`}
                  >
                    {on ? `✓ ${l}` : l}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-2.5 bg-white rounded-xl border border-stone-200 space-y-1.5">
            <label className="text-[11px] font-bold text-stone-700 uppercase tracking-wide flex items-center gap-1">
              <Tag className="w-3 h-3 text-[#00A896]" /> Tags
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Add tag..."
                className="flex-1 min-w-0 text-xs p-1.5 border border-stone-300 rounded-lg outline-none"
              />
              <button type="button" onClick={() => handleAddTag()} className="px-2 bg-[#00A896] text-white rounded-lg" aria-label="Add tag">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {Array.from(new Set([...tags, ...SUGGESTED_TAGS])).map((t) => {
                const on = tags.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => (on ? handleRemoveTag(t) : handleAddTag(t))}
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border transition ${
                      on ? "bg-[#00A896] text-white border-[#00A896]" : "bg-stone-50 text-stone-600 border-stone-200"
                    }`}
                  >
                    {on ? `✓ ${t}` : t}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* GROUP 5: Notes + photo */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Interests, background, anything callers should know..."
              className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">Photo</label>
            <div className="flex items-center gap-2">
              <div className="relative shrink-0">
                {photoUrl ? (
                  <img src={photoUrl} alt="Contact preview" className="w-11 h-11 rounded-full object-cover border-2 border-[#D4AF37]" />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-stone-100 flex items-center justify-center border-2 border-dashed border-stone-300">
                    <Camera className="w-4 h-4 text-stone-400" />
                  </div>
                )}
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl("")}
                    className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-bold"
                    title="Remove photo"
                  >
                    ✕
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <label className="px-2 py-1 bg-white border border-[#E5D8B8] text-[#08415C] rounded-lg text-[11px] font-bold cursor-pointer flex items-center gap-1">
                  <Camera className="w-3 h-3 text-[#00A896]" /> Click
                  <input type="file" accept="image/*" capture="environment" onChange={handleImageChange} className="hidden" />
                </label>
                <label className="px-2 py-1 bg-[#08415C] text-white rounded-lg text-[11px] font-bold cursor-pointer flex items-center gap-1">
                  <Upload className="w-3 h-3 text-[#D4AF37]" /> Upload
                  <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Optional extras: city & custom fields (collapsed to keep the form short) */}
        <div className="border-t border-stone-100 pt-2">
          <button
            type="button"
            onClick={() => setShowMoreFields((v) => !v)}
            className="text-[11px] font-bold text-[#08415C] flex items-center gap-1"
          >
            <Sliders className="w-3 h-3" />
            {showMoreFields ? "Hide extra fields" : "+ More fields (city, custom fields)"}
          </button>
          {showMoreFields && (
            <div className="mt-2 space-y-2">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wide mb-0.5">City</label>
                  <input type="text" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ahmedabad" className="w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
                </div>
              </div>
              {customFields.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {customFields.map((field, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] bg-white border border-stone-300">
                      <strong className="text-[#08415C]">{field.key}:</strong> {field.value}
                      <button type="button" onClick={() => handleRemoveCustomField(idx)} className="text-stone-400 hover:text-rose-600" aria-label={`Remove ${field.key}`}>
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-5 gap-1.5">
                <input type="text" value={newCustomKey} onChange={(e) => setNewCustomKey(e.target.value)} placeholder="Field name" className="col-span-2 w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white" />
                <input
                  type="text"
                  value={newCustomVal}
                  onChange={(e) => setNewCustomVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomField();
                    }
                  }}
                  placeholder="Value"
                  className="col-span-2 w-full text-xs p-2 border border-stone-300 rounded-lg focus:ring-2 focus:ring-[#08415C] outline-none bg-white"
                />
                <button
                  type="button"
                  onClick={handleAddCustomField}
                  disabled={!newCustomKey.trim() || !newCustomVal.trim()}
                  className="bg-stone-800 disabled:opacity-40 text-white text-xs font-bold rounded-lg"
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-2.5 border-t border-stone-200 flex items-center justify-between">
          <span className="text-[11px] text-stone-500">Status starts as <strong>New Contact</strong> and updates automatically</span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-50">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#08415C] hover:bg-[#063349] text-white rounded-xl text-xs font-bold shadow-gold disabled:opacity-60 transition flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
              <span>{saving ? "Saving..." : "Save Contact"}</span>
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default AddPersonModal;
