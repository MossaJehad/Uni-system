import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { createsPrerequisiteCycle } from "@/lib/domain/prerequisites";

const prerequisiteInputSchema = z.object({
  prerequisiteId: z.string().min(1),
  minGrade: z
    .enum(["A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D"])
    .default("C"),
});

const createCourseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(20)
    .transform((v) => v.toUpperCase()),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(1000),
  credits: z.number().int().min(1).max(6),
  level: z.number().int().min(100).max(900).default(100),
  departmentId: z.string().min(1),
  isActive: z.boolean().default(true),
  prerequisites: z.array(prerequisiteInputSchema).default([]),
});

export async function GET(request: Request) {
  try {
    await requireApiUser();
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get("departmentId") || undefined;

    const courses = await prisma.course.findMany({
      where: departmentId ? { departmentId } : undefined,
      include: {
        department: { select: { id: true, code: true, name: true } },
        prerequisites: {
          include: {
            prerequisite: { select: { id: true, code: true, title: true } },
          },
        },
        _count: { select: { sections: true } },
      },
      orderBy: { code: "asc" },
    });

    return NextResponse.json({ courses });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiUser(["ADMIN"]);
    const data = createCourseSchema.parse(await request.json());

    const uniquePrereqIds = Array.from(
      new Set(data.prerequisites.map((p) => p.prerequisiteId))
    );

    if (uniquePrereqIds.length > 0) {
      const count = await prisma.course.count({
        where: { id: { in: uniquePrereqIds } },
      });
      if (count !== uniquePrereqIds.length) {
        throw new ApiError(400, "One or more selected prerequisites do not exist.");
      }
      const existingEdges = await prisma.coursePrerequisite.findMany({
        select: { courseId: true, prerequisiteId: true },
      });
      if (createsPrerequisiteCycle("__new__", uniquePrereqIds, existingEdges)) {
        throw new ApiError(400, "Prerequisite selection introduces a circular dependency.");
      }
    }

    const course = await prisma.course.create({
      data: {
        code: data.code,
        title: data.title,
        description: data.description,
        credits: data.credits,
        level: data.level,
        departmentId: data.departmentId,
        isActive: data.isActive,
        prerequisites: {
          create: data.prerequisites.map((p) => ({
            prerequisiteId: p.prerequisiteId,
            minGrade: p.minGrade,
          })),
        },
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

    return NextResponse.json({ course }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
