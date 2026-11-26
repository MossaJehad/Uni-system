import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { handleApiError, requireApiUser } from "@/lib/api-utils";
import { computeGpa } from "@/lib/domain/grading";

const createStudentSchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  password: z.string().min(8).default("Password123!"),
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  phone: z.string().trim().max(40).optional().nullable(),
  studentNumber: z.string().trim().min(3).max(30).optional(),
  departmentId: z.string().min(1),
  advisorId: z.string().optional().nullable(),
  program: z.string().trim().min(2).max(120),
  admissionYear: z.number().int().min(2000).max(2040),
  expectedGradYear: z.number().int().min(2004).max(2050),
  maxCreditsPerTerm: z.number().int().min(6).max(24).default(18),
});

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get("departmentId") || undefined;
    const standing = searchParams.get("standing") || undefined;
    const query = searchParams.get("q")?.trim().toLowerCase() || "";

    const where: Record<string, unknown> = {};
    if (departmentId) where.departmentId = departmentId;
    if (standing) where.standing = standing;

    // RBAC filtering
    if (user.role === "STUDENT") {
      if (!user.studentProfileId) {
        return NextResponse.json({ students: [] });
      }
      where.id = user.studentProfileId;
    } else if (user.role === "FACULTY") {
      if (!user.facultyProfileId) {
        return NextResponse.json({ students: [] });
      }
      where.OR = [
        { advisorId: user.facultyProfileId },
        {
          enrollments: {
            some: {
              section: { instructorId: user.facultyProfileId },
            },
          },
        },
      ];
    }

    const students = await prisma.studentProfile.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            status: true,
            phone: true,
          },
        },
        department: { select: { id: true, code: true, name: true } },
        advisor: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
          },
        },
        enrollments: {
          include: {
            section: {
              include: {
                course: { select: { id: true, credits: true } },
                semester: { select: { id: true, startDate: true, isCurrent: true } },
              },
            },
          },
        },
      },
      orderBy: { studentNumber: "asc" },
    });

    const mapped = students
      .map((s) => {
        const gpaSummary = computeGpa(
          s.enrollments.map((e) => ({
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
        const currentCredits = s.enrollments
          .filter((e) => e.status === "ENROLLED" && e.section.semester.isCurrent)
          .reduce((sum, e) => sum + e.section.course.credits, 0);

        return {
          id: s.id,
          userId: s.userId,
          studentNumber: s.studentNumber,
          email: s.user.email,
          firstName: s.user.firstName,
          lastName: s.user.lastName,
          status: s.user.status,
          phone: s.user.phone,
          department: s.department,
          advisor: s.advisor
            ? {
                id: s.advisor.id,
                name: `${s.advisor.user.firstName} ${s.advisor.user.lastName}`,
                email: s.advisor.user.email,
              }
            : null,
          program: s.program,
          admissionYear: s.admissionYear,
          expectedGradYear: s.expectedGradYear,
          standing: s.standing,
          maxCreditsPerTerm: s.maxCreditsPerTerm,
          cumulativeGpa: gpaSummary.gpa,
          earnedCredits: gpaSummary.earnedCredits,
          currentCredits,
        };
      })
      .filter((s) => {
        if (!query) return true;
        return (
          `${s.firstName} ${s.lastName}`.toLowerCase().includes(query) ||
          s.email.toLowerCase().includes(query) ||
          s.studentNumber.toLowerCase().includes(query) ||
          s.program.toLowerCase().includes(query)
        );
      });

    return NextResponse.json({ students: mapped });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiUser(["ADMIN"]);
    const data = createStudentSchema.parse(await request.json());

    const count = await prisma.studentProfile.count();
    const generatedNumber =
      data.studentNumber ||
      `STU-${data.admissionYear}-${String(count + 101).padStart(4, "0")}`;

    const created = await prisma.user.create({
      data: {
        email: data.email,
        passwordHash: hashPassword(data.password),
        firstName: data.firstName,
        lastName: data.lastName,
        role: "STUDENT",
        phone: data.phone ?? null,
        studentProfile: {
          create: {
            studentNumber: generatedNumber,
            departmentId: data.departmentId,
            advisorId: data.advisorId || null,
            program: data.program,
            admissionYear: data.admissionYear,
            expectedGradYear: data.expectedGradYear,
            maxCreditsPerTerm: data.maxCreditsPerTerm,
          },
        },
      },
      include: {
        studentProfile: {
          include: {
            department: { select: { id: true, code: true, name: true } },
            advisor: {
              include: { user: { select: { firstName: true, lastName: true } } },
            },
          },
        },
      },
    });

    return NextResponse.json(
      { student: created.studentProfile },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
