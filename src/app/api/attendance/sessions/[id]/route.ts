import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

const updateSessionAttendanceSchema = z.object({
  topic: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  records: z
    .array(
      z.object({
        studentId: z.string().min(1),
        status: z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"]),
        remarks: z.string().trim().max(300).optional().nullable(),
      })
    )
    .min(1),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser(["ADMIN", "FACULTY"]);
    const { id } = await context.params;
    const data = updateSessionAttendanceSchema.parse(await request.json());

    const session = await prisma.classSession.findUnique({
      where: { id },
      include: { section: { select: { instructorId: true } } },
    });
    if (!session) {
      throw new ApiError(404, "Class session not found.");
    }
    if (
      user.role === "FACULTY" &&
      session.section.instructorId !== user.facultyProfileId
    ) {
      throw new ApiError(
        403,
        "You can only update attendance for sections you teach."
      );
    }

    await prisma.$transaction(async (tx) => {
      if (data.topic !== undefined || data.notes !== undefined) {
        await tx.classSession.update({
          where: { id },
          data: {
            ...(data.topic !== undefined && { topic: data.topic }),
            ...(data.notes !== undefined && { notes: data.notes }),
          },
        });
      }

      for (const rec of data.records) {
        await tx.attendanceRecord.upsert({
          where: {
            sessionId_studentId: {
              sessionId: id,
              studentId: rec.studentId,
            },
          },
          create: {
            sessionId: id,
            studentId: rec.studentId,
            status: rec.status,
            remarks: rec.remarks ?? null,
            markedById: user.id,
          },
          update: {
            status: rec.status,
            remarks: rec.remarks ?? null,
            markedById: user.id,
            markedAt: new Date(),
          },
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser(["ADMIN", "FACULTY"]);
    const { id } = await context.params;

    const session = await prisma.classSession.findUnique({
      where: { id },
      include: { section: { select: { instructorId: true } } },
    });
    if (!session) {
      throw new ApiError(404, "Class session not found.");
    }
    if (
      user.role === "FACULTY" &&
      session.section.instructorId !== user.facultyProfileId
    ) {
      throw new ApiError(
        403,
        "You can only delete attendance sessions for sections you teach."
      );
    }

    await prisma.classSession.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
