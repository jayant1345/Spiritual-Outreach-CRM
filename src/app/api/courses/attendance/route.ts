import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { evaluateCourseRegularity } from "@/lib/regularity";
import { promotePeople } from "@/lib/memberStatus";
import { STAGE_MEMBER } from "@/lib/lifecycle";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { sessionId, enrollmentId, personId, status, notes } = body;

    // 1. Upsert attendance record
    const attendance = await prisma.sessionAttendance.upsert({
      where: {
        sessionId_personId: {
          sessionId,
          personId,
        },
      },
      update: {
        status,
        notes,
        recordedAt: new Date(),
      },
      create: {
        sessionId,
        enrollmentId,
        personId,
        status,
        notes,
      },
      include: {
        session: true,
      },
    });

    // 2. Recalculate enrollment regularity
    const allAttendances = await prisma.sessionAttendance.findMany({
      where: { enrollmentId },
    });

    const attendedCount = allAttendances.filter((a) => a.status === "PRESENT").length;
    const totalRecorded = allAttendances.length;

    const evalResult = evaluateCourseRegularity(totalRecorded, attendedCount);

    await prisma.courseEnrollment.update({
      where: { id: enrollmentId },
      data: {
        attendancePercent: evalResult.attendancePercent,
        status: evalResult.status,
      },
    });

    // Status lifecycle: attending a session makes the person a Member automatically
    if (status === "PRESENT") {
      await promotePeople([personId], STAGE_MEMBER);
    }

    // 3. Log to 360 timeline
    await prisma.timelineEvent.create({
      data: {
        personId,
        eventType: "COURSE_SESSION",
        title: `Session ${attendance.session.sessionNumber} Attendance: [${status}]`,
        description: `Marked ${status}. Regularity standing: ${evalResult.statusLabel} (${evalResult.attendancePercent}%)`,
      },
    });

    // 4. Section 26: If student is ABSENT, automatically generate an Absentee Follow-up Task
    // Only for people with a caller (otherwise there is nobody to own the task),
    // and only once per person while a follow-up is already pending.
    if (status === "ABSENT") {
      const person = await prisma.person.findUnique({
        where: { id: personId },
        select: { assignedVolunteerId: true, active: true },
      });
      const pending = person?.assignedVolunteerId
        ? await prisma.followupTask.count({ where: { personId, status: "PENDING" } })
        : 0;

      if (person?.assignedVolunteerId && person.active !== false && pending === 0) {
        await prisma.followupTask.create({
          data: {
            personId,
            volunteerId: person.assignedVolunteerId,
            type: "Calling",
            status: "PENDING",
            dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000), // Due in 24 hours
            priority: "URGENT",
            remarks: `Missed Session ${attendance.session.sessionNumber}. Follow-up with session recording & notes.`,
          },
        });
      }
    }

    return NextResponse.json({
      success: true,
      attendance,
      regularity: evalResult,
    });
  } catch (error: any) {
    console.error("Error logging attendance:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
