import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireApiUser } from "@/lib/api-utils";
import { validateSectionSchedules } from "@/lib/services/section-validation";

const scheduleSlotSchema = z.object({
  roomId: z.string().min(1),
  dayOfWeek: z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT"]),
  startMinutes: z.number().int().min(0).max(1439),
  endMinutes: z.number().int().min(1).max(1440),
});

const createSectionSchema = z.object({
  courseId: z.string().min(1),
  semesterId: z.string().min(1),
  sectionCode: z
    .string()
    .trim()
    .min(1)
    .max(10)
    .transform((v) => v.toUpperCase()),
  instructorId: z.string().min(1),
  capacity: z.number().int().min(1).max(500),
  syllabusSummary: z.string().trim().max(1000).optional().nullable(),
  schedules: z.array(scheduleSlotSchema).default([]),
});

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    const semesterId = searchParams.get("semesterId") || undefined;
    const instructorId = searchParams.get("instructorId") || undefined;
    const courseId = searchParams.get("courseId") || undefined;
    const mine = searchParams.get("mine") === "true";

    const where: Record<string, unknown> = {};
    if (semesterId) where.semesterId = semesterId;
    if (courseId) where.courseId = courseId;
    if (mine && user.role === "FACULTY" && user.facultyProfileId) {
      where.instructorId = user.facultyProfileId;
    } else if (instructorId) {
      where.instructorId = instructorId;
    }

    const sections = await prisma.courseSection.findMany({
      where,
      include: {
        course: {
          include: {
            department: { select: { id: true, code: true, name: true } },
            prerequisites: {
              include: {
                prerequisite: { select: { id: true, code: true, title: true } },
              },
            },
          },
        },
        semester: {
          select: { id: true, code: true, name: true, status: true, isCurrent: true },
        },
        instructor: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
          },
        },
        schedules: {
          include: { room: true },
          orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
        },
        _count: {
          select: {
            enrollments: { where: { status: "ENROLLED" } },
            assessments: true,
            classSessions: true,
          },
        },
      },
      orderBy: [{ semester: { startDate: "desc" } }, { course: { code: "asc" } }, { sectionCode: "asc" }],
    });

    return NextResponse.json({ sections });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiUser(["ADMIN"]);
    const data = createSectionSchema.parse(await request.json());

    await validateSectionSchedules({
      semesterId: data.semesterId,
      instructorId: data.instructorId,
      capacity: data.capacity,
      schedules: data.schedules,
    });

    const section = await prisma.courseSection.create({
      data: {
        courseId: data.courseId,
        semesterId: data.semesterId,
        sectionCode: data.sectionCode,
        instructorId: data.instructorId,
        capacity: data.capacity,
        syllabusSummary: data.syllabusSummary ?? null,
        schedules: {
          create: data.schedules.map((s) => ({
            roomId: s.roomId,
            dayOfWeek: s.dayOfWeek,
            startMinutes: s.startMinutes,
            endMinutes: s.endMinutes,
          })),
        },
      },
      include: {
        course: { include: { department: true } },
        semester: true,
        instructor: { include: { user: true } },
        schedules: { include: { room: true } },
        _count: {
          select: { enrollments: { where: { status: "ENROLLED" } } },
        },
      },
    });

    return NextResponse.json({ section }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
