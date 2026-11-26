import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireApiUser } from "@/lib/api-utils";

const roomSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .transform((v) => v.toUpperCase()),
  building: z.string().trim().min(2).max(120),
  roomNumber: z.string().trim().min(1).max(20),
  capacity: z.number().int().min(4).max(1000),
  roomType: z
    .enum(["LECTURE_HALL", "CLASSROOM", "LAB", "SEMINAR", "AUDITORIUM"])
    .default("CLASSROOM"),
  hasProjector: z.boolean().default(true),
  isAccessible: z.boolean().default(true),
});

export async function GET() {
  try {
    await requireApiUser();
    const rooms = await prisma.room.findMany({
      include: {
        _count: { select: { scheduleSlots: true } },
      },
      orderBy: [{ building: "asc" }, { code: "asc" }],
    });
    return NextResponse.json({ rooms });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiUser(["ADMIN"]);
    const data = roomSchema.parse(await request.json());
    const room = await prisma.room.create({
      data,
      include: { _count: { select: { scheduleSlots: true } } },
    });
    return NextResponse.json({ room }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
