import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

const updateStudentSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
  departmentId: z.string().min(1).optional(),
  advisorId: z.string().optional().nullable(),
  program: z.string().trim().min(2).max(120).optional(),
  expectedGradYear: z.number().int().min(2004).max(2050).optional(),
  standing: z
    .enum([
      "GOOD_STANDING",
      "DEANS_LIST",
      "PROBATION",
      "GRADUATED",
      "LEAVE_OF_ABSENCE",
    ])
    .optional(),
  maxCreditsPerTerm: z.number().int().min(6).max(24).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id } = await context.params;
    const data = updateStudentSchema.parse(await request.json());

    const existing = await prisma.studentProfile.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError(404, "Student record not found.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (
        data.firstName !== undefined ||
        data.lastName !== undefined ||
        data.phone !== undefined ||
        data.status !== undefined
      ) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(data.firstName !== undefined && { firstName: data.firstName }),
            ...(data.lastName !== undefined && { lastName: data.lastName }),
            ...(data.phone !== undefined && { phone: data.phone }),
            ...(data.status !== undefined && { status: data.status }),
          },
        });
      }

      return tx.studentProfile.update({
        where: { id },
        data: {
          ...(data.departmentId !== undefined && {
            departmentId: data.departmentId,
          }),
          ...(data.advisorId !== undefined && {
            advisorId: data.advisorId || null,
          }),
          ...(data.program !== undefined && { program: data.program }),
          ...(data.expectedGradYear !== undefined && {
            expectedGradYear: data.expectedGradYear,
          }),
          ...(data.standing !== undefined && { standing: data.standing }),
          ...(data.maxCreditsPerTerm !== undefined && {
            maxCreditsPerTerm: data.maxCreditsPerTerm,
          }),
        },
        include: {
          user: {
            select: {
              email: true,
              firstName: true,
              lastName: true,
              status: true,
              phone: true,
            },
          },
          department: true,
        },
      });
    });

    return NextResponse.json({ student: updated });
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
    const existing = await prisma.studentProfile.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError(404, "Student record not found.");
    }

    // Deleting User cascades to StudentProfile, Enrollments, Invoices, AttendanceRecords
    await prisma.user.delete({ where: { id: existing.userId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
