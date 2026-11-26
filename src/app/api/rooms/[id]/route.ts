import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

const updateRoomSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .transform((v) => v.toUpperCase())
    .optional(),
  building: z.string().trim().min(2).max(120).optional(),
  roomNumber: z.string().trim().min(1).max(20).optional(),
  capacity: z.number().int().min(4).max(1000).optional(),
  roomType: z
    .enum(["LECTURE_HALL", "CLASSROOM", "LAB", "SEMINAR", "AUDITORIUM"])
    .optional(),
  hasProjector: z.boolean().optional(),
  isAccessible: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id } = await context.params;
    const data = updateRoomSchema.parse(await request.json());

    const room = await prisma.room.update({
      where: { id },
      data,
      include: { _count: { select: { scheduleSlots: true } } },
    });
    return NextResponse.json({ room });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id } = await context.params;

    const slotCount = await prisma.scheduleSlot.count({ where: { roomId: id } });
    if (slotCount > 0) {
      throw new ApiError(
        409,
        "Cannot delete a room currently assigned to scheduled course sections."
      );
    }

    await prisma.room.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
