"use client";

import React from "react";

/** Responses that mean "coming": the call form then asks how many will come. */
export const isYesOutcome = (outcome?: string | null) => outcome === "YES_WILL_ATTEND";

/** Small − n + counter for "how many will come" (default 1). */
export default function ExpectedCount({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="font-semibold text-emerald-800">How many will come?</span>
      <div className="flex items-center rounded-lg border border-emerald-300 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => onChange(Math.max(1, value - 1))}
          className="w-7 h-7 font-bold text-emerald-700 hover:bg-emerald-50"
          aria-label="Fewer"
        >
          −
        </button>
        <span className="w-7 text-center font-bold text-stone-800">{value}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(50, value + 1))}
          className="w-7 h-7 font-bold text-emerald-700 hover:bg-emerald-50"
          aria-label="More"
        >
          +
        </button>
      </div>
    </div>
  );
}
