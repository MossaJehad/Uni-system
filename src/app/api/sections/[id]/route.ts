import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { validateSectionSchedules } from "@/lib/services/section-validation";

const scheduleSlotSchema = z.object({
  roomId: z.string().min(1),
  dayOfWeek: z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT"]),
  startMinutes: z.number().int().min(0).max(1439),
  endMinutes: z.number().int().min(1).max(1440),
});

const updateSectionSchema = z.object({
  instructorId: z.string().min(1).optional(),
  capacity: z.number().int().min(1).max(500).optional(),
  syllabusSummary: z.string().trim().max(1000).optional().nullable(),
  schedules: z.array(scheduleSlotSchema).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id } = await context.params;
    const data = updateSectionSchema.parse(await request.json());

    const existing = await prisma.courseSection.findUnique({
      where: { id },
      include: {
        schedules: true,
        _count: { select: { enrollments: { where: { status: "ENROLLED" } } } },
      },
    });
    if (!existing) {
      throw new ApiError(404, "Course section not found.");
    }

    const nextCapacity = data.capacity ?? existing.capacity;
    if (nextCapacity < existing._count.enrollments) {
      throw new ApiError(
        400,
        `Cannot reduce capacity below currently enrolled students (${existing._count.enrollments}).`
      );
    }

    const nextInstructorId = data.instructorId ?? existing.instructorId;
    const nextSchedules =
      data.schedules ??
      existing.schedules.map((s) => ({
        roomId: s.roomId,
        dayOfWeek: s.dayOfWeek,
        startMinutes: s.startMinutes,
        endMinutes: s.endMinutes,
      }));

    await validateSectionSchedules({
      semesterId: existing.semesterId,
      instructorId: nextInstructorId,
      capacity: nextCapacity,
      schedules: nextSchedules,
      excludeSectionId: id,
    });

    const section = await prisma.$transaction(async (tx) => {
      if (data.schedules !== undefined) {
        await tx.scheduleSlot.deleteMany({ where: { sectionId: id } });
        if (data.schedules.length > 0) {
          await tx.scheduleSlot.createMany({
            data: data.schedules.map((s) => ({
              sectionId: id,
              roomId: s.roomId,
              dayOfWeek: s.dayOfWeek,
              startMinutes: s.startMinutes,
              endMinutes: s.endMinutes,
            })),
          });
        }
      }

      return tx.courseSection.update({
        where: { id },
        data: {
          ...(data.instructorId !== undefined && {
            instructorId: data.instructorId,
          }),
          ...(data.capacity !== undefined && { capacity: data.capacity }),
          ...(data.syllabusSummary !== undefined && {
            syllabusSummary: data.syllabusSummary,
          }),
        },
        include: {
          course: { include: { department: true } },
          semester: true,
          instructor: { include: { user: true } },
          schedules: { include: { room: true } },
          _count: {
            select: { enrollments: { where: { status: "ENROLLED" } } },
          },
        },
      });
    });

    return NextResponse.json({ section });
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
    const activeCount = await prisma.enrollment.count({
      where: { sectionId: id, status: { in: ["ENROLLED", "COMPLETED"] } },
    });
    if (activeCount > 0) {
      throw new ApiError(
        409,
        "Cannot delete a section with active or completed enrollments."
      );
    }
    await prisma.courseSection.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
