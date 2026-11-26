import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireApiUser } from "@/lib/api-utils";
import { syncStudentSemesterInvoice } from "@/lib/services/billing-sync";

const syncSchema = z.object({
  semesterId: z.string().min(1),
  studentId: z.string().min(1).optional(),
});

export async function POST(request: Request) {
  try {
    await requireApiUser(["ADMIN"]);
    const data = syncSchema.parse(await request.json());

    if (data.studentId) {
      const invoice = await syncStudentSemesterInvoice(
        data.studentId,
        data.semesterId
      );
      return NextResponse.json({ syncedCount: invoice ? 1 : 0, invoice });
    }

    // Sync all students who have active/completed enrollments in this semester
    const enrollments = await prisma.enrollment.findMany({
      where: {
        section: { semesterId: data.semesterId },
        status: { in: ["ENROLLED", "COMPLETED"] },
      },
      select: { studentId: true },
      distinct: ["studentId"],
    });

    let syncedCount = 0;
    for (const enr of enrollments) {
      const res = await syncStudentSemesterInvoice(
        enr.studentId,
        data.semesterId
      );
      if (res) syncedCount++;
    }

    return NextResponse.json({ syncedCount });
  } catch (error) {
    return handleApiError(error);
  }
}
