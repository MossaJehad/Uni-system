import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  signSessionToken,
} from "@/lib/auth/session";
import { ApiError, handleApiError } from "@/lib/api-utils";

const loginSchema = z.object({
  email: z.string().email("Enter a valid institutional email address."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = loginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      include: {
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

    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new ApiError(401, "Invalid email address or password.");
    }

    if (user.status !== "ACTIVE") {
      throw new ApiError(
        403,
        "This account is currently inactive or suspended. Contact the Registrar's Office."
      );
    }

    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
    });

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        studentProfileId: user.studentProfile?.id ?? null,
        facultyProfileId: user.facultyProfile?.id ?? null,
        studentNumber: user.studentProfile?.studentNumber ?? null,
        employeeNumber: user.facultyProfile?.employeeNumber ?? null,
        departmentName:
          user.studentProfile?.department.name ??
          user.facultyProfile?.department.name ??
          null,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, SESSION_COOKIE_OPTIONS);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
