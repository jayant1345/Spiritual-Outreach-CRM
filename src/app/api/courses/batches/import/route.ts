import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser || !hasPermission(currentUser, "courses:manage")) {
      return NextResponse.json({ error: "Unauthorized. Courses management permission required." }, { status: 403 });
    }

    const { batchId, records, preview, decisions } = await request.json();
    // decisions: { [mobile]: "add" | "move" | "skip" } for contacts already in the CRM
    const decisionFor = (mobile: string): "add" | "move" | "skip" =>
      decisions && ["add", "move", "skip"].includes(decisions[mobile]) ? decisions[mobile] : "add";

    if (!batchId || !Array.isArray(records) || records.length === 0) {
      return NextResponse.json({ error: "Batch ID and rows array are required" }, { status: 400 });
    }

    const batch = await prisma.courseBatch.findUnique({
      where: { id: batchId },
      include: { course: true },
    });

    if (!batch) {
      return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    }

    const batchTag = batch.batchName.trim();

    const mobileOf = (item: any): string | null => {
      const raw =
        item["Mobile"] || item["Mobile Number"] || item["Phone"] || item["phone"] || item["mobile"] ||
        item["Contact"] || item["WhatsApp"] || item["WhatsApp Number"];
      if (!raw) return null;
      const m = String(raw).replace(/[^0-9]/g, "").slice(-10);
      return m.length === 10 ? m : null;
    };

    // Preview: which rows are already in the CRM, with their current batch, status and last call
    if (preview) {
      const mobiles = Array.from(new Set(records.map(mobileOf).filter(Boolean))) as string[];
      const existing = await prisma.person.findMany({
        where: { mobile: { in: mobiles } },
        select: {
          id: true,
          fullName: true,
          mobile: true,
          stage: true,
          notes: true,
          tags: true,
          assignedVolunteer: { select: { name: true } },
          courseEnrollments: {
            select: { batchId: true, batch: { select: { batchName: true } }, course: { select: { title: true } } },
          },
          callLogs: { orderBy: { createdAt: "desc" }, take: 1, select: { outcome: true, notes: true, createdAt: true } },
        },
      });
      return NextResponse.json({
        total: records.length,
        valid: mobiles.length,
        duplicates: existing.map((p) => ({
          id: p.id,
          fullName: p.fullName,
          mobile: p.mobile,
          stage: p.stage,
          notes: p.notes,
          tags: p.tags,
          caller: p.assignedVolunteer?.name || null,
          inThisBatch: p.courseEnrollments.some((e) => e.batchId === batchId),
          batches: p.courseEnrollments
            .filter((e) => e.batchId !== batchId)
            .map((e) => ({ batchId: e.batchId, label: `${e.course?.title || "Course"} › ${e.batch?.batchName || "Batch"}` })),
          lastCall: p.callLogs[0] || null,
        })),
      });
    }

    let movedMembers = 0;
    let skippedByChoice = 0;
    let newMembers = 0;
    let existingMembers = 0;
    let alreadyEnrolled = 0;
    let skippedInvalid = 0;

    for (const item of records) {
      // Find mobile from multiple possible column keys
      const rawMobile =
        item["Mobile"] ||
        item["Mobile Number"] ||
        item["Phone"] ||
        item["phone"] ||
        item["mobile"] ||
        item["Contact"] ||
        item["WhatsApp"] ||
        item["WhatsApp Number"];

      if (!rawMobile) {
        skippedInvalid++;
        continue;
      }

      const cleanMobile = String(rawMobile).replace(/[^0-9]/g, "").slice(-10);
      if (cleanMobile.length < 10) {
        skippedInvalid++;
        continue;
      }

      const fullName =
        item["Name"] ||
        item["Full Name"] ||
        item["Student Name"] ||
        item["Devotee Name"] ||
        item["fullName"] ||
        "Devotee";

      const area = item["Area"] || item["Area / Locality"] || item["Locality"] || item["City"] || item["area"] || "Chandkheda";
      const rowLabels: string[] = ["Label", "Labels", "Tag", "Tags"]
        .map((k) => item[k])
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== "")
        .flatMap((v) => String(v).split(/[,;]/))
        .map((v) => v.trim())
        .filter(Boolean);
      const profession = item["Profession"] || item["Occupation"] || "";
      const ageGroup = item["Age Group"] || item["Age"] || "";

      // Check if person exists in master directory
      let person = await prisma.person.findUnique({
        where: { mobile: cleanMobile },
      });

      if (person) {
        const choice = decisionFor(cleanMobile);
        if (choice === "skip") {
          skippedByChoice++;
          continue;
        }

        let existingTags = person.tags
          ? person.tags.split(",").map((t) => t.trim()).filter(Boolean)
          : [];

        // Move: leave the batches they were in (enrollment removed, that batch tag dropped)
        if (choice === "move") {
          const others = await prisma.courseEnrollment.findMany({
            where: { personId: person.id, batchId: { not: batchId } },
            include: { batch: { select: { batchName: true } } },
          });
          if (others.length > 0) {
            const dropTags = new Set(others.map((o) => (o.batch?.batchName || "").trim().toLowerCase()));
            existingTags = existingTags.filter((t) => !dropTags.has(t.toLowerCase()));
            await prisma.courseEnrollment.deleteMany({ where: { id: { in: others.map((o) => o.id) } } });
            await prisma.timelineEvent.create({
              data: {
                personId: person.id,
                eventType: "COURSE_ENROLL",
                title: `Moved to ${batch.batchName}`,
                description: `Moved from ${others.map((o) => o.batch?.batchName).join(", ")} during batch import by ${currentUser.name}.`,
                createdByUserId: currentUser.id,
              },
            });
            movedMembers++;
          }
        }

        // Tag them with the batch name (and any labels from the file)
        let changed = false;
        for (const t of [batchTag, ...rowLabels]) {
          if (!existingTags.some((x) => x.toLowerCase() === t.toLowerCase())) {
            existingTags.push(t);
            changed = true;
          }
        }
        if (changed || choice === "move") {
          person = await prisma.person.update({
            where: { id: person.id },
            data: { tags: existingTags.join(", ") },
          });
        }

        // Check if already enrolled in this batch
        const enr = await prisma.courseEnrollment.findFirst({
          where: { personId: person.id, batchId },
        });

        if (enr) {
          alreadyEnrolled++;
        } else {
          await prisma.courseEnrollment.create({
            data: {
              personId: person.id,
              courseId: batch.courseId,
              batchId,
              status: "ACTIVE",
              attendancePercent: 0,
            },
          });

          await prisma.timelineEvent.create({
            data: {
              personId: person.id,
              eventType: "COURSE_ENROLL",
              title: `Enrolled in ${batch.course.title} (${batch.batchName})`,
              description: `Enrolled via Excel Batch Import by ${currentUser.name}. Tagged '${batchTag}'.`,
              createdByUserId: currentUser.id,
            },
          });

          existingMembers++;
        }
      } else {
        // Create new devotee and enroll
        const newPerson = await prisma.person.create({
          data: {
            fullName,
            mobile: cleanMobile,
            whatsappNumber: cleanMobile,
            area,
            profession,
            ageGroup,
            source: `${batch.course.title} - ${batch.batchName}`,
            tags: [batchTag, ...rowLabels.filter((l) => l.toLowerCase() !== batchTag.toLowerCase())].join(", "),
            stage: "New Contact",
          },
        });

        await prisma.courseEnrollment.create({
          data: {
            personId: newPerson.id,
            courseId: batch.courseId,
            batchId,
            status: "ACTIVE",
            attendancePercent: 0,
          },
        });

        await prisma.timelineEvent.create({
          data: {
            personId: newPerson.id,
            eventType: "COURSE_ENROLL",
            title: `Registered & Enrolled in ${batch.course.title} (${batch.batchName})`,
            description: `Registered and enrolled via Excel Batch Import by ${currentUser.name}.`,
            createdByUserId: currentUser.id,
          },
        });

        newMembers++;
      }
    }

    return NextResponse.json({
      success: true,
      batchName: batch.batchName,
      enrolled: newMembers + existingMembers,
      newMembers,
      existingMembers,
      alreadyEnrolled,
      skippedInvalid,
      movedMembers,
      skippedByChoice,
      message: `Enrolled ${newMembers + existingMembers} devotees into ${batch.batchName} (${newMembers} newly registered, ${existingMembers} existing directory members linked).`,
    });
  } catch (error: any) {
    console.error("Batch Excel import error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
