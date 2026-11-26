import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { syncStudentSemesterInvoice } from "@/lib/services/billing-sync";

const updateEnrollmentSchema = z.object({
  status: z.enum(["DROPPED", "WITHDRAWN", "ENROLLED"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser(["ADMIN", "STUDENT"]);
    const { id } = await context.params;
    const data = updateEnrollmentSchema.parse(await request.json());

    const existing = await prisma.enrollment.findUnique({
      where: { id },
      include: {
        section: {
          include: { semester: true, course: true },
        },
      },
    });

    if (!existing) {
      throw new ApiError(404, "Enrollment record not found.");
    }

    if (user.role === "STUDENT") {
      if (existing.studentId !== user.studentProfileId) {
        throw new ApiError(403, "You can only modify your own enrollments.");
      }
      if (data.status !== "DROPPED" && data.status !== "WITHDRAWN") {
        throw new ApiError(400, "Students can only drop or withdraw from enrolled courses.");
      }
      if (existing.status !== "ENROLLED") {
        throw new ApiError(400, "Only currently enrolled courses can be dropped.");
      }
      const pastAddDrop =
        Date.now() > existing.section.semester.addDropDeadline.getTime();
      if (pastAddDrop && data.status === "DROPPED") {
        throw new ApiError(
          400,
          "The add/drop deadline has passed. You may withdraw with a W grade instead."
        );
      }
    }

    const updated = await prisma.enrollment.update({
      where: { id },
      data: {
        status: data.status,
        droppedAt:
          data.status === "DROPPED" || data.status === "WITHDRAWN"
            ? new Date()
            : null,
        ...(data.status === "WITHDRAWN"
          ? { letterGrade: "W", gradePoints: null }
          : {}),
      },
    });

    await syncStudentSemesterInvoice(
      existing.studentId,
      existing.section.semesterId
    );

    return NextResponse.json({ enrollment: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
