import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    const sectionId = searchParams.get("sectionId") || undefined;

    if (user.role === "STUDENT") {
      if (!user.studentProfileId) {
        return NextResponse.json({ role: "STUDENT", courses: [] });
      }
      const enrollments = await prisma.enrollment.findMany({
        where: {
          studentId: user.studentProfileId,
          status: { in: ["ENROLLED", "COMPLETED"] },
        },
        include: {
          section: {
            include: {
              course: true,
              semester: true,
              instructor: {
                include: { user: { select: { firstName: true, lastName: true } } },
              },
              classSessions: {
                orderBy: { sessionDate: "desc" },
                include: {
                  records: {
                    where: { studentId: user.studentProfileId },
                  },
                },
              },
            },
          },
        },
        orderBy: [{ section: { semester: { startDate: "desc" } } }, { section: { course: { code: "asc" } } }],
      });

      const courses = enrollments.map((enr) => {
        const logs = enr.section.classSessions.map((sess) => {
          const rec = sess.records.at(0);
          const status: string = rec ? rec.status : "UNMARKED";
          return {
            sessionId: sess.id,
            sessionDate: sess.sessionDate,
            topic: sess.topic,
            status,
            remarks: rec?.remarks ?? null,
          };
        });
        const marked = logs.filter((l) => l.status !== "UNMARKED");
        const attended = marked.filter(
          (l) => l.status === "PRESENT" || l.status === "LATE" || l.status === "EXCUSED"
        ).length;
        const rate =
          marked.length > 0 ? Math.round((attended / marked.length) * 100) : 100;

        return {
          sectionId: enr.sectionId,
          courseCode: enr.section.course.code,
          courseTitle: enr.section.course.title,
          sectionCode: enr.section.sectionCode,
          semesterName: enr.section.semester.name,
          instructorName: `${enr.section.instructor.user.firstName} ${enr.section.instructor.user.lastName}`,
          totalSessions: logs.length,
          presentCount: marked.filter((l) => l.status === "PRESENT").length,
          lateCount: marked.filter((l) => l.status === "LATE").length,
          absentCount: marked.filter((l) => l.status === "ABSENT").length,
          excusedCount: marked.filter((l) => l.status === "EXCUSED").length,
          attendanceRate: rate,
          sessions: logs,
        };
      });

      return NextResponse.json({ role: "STUDENT", courses });
    }

    if (!sectionId) {
      throw new ApiError(400, "sectionId query parameter is required.");
    }

    const section = await prisma.courseSection.findUnique({
      where: { id: sectionId },
      include: {
        course: true,
        semester: true,
        instructor: {
          include: { user: { select: { firstName: true, lastName: true } } },
        },
        enrollments: {
          where: { status: { in: ["ENROLLED", "COMPLETED"] } },
          include: {
            student: {
              include: {
                user: { select: { firstName: true, lastName: true, email: true } },
              },
            },
          },
          orderBy: { student: { studentNumber: "asc" } },
        },
        classSessions: {
          orderBy: { sessionDate: "desc" },
          include: {
            records: true,
          },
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
        "You can only manage attendance for sections you teach."
      );
    }

    const rosterSummary = section.enrollments.map((enr) => {
      let present = 0;
      let late = 0;
      let absent = 0;
      let excused = 0;

      for (const sess of section.classSessions) {
        const rec = sess.records.find((r) => r.studentId === enr.studentId);
        if (!rec) continue;
        if (rec.status === "PRESENT") present++;
        else if (rec.status === "LATE") late++;
        else if (rec.status === "ABSENT") absent++;
        else if (rec.status === "EXCUSED") excused++;
      }

      const markedTotal = present + late + absent + excused;
      const attendanceRate =
        markedTotal > 0
          ? Math.round(((present + late + excused) / markedTotal) * 100)
          : 100;

      return {
        studentId: enr.studentId,
        studentNumber: enr.student.studentNumber,
        studentName: `${enr.student.user.firstName} ${enr.student.user.lastName}`,
        email: enr.student.user.email,
        present,
        late,
        absent,
        excused,
        markedTotal,
        attendanceRate,
        atRisk: markedTotal >= 2 && attendanceRate < 75,
      };
    });

    return NextResponse.json({
      section: {
        id: section.id,
        courseCode: section.course.code,
        courseTitle: section.course.title,
        sectionCode: section.sectionCode,
        semesterName: section.semester.name,
        instructorName: `${section.instructor.user.firstName} ${section.instructor.user.lastName}`,
      },
      rosterSummary,
      sessions: section.classSessions.map((sess) => ({
        id: sess.id,
        sessionDate: sess.sessionDate,
        topic: sess.topic,
        notes: sess.notes,
        records: Object.fromEntries(
          sess.records.map((r) => [
            r.studentId,
            { status: r.status, remarks: r.remarks },
          ])
        ),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
