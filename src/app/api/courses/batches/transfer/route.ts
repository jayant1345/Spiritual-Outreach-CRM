import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";

/**
 * Move / copy members between batches (any course), or merge a whole batch into another.
 *
 * Body:
 *   { mode: "move" | "copy", enrollmentIds: string[], toBatchId }
 *       move: the enrollment switches to the target batch (removed from the old one)
 *       copy: the person is also enrolled in the target batch (stays in the old one)
 *   { mode: "merge", fromBatchId, toBatchId }
 *       every member of fromBatchId is moved into toBatchId; fromBatchId is then marked inactive
 *       (its sessions & attendance history are kept, nothing is deleted)
 */
export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser || !hasPermission(currentUser, "courses:manage")) {
      return NextResponse.json({ error: "Courses management permission required." }, { status: 403 });
    }

    const { mode, enrollmentIds, fromBatchId, toBatchId } = await request.json();
    if (!["move", "copy", "merge"].includes(mode) || !toBatchId) {
      return NextResponse.json({ error: "mode and toBatchId are required" }, { status: 400 });
    }
    if (mode === "merge" && (!fromBatchId || fromBatchId === toBatchId)) {
      return NextResponse.json({ error: "Choose two different batches to merge" }, { status: 400 });
    }

    const target = await prisma.courseBatch.findUnique({
      where: { id: toBatchId },
      include: { course: { select: { title: true } } },
    });
    if (!target) return NextResponse.json({ error: "Target batch not found" }, { status: 404 });

    const sources = await prisma.courseEnrollment.findMany({
      where:
        mode === "merge"
          ? { batchId: fromBatchId }
          : { id: { in: Array.isArray(enrollmentIds) ? enrollmentIds : [] } },
      include: { batch: { select: { id: true, batchName: true } } },
    });
    if (sources.length === 0) {
      return NextResponse.json({ error: "No members selected" }, { status: 400 });
    }

    const already = new Set(
      (
        await prisma.courseEnrollment.findMany({
          where: { batchId: toBatchId, personId: { in: sources.map((e) => e.personId) } },
          select: { personId: true },
        })
      ).map((e) => e.personId)
    );

    let moved = 0;
    let copied = 0;
    let skipped = 0;
    const targetTag = target.batchName.trim();

    for (const enr of sources) {
      if (enr.batchId === toBatchId) {
        skipped++;
        continue;
      }
      const isMove = mode !== "copy";
      const inTarget = already.has(enr.personId);

      if (isMove) {
        if (inTarget) {
          // Already in the target batch: just leave the old batch
          await prisma.courseEnrollment.delete({ where: { id: enr.id } });
        } else {
          await prisma.courseEnrollment.update({
            where: { id: enr.id },
            data: { batchId: toBatchId, courseId: target.courseId },
          });
        }
        moved++;
      } else {
        if (inTarget) {
          skipped++;
          continue;
        }
        await prisma.courseEnrollment.create({
          data: { personId: enr.personId, courseId: target.courseId, batchId: toBatchId, status: "ACTIVE" },
        });
        copied++;
      }
      already.add(enr.personId);

      // Keep the batch tag in step: drop the old batch's tag on a move, add the new one
      const person = await prisma.person.findUnique({ where: { id: enr.personId }, select: { tags: true } });
      const oldTag = enr.batch?.batchName?.trim().toLowerCase();
      let tags = (person?.tags || "").split(",").map((t) => t.trim()).filter(Boolean);
      if (isMove && oldTag) tags = tags.filter((t) => t.toLowerCase() !== oldTag);
      if (!tags.some((t) => t.toLowerCase() === targetTag.toLowerCase())) tags.push(targetTag);
      await prisma.person.update({ where: { id: enr.personId }, data: { tags: tags.join(", ") } });

      await prisma.timelineEvent.create({
        data: {
          personId: enr.personId,
          eventType: "COURSE_ENROLL",
          title: isMove
            ? `Moved from ${enr.batch?.batchName || "batch"} to ${target.course.title} (${target.batchName})`
            : `Also added to ${target.course.title} (${target.batchName})`,
          description: `${mode === "merge" ? "Batch merge" : "Batch transfer"} by ${currentUser.name}.`,
          createdByUserId: currentUser.id,
        },
      });
    }

    if (mode === "merge") {
      await prisma.courseBatch.update({ where: { id: fromBatchId }, data: { active: false } });
    }

    return NextResponse.json({
      success: true,
      moved,
      copied,
      skipped,
      message:
        mode === "copy"
          ? `Added ${copied} member(s) to ${target.batchName}${skipped ? ` (${skipped} already there)` : ""}.`
          : `Moved ${moved} member(s) to ${target.batchName}${skipped ? ` (${skipped} skipped)` : ""}.`,
    });
  } catch (error: any) {
    console.error("Batch transfer error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
