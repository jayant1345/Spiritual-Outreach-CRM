import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { parseIdList } from "@/lib/memberStatus";
import { getCurrentUser } from "@/lib/auth";
import { completeTasks, endOfTodayIST, nextWeekdayIST, REMINDER_TYPE } from "@/lib/reminders";
import { startOfDayIST } from "@/lib/callingCycle";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
import { getUserAssignedBatchIds, isUserBatchRestricted } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "PENDING";
    const personId = searchParams.get("personId");
    const volunteerId = searchParams.get("volunteerId");
    const scope = searchParams.get("scope"); // "all" | "me"

    const where: any = {};
    if (status !== "ALL") where.status = status;
    if (searchParams.get("type")) where.type = searchParams.get("type");
    // due=today: everything pending up to the end of today (overdue included)
    if (searchParams.get("due") === "today") where.dueDate = { lt: endOfTodayIST() };

    // User isolation with batch coordination support:
    const canViewAll = currentUser?.role === "SUPER_ADMIN" || currentUser?.role === "ADMIN";
    const userBatchIds = getUserAssignedBatchIds(currentUser);
    const hasBatchRestrictions = isUserBatchRestricted(currentUser);

    const volunteerIds = parseIdList(searchParams.get("volunteerIds"));
    if (personId) {
      // One person's tasks (profile reminders): no caller restriction
      where.personId = personId;
    } else if (volunteerIds.length > 0) {
      where.volunteerId = { in: volunteerIds };
    } else if (volunteerId && volunteerId !== "ALL") {
      where.volunteerId = volunteerId;
    } else if (canViewAll && (scope === "all" || volunteerId === "ALL")) {
      // allow viewing all team tasks across entire center
    } else if (hasBatchRestrictions && (scope === "all" || volunteerId === "ALL")) {
      // allow viewing follow-up tasks of devotees in their assigned batch(es) so assigned sevaks can coordinate
      where.person = {
        courseEnrollments: {
          some: {
            batchId: { in: userBatchIds },
          },
        },
      };
    } else if (currentUser) {
      where.volunteerId = currentUser.id;
    }

    const followups = await prisma.followupTask.findMany({
      where,
      orderBy: { dueDate: "asc" },
      include: {
        person: {
          select: {
            id: true,
            fullName: true,
            mobile: true,
            area: true,
            stage: true,
            tags: true,
            assignedVolunteer: { select: { id: true, name: true } },
            courseEnrollments: { select: { batch: { select: { batchName: true } } } },
          },
        },
        volunteer: { select: { id: true, name: true, role: true } },
      },
    });

    return NextResponse.json(followups);
  } catch (error: any) {
    console.error("Error fetching follow-ups:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Create a reminder: weekly on a weekday, on a date, or after N days.
export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const body = await request.json();
    const { personId, mode, weekday, date, days, remarks, priority } = body;
    if (!personId) return NextResponse.json({ error: "personId is required" }, { status: 400 });

    const person = await prisma.person.findUnique({ where: { id: personId }, select: { assignedVolunteerId: true } });
    if (!person) return NextResponse.json({ error: "Contact not found" }, { status: 404 });

    let dueDate: Date;
    let recurWeekday: number | null = null;
    const taskType = mode ? REMINDER_TYPE : body.type || "Calling";
    if (!mode) {
      // Plain follow-up task: { dueDate, type }
      if (!body.dueDate || isNaN(new Date(body.dueDate).getTime())) return NextResponse.json({ error: "Due date is required" }, { status: 400 });
      dueDate = new Date(body.dueDate);
    } else if (mode === "weekly") {
      const wd = Number(weekday);
      if (!Number.isInteger(wd) || wd < 0 || wd > 6) return NextResponse.json({ error: "Choose a weekday" }, { status: 400 });
      recurWeekday = wd;
      dueDate = nextWeekdayIST(wd, new Date(), true);
    } else if (mode === "date") {
      if (!date || isNaN(new Date(date).getTime())) return NextResponse.json({ error: "Choose a date" }, { status: 400 });
      dueDate = startOfDayIST(new Date(`${date}T12:00:00+05:30`));
    } else {
      const n = Number(days);
      if (!Number.isFinite(n) || n < 1 || n > 365) return NextResponse.json({ error: "Choose how many days" }, { status: 400 });
      dueDate = new Date(startOfDayIST(new Date()).getTime() + n * 24 * 60 * 60 * 1000);
    }

    const task = await prisma.followupTask.create({
      data: {
        personId,
        volunteerId: person.assignedVolunteerId || currentUser.id,
        type: taskType,
        status: "PENDING",
        priority: priority || "MEDIUM",
        dueDate,
        recurWeekday,
        remarks: remarks || null,
      },
    });
    await prisma.timelineEvent.create({
      data: {
        personId,
        eventType: "NOTE",
        title: mode ? "Reminder set" : `Follow-up scheduled: ${taskType}`,
        description: `${recurWeekday !== null ? `Every ${WEEKDAYS[recurWeekday]}` : `On ${dueDate.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`}${remarks ? `: ${remarks}` : ""}`,
        createdByUserId: currentUser.id,
      },
    });
    return NextResponse.json(task, { status: 201 });
  } catch (error: any) {
    console.error("Error creating reminder:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Cancel a task / reminder (stops a weekly reminder)
export async function DELETE(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Task ID is required" }, { status: 400 });
    await prisma.followupTask.update({ where: { id }, data: { status: "CANCELLED" } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Error cancelling task:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const body = await request.json();
    const { id, ids, status, remarks } = body;

    // Bulk: { ids: [...], status: "COMPLETED" }
    if (Array.isArray(ids) && ids.length > 0) {
      const count = (status || "COMPLETED") === "COMPLETED"
        ? await completeTasks({ id: { in: ids } })
        : (await prisma.followupTask.updateMany({ where: { id: { in: ids } }, data: { status } })).count;
      return NextResponse.json({ success: true, count });
    }

    if (!id) {
      return NextResponse.json({ error: "Task ID is required" }, { status: 400 });
    }

    // Completing goes through completeTasks so weekly reminders roll over
    if ((status || "COMPLETED") === "COMPLETED") {
      await completeTasks({ id });
    }
    const updated = await prisma.followupTask.update({
      where: { id },
      data: {
        status: status && status !== "COMPLETED" ? status : undefined,
        remarks: remarks !== undefined ? remarks : undefined,
      },
    });

    return NextResponse.json(updated);
  } catch (error: any) {
    console.error("Error updating follow-up:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
