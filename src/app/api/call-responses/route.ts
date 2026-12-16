import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const COLORS = ["stone", "emerald", "rose", "amber", "blue", "purple"];

// GET custom call responses (active only unless ?all=1)
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const all = searchParams.get("all") === "1";
    const options = await prisma.callResponseOption.findMany({
      where: all ? {} : { active: true },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(options);
  } catch (error: any) {
    console.error("Error fetching call responses:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST create a new custom call response
export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { label, icon, color } = await request.json();
    const clean = String(label || "").trim();
    if (!clean) return NextResponse.json({ error: "Response label is required" }, { status: 400 });
    if (clean.length > 60) return NextResponse.json({ error: "Response label is too long" }, { status: 400 });

    // Re-activate an existing response with the same label instead of duplicating it
    const existing = await prisma.callResponseOption.findFirst({
      where: { label: { equals: clean, mode: "insensitive" } },
    });
    if (existing) {
      const revived = existing.active
        ? existing
        : await prisma.callResponseOption.update({ where: { id: existing.id }, data: { active: true } });
      return NextResponse.json(revived);
    }

    const option = await prisma.callResponseOption.create({
      data: {
        label: clean,
        icon: String(icon || "💬").slice(0, 4),
        color: COLORS.includes(color) ? color : "stone",
      },
    });
    return NextResponse.json(option, { status: 201 });
  } catch (error: any) {
    console.error("Error creating call response:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
