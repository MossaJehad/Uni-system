import type { DayOfWeek } from "@/generated/prisma/client";

export const DAYS_OF_WEEK: readonly DayOfWeek[] = [
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
] as const;

export const DAY_LABELS: Record<DayOfWeek, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
};

export const DAY_SHORT_LABELS: Record<DayOfWeek, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
};

export interface TimeSlot {
  dayOfWeek: DayOfWeek;
  startMinutes: number;
  endMinutes: number;
}

export function formatMinutes(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function validateTimeSlot(slot: TimeSlot): string | null {
  if (!DAYS_OF_WEEK.includes(slot.dayOfWeek)) {
    return "Invalid day of week.";
  }
  if (
    !Number.isInteger(slot.startMinutes) ||
    !Number.isInteger(slot.endMinutes)
  ) {
    return "Schedule start and end times must be whole minutes.";
  }
  if (slot.startMinutes < 0 || slot.endMinutes > 24 * 60) {
    return "Schedule times must fall between 00:00 and 24:00.";
  }
  if (slot.endMinutes <= slot.startMinutes) {
    return "End time must be after start time.";
  }
  if (slot.endMinutes - slot.startMinutes < 30) {
    return "Class sessions must be at least 30 minutes long.";
  }
  return null;
}

export function slotsOverlap(a: TimeSlot, b: TimeSlot): boolean {
  if (a.dayOfWeek !== b.dayOfWeek) return false;
  return a.startMinutes < b.endMinutes && b.startMinutes < a.endMinutes;
}

export function findOverlappingSlots<
  T extends TimeSlot,
  U extends TimeSlot,
>(proposed: T[], existing: U[]): Array<{ proposed: T; existing: U }> {
  const conflicts: Array<{ proposed: T; existing: U }> = [];
  for (const p of proposed) {
    for (const e of existing) {
      if (slotsOverlap(p, e)) {
        conflicts.push({ proposed: p, existing: e });
      }
    }
  }
  return conflicts;
}

export function formatSlotSummary(slot: TimeSlot): string {
  return `${DAY_SHORT_LABELS[slot.dayOfWeek]} ${formatMinutes(slot.startMinutes)}–${formatMinutes(slot.endMinutes)}`;
}
