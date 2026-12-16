"use client";

import ExpectedCount, { isYesOutcome } from "./ExpectedCount";
import React, { useState, useEffect } from "react";
import { Modal } from "../common/Modal";
import { PhoneCall, Copy, Check, Calendar, AlertCircle } from "lucide-react";

export {
  CALL_OUTCOME_OPTIONS,
  getOutcomeConfig,
  useCallOutcomes,
  loadCustomOutcomes,
  CUSTOM_PREFIX,
  CUSTOM_COLORS,
} from "./outcomes";
export type { CallOutcomeConfig } from "./outcomes";
import ResponsePicker from "./ResponsePicker";

interface CallActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  person: {
    id: string;
    fullName: string;
    mobile: string;
    area?: string;
    stage?: string;
  } | null;
  onCallLogged?: () => void;
}

export const CallActionModal: React.FC<CallActionModalProps> = ({
  isOpen,
  onClose,
  person,
  onCallLogged,
}) => {
  // Bug fix: Always start fresh with empty response and empty remarks
  const [outcome, setOutcome] = useState<string>("");
  const [callType, setCallType] = useState<string>("Program Invitation");
  const [notes, setNotes] = useState<string>("");
  const [expectedCount, setExpectedCount] = useState<number>(1);
  // Follow-up section: Unchecked by default
  const [scheduleFollowup, setScheduleFollowup] = useState<boolean>(false);
  const [followupDate, setFollowupDate] = useState<string>(
    new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]
  );
  const [followupPriority, setFollowupPriority] = useState<string>("MEDIUM");
  const [copied, setCopied] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Guarantee that every time modal opens or a different person is selected, state is freshly initialized
  useEffect(() => {
    if (isOpen) {
      setOutcome("");
      setExpectedCount(1);
      setNotes("");
      setScheduleFollowup(false);
      setFollowupDate(
        new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]
      );
      setFollowupPriority("MEDIUM");
      setCopied(false);
      setValidationError(null);
    }
  }, [isOpen, person?.id]);

  const handleCopy = () => {
    if (person?.mobile) {
      navigator.clipboard.writeText(person.mobile);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleClose = () => {
    setOutcome("");
    setNotes("");
    setScheduleFollowup(false);
    setValidationError(null);
    onClose();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!person) return;

    if (!outcome) {
      setValidationError("Please select one of the response options below before saving.");
      return;
    }

    setSaving(true);
    setValidationError(null);

    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personId: person.id,
          callType,
          outcome,
          expectedCount: isYesOutcome(outcome) ? expectedCount : undefined,
          notes: notes.trim(),
          scheduleFollowup,
          followUpDate: scheduleFollowup ? followupDate : null,
          followUpPriority: scheduleFollowup ? followupPriority : null,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to log call");
      }

      // Reset values completely so next call starts entirely fresh
      setOutcome("");
      setNotes("");
      setScheduleFollowup(false);

      if (onCallLogged) onCallLogged();
      onClose();
    } catch (err: any) {
      console.error("Error logging call:", err);
      setValidationError(err.message || "Failed to save call log.");
    } finally {
      setSaving(false);
    }
  };

  if (!person) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Log Call & Record Next Action"
      subtitle={`Outreach calling sewa for ${person.fullName}`}
      maxWidth="2xl"
    >
      <form onSubmit={handleSave} className="space-y-5">
        {/* Click-to-Dial Header Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between p-4 bg-[#FAF8F5] border border-[#E5D8B8] rounded-xl gap-3">
          <div>
            <span className="text-xs font-semibold text-[#78909C] uppercase tracking-wider">
              Phone Number
            </span>
            <div className="text-lg font-bold text-[#08415C] flex items-center gap-2 mt-0.5">
              <span>+91 {person.mobile}</span>
              <button
                type="button"
                onClick={handleCopy}
                className="text-xs text-[#78909C] hover:text-[#08415C] p-1 rounded transition"
                title="Copy Number"
              >
                {copied ? <Check className="w-4 h-4 text-[#00A896]" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <a
            href={`tel:${person.mobile}`}
            className="w-full sm:w-auto px-5 py-2.5 bg-[#00A896] hover:bg-[#028090] text-white font-semibold text-xs rounded-xl shadow-xs flex items-center justify-center gap-2 transition"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Click to Dial Now</span>
          </a>
        </div>

        {/* Call Type */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#08415C] mb-1.5">
            Call Purpose / Category
          </label>
          <select
            value={callType}
            onChange={(e) => setCallType(e.target.value)}
            className="w-full px-3.5 py-2 bg-white border border-[#E5D8B8] rounded-xl text-sm text-[#0B192C] focus:outline-none focus:ring-2 focus:ring-[#08415C]/20 focus:border-[#08415C]"
          >
            <option value="Program Invitation">Program Invitation (Bhagavad Gita Intro)</option>
            <option value="Program Reminder">Program Reminder / RSVP</option>
            <option value="New Connection">New Connection Welcome</option>
            <option value="Absent Student Follow-up">Course Absent Student Follow-up</option>
            <option value="Course Follow-up">Course Regularity / Materials</option>
            <option value="Relationship Call">Relationship & Well-being Check-in</option>
            <option value="Festival Greeting">Festival Greeting (Janmashtami / Gaura Purnima)</option>
            <option value="Yatra Follow-up">Yatra / Retreat Registration</option>
          </select>
        </div>

        {/* Call Response Options (built-in + custom, editable) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#08415C]">
              Call Response (Mandatory)
            </label>
            {!outcome && (
              <span className="text-[11px] text-amber-600 font-medium animate-pulse">
                * Please select response
              </span>
            )}
          </div>

          <ResponsePicker
            value={outcome}
            onChange={(v) => {
              setOutcome(v);
              setValidationError(null);
            }}
          />

          {isYesOutcome(outcome) && (
            <div className="mt-2.5 p-2 rounded-lg bg-emerald-50 border border-emerald-200">
              <ExpectedCount value={expectedCount} onChange={setExpectedCount} />
            </div>
          )}

          {validationError && (
            <div className="mt-2.5 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{validationError}</span>
            </div>
          )}
        </div>

        {/* Remarks Section */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#08415C] mb-1.5">
            Conversation Notes & Devotee Remarks
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Confirmed attending with spouse, traveling this week, requested Sunday morning slot..."
            className="w-full p-3 bg-white border border-[#E5D8B8] rounded-xl text-sm text-[#0B192C] focus:outline-none focus:ring-2 focus:ring-[#08415C]/20 focus:border-[#08415C]"
          />
        </div>

        {/* Schedule Next Action / Follow-up Section (Unchecked by default) */}
        <div className="p-4 bg-[#FAF8F5] rounded-xl border border-[#E5D8B8] space-y-3">
          <div className="flex items-center justify-between cursor-pointer">
            <label
              htmlFor="scheduleFollowup"
              className="text-xs font-semibold uppercase tracking-wider text-[#08415C] flex items-center gap-1.5 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" /> Schedule Next Action / Follow-up
            </label>
            <input
              type="checkbox"
              id="scheduleFollowup"
              checked={scheduleFollowup}
              onChange={(e) => setScheduleFollowup(e.target.checked)}
              className="w-4 h-4 text-[#08415C] rounded border-[#E5D8B8] cursor-pointer focus:ring-[#08415C]"
            />
          </div>

          <p className="text-[11px] text-[#78909C]">
            {scheduleFollowup
              ? "Follow-up will be scheduled on the date selected below."
              : "Unchecked by default. Tick the checkbox only if a future follow-up task is required."}
          </p>

          {scheduleFollowup && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5D8B8]/60 animate-in fade-in duration-200">
              <div>
                <label className="block text-[11px] font-medium text-[#78909C] mb-1">
                  Follow-up Date
                </label>
                <input
                  type="date"
                  value={followupDate}
                  onChange={(e) => setFollowupDate(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-[#E5D8B8] rounded-lg text-xs text-[#0B192C] focus:outline-none focus:border-[#08415C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#78909C] mb-1">
                  Priority
                </label>
                <select
                  value={followupPriority}
                  onChange={(e) => setFollowupPriority(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-[#E5D8B8] rounded-lg text-xs text-[#0B192C] focus:outline-none focus:border-[#08415C]"
                >
                  <option value="LOW">Low Priority</option>
                  <option value="MEDIUM">Medium Priority</option>
                  <option value="HIGH">High Priority</option>
                  <option value="URGENT">Urgent (Pre-Event/Session)</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E5D8B8]/60">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 rounded-xl border border-[#E5D8B8] text-xs font-semibold text-[#78909C] hover:bg-[#FAF8F5]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 bg-[#08415C] hover:bg-[#0B4F6C] text-white text-xs font-semibold rounded-xl border border-[#D4AF37]/50 shadow-gold transition"
          >
            {saving ? "Saving Log..." : "Save Call Response"}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default CallActionModal;
