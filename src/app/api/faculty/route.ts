import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { handleApiError, requireApiUser } from "@/lib/api-utils";

const createFacultySchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  password: z.string().min(8).default("Password123!"),
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  phone: z.string().trim().max(40).optional().nullable(),
  employeeNumber: z.string().trim().min(3).max(30).optional(),
  departmentId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  officeLocation: z.string().trim().min(1).max(60),
  officeHours: z.string().trim().max(120).optional().nullable(),
  specialization: z.string().trim().max(200).optional().nullable(),
});

export async function GET(request: Request) {
  try {
    await requireApiUser();
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get("departmentId") || undefined;

    const faculty = await prisma.facultyProfile.findMany({
      where: departmentId ? { departmentId } : undefined,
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
        _count: {
          select: {
            sections: true,
            advisedStudents: true,
          },
        },
      },
      orderBy: { employeeNumber: "asc" },
    });

    const mapped = faculty.map((f) => ({
      id: f.id,
      userId: f.userId,
      employeeNumber: f.employeeNumber,
      email: f.user.email,
      firstName: f.user.firstName,
      lastName: f.user.lastName,
      status: f.user.status,
      phone: f.user.phone,
      department: f.department,
      title: f.title,
      officeLocation: f.officeLocation,
      officeHours: f.officeHours,
      specialization: f.specialization,
      hireDate: f.hireDate,
      sectionsCount: f._count.sections,
      adviseesCount: f._count.advisedStudents,
    }));

    return NextResponse.json({ faculty: mapped });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiUser(["ADMIN"]);
    const data = createFacultySchema.parse(await request.json());

    const count = await prisma.facultyProfile.count();
    const employeeNumber =
      data.employeeNumber || `FAC-${String(1001 + count + 10)}`;

    const created = await prisma.user.create({
      data: {
        email: data.email,
        passwordHash: hashPassword(data.password),
        firstName: data.firstName,
        lastName: data.lastName,
        role: "FACULTY",
        phone: data.phone ?? null,
        facultyProfile: {
          create: {
            employeeNumber,
            departmentId: data.departmentId,
            title: data.title,
            officeLocation: data.officeLocation,
            officeHours: data.officeHours ?? null,
            specialization: data.specialization ?? null,
          },
        },
      },
      include: {
        facultyProfile: {
          include: { department: true },
        },
      },
    });

    return NextResponse.json(
      { faculty: created.facultyProfile },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
