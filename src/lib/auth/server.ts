import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { Role } from "@/generated/prisma/client";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./session";

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  status: string;
  studentProfileId: string | null;
  facultyProfileId: string | null;
  studentNumber: string | null;
  employeeNumber: string | null;
  departmentName: string | null;
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      status: true,
      studentProfile: {
        select: {
          id: true,
          studentNumber: true,
          department: { select: { name: true } },
        },
      },
      facultyProfile: {
        select: {
          id: true,
          employeeNumber: true,
          department: { select: { name: true } },
        },
      },
    },
  });

  if (!user || user.status !== "ACTIVE") {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    status: user.status,
    studentProfileId: user.studentProfile?.id ?? null,
    facultyProfileId: user.facultyProfile?.id ?? null,
    studentNumber: user.studentProfile?.studentNumber ?? null,
    employeeNumber: user.facultyProfile?.employeeNumber ?? null,
    departmentName:
      user.studentProfile?.department.name ??
      user.facultyProfile?.department.name ??
      null,
  };
}

export async function requirePageUser(
  allowedRoles?: Role[]
): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect("/dashboard");
  }
  return user;
}
