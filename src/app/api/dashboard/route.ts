import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireApiUser } from "@/lib/api-utils";
import { computeGpa } from "@/lib/domain/grading";
import { formatSlotSummary } from "@/lib/domain/scheduling";

export async function GET() {
  try {
    const user = await requireApiUser();

    const currentSemester = await prisma.semester.findFirst({
      where: { isCurrent: true },
      orderBy: { startDate: "desc" },
    });

    if (user.role === "ADMIN") {
      const [
        totalStudents,
        totalFaculty,
        totalDepartments,
        totalCourses,
        activeSections,
        activeEnrollments,
        invoices,
        standings,
        departmentEnrollments,
      ] = await Promise.all([
        prisma.studentProfile.count(),
        prisma.facultyProfile.count(),
        prisma.department.count(),
        prisma.course.count({ where: { isActive: true } }),
        currentSemester
          ? prisma.courseSection.findMany({
              where: { semesterId: currentSemester.id },
              include: {
                course: { include: { department: true } },
                instructor: { include: { user: true } },
                schedules: { include: { room: true } },
                _count: {
                  select: { enrollments: { where: { status: "ENROLLED" } } },
                },
              },
              orderBy: { course: { code: "asc" } },
            })
          : [],
        currentSemester
          ? prisma.enrollment.count({
              where: {
                status: "ENROLLED",
                section: { semesterId: currentSemester.id },
              },
            })
          : 0,
        currentSemester
          ? prisma.invoice.findMany({
              where: { semesterId: currentSemester.id, status: { not: "VOID" } },
              include: {
                student: { include: { user: true } },
              },
              orderBy: { balanceDue: "desc" },
            })
          : [],
        prisma.studentProfile.groupBy({
          by: ["standing"],
          _count: true,
        }),
        prisma.department.findMany({
          include: {
            _count: {
              select: { students: true, faculty: true, courses: true },
            },
          },
          orderBy: { code: "asc" },
        }),
      ]);

      const totalBilled = invoices.reduce((s, i) => s + i.totalAmount, 0);
      const totalCollected = invoices.reduce((s, i) => s + i.amountPaid, 0);
      const totalOutstanding = invoices.reduce((s, i) => s + i.balanceDue, 0);
      const overdueInvoices = invoices.filter((i) => i.status === "OVERDUE");

      return NextResponse.json({
        role: "ADMIN",
        currentSemester,
        summary: {
          totalStudents,
          totalFaculty,
          totalDepartments,
          totalCourses,
          activeSectionsCount: activeSections.length,
          activeEnrollments,
          totalBilled,
          totalCollected,
          totalOutstanding,
          overdueCount: overdueInvoices.length,
        },
        standings: standings.map((s) => ({
          standing: s.standing,
          count: s._count,
        })),
        departments: departmentEnrollments.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
          building: d.building,
          students: d._count.students,
          faculty: d._count.faculty,
          courses: d._count.courses,
        })),
        sectionsOverview: activeSections.slice(0, 8).map((sec) => ({
          id: sec.id,
          courseCode: sec.course.code,
          courseTitle: sec.course.title,
          sectionCode: sec.sectionCode,
          instructorName: `${sec.instructor.user.firstName} ${sec.instructor.user.lastName}`,
          enrolled: sec._count.enrollments,
          capacity: sec.capacity,
          schedule: sec.schedules.map((sl) => formatSlotSummary(sl)).join(", "),
        })),
        overdueInvoices: overdueInvoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          studentName: `${inv.student.user.firstName} ${inv.student.user.lastName}`,
          studentNumber: inv.student.studentNumber,
          balanceDue: inv.balanceDue,
          dueDate: inv.dueDate,
        })),
      });
    }

    if (user.role === "FACULTY" && user.facultyProfileId) {
      const [sections, advisees] = await Promise.all([
        prisma.courseSection.findMany({
          where: {
            instructorId: user.facultyProfileId,
            ...(currentSemester ? { semesterId: currentSemester.id } : {}),
          },
          include: {
            course: true,
            semester: true,
            schedules: { include: { room: true } },
            assessments: { include: { _count: { select: { grades: true } } } },
            classSessions: true,
            _count: {
              select: { enrollments: { where: { status: "ENROLLED" } } },
            },
          },
          orderBy: { course: { code: "asc" } },
        }),
        prisma.studentProfile.findMany({
          where: { advisorId: user.facultyProfileId },
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
            department: { select: { code: true, name: true } },
          },
          orderBy: { studentNumber: "asc" },
        }),
      ]);

      const totalEnrolledStudents = sections.reduce(
        (sum, s) => sum + s._count.enrollments,
        0
      );

      return NextResponse.json({
        role: "FACULTY",
        currentSemester,
        summary: {
          taughtSectionsCount: sections.length,
          totalEnrolledStudents,
          adviseesCount: advisees.length,
          totalSessionsLogged: sections.reduce(
            (sum, s) => sum + s.classSessions.length,
            0
          ),
        },
        sections: sections.map((sec) => ({
          id: sec.id,
          courseCode: sec.course.code,
          courseTitle: sec.course.title,
          sectionCode: sec.sectionCode,
          credits: sec.course.credits,
          enrolled: sec._count.enrollments,
          capacity: sec.capacity,
          assessmentsCount: sec.assessments.length,
          sessionsCount: sec.classSessions.length,
          schedule: sec.schedules.map((sl) => ({
            summary: formatSlotSummary(sl),
            roomCode: sl.room.code,
          })),
        })),
        advisees: advisees.map((a) => ({
          id: a.id,
          studentNumber: a.studentNumber,
          name: `${a.user.firstName} ${a.user.lastName}`,
          email: a.user.email,
          program: a.program,
          standing: a.standing,
          departmentCode: a.department.code,
        })),
      });
    }

    // STUDENT
    if (!user.studentProfileId) {
      return NextResponse.json({ role: user.role, currentSemester, summary: {} });
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id: user.studentProfileId },
      include: {
        department: true,
        advisor: { include: { user: true } },
        enrollments: {
          include: {
            section: {
              include: {
                course: true,
                semester: true,
                instructor: { include: { user: true } },
                schedules: { include: { room: true } },
              },
            },
            assessmentGrades: { include: { assessment: true } },
          },
        },
        attendanceRecords: {
          include: {
            session: {
              include: {
                section: { select: { semesterId: true } },
              },
            },
          },
        },
        invoices: {
          where: currentSemester ? { semesterId: currentSemester.id } : undefined,
          orderBy: { issueDate: "desc" },
          take: 1,
        },
      },
    });

    if (!student) {
      return NextResponse.json({ role: "STUDENT", currentSemester, summary: {} });
    }

    const cumulative = computeGpa(
      student.enrollments.map((e) => ({
        courseId: e.section.courseId,
        semesterId: e.section.semesterId,
        semesterStartDate: e.section.semester.startDate,
        credits: e.section.course.credits,
        status: e.status,
        letterGrade: e.letterGrade,
        gradePoints: e.gradePoints,
      })),
      { deduplicateRetakes: true }
    );

    const currentEnrollments = student.enrollments.filter(
      (e) =>
        e.status === "ENROLLED" &&
        (!currentSemester || e.section.semesterId === currentSemester.id)
    );
    const currentCredits = currentEnrollments.reduce(
      (sum, e) => sum + e.section.course.credits,
      0
    );

    const termAttendance = student.attendanceRecords.filter(
      (r) => !currentSemester || r.session.section.semesterId === currentSemester.id
    );
    const attendedCount = termAttendance.filter(
      (r) => r.status === "PRESENT" || r.status === "LATE" || r.status === "EXCUSED"
    ).length;
    const attendanceRate =
      termAttendance.length > 0
        ? Math.round((attendedCount / termAttendance.length) * 100)
        : 100;

    const currentInvoice = student.invoices[0] ?? null;

    return NextResponse.json({
      role: "STUDENT",
      currentSemester,
      profile: {
        studentNumber: student.studentNumber,
        program: student.program,
        standing: student.standing,
        departmentName: student.department.name,
        maxCreditsPerTerm: student.maxCreditsPerTerm,
        advisorName: student.advisor
          ? `${student.advisor.user.firstName} ${student.advisor.user.lastName}`
          : "Unassigned",
        advisorEmail: student.advisor?.user.email ?? null,
      },
      summary: {
        cumulativeGpa: cumulative.gpa,
        earnedCredits: cumulative.earnedCredits,
        currentCredits,
        maxCreditsPerTerm: student.maxCreditsPerTerm,
        attendanceRate,
        balanceDue: currentInvoice?.balanceDue ?? 0,
        invoiceStatus: currentInvoice?.status ?? null,
      },
      currentCourses: currentEnrollments.map((e) => ({
        enrollmentId: e.id,
        sectionId: e.sectionId,
        courseCode: e.section.course.code,
        courseTitle: e.section.course.title,
        sectionCode: e.section.sectionCode,
        credits: e.section.course.credits,
        instructorName: `${e.section.instructor.user.firstName} ${e.section.instructor.user.lastName}`,
        numericScore: e.numericScore,
        letterGrade: e.letterGrade,
        schedule: e.section.schedules.map((sl) => ({
          summary: formatSlotSummary(sl),
          roomCode: sl.room.code,
        })),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
