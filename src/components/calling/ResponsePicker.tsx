"use client";

import React, { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useCallOutcomes, CUSTOM_COLORS } from "./outcomes";

interface ResponsePickerProps {
  value: string;
  onChange: (value: string) => void;
  /** Smaller chips for the profile panel */
  compact?: boolean;
}

const COLOR_DOT: Record<string, string> = {
  stone: "bg-stone-400",
  emerald: "bg-emerald-500",
  rose: "bg-rose-500",
  amber: "bg-amber-500",
  blue: "bg-blue-500",
  purple: "bg-purple-500",
};

/**
 * Call response selector: built-in outcomes + custom responses.
 * Callers can add a new response for an individual call, and rename / remove custom ones.
 */
export default function ResponsePicker({ value, onChange, compact }: ResponsePickerProps) {
  const { options, custom, reload } = useCallOutcomes();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newColor, setNewColor] = useState("blue");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createResponse = async () => {
    const label = newLabel.trim();
    if (!label) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/call-responses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, color: newColor }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add response");
      await reload();
      onChange(`CUSTOM:${data.id}`);
      setNewLabel("");
      setAdding(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const renameResponse = async (optValue: string) => {
    const id = optValue.replace("CUSTOM:", "");
    const label = renameText.trim();
    if (!label) return;
    setBusy(true);
    try {
      await fetch(`/api/call-responses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      });
      await reload();
      setRenameId(null);
    } finally {
      setBusy(false);
    }
  };

  const removeResponse = async (optValue: string, label: string) => {
    if (!confirm(`Remove the response "${label}" from the list? Old calls keep showing it.`)) return;
    const id = optValue.replace("CUSTOM:", "");
    setBusy(true);
    try {
      await fetch(`/api/call-responses/${id}`, { method: "DELETE" });
      await reload();
      if (value === optValue) onChange("");
    } finally {
      setBusy(false);
    }
  };

  const chipBase = compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs";

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`${chipBase} rounded-lg border font-bold flex items-center gap-1 transition ${
                selected ? opt.activeColor : opt.color
              }`}
              title={opt.description}
            >
              <span>{opt.icon}</span>
              <span>{opt.label}</span>
              {selected && <Check className="w-3 h-3" />}
            </button>
          );
        })}

        {!adding && (
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setEditing(false);
            }}
            className={`${chipBase} rounded-lg border border-dashed border-[#08415C]/50 text-[#08415C] font-bold flex items-center gap-1 hover:bg-[#FAF5E6]`}
          >
            <Plus className="w-3 h-3" /> Add response
          </button>
        )}
        {custom.length > 0 && !adding && (
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            className={`${chipBase} rounded-lg border border-stone-200 text-stone-500 font-semibold flex items-center gap-1 hover:bg-stone-50`}
            title="Rename or remove custom responses"
          >
            <Pencil className="w-3 h-3" /> {editing ? "Done" : "Edit list"}
          </button>
        )}
      </div>

      {adding && (
        <div className="flex flex-wrap items-center gap-1.5 p-2 bg-[#FAF8F5] border border-[#E5D8B8] rounded-xl">
          <input
            autoFocus
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                createResponse();
              }
            }}
            maxLength={60}
            placeholder="New response, e.g. Out of town"
            className="flex-1 min-w-[140px] px-2 py-1.5 border border-stone-300 rounded-lg text-xs bg-white outline-none"
          />
          <div className="flex items-center gap-1">
            {CUSTOM_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewColor(c)}
                className={`w-4 h-4 rounded-full ${COLOR_DOT[c]} ${newColor === c ? "ring-2 ring-offset-1 ring-[#08415C]" : ""}`}
                title={c}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={busy || !newLabel.trim()}
            onClick={createResponse}
            className="px-2.5 py-1.5 bg-[#08415C] text-white rounded-lg text-xs font-bold disabled:opacity-50"
          >
            {busy ? "Saving..." : "Add"}
          </button>
          <button type="button" onClick={() => setAdding(false)} className="p-1 text-stone-500 hover:text-stone-800">
            <X className="w-3.5 h-3.5" />
          </button>
          {error && <div className="w-full text-[11px] text-rose-700">{error}</div>}
        </div>
      )}

      {editing && custom.length > 0 && (
        <div className="p-2 bg-[#FAF8F5] border border-[#E5D8B8] rounded-xl space-y-1">
          <div className="text-[10px] font-bold uppercase text-stone-400">Custom responses</div>
          {custom.map((opt) => (
            <div key={opt.value} className="flex items-center gap-1.5 text-xs">
              {renameId === opt.value ? (
                <>
                  <input
                    autoFocus
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    maxLength={60}
                    className="flex-1 px-2 py-1 border border-stone-300 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => renameResponse(opt.value)}
                    className="px-2 py-1 bg-[#08415C] text-white rounded-lg font-bold"
                  >
                    Save
                  </button>
                  <button type="button" onClick={() => setRenameId(null)} className="p-1 text-stone-500">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 font-semibold text-stone-700">
                    {opt.icon} {opt.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRenameId(opt.value);
                      setRenameText(opt.label);
                    }}
                    className="p-1 text-stone-500 hover:text-[#08415C]"
                    title="Rename"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => removeResponse(opt.value, opt.label)}
                    className="p-1 text-stone-500 hover:text-rose-600"
                    title="Remove from list"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
