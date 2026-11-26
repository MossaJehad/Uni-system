import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser(["ADMIN", "FACULTY"]);
    const { id } = await context.params;

    const existing = await prisma.assessment.findUnique({
      where: { id },
      include: { section: { select: { instructorId: true } } },
    });
    if (!existing) {
      throw new ApiError(404, "Assessment not found.");
    }
    if (
      user.role === "FACULTY" &&
      existing.section.instructorId !== user.facultyProfileId
    ) {
      throw new ApiError(
        403,
        "You can only delete assessments for sections you teach."
      );
    }

    await prisma.assessment.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
