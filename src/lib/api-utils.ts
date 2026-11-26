import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { Role } from "@/generated/prisma/client";
import { getCurrentUser, type AuthenticatedUser } from "./auth/server";

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function requireApiUser(
  allowedRoles?: Role[]
): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new ApiError(401, "Authentication required. Please sign in.");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new ApiError(
      403,
      "You do not have permission to perform this action."
    );
  }
  return user;
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: error.message, details: error.details },
      { status: error.status }
    );
  }

  if (error instanceof ZodError) {
    const first = error.issues[0];
    const message = first
      ? `${first.path.join(".") || "Input"}: ${first.message}`
      : "Invalid request payload.";
    return NextResponse.json(
      { error: message, issues: error.issues },
      { status: 400 }
    );
  }

  // Prisma known request errors
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string"
  ) {
    const code = (error as { code: string }).code;
    if (code === "P2002") {
      return NextResponse.json(
        { error: "A record with this unique identifier already exists." },
        { status: 409 }
      );
    }
    if (code === "P2025") {
      return NextResponse.json(
        { error: "Requested record was not found." },
        { status: 404 }
      );
    }
    if (code === "P2003") {
      return NextResponse.json(
        {
          error:
            "Operation failed because this record is referenced by other records.",
        },
        { status: 409 }
      );
    }
  }

  console.error("[API Error]", error);
  return NextResponse.json(
    { error: "An unexpected server error occurred." },
    { status: 500 }
  );
}
