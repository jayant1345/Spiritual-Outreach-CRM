import prisma from "@/lib/prisma";
import { startOfDayIST } from "@/lib/callingCycle";

// Reminders are FollowupTasks with type "Reminder". A weekly reminder carries
// recurWeekday (0 = Sunday … 6 = Saturday, IST); when it is completed the next
// occurrence is created automatically.

export const REMINDER_TYPE = "Reminder";
const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const istWeekday = (d: Date) => new Date(d.getTime() + IST_OFFSET_MS).getUTCDay();

/** Start (IST midnight) of the next day with the given weekday; today counts only when includeToday. */
export function nextWeekdayIST(weekday: number, from: Date = new Date(), includeToday = false): Date {
  const dayStart = startOfDayIST(from);
  for (let i = includeToday ? 0 : 1; i <= 7; i++) {
    const d = new Date(dayStart.getTime() + i * DAY_MS);
    if (istWeekday(d) === weekday) return d;
  }
  return new Date(dayStart.getTime() + 7 * DAY_MS);
}

/** End of today in IST (exclusive bound for "due by today"). */
export function endOfTodayIST(): Date {
  return new Date(startOfDayIST(new Date()).getTime() + DAY_MS);
}

/**
 * Marks the pending tasks matching `where` as completed and schedules the next
 * occurrence of any weekly reminder among them. Returns the number completed.
 */
export async function completeTasks(where: any): Promise<number> {
  const tasks = await prisma.followupTask.findMany({
    where: { ...where, status: "PENDING" },
    select: { id: true, personId: true, volunteerId: true, type: true, priority: true, remarks: true, recurWeekday: true },
  });
  if (tasks.length === 0) return 0;

  await prisma.followupTask.updateMany({
    where: { id: { in: tasks.map((t) => t.id) } },
    data: { status: "COMPLETED", completedAt: new Date() },
  });

  for (const t of tasks) {
    if (t.recurWeekday === null || t.recurWeekday === undefined) continue;
    await prisma.followupTask.create({
      data: {
        personId: t.personId,
        volunteerId: t.volunteerId,
        type: t.type,
        priority: t.priority,
        remarks: t.remarks,
        recurWeekday: t.recurWeekday,
        status: "PENDING",
        dueDate: nextWeekdayIST(t.recurWeekday),
      },
    });
  }
  return tasks.length;
}
