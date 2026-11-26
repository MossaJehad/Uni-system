export interface GradeScaleEntry {
  letter: string;
  minScore: number;
  points: number;
}

export const GRADE_SCALE: readonly GradeScaleEntry[] = [
  { letter: "A", minScore: 93, points: 4.0 },
  { letter: "A-", minScore: 90, points: 3.7 },
  { letter: "B+", minScore: 87, points: 3.3 },
  { letter: "B", minScore: 83, points: 3.0 },
  { letter: "B-", minScore: 80, points: 2.7 },
  { letter: "C+", minScore: 77, points: 2.3 },
  { letter: "C", minScore: 73, points: 2.0 },
  { letter: "C-", minScore: 70, points: 1.7 },
  { letter: "D+", minScore: 67, points: 1.3 },
  { letter: "D", minScore: 60, points: 1.0 },
  { letter: "F", minScore: 0, points: 0.0 },
] as const;

export const VALID_LETTER_GRADES = new Set([
  ...GRADE_SCALE.map((g) => g.letter),
  "W",
]);

export function scoreToGrade(score: number): { letter: string; points: number } {
  const clamped = Math.max(0, Math.min(100, score));
  for (const entry of GRADE_SCALE) {
    if (clamped >= entry.minScore) {
      return { letter: entry.letter, points: entry.points };
    }
  }
  return { letter: "F", points: 0.0 };
}

export function letterToPoints(letter: string | null | undefined): number | null {
  if (!letter) return null;
  const normalized = letter.trim().toUpperCase();
  const entry = GRADE_SCALE.find((g) => g.letter === normalized);
  return entry ? entry.points : null;
}

export function meetsMinGrade(
  achievedLetter: string | null | undefined,
  minLetter: string
): boolean {
  const achieved = letterToPoints(achievedLetter);
  const required = letterToPoints(minLetter);
  if (achieved === null || required === null) return false;
  return achieved >= required;
}

export function isPassingGrade(letter: string | null | undefined): boolean {
  const pts = letterToPoints(letter);
  return pts !== null && pts >= 1.0;
}

export interface WeightedAssessmentInput {
  score: number;
  maxScore: number;
  weight: number;
}

/**
 * Computes weighted percentage (0-100) from graded assessments.
 * Returns null if no positive-weight graded assessments exist.
 */
export function computeWeightedScore(
  items: WeightedAssessmentInput[]
): number | null {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const item of items) {
    if (item.weight <= 0 || item.maxScore <= 0) continue;
    const ratio = Math.max(0, Math.min(item.score / item.maxScore, 1.2));
    weightedSum += ratio * 100 * item.weight;
    totalWeight += item.weight;
  }
  if (totalWeight <= 0) return null;
  return Math.round((weightedSum / totalWeight) * 100) / 100;
}

export interface GpaEnrollmentItem {
  courseId: string;
  semesterId: string;
  semesterStartDate: Date | string;
  credits: number;
  status: string;
  letterGrade: string | null;
  gradePoints: number | null;
}

export interface GpaSummary {
  gpa: number;
  attemptedCredits: number;
  earnedCredits: number;
  qualityPoints: number;
}

/**
 * Computes credit-weighted GPA for a set of enrollments.
 * Excludes DROPPED, WITHDRAWN, 'W', and ungraded ENROLLED entries.
 * When `deduplicateRetakes` is true (cumulative GPA), uses the latest
 * completed attempt per courseId.
 */
export function computeGpa(
  enrollments: GpaEnrollmentItem[],
  options: { deduplicateRetakes?: boolean } = {}
): GpaSummary {
  const graded = enrollments.filter((e) => {
    if (e.status === "DROPPED" || e.status === "WITHDRAWN") return false;
    if (!e.letterGrade || e.letterGrade === "W") return false;
    const pts = e.gradePoints ?? letterToPoints(e.letterGrade);
    return pts !== null && e.credits > 0;
  });

  let effective = graded;
  if (options.deduplicateRetakes) {
    const latestByCourse = new Map<string, GpaEnrollmentItem>();
    const sorted = [...graded].sort(
      (a, b) =>
        new Date(a.semesterStartDate).getTime() -
        new Date(b.semesterStartDate).getTime()
    );
    for (const item of sorted) {
      latestByCourse.set(item.courseId, item);
    }
    effective = Array.from(latestByCourse.values());
  }

  let attemptedCredits = 0;
  let earnedCredits = 0;
  let qualityPoints = 0;

  for (const item of effective) {
    const pts = item.gradePoints ?? letterToPoints(item.letterGrade) ?? 0;
    attemptedCredits += item.credits;
    qualityPoints += pts * item.credits;
    if (isPassingGrade(item.letterGrade)) {
      earnedCredits += item.credits;
    }
  }

  const gpa =
    attemptedCredits > 0
      ? Math.round((qualityPoints / attemptedCredits) * 100) / 100
      : 0;

  return {
    gpa,
    attemptedCredits,
    earnedCredits,
    qualityPoints: Math.round(qualityPoints * 100) / 100,
  };
}

export function determineAcademicStanding(
  cumulativeGpa: number,
  attemptedCredits: number
): "DEANS_LIST" | "GOOD_STANDING" | "PROBATION" {
  if (attemptedCredits === 0) return "GOOD_STANDING";
  if (cumulativeGpa >= 3.5 && attemptedCredits >= 12) return "DEANS_LIST";
  if (cumulativeGpa < 2.0) return "PROBATION";
  return "GOOD_STANDING";
}
