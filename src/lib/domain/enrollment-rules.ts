import { isPassingGrade, meetsMinGrade } from "./grading";
import { findOverlappingSlots, formatSlotSummary, type TimeSlot } from "./scheduling";

export interface EnrollmentRuleInput {
  semesterStatus: string;
  addDropDeadline: Date;
  isAdminOverride: boolean;
  now?: Date;
  sectionCapacity: number;
  activeEnrolledCount: number;
  targetCourseId: string;
  targetCourseCode: string;
  targetCourseCredits: number;
  targetSectionId: string;
  targetSchedules: TimeSlot[];
  studentMaxCredits: number;
  prerequisites: Array<{
    prerequisiteId: string;
    prerequisiteCode: string;
    minGrade: string;
  }>;
  studentEnrollmentsInSemester: Array<{
    sectionId: string;
    courseId: string;
    courseCode: string;
    credits: number;
    status: string;
    schedules: TimeSlot[];
  }>;
  studentCompletedHistory: Array<{
    courseId: string;
    status: string;
    letterGrade: string | null;
  }>;
}

export interface EnrollmentEligibilityResult {
  eligible: boolean;
  reasons: string[];
  missingPrerequisites: string[];
  scheduleConflicts: string[];
  projectedCredits: number;
}

export function evaluateEnrollmentEligibility(
  input: EnrollmentRuleInput
): EnrollmentEligibilityResult {
  const reasons: string[] = [];
  const missingPrerequisites: string[] = [];
  const scheduleConflicts: string[] = [];
  const now = input.now ?? new Date();

  // 1. Registration window
  if (!input.isAdminOverride) {
    if (
      input.semesterStatus !== "REGISTRATION_OPEN" &&
      input.semesterStatus !== "IN_PROGRESS"
    ) {
      reasons.push("Course registration is not open for this semester.");
    } else if (
      input.semesterStatus === "IN_PROGRESS" &&
      now.getTime() > input.addDropDeadline.getTime()
    ) {
      reasons.push("The add/drop deadline for this semester has passed.");
    }
  }

  // 2. Already enrolled in same section or another section of same course this term
  const activeInTerm = input.studentEnrollmentsInSemester.filter(
    (e) => e.status === "ENROLLED"
  );
  if (activeInTerm.some((e) => e.sectionId === input.targetSectionId)) {
    reasons.push(`Already enrolled in ${input.targetCourseCode}.`);
  } else if (activeInTerm.some((e) => e.courseId === input.targetCourseId)) {
    reasons.push(
      `Already enrolled in another section of ${input.targetCourseCode} this semester.`
    );
  }

  // 3. Already passed this course in a previous term
  const alreadyPassed = input.studentCompletedHistory.some(
    (h) =>
      h.courseId === input.targetCourseId &&
      h.status === "COMPLETED" &&
      isPassingGrade(h.letterGrade)
  );
  if (alreadyPassed && !input.isAdminOverride) {
    reasons.push(
      `You have already completed ${input.targetCourseCode} with a passing grade.`
    );
  }

  // 4. Seat capacity
  if (input.activeEnrolledCount >= input.sectionCapacity) {
    reasons.push(
      `Section is full (${input.activeEnrolledCount}/${input.sectionCapacity} seats occupied).`
    );
  }

  // 5. Credit limit
  const currentCredits = activeInTerm.reduce((sum, e) => sum + e.credits, 0);
  const projectedCredits = currentCredits + input.targetCourseCredits;
  if (projectedCredits > input.studentMaxCredits && !input.isAdminOverride) {
    reasons.push(
      `Exceeds term credit limit (${projectedCredits} > ${input.studentMaxCredits} max credits).`
    );
  }

  // 6. Prerequisites
  for (const prereq of input.prerequisites) {
    const satisfied = input.studentCompletedHistory.some(
      (h) =>
        h.courseId === prereq.prerequisiteId &&
        h.status === "COMPLETED" &&
        meetsMinGrade(h.letterGrade, prereq.minGrade)
    );
    if (!satisfied) {
      const label = `${prereq.prerequisiteCode} (min grade ${prereq.minGrade})`;
      missingPrerequisites.push(label);
    }
  }
  if (missingPrerequisites.length > 0 && !input.isAdminOverride) {
    reasons.push(
      `Missing prerequisites: ${missingPrerequisites.join(", ")}.`
    );
  }

  // 7. Schedule conflicts with currently enrolled sections this semester
  for (const existing of activeInTerm) {
    const overlaps = findOverlappingSlots(
      input.targetSchedules,
      existing.schedules
    );
    if (overlaps.length > 0) {
      const first = overlaps[0];
      const msg = `Time conflict with ${existing.courseCode} (${formatSlotSummary(first.existing)})`;
      scheduleConflicts.push(msg);
      reasons.push(msg);
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    missingPrerequisites,
    scheduleConflicts,
    projectedCredits,
  };
}
