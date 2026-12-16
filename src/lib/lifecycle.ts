// Member status lifecycle (client-safe: no database imports).
//
//   New Contact  -> added to the CRM, never called
//   Pipeline     -> has been called at least once
//   Member       -> has attended a session / program
//   Well Wisher, Inactive -> set by hand; out of the calling flow
//
// New Contact -> Pipeline -> Member happens automatically. A person never moves
// backwards automatically, and the two manual stages are never changed automatically.

export const STAGE_NEW = "New Contact";
export const STAGE_PIPELINE = "Pipeline";
export const STAGE_MEMBER = "Member";
export const STAGE_WELL_WISHER = "Well Wisher";
export const STAGE_INACTIVE = "Inactive";

export const AUTO_STAGES = [STAGE_NEW, STAGE_PIPELINE, STAGE_MEMBER];
export const MANUAL_STAGES = [STAGE_WELL_WISHER, STAGE_INACTIVE];
export const LIFECYCLE_STAGES = [...AUTO_STAGES, ...MANUAL_STAGES];

export const STAGE_HINTS: Record<string, string> = {
  [STAGE_NEW]: "Added, not called yet",
  [STAGE_PIPELINE]: "Called at least once",
  [STAGE_MEMBER]: "Attends sessions / programs",
  [STAGE_WELL_WISHER]: "Manual – not in calling lists",
  [STAGE_INACTIVE]: "Manual – not in calling lists",
};

// Older stage names still stored on some records, mapped onto the lifecycle.
export const LEGACY_STAGE_MAP: Record<string, string> = {
  "New Person": STAGE_NEW,
  "New Member": STAGE_NEW,
  "New Seeker": STAGE_NEW,
  Contacted: STAGE_PIPELINE,
  Interested: STAGE_PIPELINE,
  Invited: STAGE_PIPELINE,
  Confirmed: STAGE_PIPELINE,
  Registered: STAGE_PIPELINE,
  "Follow-up Required": STAGE_PIPELINE,
  "Not Interested": STAGE_PIPELINE,
  Attended: STAGE_MEMBER,
  Regular: STAGE_MEMBER,
  Connected: STAGE_MEMBER,
  "Relationship Follow-up": STAGE_MEMBER,
  "On Hold / Inactive": STAGE_INACTIVE,
};

export function normalizeStage(stage?: string | null): string {
  if (!stage) return STAGE_NEW;
  if (LIFECYCLE_STAGES.includes(stage)) return stage;
  return LEGACY_STAGE_MAP[stage] || STAGE_NEW;
}

const RANK: Record<string, number> = { [STAGE_NEW]: 0, [STAGE_PIPELINE]: 1, [STAGE_MEMBER]: 2 };

/**
 * The stage a person should move to after an event, or null when nothing changes.
 * Never moves backwards and never touches Well Wisher / Inactive.
 */
export function promotedStage(current: string | null | undefined, target: string): string | null {
  const now = normalizeStage(current);
  if (MANUAL_STAGES.includes(now)) return null;
  if ((RANK[target] ?? -1) > (RANK[now] ?? -1)) return target;
  // Legacy value that maps to the same rank: store the new name
  return current !== now ? now : null;
}

export const STAGE_BADGE_CLASSES: Record<string, string> = {
  [STAGE_NEW]: "bg-sky-50 text-sky-800 border-sky-200",
  [STAGE_PIPELINE]: "bg-amber-50 text-amber-800 border-amber-200",
  [STAGE_MEMBER]: "bg-emerald-50 text-emerald-800 border-emerald-200",
  [STAGE_WELL_WISHER]: "bg-violet-50 text-violet-800 border-violet-200",
  [STAGE_INACTIVE]: "bg-stone-100 text-stone-600 border-stone-200",
};
