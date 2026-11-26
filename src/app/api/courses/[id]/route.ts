import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { createsPrerequisiteCycle } from "@/lib/domain/prerequisites";

const updateCourseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(20)
    .transform((v) => v.toUpperCase())
    .optional(),
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(5).max(1000).optional(),
  credits: z.number().int().min(1).max(6).optional(),
  level: z.number().int().min(100).max(900).optional(),
  departmentId: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
  prerequisites: z
    .array(
      z.object({
        prerequisiteId: z.string().min(1),
        minGrade: z
          .enum(["A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D"])
          .default("C"),
      })
    )
    .optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id } = await context.params;
    const data = updateCourseSchema.parse(await request.json());

    if (data.prerequisites !== undefined) {
      const prereqIds = Array.from(
        new Set(data.prerequisites.map((p) => p.prerequisiteId))
      );
      const existingEdges = await prisma.coursePrerequisite.findMany({
        select: { courseId: true, prerequisiteId: true },
      });
      if (createsPrerequisiteCycle(id, prereqIds, existingEdges)) {
        throw new ApiError(
          400,
          "Circular prerequisite dependency detected. A course cannot directly or transitively require itself."
        );
      }
    }

    const course = await prisma.$transaction(async (tx) => {
      if (data.prerequisites !== undefined) {
        await tx.coursePrerequisite.deleteMany({ where: { courseId: id } });
        if (data.prerequisites.length > 0) {
          await tx.coursePrerequisite.createMany({
            data: data.prerequisites.map((p) => ({
              courseId: id,
              prerequisiteId: p.prerequisiteId,
              minGrade: p.minGrade,
            })),
          });
        }
      }

      return tx.course.update({
        where: { id },
        data: {
          ...(data.code !== undefined && { code: data.code }),
          ...(data.title !== undefined && { title: data.title }),
          ...(data.description !== undefined && {
            description: data.description,
          }),
          ...(data.credits !== undefined && { credits: data.credits }),
          ...(data.level !== undefined && { level: data.level }),
          ...(data.departmentId !== undefined && {
            departmentId: data.departmentId,
          }),
          ...(data.isActive !== undefined && { isActive: data.isActive }),
        },
        include: {
          department: { select: { id: true, code: true, name: true } },
          prerequisites: {
            include: {
              prerequisite: { select: { id: true, code: true, title: true } },
            },
          },
          _count: { select: { sections: true } },
        },
      });
    });

    return NextResponse.json({ course });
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
    const sectionCount = await prisma.courseSection.count({
      where: { courseId: id },
    });
    if (sectionCount > 0) {
      throw new ApiError(
        409,
        "Cannot delete a course that has scheduled sections. Deactivate the course instead."
      );
    }

    await prisma.course.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
