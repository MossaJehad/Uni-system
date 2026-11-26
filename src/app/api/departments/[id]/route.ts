import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

const updateDepartmentSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(10)
    .transform((v) => v.toUpperCase())
    .optional(),
  name: z.string().trim().min(2).max(120).optional(),
  building: z.string().trim().min(2).max(120).optional(),
  officeRoom: z.string().trim().min(1).max(40).optional(),
  budget: z.number().min(0).optional(),
  description: z.string().trim().max(500).optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id } = await context.params;
    const data = updateDepartmentSchema.parse(await request.json());

    const department = await prisma.department.update({
      where: { id },
      data,
      include: {
        _count: {
          select: { students: true, faculty: true, courses: true },
        },
      },
    });
    return NextResponse.json({ department });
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

    const counts = await prisma.department.findUnique({
      where: { id },
      select: {
        _count: { select: { students: true, faculty: true, courses: true } },
      },
    });
    if (!counts) {
      throw new ApiError(404, "Department not found.");
    }
    if (
      counts._count.students > 0 ||
      counts._count.faculty > 0 ||
      counts._count.courses > 0
    ) {
      throw new ApiError(
        409,
        "Cannot delete a department that still has assigned students, faculty, or courses."
      );
    }

    await prisma.department.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
