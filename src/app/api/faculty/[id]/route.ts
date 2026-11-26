import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

const updateFacultySchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
  departmentId: z.string().min(1).optional(),
  title: z.string().trim().min(2).max(120).optional(),
  officeLocation: z.string().trim().min(1).max(60).optional(),
  officeHours: z.string().trim().max(120).optional().nullable(),
  specialization: z.string().trim().max(200).optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id } = await context.params;
    const data = updateFacultySchema.parse(await request.json());

    const existing = await prisma.facultyProfile.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError(404, "Faculty record not found.");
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

      return tx.facultyProfile.update({
        where: { id },
        data: {
          ...(data.departmentId !== undefined && {
            departmentId: data.departmentId,
          }),
          ...(data.title !== undefined && { title: data.title }),
          ...(data.officeLocation !== undefined && {
            officeLocation: data.officeLocation,
          }),
          ...(data.officeHours !== undefined && {
            officeHours: data.officeHours,
          }),
          ...(data.specialization !== undefined && {
            specialization: data.specialization,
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

    return NextResponse.json({ faculty: updated });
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
    const existing = await prisma.facultyProfile.findUnique({
      where: { id },
      include: { _count: { select: { sections: true } } },
    });
    if (!existing) {
      throw new ApiError(404, "Faculty record not found.");
    }
    if (existing._count.sections > 0) {
      throw new ApiError(
        409,
        "Cannot delete a faculty member assigned to active or historical course sections. Reassign sections first."
      );
    }

    await prisma.user.delete({ where: { id: existing.userId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
