import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-utils";
import {
  formatSlotSummary,
  slotsOverlap,
  validateTimeSlot,
  type TimeSlot,
} from "@/lib/domain/scheduling";

export interface ScheduleSlotInput extends TimeSlot {
  roomId: string;
}

/**
 * Validates all proposed schedule slots for a CourseSection:
 * 1. Valid time ranges (>=30 min, within 00:00-24:00)
 * 2. No self-overlap among proposed slots
 * 3. Room exists & room capacity >= section capacity
 * 4. No room time conflict in the same semester
 * 5. No instructor time conflict in the same semester
 */
export async function validateSectionSchedules(params: {
  semesterId: string;
  instructorId: string;
  capacity: number;
  schedules: ScheduleSlotInput[];
  excludeSectionId?: string;
}) {
  const { semesterId, instructorId, capacity, schedules, excludeSectionId } =
    params;

  for (let i = 0; i < schedules.length; i++) {
    const slot = schedules[i];
    const err = validateTimeSlot(slot);
    if (err) {
      throw new ApiError(400, `Schedule slot #${i + 1}: ${err}`);
    }
    for (let j = i + 1; j < schedules.length; j++) {
      if (slotsOverlap(slot, schedules[j])) {
        throw new ApiError(
          400,
          `Schedule slots overlap with each other (${formatSlotSummary(slot)}).`
        );
      }
    }
  }

  if (schedules.length === 0) return;

  // Verify rooms and room capacities
  const uniqueRoomIds = Array.from(new Set(schedules.map((s) => s.roomId)));
  const rooms = await prisma.room.findMany({
    where: { id: { in: uniqueRoomIds } },
  });
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  for (const slot of schedules) {
    const room = roomMap.get(slot.roomId);
    if (!room) {
      throw new ApiError(400, "Selected classroom does not exist.");
    }
    if (capacity > room.capacity) {
      throw new ApiError(
        400,
        `Section capacity (${capacity}) exceeds capacity of room ${room.code} (${room.capacity} seats).`
      );
    }
  }

  // Fetch existing slots in the same semester for conflict checking
  const existingSlots = await prisma.scheduleSlot.findMany({
    where: {
      section: {
        semesterId,
        ...(excludeSectionId ? { id: { not: excludeSectionId } } : {}),
      },
      OR: [
        { roomId: { in: uniqueRoomIds } },
        { section: { instructorId } },
      ],
    },
    include: {
      room: { select: { id: true, code: true } },
      section: {
        include: {
          course: { select: { code: true } },
          instructor: {
            include: { user: { select: { firstName: true, lastName: true } } },
          },
        },
      },
    },
  });

  for (const proposed of schedules) {
    for (const existing of existingSlots) {
      if (!slotsOverlap(proposed, existing)) continue;

      if (existing.roomId === proposed.roomId) {
        throw new ApiError(
          409,
          `Room conflict: ${existing.room.code} is already booked by ${existing.section.course.code}-${existing.section.sectionCode} on ${formatSlotSummary(existing)}.`
        );
      }

      if (existing.section.instructorId === instructorId) {
        const instName = `${existing.section.instructor.user.firstName} ${existing.section.instructor.user.lastName}`;
        throw new ApiError(
          409,
          `Instructor conflict: ${instName} is already teaching ${existing.section.course.code}-${existing.section.sectionCode} on ${formatSlotSummary(existing)}.`
        );
      }
    }
  }
}
