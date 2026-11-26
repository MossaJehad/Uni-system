import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { computeGpa } from "@/lib/domain/grading";

export async function GET(
  _request: Request,
  context: { params: Promise<{ studentId: string }> }
) {
  try {
    const user = await requireApiUser();
    const { studentId: rawId } = await context.params;
    const studentId =
      rawId === "me" && user.studentProfileId ? user.studentProfileId : rawId;

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: {
        user: {
          select: { firstName: true, lastName: true, email: true, status: true },
        },
        department: true,
        advisor: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
          },
        },
        enrollments: {
          where: { status: { not: "DROPPED" } },
          include: {
            section: {
              include: {
                course: { include: { department: true } },
                semester: true,
                instructor: {
                  include: { user: { select: { firstName: true, lastName: true } } },
                },
              },
            },
          },
          orderBy: [
            { section: { semester: { startDate: "asc" } } },
            { section: { course: { code: "asc" } } },
          ],
        },
      },
    });

    if (!student) {
      throw new ApiError(404, "Student transcript not found.");
    }

    // Strict RBAC check
    if (user.role === "STUDENT" && student.id !== user.studentProfileId) {
      throw new ApiError(403, "You can only view your own academic transcript.");
    }
    if (user.role === "FACULTY") {
      const isAdvisor = student.advisorId === user.facultyProfileId;
      const teachesStudent = student.enrollments.some(
        (e) => e.section.instructorId === user.facultyProfileId
      );
      if (!isAdvisor && !teachesStudent) {
        throw new ApiError(
          403,
          "Faculty can only access transcripts for their advisees or enrolled students."
        );
      }
    }

    // Group enrollments by semester
    const termMap = new Map<
      string,
      {
        semesterId: string;
        semesterCode: string;
        semesterName: string;
        startDate: Date;
        status: string;
        courses: Array<{
          enrollmentId: string;
          courseCode: string;
          courseTitle: string;
          departmentCode: string;
          credits: number;
          status: string;
          numericScore: number | null;
          letterGrade: string | null;
          gradePoints: number | null;
          qualityPoints: number | null;
          instructorName: string;
        }>;
      }
    >();

    for (const enr of student.enrollments) {
      const sem = enr.section.semester;
      if (!termMap.has(sem.id)) {
        termMap.set(sem.id, {
          semesterId: sem.id,
          semesterCode: sem.code,
          semesterName: sem.name,
          startDate: sem.startDate,
          status: sem.status,
          courses: [],
        });
      }
      termMap.get(sem.id)!.courses.push({
        enrollmentId: enr.id,
        courseCode: enr.section.course.code,
        courseTitle: enr.section.course.title,
        departmentCode: enr.section.course.department.code,
        credits: enr.section.course.credits,
        status: enr.status,
        numericScore: enr.numericScore,
        letterGrade: enr.letterGrade,
        gradePoints: enr.gradePoints,
        qualityPoints:
          enr.gradePoints !== null
            ? Math.round(enr.gradePoints * enr.section.course.credits * 100) /
              100
            : null,
        instructorName: `${enr.section.instructor.user.firstName} ${enr.section.instructor.user.lastName}`,
      });
    }

    const terms = Array.from(termMap.values())
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
      .map((term) => {
        const termEnr = student.enrollments.filter(
          (e) => e.section.semesterId === term.semesterId
        );
        const termSummary = computeGpa(
          termEnr.map((e) => ({
            courseId: e.section.courseId,
            semesterId: e.section.semesterId,
            semesterStartDate: e.section.semester.startDate,
            credits: e.section.course.credits,
            status: e.status,
            letterGrade: e.letterGrade,
            gradePoints: e.gradePoints,
          })),
          { deduplicateRetakes: false }
        );
        return {
          ...term,
          termGpa: termSummary.gpa,
          termAttemptedCredits: termSummary.attemptedCredits,
          termEarnedCredits: termSummary.earnedCredits,
          termQualityPoints: termSummary.qualityPoints,
        };
      });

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

    return NextResponse.json({
      issuedAt: new Date().toISOString(),
      institution: {
        name: "Alderbrook University",
        registrar: "Office of the University Registrar",
        location: "Cambridge, Massachusetts",
      },
      student: {
        id: student.id,
        studentNumber: student.studentNumber,
        name: `${student.user.firstName} ${student.user.lastName}`,
        email: student.user.email,
        program: student.program,
        department: student.department.name,
        admissionYear: student.admissionYear,
        expectedGradYear: student.expectedGradYear,
        standing: student.standing,
        advisorName: student.advisor
          ? `${student.advisor.user.firstName} ${student.advisor.user.lastName}`
          : "Unassigned",
      },
      cumulative,
      terms,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
