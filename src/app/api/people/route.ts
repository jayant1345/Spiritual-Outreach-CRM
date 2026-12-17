import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { parseIdList, inactiveWhere, activeWhere } from "@/lib/memberStatus";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission, getUserAssignedBatchIds, isUserBatchRestricted } from "@/lib/permissions";
import { loadCycleContext, getPersonCycleStart, isCallInCurrentCycle } from "@/lib/callingCycle";

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query") || "";
    const area = searchParams.get("area") || "";
    const stage = searchParams.get("stage") || "";
    const source = searchParams.get("source") || "";
    const volunteerId = searchParams.get("volunteerId") || "";
    const tag = searchParams.get("tag") || searchParams.get("batch") || "";
    // Multi-caller filter: volunteerIds=id1,id2 (admin can view several callers at once)
    const volunteerIds = parseIdList(searchParams.get("volunteerIds"));
    // status=active (in calling flow) | inactive (Inactive / Well Wisher) | all (default)
    const memberStatus = searchParams.get("status") || "all";

    const where: any = {};

    // RBAC: Check whether user can view all devotees or only their assigned contacts/batches
    const canViewAll = currentUser ? hasPermission(currentUser, "devotees:view_all") : false;
    const userBatchIds = getUserAssignedBatchIds(currentUser);
    const hasBatchRestrictions = isUserBatchRestricted(currentUser);

    if (hasBatchRestrictions) {
      // Devotee is assigned to specific batch(es) for calling / devotee care sewa:
      // Show contacts enrolled in these permitted batches so all assigned sevaks can coordinate together
      where.courseEnrollments = {
        some: {
          batchId: { in: userBatchIds },
        },
      };
      if (volunteerIds.length > 0) {
        where.OR = [
          { assignedVolunteerId: { in: volunteerIds } },
          { assignedVolunteerId: null },
        ];
      } else if (volunteerId && volunteerId !== "ALL") {
        where.OR = [
          { assignedVolunteerId: volunteerId },
          { assignedVolunteerId: null },
        ];
      }
    } else if (!canViewAll && currentUser) {
      if (currentUser.role === "CALLING_VOLUNTEER") {
        where.assignedVolunteerId = currentUser.id;
      } else if (currentUser.role === "RELATIONSHIP_VOLUNTEER") {
        where.relationshipVolunteerId = currentUser.id;
      }
    } else if (volunteerIds.length > 0) {
      where.assignedVolunteerId = { in: volunteerIds };
    } else if (volunteerId && volunteerId !== "ALL") {
      if (volunteerId === "UNASSIGNED") {
        where.assignedVolunteerId = null;
      } else {
        where.assignedVolunteerId = volunteerId;
      }
    }

    if (query) {
      where.AND = where.AND || [];
      where.AND.push({
        OR: [
          { fullName: { contains: query, mode: "insensitive" } },
          { mobile: { contains: query, mode: "insensitive" } },
          { email: { contains: query, mode: "insensitive" } },
          { area: { contains: query, mode: "insensitive" } },
          { tags: { contains: query, mode: "insensitive" } },
        ],
      });
    }

    if (memberStatus === "inactive" || memberStatus === "active") {
      where.AND = where.AND || [];
      where.AND.push(memberStatus === "inactive" ? inactiveWhere : activeWhere);
    }

    if (area && area !== "ALL") where.area = { contains: area, mode: "insensitive" };
    if (stage && stage !== "ALL") where.stage = stage;
    if (source && source !== "ALL" && !searchParams.get("batch")) where.source = source;

    // Exact course-batch filter by id (batchIds=id1,id2)
    const batchIds = parseIdList(searchParams.get("batchIds") || searchParams.get("batchId"));
    if (batchIds.length > 0) {
      where.AND = where.AND || [];
      where.AND.push({ courseEnrollments: { some: { batchId: { in: batchIds } } } });
    }

    // Batch / campaign label filter. A real course batch name matches ONLY people enrolled
    // in that batch (old tags from an earlier batch no longer mix other batches' people in).
    // Any other label matches a whole tag or the source exactly, not a partial name.
    const batchFilter = searchParams.get("batch") || tag;
    let labelFilter: string | null = null;
    if (batchFilter && batchFilter !== "ALL") {
      where.AND = where.AND || [];
      const matchingBatches = await prisma.courseBatch.findMany({
        where: { batchName: { equals: batchFilter.trim(), mode: "insensitive" } },
        select: { id: true },
      });
      if (matchingBatches.length > 0) {
        where.AND.push({
          courseEnrollments: { some: { batchId: { in: matchingBatches.map((b) => b.id) } } },
        });
      } else {
        labelFilter = batchFilter.trim().toLowerCase();
        where.AND.push({
          OR: [
            { tags: { contains: batchFilter.trim(), mode: "insensitive" } },
            { source: { equals: batchFilter.trim(), mode: "insensitive" } },
          ],
        });
      }
    }

    const people = await prisma.person.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        assignedVolunteer: { select: { id: true, name: true, role: true } },
        relationshipVolunteer: { select: { id: true, name: true } },
        courseEnrollments: {
          select: {
            id: true,
            status: true,
            attendancePercent: true,
            course: { select: { title: true } },
            batch: { select: { id: true, batchName: true } },
          },
        },
        programParticipations: {
          select: {
            id: true,
            invitationStatus: true,
            attendanceStatus: true,
            program: { select: { title: true } },
          },
        },
        callLogs: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            outcome: true,
            notes: true,
            createdAt: true,
            callType: true,
            volunteer: { select: { id: true, name: true } },
          },
        },
        sessionAttendances: {
          orderBy: { recordedAt: "desc" },
          take: 3,
          select: {
            id: true,
            status: true,
            recordedAt: true,
            session: {
              select: {
                id: true,
                sessionNumber: true,
                title: true,
                sessionDate: true,
              },
            },
          },
        },
      },
    });

    // Weekly calling cycle: split the latest call into current-cycle vs previous-week response
    const cycleCtx = await loadCycleContext();
    // Label filter: keep whole-tag matches only ("Batch 1" must not match "Batch 12")
    const labelMatched = labelFilter
      ? people.filter(
          (p: any) =>
            (p.source || "").trim().toLowerCase() === labelFilter ||
            (p.tags || "")
              .split(",")
              .map((t: string) => t.replace(/^calling batch:\s*/i, "").trim().toLowerCase())
              .includes(labelFilter)
        )
      : people;

    const withCycle = labelMatched.map((p: any) => {
      const cycleStart = getPersonCycleStart(
        cycleCtx,
        (p.courseEnrollments || []).map((e: any) => e.batch?.id).filter(Boolean)
      );
      const latest = p.callLogs && p.callLogs.length > 0 ? p.callLogs[0] : null;
      const inCurrent = latest ? isCallInCurrentCycle(latest.createdAt, cycleStart) : false;
      return {
        ...p,
        cycleStart,
        currentCall: inCurrent ? latest : null,
        previousCall: latest && !inCurrent ? latest : null,
      };
    });

    return NextResponse.json(withCycle);
  } catch (error: any) {
    console.error("Error fetching people:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser || !hasPermission(currentUser, "devotees:create")) {
      return NextResponse.json({ error: "Unauthorized. Permission to add devotees is required." }, { status: 403 });
    }

    const body = await request.json();
    const {
      fullName,
      mobile,
      whatsappNumber,
      email,
      area,
      ageGroup,
      profession,
      source,
      stage,
      assignedVolunteerId,
      relationshipVolunteerId,
      tags,
      notes,
      address,
      japaDailyRounds,
      spiritualMentor,
      customData,
      photoUrl,
      courseId,
      batchId,
    } = body;

    if (!fullName || !mobile) {
      return NextResponse.json(
        { error: "Full Name and Mobile Number are required" },
        { status: 400 }
      );
    }

    const defaultVolunteerId = assignedVolunteerId || (currentUser?.role === "CALLING_VOLUNTEER" ? currentUser.id : null);

    let finalCustomData: any = null;
    if (customData) {
      finalCustomData = typeof customData === "object" ? customData : JSON.parse(customData);
    }
    if (photoUrl) {
      finalCustomData = { ...(finalCustomData || {}), photoUrl };
    }

    const person = await prisma.person.create({
      data: {
        fullName,
        mobile,
        whatsappNumber: whatsappNumber || mobile,
        email,
        area,
        ageGroup,
        profession,
        source: source || "Reference",
        stage: stage || "New Contact",
        assignedVolunteerId: defaultVolunteerId,
        assignedAt: defaultVolunteerId ? new Date() : null,
        relationshipVolunteerId,
        tags: Array.isArray(tags) ? tags.join(", ") : tags,
        notes,
        address,
        japaDailyRounds: japaDailyRounds ? parseInt(japaDailyRounds) : 0,
        spiritualMentor,
        customData: finalCustomData ? JSON.stringify(finalCustomData) : null,
      },
    });

    // Auto-enroll into Course & Batch if selected during contact creation
    if (courseId && batchId) {
      try {
        await prisma.courseEnrollment.create({
          data: {
            personId: person.id,
            courseId,
            batchId,
            status: "ACTIVE",
            attendancePercent: 0,
          },
        });

        const batch = await prisma.courseBatch.findUnique({
          where: { id: batchId },
          include: { course: { select: { title: true } } },
        });

        await prisma.timelineEvent.create({
          data: {
            personId: person.id,
            eventType: "COURSE_ENROLL",
            title: `Enrolled in ${batch?.course.title || "Course"} (${batch?.batchName || "Batch"})`,
            description: `Directly enrolled upon contact creation.`,
            createdByUserId: currentUser?.id,
          },
        });
      } catch (enrollErr) {
        console.error("Error auto-enrolling devotee in batch:", enrollErr);
      }
    }

    await prisma.timelineEvent.create({
      data: {
        personId: person.id,
        eventType: "NOTE",
        title: "Devotee Profile Registered",
        description: `Profile added to CRM by ${currentUser?.name || "Volunteer"}. Initial Stage: ${person.stage}.`,
        createdByUserId: currentUser?.id,
      },
    });

    return NextResponse.json(person, { status: 201 });
  } catch (error: any) {
    console.error("Error creating person:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
