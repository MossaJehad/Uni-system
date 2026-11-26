import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import {
  computeGpa,
  computeWeightedScore,
  determineAcademicStanding,
  letterToPoints,
  scoreToGrade,
} from "@/lib/domain/grading";

const finalizeSchema = z.object({
  sectionId: z.string().min(1),
  overrides: z
    .array(
      z.object({
        enrollmentId: z.string().min(1),
        letterGrade: z.enum([
          "A",
          "A-",
          "B+",
          "B",
          "B-",
          "C+",
          "C",
          "C-",
          "D+",
          "D",
          "F",
        ]),
        numericScore: z.number().min(0).max(100).optional(),
      })
    )
    .optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiUser(["ADMIN", "FACULTY"]);
    const data = finalizeSchema.parse(await request.json());

    const section = await prisma.courseSection.findUnique({
      where: { id: data.sectionId },
      include: {
        assessments: true,
        enrollments: {
          where: { status: { in: ["ENROLLED", "COMPLETED"] } },
          include: {
            assessmentGrades: { include: { assessment: true } },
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
        "You can only finalize grades for sections you teach."
      );
    }

    const overrideMap = new Map(
      (data.overrides ?? []).map((o) => [o.enrollmentId, o])
    );

    const finalizedStudentIds = new Set<string>();
    let finalizedCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const enr of section.enrollments) {
        const override = overrideMap.get(enr.id);
        let numericScore = override?.numericScore ?? enr.numericScore;
        let letterGrade: string | null = override?.letterGrade ?? null;
        let gradePoints: number | null = override
          ? letterToPoints(override.letterGrade)
          : null;

        if (!override) {
          const weighted = computeWeightedScore(
            enr.assessmentGrades.map((g) => ({
              score: g.score,
              maxScore: g.assessment.maxScore,
              weight: g.assessment.weight,
            }))
          );
          if (weighted !== null) {
            numericScore = weighted;
          }
          if (numericScore === null) {
            continue; // skip ungraded students unless explicitly overridden
          }
          const g = scoreToGrade(numericScore);
          letterGrade = g.letter;
          gradePoints = g.points;
        }

        if (letterGrade !== null && gradePoints !== null) {
          await tx.enrollment.update({
            where: { id: enr.id },
            data: {
              status: "COMPLETED",
              numericScore,
              letterGrade,
              gradePoints,
              gradedAt: new Date(),
            },
          });
          finalizedStudentIds.add(enr.studentId);
          finalizedCount++;
        }
      }

      // Recalculate academic standing for every finalized student
      for (const studentId of finalizedStudentIds) {
        const allEnrollments = await tx.enrollment.findMany({
          where: { studentId },
          include: {
            section: {
              include: {
                course: { select: { id: true, credits: true } },
                semester: { select: { id: true, startDate: true } },
              },
            },
          },
        });
        const gpa = computeGpa(
          allEnrollments.map((e) => ({
            courseId: e.section.course.id,
            semesterId: e.section.semester.id,
            semesterStartDate: e.section.semester.startDate,
            credits: e.section.course.credits,
            status: e.status,
            letterGrade: e.letterGrade,
            gradePoints: e.gradePoints,
          })),
          { deduplicateRetakes: true }
        );
        const standing = determineAcademicStanding(gpa.gpa, gpa.attemptedCredits);
        await tx.studentProfile.update({
          where: { id: studentId },
          data: { standing },
        });
      }
    });

    if (finalizedCount === 0) {
      throw new ApiError(
        400,
        "No graded student records were available to finalize. Enter scores first."
      );
    }

    return NextResponse.json({ ok: true, finalizedCount });
  } catch (error) {
    return handleApiError(error);
  }
}
