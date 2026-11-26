import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

const createSessionSchema = z.object({
  sectionId: z.string().min(1),
  sessionDate: z.string().min(1),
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
    .default([]),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiUser(["ADMIN", "FACULTY"]);
    const data = createSessionSchema.parse(await request.json());

    const section = await prisma.courseSection.findUnique({
      where: { id: data.sectionId },
      include: {
        enrollments: {
          where: { status: { in: ["ENROLLED", "COMPLETED"] } },
          select: { studentId: true },
        },
      },
    });
    if (!section) {
      throw new ApiError(404, "Course section not found.");
    }
    if (
      user.role === "FACULTY" &&
      section.instructorId !== user.facultyProfileId
    ) {
      throw new ApiError(
        403,
        "You can only record attendance for sections you teach."
      );
    }

    const sessionDate = new Date(data.sessionDate);
    if (Number.isNaN(sessionDate.getTime())) {
      throw new ApiError(400, "Invalid session date.");
    }

    const enrolledIds = new Set(section.enrollments.map((e) => e.studentId));
    const validRecords = data.records.filter((r) => enrolledIds.has(r.studentId));

    // If no records supplied, initialize all enrolled students as PRESENT
    const initialRecords =
      validRecords.length > 0
        ? validRecords
        : section.enrollments.map((e) => ({
            studentId: e.studentId,
            status: "PRESENT" as const,
            remarks: null,
          }));

    const session = await prisma.classSession.create({
      data: {
        sectionId: data.sectionId,
        sessionDate,
        topic: data.topic ?? null,
        notes: data.notes ?? null,
        records: {
          create: initialRecords.map((r) => ({
            studentId: r.studentId,
            status: r.status,
            remarks: r.remarks ?? null,
            markedById: user.id,
          })),
        },
      },
      include: { records: true },
    });

    return NextResponse.json({ session }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
