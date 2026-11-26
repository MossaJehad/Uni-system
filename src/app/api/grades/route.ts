import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { computeWeightedScore, scoreToGrade } from "@/lib/domain/grading";

const batchGradesSchema = z.object({
  sectionId: z.string().min(1),
  entries: z
    .array(
      z.object({
        enrollmentId: z.string().min(1),
        assessmentId: z.string().min(1),
        score: z.number().min(0),
        feedback: z.string().trim().max(500).optional().nullable(),
      })
    )
    .min(1),
});

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    const sectionId = searchParams.get("sectionId") || undefined;

    // Student views their own grades & assessment breakdown
    if (user.role === "STUDENT") {
      if (!user.studentProfileId) {
        return NextResponse.json({ enrollments: [] });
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
              assessments: { orderBy: { dueDate: "asc" } },
            },
          },
          assessmentGrades: true,
        },
        orderBy: [{ section: { semester: { startDate: "desc" } } }, { section: { course: { code: "asc" } } }],
      });

      const mapped = enrollments.map((e) => {
        const gradeMap = new Map(
          e.assessmentGrades.map((g) => [g.assessmentId, g])
        );
        const items = e.section.assessments.map((a) => {
          const g = gradeMap.get(a.id);
          return {
            assessmentId: a.id,
            title: a.title,
            category: a.category,
            weight: a.weight,
            maxScore: a.maxScore,
            dueDate: a.dueDate,
            score: g?.score ?? null,
            feedback: g?.feedback ?? null,
          };
        });
        const gradedInputs = items
          .filter((i) => i.score !== null)
          .map((i) => ({
            score: i.score!,
            maxScore: i.maxScore,
            weight: i.weight,
          }));
        const computedNumeric =
          e.numericScore ?? computeWeightedScore(gradedInputs);
        const projected =
          computedNumeric !== null ? scoreToGrade(computedNumeric) : null;

        return {
          enrollmentId: e.id,
          status: e.status,
          semester: e.section.semester,
          courseCode: e.section.course.code,
          courseTitle: e.section.course.title,
          sectionCode: e.section.sectionCode,
          credits: e.section.course.credits,
          instructorName: `${e.section.instructor.user.firstName} ${e.section.instructor.user.lastName}`,
          numericScore: computedNumeric,
          letterGrade: e.letterGrade ?? projected?.letter ?? null,
          isFinalized: e.status === "COMPLETED" && e.letterGrade !== null,
          assessments: items,
        };
      });

      return NextResponse.json({ role: "STUDENT", enrollments: mapped });
    }

    // Faculty or Admin gradebook for a specific section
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
        assessments: { orderBy: { dueDate: "asc" } },
        enrollments: {
          where: { status: { in: ["ENROLLED", "COMPLETED"] } },
          include: {
            student: {
              include: {
                user: { select: { firstName: true, lastName: true, email: true } },
              },
            },
            assessmentGrades: true,
          },
          orderBy: { student: { studentNumber: "asc" } },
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
        "You can only access gradebooks for sections you teach."
      );
    }

    const totalWeight = section.assessments.reduce((s, a) => s + a.weight, 0);

    const roster = section.enrollments.map((enr) => {
      const gradeMap = new Map(
        enr.assessmentGrades.map((g) => [g.assessmentId, g])
      );
      const gradedInputs = section.assessments
        .filter((a) => gradeMap.has(a.id))
        .map((a) => ({
          score: gradeMap.get(a.id)!.score,
          maxScore: a.maxScore,
          weight: a.weight,
        }));
      const weightedScore = computeWeightedScore(gradedInputs);
      const effectiveNumeric = enr.numericScore ?? weightedScore;
      const projected =
        effectiveNumeric !== null ? scoreToGrade(effectiveNumeric) : null;

      return {
        enrollmentId: enr.id,
        studentId: enr.studentId,
        studentNumber: enr.student.studentNumber,
        studentName: `${enr.student.user.firstName} ${enr.student.user.lastName}`,
        email: enr.student.user.email,
        status: enr.status,
        numericScore: effectiveNumeric,
        letterGrade: enr.letterGrade,
        gradePoints: enr.gradePoints,
        projectedLetter: projected?.letter ?? null,
        grades: Object.fromEntries(
          enr.assessmentGrades.map((g) => [
            g.assessmentId,
            { score: g.score, feedback: g.feedback },
          ])
        ),
      };
    });

    return NextResponse.json({
      section: {
        id: section.id,
        courseCode: section.course.code,
        courseTitle: section.course.title,
        sectionCode: section.sectionCode,
        credits: section.course.credits,
        semesterName: section.semester.name,
        instructorName: `${section.instructor.user.firstName} ${section.instructor.user.lastName}`,
        totalWeight,
      },
      assessments: section.assessments,
      roster,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireApiUser(["ADMIN", "FACULTY"]);
    const data = batchGradesSchema.parse(await request.json());

    const section = await prisma.courseSection.findUnique({
      where: { id: data.sectionId },
      include: {
        assessments: true,
        enrollments: { select: { id: true } },
      },
    });
    if (!section) {
      throw new ApiError(404, "Course section not found.");
    }
    if (
      user.role === "FACULTY" &&
      section.instructorId !== user.facultyProfileId
    ) {
      throw new ApiError(403, "You can only grade sections you teach.");
    }

    const assessmentMap = new Map(section.assessments.map((a) => [a.id, a]));
    const enrollmentSet = new Set(section.enrollments.map((e) => e.id));

    for (const entry of data.entries) {
      const assessment = assessmentMap.get(entry.assessmentId);
      if (!assessment) {
        throw new ApiError(400, "Assessment does not belong to this section.");
      }
      if (!enrollmentSet.has(entry.enrollmentId)) {
        throw new ApiError(400, "Enrollment does not belong to this section.");
      }
      if (entry.score > assessment.maxScore * 1.2) {
        throw new ApiError(
          400,
          `Score (${entry.score}) exceeds maximum allowed for ${assessment.title} (max ${assessment.maxScore}).`
        );
      }
    }

    const affectedEnrollmentIds = Array.from(
      new Set(data.entries.map((e) => e.enrollmentId))
    );

    await prisma.$transaction(async (tx) => {
      for (const entry of data.entries) {
        await tx.assessmentGrade.upsert({
          where: {
            enrollmentId_assessmentId: {
              enrollmentId: entry.enrollmentId,
              assessmentId: entry.assessmentId,
            },
          },
          create: {
            enrollmentId: entry.enrollmentId,
            assessmentId: entry.assessmentId,
            score: entry.score,
            feedback: entry.feedback ?? null,
          },
          update: {
            score: entry.score,
            feedback: entry.feedback ?? null,
            gradedAt: new Date(),
          },
        });
      }

      // Recompute live numeric score for each affected enrollment
      for (const enrId of affectedEnrollmentIds) {
        const grades = await tx.assessmentGrade.findMany({
          where: { enrollmentId: enrId },
          include: { assessment: true },
        });
        const weighted = computeWeightedScore(
          grades.map((g) => ({
            score: g.score,
            maxScore: g.assessment.maxScore,
            weight: g.assessment.weight,
          }))
        );
        if (weighted !== null) {
          await tx.enrollment.update({
            where: { id: enrId },
            data: { numericScore: weighted },
          });
        }
      }
    });

    return NextResponse.json({ ok: true, updatedCount: data.entries.length });
  } catch (error) {
    return handleApiError(error);
  }
}
