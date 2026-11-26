import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireApiUser } from "@/lib/api-utils";

const departmentSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(10)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  building: z.string().trim().min(2).max(120),
  officeRoom: z.string().trim().min(1).max(40),
  budget: z.number().min(0).default(0),
  description: z.string().trim().max(500).optional().nullable(),
});

export async function GET() {
  try {
    await requireApiUser();
    const departments = await prisma.department.findMany({
      include: {
        _count: {
          select: { students: true, faculty: true, courses: true },
        },
      },
      orderBy: { code: "asc" },
    });
    return NextResponse.json({ departments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiUser(["ADMIN"]);
    const body = await request.json();
    const data = departmentSchema.parse(body);

    const department = await prisma.department.create({
      data: {
        ...data,
        description: data.description ?? null,
      },
      include: {
        _count: {
          select: { students: true, faculty: true, courses: true },
        },
      },
    });
    return NextResponse.json({ department }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
