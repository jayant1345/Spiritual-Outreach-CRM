import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { loadCycleContext, getPersonCycleStart, isCallInCurrentCycle } from "@/lib/callingCycle";

/**
 * Weekly calling cycle reset (idempotent, safe to call on every Calling Desk load).
 *
 * Once the program/session date has passed, a contact whose call was already done
 * (and who has no pending follow-up scheduled) is moved back to the Unassigned pool,
 * so the next week's calls can be distributed fresh. Contacts assigned AFTER their
 * last call (i.e. a new, not-yet-done assignment) are left untouched.
 */
export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ctx = await loadCycleContext();

    const assigned = await prisma.person.findMany({
      where: { assignedVolunteerId: { not: null } },
      select: {
        id: true,
        assignedAt: true,
        courseEnrollments: { select: { batchId: true } },
        callLogs: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
        followupTasks: { where: { status: "PENDING" }, take: 1, select: { id: true } },
      },
    });

    const toReset: string[] = [];
    for (const p of assigned) {
      const lastCall = p.callLogs[0];
      if (!lastCall) continue; // never called -> still pending, keep assignment
      if (p.followupTasks.length > 0) continue; // follow-up scheduled -> keep with caller

      const cycleStart = getPersonCycleStart(ctx, p.courseEnrollments.map((e) => e.batchId));
      if (!cycleStart || isCallInCurrentCycle(lastCall.createdAt, cycleStart)) continue;

      // Assigned again after the last call -> this is a fresh assignment, keep it
      if (p.assignedAt && p.assignedAt.getTime() > lastCall.createdAt.getTime()) continue;

      toReset.push(p.id);
    }

    if (toReset.length > 0) {
      await prisma.person.updateMany({
        where: { id: { in: toReset } },
        data: { assignedVolunteerId: null, assignedAt: null },
      });
      await prisma.timelineEvent.createMany({
        data: toReset.map((personId) => ({
          personId,
          eventType: "NOTE",
          title: "Moved to Unassigned (weekly reset)",
          description:
            "Call was completed and the program date has passed with no follow-up scheduled. Moved back to the Unassigned pool for the next calling cycle.",
        })),
      });
    }

    return NextResponse.json({ reset: toReset.length });
  } catch (error: any) {
    console.error("Error in calling cycle reset:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
