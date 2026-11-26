import { describe, expect, it } from "vitest";
import {
  computeGpa,
  computeWeightedScore,
  determineAcademicStanding,
  meetsMinGrade,
  scoreToGrade,
} from "@/lib/domain/grading";
import {
  findOverlappingSlots,
  formatMinutes,
  parseTimeToMinutes,
  slotsOverlap,
  validateTimeSlot,
} from "@/lib/domain/scheduling";
import { createsPrerequisiteCycle } from "@/lib/domain/prerequisites";
import {
  computeInvoiceTotals,
  roundCents,
  validatePaymentAmount,
} from "@/lib/domain/billing";
import { evaluateEnrollmentEligibility } from "@/lib/domain/enrollment-rules";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { signSessionToken, verifySessionToken } from "@/lib/auth/session";

describe("Grading & GPA Engine", () => {
  it("maps numeric scores to accurate 4.0 letter grades", () => {
    expect(scoreToGrade(95)).toEqual({ letter: "A", points: 4.0 });
    expect(scoreToGrade(90)).toEqual({ letter: "A-", points: 3.7 });
    expect(scoreToGrade(87)).toEqual({ letter: "B+", points: 3.3 });
    expect(scoreToGrade(73)).toEqual({ letter: "C", points: 2.0 });
    expect(scoreToGrade(60)).toEqual({ letter: "D", points: 1.0 });
    expect(scoreToGrade(59.9)).toEqual({ letter: "F", points: 0.0 });
  });

  it("computes weighted assessment scores accurately", () => {
    const score = computeWeightedScore([
      { score: 90, maxScore: 100, weight: 30 },
      { score: 45, maxScore: 50, weight: 20 },
      { score: 100, maxScore: 100, weight: 50 },
    ]);
    // 90*0.3 + 90*0.2 + 100*0.5 = 27 + 18 + 50 = 95
    expect(score).toBe(95);
    expect(computeWeightedScore([])).toBeNull();
  });

  it("computes credit-weighted GPA excluding dropped/withdrawn and handling F + retakes", () => {
    const enrollments = [
      {
        courseId: "cs101",
        semesterId: "f25",
        semesterStartDate: "2025-09-01",
        credits: 4,
        status: "COMPLETED",
        letterGrade: "F",
        gradePoints: 0.0,
      },
      {
        courseId: "cs101",
        semesterId: "s26",
        semesterStartDate: "2026-01-15",
        credits: 4,
        status: "COMPLETED",
        letterGrade: "A",
        gradePoints: 4.0,
      },
      {
        courseId: "math101",
        semesterId: "s26",
        semesterStartDate: "2026-01-15",
        credits: 4,
        status: "COMPLETED",
        letterGrade: "B",
        gradePoints: 3.0,
      },
      {
        courseId: "hist101",
        semesterId: "s26",
        semesterStartDate: "2026-01-15",
        credits: 3,
        status: "DROPPED",
        letterGrade: "W",
        gradePoints: null,
      },
    ];

    // Cumulative with retake deduplication: CS101 (A, 4cr) + MATH101 (B, 4cr) => 3.50 GPA, 8 earned
    const cumulative = computeGpa(enrollments, { deduplicateRetakes: true });
    expect(cumulative.gpa).toBe(3.5);
    expect(cumulative.attemptedCredits).toBe(8);
    expect(cumulative.earnedCredits).toBe(8);

    // Without deduplication (raw): F counts in attempted (12), NOT earned (8)
    const raw = computeGpa(enrollments, { deduplicateRetakes: false });
    expect(raw.attemptedCredits).toBe(12);
    expect(raw.earnedCredits).toBe(8);
    expect(raw.gpa).toBe(2.33);
  });

  it("checks minimum prerequisite grade and academic standing", () => {
    expect(meetsMinGrade("B-", "C")).toBe(true);
    expect(meetsMinGrade("C-", "C")).toBe(false);
    expect(meetsMinGrade(null, "D")).toBe(false);
    expect(determineAcademicStanding(3.75, 16)).toBe("DEANS_LIST");
    expect(determineAcademicStanding(3.75, 8)).toBe("GOOD_STANDING");
    expect(determineAcademicStanding(1.85, 12)).toBe("PROBATION");
  });
});

describe("Schedule & Conflict Engine", () => {
  it("parses, formats, and validates time slots", () => {
    expect(parseTimeToMinutes("09:30")).toBe(570);
    expect(formatMinutes(570)).toBe("09:30");
    expect(parseTimeToMinutes("25:00")).toBeNull();
    expect(
      validateTimeSlot({ dayOfWeek: "MON", startMinutes: 540, endMinutes: 630 })
    ).toBeNull();
    expect(
      validateTimeSlot({ dayOfWeek: "MON", startMinutes: 600, endMinutes: 540 })
    ).not.toBeNull();
    expect(
      validateTimeSlot({ dayOfWeek: "MON", startMinutes: 600, endMinutes: 615 })
    ).not.toBeNull();
  });

  it("detects exact interval overlaps without false positives on back-to-back classes", () => {
    const a = { dayOfWeek: "MON" as const, startMinutes: 540, endMinutes: 630 };
    const backToBack = { dayOfWeek: "MON" as const, startMinutes: 630, endMinutes: 720 };
    const overlap = { dayOfWeek: "MON" as const, startMinutes: 600, endMinutes: 690 };
    const otherDay = { dayOfWeek: "TUE" as const, startMinutes: 540, endMinutes: 630 };

    expect(slotsOverlap(a, backToBack)).toBe(false);
    expect(slotsOverlap(a, otherDay)).toBe(false);
    expect(slotsOverlap(a, overlap)).toBe(true);
    expect(findOverlappingSlots([a], [backToBack, overlap])).toHaveLength(1);
  });
});

describe("Prerequisite DAG Cycle Detection", () => {
  it("prevents self-dependency and transitive circular prerequisites", () => {
    const edges = [
      { courseId: "CS201", prerequisiteId: "CS102" },
      { courseId: "CS102", prerequisiteId: "CS101" },
    ];
    expect(createsPrerequisiteCycle("CS101", ["CS101"], edges)).toBe(true);
    expect(createsPrerequisiteCycle("CS101", ["CS201"], edges)).toBe(true);
    expect(createsPrerequisiteCycle("CS301", ["CS201"], edges)).toBe(false);
  });
});

describe("Billing & Payment Engine", () => {
  it("computes exact cent totals, scholarships, partial/full payments, and overdue status", () => {
    const futureDue = new Date("2026-12-30T00:00:00Z");
    const pastDue = new Date("2026-01-01T00:00:00Z");
    const now = new Date("2026-11-26T00:00:00Z");

    const partial = computeInvoiceTotals({
      items: [{ amount: 5400 }, { amount: 320 }, { amount: -1000 }],
      payments: [{ amount: 2000 }],
      dueDate: futureDue,
      now,
    });
    expect(partial).toEqual({
      subtotal: 5720,
      discountTotal: 1000,
      totalAmount: 4720,
      amountPaid: 2000,
      balanceDue: 2720,
      status: "PARTIALLY_PAID",
    });

    const overdue = computeInvoiceTotals({
      items: [{ amount: 1800 }],
      payments: [],
      dueDate: pastDue,
      now,
    });
    expect(overdue.status).toBe("OVERDUE");

    expect(roundCents(0.1 + 0.2)).toBe(0.3);
    expect(validatePaymentAmount(500, 400, "ISSUED")).toContain("exceeds");
    expect(validatePaymentAmount(-10, 400, "ISSUED")).toContain("greater than");
    expect(validatePaymentAmount(400, 400, "ISSUED")).toBeNull();
  });
});

describe("Enrollment Eligibility Rules", () => {
  it("enforces prerequisites, credit limit, capacity, and schedule conflicts", () => {
    const res = evaluateEnrollmentEligibility({
      semesterStatus: "REGISTRATION_OPEN",
      addDropDeadline: new Date("2026-12-15T00:00:00Z"),
      isAdminOverride: false,
      now: new Date("2026-11-26T00:00:00Z"),
      sectionCapacity: 20,
      activeEnrolledCount: 20,
      targetCourseId: "cs301",
      targetCourseCode: "CS-301",
      targetCourseCredits: 4,
      targetSectionId: "sec-cs301",
      targetSchedules: [{ dayOfWeek: "MON", startMinutes: 540, endMinutes: 630 }],
      studentMaxCredits: 18,
      prerequisites: [{ prerequisiteId: "cs201", prerequisiteCode: "CS-201", minGrade: "C" }],
      studentEnrollmentsInSemester: [
        {
          sectionId: "sec-existing",
          courseId: "math101",
          courseCode: "MATH-101",
          credits: 16,
          status: "ENROLLED",
          schedules: [{ dayOfWeek: "MON", startMinutes: 600, endMinutes: 690 }],
        },
      ],
      studentCompletedHistory: [],
    });

    expect(res.eligible).toBe(false);
    expect(res.missingPrerequisites).toHaveLength(1);
    expect(res.scheduleConflicts).toHaveLength(1);
    expect(res.reasons.some((r) => r.includes("full"))).toBe(true);
    expect(res.reasons.some((r) => r.includes("credit limit"))).toBe(true);
  });
});

describe("Authentication Crypto & JWT Sessions", () => {
  it("hashes/verifies scrypt passwords and signs/verifies JWT session tokens", async () => {
    const hash = hashPassword("Password123!");
    expect(verifyPassword("Password123!", hash)).toBe(true);
    expect(verifyPassword("WrongPass!", hash)).toBe(false);

    const token = await signSessionToken({
      userId: "user_1",
      email: "admin@alderbrook.edu",
      role: "ADMIN",
      firstName: "Eleanor",
      lastName: "Vance",
    });
    const verified = await verifySessionToken(token);
    expect(verified?.userId).toBe("user_1");
    expect(verified?.role).toBe("ADMIN");
    expect(await verifySessionToken("invalid.token.value")).toBeNull();
  });
});
