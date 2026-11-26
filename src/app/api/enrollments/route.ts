import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { evaluateEnrollmentEligibility } from "@/lib/domain/enrollment-rules";
import { syncStudentSemesterInvoice } from "@/lib/services/billing-sync";

const enrollSchema = z.object({
  sectionId: z.string().min(1),
  studentId: z.string().min(1).optional(),
  adminOverride: z.boolean().default(false),
});

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    let semesterId = searchParams.get("semesterId") || undefined;
    let studentId = searchParams.get("studentId") || undefined;
    const sectionId = searchParams.get("sectionId") || undefined;

    if (!semesterId) {
      const currentSem = await prisma.semester.findFirst({
        where: { isCurrent: true },
        orderBy: { startDate: "desc" },
      });
      semesterId = currentSem?.id;
    }

    if (user.role === "STUDENT") {
      studentId = user.studentProfileId ?? undefined;
    }

    // Faculty roster view
    if (user.role === "FACULTY") {
      const enrollments = await prisma.enrollment.findMany({
        where: {
          ...(sectionId ? { sectionId } : {}),
          section: {
            instructorId: user.facultyProfileId ?? "__none__",
            ...(semesterId ? { semesterId } : {}),
          },
        },
        include: {
          student: {
            include: {
              user: { select: { firstName: true, lastName: true, email: true } },
              department: { select: { code: true, name: true } },
            },
          },
          section: {
            include: {
              course: true,
              semester: true,
              schedules: { include: { room: true } },
            },
          },
        },
        orderBy: [{ section: { course: { code: "asc" } } }, { student: { studentNumber: "asc" } }],
      });
      return NextResponse.json({ enrollments, semesterId });
    }

    // Student or Admin managing a specific student
    if (studentId && semesterId) {
      const [student, semester, allSections, allStudentEnrollments] =
        await Promise.all([
          prisma.studentProfile.findUnique({
            where: { id: studentId },
            include: {
              user: { select: { firstName: true, lastName: true, email: true } },
              department: { select: { code: true, name: true } },
            },
          }),
          prisma.semester.findUnique({ where: { id: semesterId } }),
          prisma.courseSection.findMany({
            where: { semesterId },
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
              instructor: {
                include: {
                  user: { select: { firstName: true, lastName: true } },
                },
              },
              schedules: {
                include: { room: true },
                orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
              },
              _count: {
                select: { enrollments: { where: { status: "ENROLLED" } } },
              },
            },
            orderBy: [{ course: { code: "asc" } }, { sectionCode: "asc" }],
          }),
          prisma.enrollment.findMany({
            where: { studentId },
            include: {
              section: {
                include: {
                  course: true,
                  semester: true,
                  instructor: { include: { user: true } },
                  schedules: { include: { room: true } },
                },
              },
            },
            orderBy: { enrolledAt: "desc" },
          }),
        ]);

      if (!student || !semester) {
        throw new ApiError(404, "Student or semester not found.");
      }

      const termEnrollments = allStudentEnrollments.filter(
        (e) => e.section.semesterId === semesterId
      );
      const activeTermCredits = termEnrollments
        .filter((e) => e.status === "ENROLLED")
        .reduce((sum, e) => sum + e.section.course.credits, 0);

      const historyItems = allStudentEnrollments.map((e) => ({
        courseId: e.section.courseId,
        status: e.status,
        letterGrade: e.letterGrade,
      }));

      const termItemsForRule = termEnrollments.map((e) => ({
        sectionId: e.sectionId,
        courseId: e.section.courseId,
        courseCode: e.section.course.code,
        credits: e.section.course.credits,
        status: e.status,
        schedules: e.section.schedules.map((sl) => ({
          dayOfWeek: sl.dayOfWeek,
          startMinutes: sl.startMinutes,
          endMinutes: sl.endMinutes,
        })),
      }));

      const catalogSections = allSections.map((sec) => {
        const existing = termEnrollments.find((e) => e.sectionId === sec.id);
        const eligibility = evaluateEnrollmentEligibility({
          semesterStatus: semester.status,
          addDropDeadline: semester.addDropDeadline,
          isAdminOverride: false,
          sectionCapacity: sec.capacity,
          activeEnrolledCount: sec._count.enrollments,
          targetCourseId: sec.courseId,
          targetCourseCode: sec.course.code,
          targetCourseCredits: sec.course.credits,
          targetSectionId: sec.id,
          targetSchedules: sec.schedules.map((sl) => ({
            dayOfWeek: sl.dayOfWeek,
            startMinutes: sl.startMinutes,
            endMinutes: sl.endMinutes,
          })),
          studentMaxCredits: student.maxCreditsPerTerm,
          prerequisites: sec.course.prerequisites.map((p) => ({
            prerequisiteId: p.prerequisiteId,
            prerequisiteCode: p.prerequisite.code,
            minGrade: p.minGrade,
          })),
          studentEnrollmentsInSemester: termItemsForRule,
          studentCompletedHistory: historyItems,
        });

        return {
          ...sec,
          enrolledCount: sec._count.enrollments,
          seatsAvailable: Math.max(0, sec.capacity - sec._count.enrollments),
          currentEnrollmentId: existing?.status === "ENROLLED" ? existing.id : null,
          currentEnrollmentStatus: existing?.status ?? null,
          eligibility,
        };
      });

      return NextResponse.json({
        semester,
        student: {
          id: student.id,
          studentNumber: student.studentNumber,
          name: `${student.user.firstName} ${student.user.lastName}`,
          email: student.user.email,
          program: student.program,
          department: student.department,
          maxCreditsPerTerm: student.maxCreditsPerTerm,
          activeTermCredits,
        },
        enrollments: termEnrollments,
        catalogSections,
      });
    }

    // Admin list all enrollments in semester
    const enrollments = await prisma.enrollment.findMany({
      where: {
        ...(sectionId ? { sectionId } : {}),
        ...(semesterId ? { section: { semesterId } } : {}),
      },
      include: {
        student: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
            department: { select: { code: true, name: true } },
          },
        },
        section: {
          include: {
            course: true,
            semester: true,
            instructor: { include: { user: { select: { firstName: true, lastName: true } } } },
            schedules: { include: { room: true } },
          },
        },
      },
      orderBy: [{ enrolledAt: "desc" }],
    });

    return NextResponse.json({ enrollments, semesterId });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser(["ADMIN", "STUDENT"]);
    const data = enrollSchema.parse(await request.json());

    const targetStudentId =
      user.role === "STUDENT" ? user.studentProfileId : data.studentId;
    if (!targetStudentId) {
      throw new ApiError(400, "A valid student profile is required to enroll.");
    }

    const isAdminOverride = user.role === "ADMIN" && data.adminOverride;

    const result = await prisma.$transaction(async (tx) => {
      const [student, section] = await Promise.all([
        tx.studentProfile.findUnique({
          where: { id: targetStudentId },
        }),
        tx.courseSection.findUnique({
          where: { id: data.sectionId },
          include: {
            semester: true,
            course: {
              include: {
                prerequisites: {
                  include: { prerequisite: true },
                },
              },
            },
            schedules: true,
            _count: {
              select: { enrollments: { where: { status: "ENROLLED" } } },
            },
          },
        }),
      ]);

      if (!student) throw new ApiError(404, "Student not found.");
      if (!section) throw new ApiError(404, "Course section not found.");

      const allStudentEnrollments = await tx.enrollment.findMany({
        where: { studentId: targetStudentId },
        include: {
          section: {
            include: {
              course: true,
              schedules: true,
            },
          },
        },
      });

      const termEnrollments = allStudentEnrollments.filter(
        (e) => e.section.semesterId === section.semesterId
      );

      const eligibility = evaluateEnrollmentEligibility({
        semesterStatus: section.semester.status,
        addDropDeadline: section.semester.addDropDeadline,
        isAdminOverride,
        sectionCapacity: section.capacity,
        activeEnrolledCount: section._count.enrollments,
        targetCourseId: section.courseId,
        targetCourseCode: section.course.code,
        targetCourseCredits: section.course.credits,
        targetSectionId: section.id,
        targetSchedules: section.schedules.map((sl) => ({
          dayOfWeek: sl.dayOfWeek,
          startMinutes: sl.startMinutes,
          endMinutes: sl.endMinutes,
        })),
        studentMaxCredits: student.maxCreditsPerTerm,
        prerequisites: section.course.prerequisites.map((p) => ({
          prerequisiteId: p.prerequisiteId,
          prerequisiteCode: p.prerequisite.code,
          minGrade: p.minGrade,
        })),
        studentEnrollmentsInSemester: termEnrollments.map((e) => ({
          sectionId: e.sectionId,
          courseId: e.section.courseId,
          courseCode: e.section.course.code,
          credits: e.section.course.credits,
          status: e.status,
          schedules: e.section.schedules.map((sl) => ({
            dayOfWeek: sl.dayOfWeek,
            startMinutes: sl.startMinutes,
            endMinutes: sl.endMinutes,
          })),
        })),
        studentCompletedHistory: allStudentEnrollments.map((e) => ({
          courseId: e.section.courseId,
          status: e.status,
          letterGrade: e.letterGrade,
        })),
      });

      if (!eligibility.eligible) {
        throw new ApiError(400, eligibility.reasons[0], {
          reasons: eligibility.reasons,
          missingPrerequisites: eligibility.missingPrerequisites,
          scheduleConflicts: eligibility.scheduleConflicts,
        });
      }

      // Re-enroll if previously dropped
      const existing = await tx.enrollment.findUnique({
        where: {
          studentId_sectionId: {
            studentId: targetStudentId,
            sectionId: section.id,
          },
        },
      });

      const enrollment = existing
        ? await tx.enrollment.update({
            where: { id: existing.id },
            data: {
              status: "ENROLLED",
              droppedAt: null,
              enrolledAt: new Date(),
            },
          })
        : await tx.enrollment.create({
            data: {
              studentId: targetStudentId,
              sectionId: section.id,
              status: "ENROLLED",
            },
          });

      return { enrollment, semesterId: section.semesterId };
    });

    // Sync student's semester tuition invoice automatically
    await syncStudentSemesterInvoice(targetStudentId, result.semesterId);

    return NextResponse.json({ enrollment: result.enrollment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
