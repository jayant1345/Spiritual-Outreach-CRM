import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { startOfDayIST } from "@/lib/callingCycle";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * GET ?sessionId= : who said "Yes, will attend" on a call for this session, and how many
 * people they said would come. The window is the calling week before the session:
 * from the day after the batch's previous session up to the end of the session day.
 */
export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const sessionId = new URL(request.url).searchParams.get("sessionId");
    if (!sessionId) return NextResponse.json({ error: "sessionId is required" }, { status: 400 });

    const session = await prisma.courseSession.findUnique({ where: { id: sessionId } });
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    const prev = await prisma.courseSession.findFirst({
      where: { batchId: session.batchId, sessionDate: { lt: startOfDayIST(session.sessionDate) } },
      orderBy: { sessionDate: "desc" },
      select: { sessionDate: true },
    });
    const sessionDayStart = startOfDayIST(session.sessionDate);
    const from = prev ? new Date(startOfDayIST(prev.sessionDate).getTime() + DAY_MS) : new Date(sessionDayStart.getTime() - 14 * DAY_MS);
    const to = new Date(sessionDayStart.getTime() + DAY_MS);

    const enrollments = await prisma.courseEnrollment.findMany({
      where: { batchId: session.batchId },
      select: { personId: true },
    });
    const personIds = enrollments.map((e) => e.personId);

    const calls = await prisma.callLog.findMany({
      where: { personId: { in: personIds }, createdAt: { gte: from, lt: to } },
      orderBy: { createdAt: "desc" },
      select: { personId: true, outcome: true, expectedCount: true },
    });

    // Latest response per person in the window decides
    const latest = new Map<string, { outcome: string; expectedCount: number | null }>();
    for (const c of calls) if (!latest.has(c.personId)) latest.set(c.personId, c);

    const yes: { personId: string; count: number }[] = [];
    latest.forEach((c, personId) => {
      if (c.outcome === "YES_WILL_ATTEND") yes.push({ personId, count: c.expectedCount || 1 });
    });

    return NextResponse.json({
      expected: yes.reduce((n, y) => n + y.count, 0),
      yesContacts: yes.length,
      yes,
    });
  } catch (error: any) {
    console.error("Expected attendance error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
