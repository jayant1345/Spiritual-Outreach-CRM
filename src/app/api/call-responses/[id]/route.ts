import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const COLORS = ["stone", "emerald", "rose", "amber", "blue", "purple"];

// PATCH rename / recolour a custom call response
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { label, icon, color, active } = await request.json();
    const data: any = {};
    if (label !== undefined) {
      const clean = String(label).trim();
      if (!clean || clean.length > 60) {
        return NextResponse.json({ error: "Invalid response label" }, { status: 400 });
      }
      data.label = clean;
    }
    if (icon !== undefined) data.icon = String(icon || "💬").slice(0, 4);
    if (color !== undefined && COLORS.includes(color)) data.color = color;
    if (active !== undefined) data.active = Boolean(active);

    const option = await prisma.callResponseOption.update({ where: { id: params.id }, data });
    return NextResponse.json(option);
  } catch (error: any) {
    console.error("Error updating call response:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE hides a custom response (soft delete, so old call logs keep their label)
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    const currentUser = await getCurrentUser(request);
    if (!currentUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    await prisma.callResponseOption.update({ where: { id: params.id }, data: { active: false } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Error deleting call response:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
