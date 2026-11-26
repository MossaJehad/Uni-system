import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

const updateSemesterSchema = z.object({
  name: z.string().trim().min(3).max(60).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  addDropDeadline: z.string().optional(),
  tuitionPerCredit: z.number().min(0).optional(),
  mandatoryFees: z.number().min(0).optional(),
  status: z
    .enum(["PLANNING", "REGISTRATION_OPEN", "IN_PROGRESS", "COMPLETED"])
    .optional(),
  isCurrent: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id } = await context.params;
    const data = updateSemesterSchema.parse(await request.json());

    const semester = await prisma.$transaction(async (tx) => {
      if (data.isCurrent) {
        await tx.semester.updateMany({
          where: { isCurrent: true, id: { not: id } },
          data: { isCurrent: false },
        });
      }
      return tx.semester.update({
        where: { id },
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.startDate !== undefined && {
            startDate: new Date(data.startDate),
          }),
          ...(data.endDate !== undefined && { endDate: new Date(data.endDate) }),
          ...(data.addDropDeadline !== undefined && {
            addDropDeadline: new Date(data.addDropDeadline),
          }),
          ...(data.tuitionPerCredit !== undefined && {
            tuitionPerCredit: data.tuitionPerCredit,
          }),
          ...(data.mandatoryFees !== undefined && {
            mandatoryFees: data.mandatoryFees,
          }),
          ...(data.status !== undefined && { status: data.status }),
          ...(data.isCurrent !== undefined && { isCurrent: data.isCurrent }),
        },
        include: {
          _count: { select: { sections: true, invoices: true } },
        },
      });
    });

    return NextResponse.json({ semester });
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
    const counts = await prisma.semester.findUnique({
      where: { id },
      select: { _count: { select: { sections: true, invoices: true } } },
    });
    if (!counts) {
      throw new ApiError(404, "Semester not found.");
    }
    if (counts._count.sections > 0 || counts._count.invoices > 0) {
      throw new ApiError(
        409,
        "Cannot delete a semester that has course sections or billing statements."
      );
    }

    await prisma.semester.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
