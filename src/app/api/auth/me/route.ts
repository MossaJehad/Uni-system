import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }
    const currentSemester = await prisma.semester.findFirst({
      where: { isCurrent: true },
      orderBy: { startDate: "desc" },
    });
    return NextResponse.json({ user, currentSemester });
  } catch (error) {
    return handleApiError(error);
  }
}
