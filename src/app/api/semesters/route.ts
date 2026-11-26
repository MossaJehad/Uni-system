import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

const semesterSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(24)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(3).max(60),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  addDropDeadline: z.string().min(1),
  tuitionPerCredit: z.number().min(0).default(450),
  mandatoryFees: z.number().min(0).default(320),
  status: z
    .enum(["PLANNING", "REGISTRATION_OPEN", "IN_PROGRESS", "COMPLETED"])
    .default("PLANNING"),
  isCurrent: z.boolean().default(false),
});

export async function GET() {
  try {
    await requireApiUser();
    const semesters = await prisma.semester.findMany({
      include: {
        _count: { select: { sections: true, invoices: true } },
      },
      orderBy: { startDate: "desc" },
    });
    return NextResponse.json({ semesters });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiUser(["ADMIN"]);
    const data = semesterSchema.parse(await request.json());

    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    const addDropDeadline = new Date(data.addDropDeadline);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new ApiError(400, "Invalid semester start or end date.");
    }
    if (endDate <= startDate) {
      throw new ApiError(400, "Semester end date must be after start date.");
    }

    const semester = await prisma.$transaction(async (tx) => {
      if (data.isCurrent) {
        await tx.semester.updateMany({
          where: { isCurrent: true },
          data: { isCurrent: false },
        });
      }
      return tx.semester.create({
        data: {
          code: data.code,
          name: data.name,
          startDate,
          endDate,
          addDropDeadline,
          tuitionPerCredit: data.tuitionPerCredit,
          mandatoryFees: data.mandatoryFees,
          status: data.status,
          isCurrent: data.isCurrent,
        },
        include: {
          _count: { select: { sections: true, invoices: true } },
        },
      });
    });

    return NextResponse.json({ semester }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
