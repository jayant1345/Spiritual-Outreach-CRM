import prisma from "@/lib/prisma";

// Weekly calling cycle helpers.
// A "cycle" runs from the day after the last program/session that has already passed.
// Calls logged before the cycle start belong to the previous week: their response is
// kept for reference but no longer drives the card colour / "called" status.

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight (IST) at the start of the IST calendar day containing `d`, as a UTC Date. */
export function startOfDayIST(d: Date): Date {
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - IST_OFFSET_MS);
}

/** Cycle start that follows a session held on `sessionDate`: midnight IST of the next day. */
function cycleStartAfter(sessionDate: Date): Date {
  return new Date(startOfDayIST(sessionDate).getTime() + DAY_MS);
}

export interface CycleContext {
  batchCycleStart: Map<string, Date>;
  fallbackCycleStart: Date | null;
}

/**
 * Loads, for every course batch, the start of its current calling cycle
 * (day after its latest session whose date has passed). People without a batch
 * fall back to the latest past Program.
 */
export async function loadCycleContext(): Promise<CycleContext> {
  const todayStart = startOfDayIST(new Date());

  const grouped = await prisma.courseSession.groupBy({
    by: ["batchId"],
    where: { sessionDate: { lt: todayStart } },
    _max: { sessionDate: true },
  });

  const batchCycleStart = new Map<string, Date>();
  for (const g of grouped) {
    if (g._max.sessionDate) batchCycleStart.set(g.batchId, cycleStartAfter(g._max.sessionDate));
  }

  const lastProgram = await prisma.program.findFirst({
    where: { eventDate: { lt: todayStart }, status: { not: "CANCELLED" } },
    orderBy: { eventDate: "desc" },
    select: { eventDate: true },
  });

  return {
    batchCycleStart,
    fallbackCycleStart: lastProgram ? cycleStartAfter(lastProgram.eventDate) : null,
  };
}

/** Cycle start for a person, given the batch ids they are enrolled in. */
export function getPersonCycleStart(ctx: CycleContext, batchIds: string[]): Date | null {
  let best: Date | null = null;
  for (const id of batchIds) {
    const d = ctx.batchCycleStart.get(id);
    if (d && (!best || d > best)) best = d;
  }
  return best || ctx.fallbackCycleStart;
}

/** True when the call was logged in the current cycle (or there is no cycle boundary yet). */
export function isCallInCurrentCycle(callCreatedAt: Date | string, cycleStart: Date | null): boolean {
  if (!cycleStart) return true;
  return new Date(callCreatedAt).getTime() >= cycleStart.getTime();
}
