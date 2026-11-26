import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

const createAssessmentSchema = z.object({
  sectionId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  category: z
    .enum(["EXAM", "ASSIGNMENT", "PROJECT", "QUIZ", "LAB", "PARTICIPATION"])
    .default("ASSIGNMENT"),
  weight: z.number().min(1).max(100),
  maxScore: z.number().min(1).max(1000).default(100),
  dueDate: z.string().optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiUser(["ADMIN", "FACULTY"]);
    const data = createAssessmentSchema.parse(await request.json());

    const section = await prisma.courseSection.findUnique({
      where: { id: data.sectionId },
      include: { assessments: true },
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
        "You can only manage assessments for sections you teach."
      );
    }

    const currentWeight = section.assessments.reduce((s, a) => s + a.weight, 0);
    if (currentWeight + data.weight > 100.01) {
      throw new ApiError(
        400,
        `Total assessment weight cannot exceed 100% (currently ${currentWeight}%, adding ${data.weight}%).`
      );
    }

    const assessment = await prisma.assessment.create({
      data: {
        sectionId: data.sectionId,
        title: data.title,
        category: data.category,
        weight: data.weight,
        maxScore: data.maxScore,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
      },
    });

    return NextResponse.json({ assessment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
