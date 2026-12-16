import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const { records, batchTag, customSource, assignVolunteerIds, labels, courseBatchId } = await request.json();
    if (!Array.isArray(records)) {
      return NextResponse.json({ error: "Invalid records payload" }, { status: 400 });
    }

    let imported = 0;
    let duplicates = 0;
    let updated = 0;

    const hasVolunteers = Array.isArray(assignVolunteerIds) && assignVolunteerIds.length > 0;

    // Manual labels chosen at import time (e.g. "Youth", "Kathwada Camp") so the imported data is identifiable
    const extraLabels: string[] = Array.isArray(labels)
      ? labels.map((l: any) => String(l).trim()).filter(Boolean)
      : [];

    // Optional real course batch: imported contacts are enrolled so batch filters work everywhere
    let targetBatch: { id: string; courseId: string } | null = null;
    if (courseBatchId) {
      targetBatch = await prisma.courseBatch.findUnique({
        where: { id: courseBatchId },
        select: { id: true, courseId: true },
      });
    }

    const mergeTags = (existing: string | null | undefined, additions: (string | null | undefined)[]) => {
      const list = existing ? existing.split(",").map((t) => t.trim()).filter(Boolean) : [];
      for (const a of additions) {
        const v = (a || "").trim();
        if (v && !list.some((x) => x.toLowerCase() === v.toLowerCase())) list.push(v);
      }
      return list.join(", ");
    };

    const enrollInBatch = async (personId: string) => {
      if (!targetBatch) return;
      await prisma.courseEnrollment.upsert({
        where: { batchId_personId: { batchId: targetBatch.id, personId } },
        update: {},
        create: { batchId: targetBatch.id, courseId: targetBatch.courseId, personId },
      });
    };

    for (const item of records) {
      // Find mobile from various column names
      const mobileRaw = item["Mobile"] || item["Mobile Number"] || item["Phone"] || item["mobile"];
      if (!mobileRaw) continue;

      const cleanMobile = String(mobileRaw).replace(/[^0-9]/g, "").slice(-10);
      if (cleanMobile.length < 10) continue;

      const fullName = item["Name"] || item["Full Name"] || item["fullName"] || "Devotee";
      const area = item["Area"] || item["Locality"] || item["area"] || "Chandkheda";
      const source = customSource || item["Source"] || item["source"] || "Excel Import";
      const profession = item["Profession"] || item["Occupation"] || "";
      const tags = batchTag || null;
      // Per-row "Label" / "Labels" / "Tag" / "Tags" column: comma or semicolon separated
      const rowLabels: string[] = ["Label", "Labels", "Tag", "Tags", "label", "labels", "tag", "tags"]
        .map((k) => item[k])
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== "")
        .flatMap((v) => String(v).split(/[,;]/))
        .map((v) => v.trim())
        .filter(Boolean);

      // Check duplicate
      const exists = await prisma.person.findUnique({
        where: { mobile: cleanMobile },
      });

      if (exists) {
        // If importing for calling with volunteer assignment or batch tag, update existing record
        const updateData: any = {};
        if (hasVolunteers) {
          updateData.assignedVolunteerId = assignVolunteerIds[(imported + updated) % assignVolunteerIds.length];
          updateData.assignedAt = new Date();
        }
        if (tags || rowLabels.length > 0 || extraLabels.length > 0) {
          const merged = mergeTags(exists.tags, [tags, ...rowLabels, ...extraLabels]);
          if (merged !== (exists.tags || "")) updateData.tags = merged;
        }
        await enrollInBatch(exists.id);

        if (Object.keys(updateData).length > 0) {
          await prisma.person.update({
            where: { id: exists.id },
            data: updateData,
          });

          await prisma.timelineEvent.create({
            data: {
              personId: exists.id,
              eventType: "NOTE",
              title: "Calling List Updated via Import",
              description: `Updated with source '${source}'${tags ? ` • Batch: '${tags}'` : ""}${updateData.assignedVolunteerId ? " • Assigned to caller" : ""}`,
            },
          });

          updated++;
        } else {
          duplicates++;
        }
      } else {
        const assignedVolunteerId = hasVolunteers
          ? assignVolunteerIds[(imported + updated) % assignVolunteerIds.length]
          : null;

        const p = await prisma.person.create({
          data: {
            fullName,
            mobile: cleanMobile,
            whatsappNumber: cleanMobile,
            area,
            source,
            profession,
            tags: mergeTags(null, [tags, ...rowLabels, ...extraLabels]) || null,
            assignedVolunteerId,
            assignedAt: assignedVolunteerId ? new Date() : null,
            stage: "New Contact",
          },
        });

        await prisma.timelineEvent.create({
          data: {
            personId: p.id,
            eventType: "NOTE",
            title: "Imported via Excel / CSV",
            description: `Imported with source '${source}'${tags ? ` • Batch: '${tags}'` : ""}${assignedVolunteerId ? " • Auto-assigned to caller" : ""}`,
          },
        });

        await enrollInBatch(p.id);
        imported++;
      }
    }

    return NextResponse.json({ imported, duplicates, updated });
  } catch (error: any) {
    console.error("Import error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
