"use client";

import { useEffect, useState } from "react";

export interface CallOutcomeConfig {
  value: string;
  label: string;
  icon: string;
  description: string;
  color: string;
  activeColor: string;
  badgeColor: string;
  cardBg: string;
}

export const CALL_OUTCOME_OPTIONS: CallOutcomeConfig[] = [
  {
    value: "YES_WILL_ATTEND",
    label: "Yes, Will Attend",
    icon: "✓",
    description: "Devotee confirmed attendance for program / session",
    color: "border-emerald-300 text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100",
    activeColor: "bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-300",
    cardBg: "bg-emerald-50/70 border-emerald-300",
  },
  {
    value: "NO_WILL_NOT_ATTEND",
    label: "No, Will Not Attend",
    icon: "✗",
    description: "Devotee unable to attend or politely declined",
    color: "border-rose-300 text-rose-800 bg-rose-50/70 hover:bg-rose-100",
    activeColor: "bg-rose-600 text-white border-rose-700 ring-2 ring-rose-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-rose-50 text-rose-800 border-rose-300",
    cardBg: "bg-rose-50/70 border-rose-300",
  },
  {
    value: "CALL_NOT_PICKED",
    label: "Call Not Picked",
    icon: "📞",
    description: "No answer, busy, ringing, or unreachable",
    color: "border-amber-300 text-amber-800 bg-amber-50/70 hover:bg-amber-100",
    activeColor: "bg-amber-600 text-white border-amber-700 ring-2 ring-amber-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-amber-50 text-amber-800 border-amber-300",
    cardBg: "bg-amber-50/70 border-amber-300",
  },
  {
    value: "NOT_CONFIRMED",
    label: "Not Confirmed",
    icon: "❓",
    description: "Uncertain schedule, tentative, or undecided",
    color: "border-purple-300 text-purple-800 bg-purple-50/70 hover:bg-purple-100",
    activeColor: "bg-purple-600 text-white border-purple-700 ring-2 ring-purple-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-purple-50 text-purple-800 border-purple-300",
    cardBg: "bg-purple-50/70 border-purple-300",
  },
  {
    value: "CONFIRM_LATER",
    label: "Confirm Later",
    icon: "⏰",
    description: "Devotee asked to call back or will confirm later",
    color: "border-blue-300 text-blue-800 bg-blue-50/70 hover:bg-blue-100",
    activeColor: "bg-blue-600 text-white border-blue-700 ring-2 ring-blue-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-blue-50 text-blue-800 border-blue-300",
    cardBg: "bg-blue-50/70 border-blue-300",
  },
];

// ---------- Custom call responses (editable list, stored in DB) ----------
// Value format for custom responses: "CUSTOM:<id>" so renaming keeps old call logs linked.
export const CUSTOM_PREFIX = "CUSTOM:";

const COLOR_CLASSES: Record<string, Omit<CallOutcomeConfig, "value" | "label" | "icon" | "description">> = {
  stone: {
    color: "border-stone-300 text-stone-800 bg-stone-50/70 hover:bg-stone-100",
    activeColor: "bg-stone-700 text-white border-stone-800 ring-2 ring-stone-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-stone-100 text-stone-800 border-stone-300",
    cardBg: "bg-stone-50/80 border-stone-300",
  },
  emerald: {
    color: "border-emerald-300 text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100",
    activeColor: "bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-300",
    cardBg: "bg-emerald-50/70 border-emerald-300",
  },
  rose: {
    color: "border-rose-300 text-rose-800 bg-rose-50/70 hover:bg-rose-100",
    activeColor: "bg-rose-600 text-white border-rose-700 ring-2 ring-rose-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-rose-50 text-rose-800 border-rose-300",
    cardBg: "bg-rose-50/70 border-rose-300",
  },
  amber: {
    color: "border-amber-300 text-amber-800 bg-amber-50/70 hover:bg-amber-100",
    activeColor: "bg-amber-600 text-white border-amber-700 ring-2 ring-amber-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-amber-50 text-amber-800 border-amber-300",
    cardBg: "bg-amber-50/70 border-amber-300",
  },
  blue: {
    color: "border-blue-300 text-blue-800 bg-blue-50/70 hover:bg-blue-100",
    activeColor: "bg-blue-600 text-white border-blue-700 ring-2 ring-blue-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-blue-50 text-blue-800 border-blue-300",
    cardBg: "bg-blue-50/70 border-blue-300",
  },
  purple: {
    color: "border-purple-300 text-purple-800 bg-purple-50/70 hover:bg-purple-100",
    activeColor: "bg-purple-600 text-white border-purple-700 ring-2 ring-purple-500 ring-offset-1 shadow-xs",
    badgeColor: "bg-purple-50 text-purple-800 border-purple-300",
    cardBg: "bg-purple-50/70 border-purple-300",
  },
};
export const CUSTOM_COLORS = Object.keys(COLOR_CLASSES);

let customOutcomeCache: CallOutcomeConfig[] = [];
let customLoaded = false;
let customLoading: Promise<void> | null = null;
const customListeners = new Set<() => void>();

const toConfig = (o: any): CallOutcomeConfig => ({
  value: `${CUSTOM_PREFIX}${o.id}`,
  label: o.label,
  icon: o.icon || "💬",
  description: o.active === false ? "Removed custom response" : "Custom response",
  ...(COLOR_CLASSES[o.color] || COLOR_CLASSES.stone),
});

/** Loads custom responses (including removed ones, so old logs still show their label). */
export const loadCustomOutcomes = async (force = false) => {
  if (customLoaded && !force) return;
  if (customLoading && !force) return customLoading;
  customLoading = fetch("/api/call-responses?all=1")
    .then((r) => r.json())
    .then((data) => {
      if (Array.isArray(data)) customOutcomeCache = data.map((o: any) => ({ ...toConfig(o), _active: o.active } as any));
      customLoaded = true;
      customListeners.forEach((fn) => fn());
    })
    .catch((e) => console.error("Failed to load custom call responses:", e))
    .finally(() => {
      customLoading = null;
    });
  return customLoading;
};

/** Built-in + active custom responses, kept in sync across components. */
export const useCallOutcomes = () => {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    customListeners.add(fn);
    loadCustomOutcomes();
    return () => {
      customListeners.delete(fn);
    };
  }, []);
  const custom = customOutcomeCache.filter((o: any) => o._active !== false);
  return { options: [...CALL_OUTCOME_OPTIONS, ...custom], custom, reload: () => loadCustomOutcomes(true) };
};

export const getOutcomeConfig = (outcome: string) => {
  const found = CALL_OUTCOME_OPTIONS.find((o) => o.value === outcome);
  if (found) return found;
  if (outcome && outcome.startsWith(CUSTOM_PREFIX)) {
    const custom = customOutcomeCache.find((o) => o.value === outcome);
    if (custom) return custom;
    return { ...toConfig({ id: outcome.slice(CUSTOM_PREFIX.length), label: "Custom response", color: "stone" }) };
  }

  // Fallback for legacy database entries
  switch (outcome) {
    case "CONNECTED":
    case "INTERESTED":
      return {
        value: outcome,
        label: outcome === "CONNECTED" ? "Connected" : "Interested",
        icon: "✓",
        description: "Legacy outcome",
        color: "border-emerald-300 text-emerald-800 bg-emerald-50",
        activeColor: "bg-emerald-600 text-white border-emerald-700",
        badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-300",
        cardBg: "bg-emerald-50/70 border-emerald-300",
      };
    case "CALL_BACK":
    case "MAYBE":
      return {
        value: outcome,
        label: outcome === "CALL_BACK" ? "Call Back" : "Maybe",
        icon: "⏰",
        description: "Legacy outcome",
        color: "border-blue-300 text-blue-800 bg-blue-50",
        activeColor: "bg-blue-600 text-white border-blue-700",
        badgeColor: "bg-blue-50 text-blue-800 border-blue-300",
        cardBg: "bg-blue-50/70 border-blue-300",
      };
    case "NOT_REACHABLE":
      return {
        value: outcome,
        label: "Not Reachable",
        icon: "🚫",
        description: "Legacy outcome",
        color: "border-amber-300 text-amber-800 bg-amber-50",
        activeColor: "bg-amber-600 text-white border-amber-700",
        badgeColor: "bg-amber-50 text-amber-800 border-amber-300",
        cardBg: "bg-amber-50/70 border-amber-300",
      };
    case "NO_ANSWER":
      return {
        value: outcome,
        label: "No Answer",
        icon: "📞",
        description: "Legacy outcome",
        color: "border-amber-300 text-amber-800 bg-amber-50",
        activeColor: "bg-amber-600 text-white border-amber-700",
        badgeColor: "bg-amber-50 text-amber-800 border-amber-300",
        cardBg: "bg-amber-50/70 border-amber-300",
      };
    case "NOT_INTERESTED":
    case "WRONG_NUMBER":
    case "DO_NOT_CONTACT":
      return {
        value: outcome,
        label: outcome.replace(/_/g, " "),
        icon: "✗",
        description: "Legacy outcome",
        color: "border-rose-300 text-rose-800 bg-rose-50",
        activeColor: "bg-rose-600 text-white border-rose-700",
        badgeColor: "bg-rose-50 text-rose-800 border-rose-300",
        cardBg: "bg-rose-50/70 border-rose-300",
      };
    default:
      return {
        value: outcome || "COMPLETED",
        label: outcome ? outcome.replace(/_/g, " ") : "Completed",
        icon: "✓",
        description: "",
        color: "border-stone-300 text-stone-800 bg-stone-50",
        activeColor: "bg-stone-700 text-white",
        badgeColor: "bg-stone-100 text-stone-800 border-stone-300",
        cardBg: "bg-[#FAF8F5] border-[#E5D8B8]",
      };
  }
};

