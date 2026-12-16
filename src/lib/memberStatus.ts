import prisma from "@/lib/prisma";
import { promotedStage } from "@/lib/lifecycle";

/**
 * Automatic lifecycle step (New Contact -> Pipeline -> Member) for these people.
 * Manual stages (Well Wisher / Inactive) and higher stages are left alone.
 */
export async function promotePeople(personIds: string[], target: string) {
  const ids = Array.from(new Set(personIds.filter(Boolean)));
  if (ids.length === 0) return;
  const people = await prisma.person.findMany({ where: { id: { in: ids } }, select: { id: true, stage: true } });
  for (const p of people) {
    const next = promotedStage(p.stage, target);
    if (next && next !== p.stage) {
      await prisma.person.update({ where: { id: p.id }, data: { stage: next } });
    }
  }
}

// Stages that take a person out of the calling flow. They are set manually.
export const INACTIVE_STAGES = ["Inactive", "Well Wisher", "On Hold / Inactive"];

export const isInactiveStage = (stage?: string | null) => !!stage && INACTIVE_STAGES.includes(stage);

/** Prisma filter for people who are out of the calling flow. */
export const inactiveWhere = { OR: [{ active: false }, { stage: { in: INACTIVE_STAGES } }] };

/** Prisma filter for people who are in the calling flow. */
export const activeWhere = { active: true, stage: { notIn: INACTIVE_STAGES } };

/**
 * Moving someone to Inactive / Well Wisher removes them from caller assignment and
 * pending call tasks, and records when it happened.
 */
export async function moveOutOfCalling(personIds: string[], stage: string, byUserId?: string | null) {
  if (personIds.length === 0) return;
  const now = new Date();
  await prisma.person.updateMany({
    where: { id: { in: personIds } },
    data: { stage, active: false, inactiveAt: now, assignedVolunteerId: null, assignedAt: null },
  });
  await prisma.followupTask.updateMany({
    where: { personId: { in: personIds }, status: "PENDING" },
    data: { status: "CANCELLED", completedAt: now },
  });
  await prisma.timelineEvent.createMany({
    data: personIds.map((personId) => ({
      personId,
      eventType: "MILESTONE",
      title: `Moved to ${stage}`,
      description: `Removed from calling lists and caller assignment (${stage}).`,
      createdByUserId: byUserId || null,
    })),
  });
}

/** Parse "id1,id2" style multi-caller filters. */
export const parseIdList = (raw: string | null) =>
  (raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s !== "ALL");
