import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireApiUser } from "@/lib/api-utils";

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    let semesterId = searchParams.get("semesterId") || undefined;
    const roomId = searchParams.get("roomId") || undefined;
    const instructorId = searchParams.get("instructorId") || undefined;

    if (!semesterId) {
      const current = await prisma.semester.findFirst({
        where: { isCurrent: true },
        orderBy: { startDate: "desc" },
      });
      semesterId = current?.id;
    }

    if (!semesterId) {
      return NextResponse.json({ slots: [], semester: null });
    }

    const semester = await prisma.semester.findUnique({
      where: { id: semesterId },
    });

    const where: Record<string, unknown> = {
      section: { semesterId },
    };

    if (user.role === "STUDENT") {
      if (!user.studentProfileId) {
        return NextResponse.json({ slots: [], semester });
      }
      where.section = {
        semesterId,
        enrollments: {
          some: {
            studentId: user.studentProfileId,
            status: "ENROLLED",
          },
        },
      };
    } else if (user.role === "FACULTY") {
      if (!user.facultyProfileId) {
        return NextResponse.json({ slots: [], semester });
      }
      where.section = {
        semesterId,
        instructorId: user.facultyProfileId,
      };
    } else {
      // ADMIN can filter by room or instructor
      if (roomId) where.roomId = roomId;
      if (instructorId) {
        where.section = { semesterId, instructorId };
      }
    }

    const slots = await prisma.scheduleSlot.findMany({
      where,
      include: {
        room: true,
        section: {
          include: {
            course: { include: { department: true } },
            instructor: {
              include: {
                user: { select: { firstName: true, lastName: true } },
              },
            },
            _count: {
              select: { enrollments: { where: { status: "ENROLLED" } } },
            },
          },
        },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
    });

    return NextResponse.json({
      semester,
      slots: slots.map((sl) => ({
        id: sl.id,
        sectionId: sl.sectionId,
        dayOfWeek: sl.dayOfWeek,
        startMinutes: sl.startMinutes,
        endMinutes: sl.endMinutes,
        roomCode: sl.room.code,
        building: sl.room.building,
        courseCode: sl.section.course.code,
        courseTitle: sl.section.course.title,
        sectionCode: sl.section.sectionCode,
        credits: sl.section.course.credits,
        departmentCode: sl.section.course.department.code,
        instructorName: `${sl.section.instructor.user.firstName} ${sl.section.instructor.user.lastName}`,
        enrolled: sl.section._count.enrollments,
        capacity: sl.section.capacity,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
