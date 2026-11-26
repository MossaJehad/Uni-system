"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import type { DayOfWeek, Role } from "@/generated/prisma/client";
import { apiFetch } from "@/lib/client-api";
import {
  DAYS_OF_WEEK,
  DAY_LABELS,
  formatMinutes,
} from "@/lib/domain/scheduling";

interface ScheduleItem {
  id: string;
  sectionId: string;
  dayOfWeek: DayOfWeek;
  startMinutes: number;
  endMinutes: number;
  roomCode: string;
  building: string;
  courseCode: string;
  courseTitle: string;
  sectionCode: string;
  credits: number;
  departmentCode: string;
  instructorName: string;
  enrolled: number;
  capacity: number;
}

interface SemesterOpt {
  id: string;
  name: string;
  isCurrent: boolean;
}
interface RoomOpt {
  id: string;
  code: string;
  building: string;
}
interface FacultyOpt {
  id: string;
  firstName: string;
  lastName: string;
}

const DEPT_TINTS: Record<string, { bg: string; border: string; ink: string }> = {
  CS: { bg: "#eef3f9", border: "#9eb8dc", ink: "#1b365d" },
  MATH: { bg: "#edf7f4", border: "#93cdc0", ink: "#115e59" },
  ECON: { bg: "#fef6ec", border: "#e7bf88", ink: "#7c4a03" },
  BIO: { bg: "#f0f7ee", border: "#a3cf9a", ink: "#245721" },
  HIST: { bg: "#f9eff2", border: "#dcb0be", ink: "#721c36" },
};

export function ScheduleClient({ role }: { role: Role }) {
  const [semesters, setSemesters] = useState<SemesterOpt[]>([]);
  const [rooms, setRooms] = useState<RoomOpt[]>([]);
  const [faculty, setFaculty] = useState<FacultyOpt[]>([]);

  const [semesterId, setSemesterId] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [instructorId, setInstructorId] = useState<string | null>(null);

  const [slots, setSlots] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const semRes = await apiFetch<{ semesters: SemesterOpt[] }>(
          "/api/semesters"
        );
        if (!active) return;
        setSemesters(semRes.semesters);
        const cur =
          semRes.semesters.find((s) => s.isCurrent) ?? semRes.semesters[0];
        if (cur) setSemesterId(cur.id);

        if (role === "ADMIN") {
          const [roomRes, facRes] = await Promise.all([
            apiFetch<{ rooms: RoomOpt[] }>("/api/rooms"),
            apiFetch<{ faculty: FacultyOpt[] }>("/api/faculty"),
          ]);
          if (!active) return;
          setRooms(roomRes.rooms);
          setFaculty(facRes.faculty);
        }
      } catch (err) {
        notifications.show({
          color: "red",
          title: "Load error",
          message: err instanceof Error ? err.message : "Failed to initialize.",
        });
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [role]);

  const loadSchedule = useCallback(async () => {
    if (!semesterId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ semesterId });
      if (role === "ADMIN" && roomId) qs.set("roomId", roomId);
      if (role === "ADMIN" && instructorId) qs.set("instructorId", instructorId);

      const res = await apiFetch<{ slots: ScheduleItem[] }>(
        `/api/schedule?${qs.toString()}`
      );
      setSlots(res.slots);
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Schedule load failed",
        message: err instanceof Error ? err.message : "Could not load timetable.",
      });
    } finally {
      setLoading(false);
    }
  }, [semesterId, roomId, instructorId, role]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const byDay = new Map<DayOfWeek, ScheduleItem[]>();
  for (const d of DAYS_OF_WEEK) byDay.set(d, []);
  for (const sl of slots) {
    byDay.get(sl.dayOfWeek)?.push(sl);
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => a.startMinutes - b.startMinutes);
  }

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={1}>Weekly Class Timetable</Title>
          <Text size="sm" c="dimmed" mt={2}>
            {role === "STUDENT"
              ? "Your enrolled weekly class sessions and room assignments"
              : role === "FACULTY"
                ? "Your weekly teaching schedule across campus buildings"
                : "Master campus timetable filterable by term, room, or instructor"}
          </Text>
        </div>
        <Group gap="xs" wrap="wrap">
          <Select
            label="Term"
            value={semesterId}
            onChange={setSemesterId}
            data={semesters.map((s) => ({ value: s.id, label: s.name }))}
            w={190}
          />
          {role === "ADMIN" && (
            <>
              <Select
                label="Room"
                placeholder="All rooms"
                clearable
                value={roomId}
                onChange={setRoomId}
                data={rooms.map((r) => ({
                  value: r.id,
                  label: `${r.code} (${r.building})`,
                }))}
                w={220}
              />
              <Select
                label="Instructor"
                placeholder="All faculty"
                clearable
                value={instructorId}
                onChange={setInstructorId}
                data={faculty.map((f) => ({
                  value: f.id,
                  label: `${f.firstName} ${f.lastName}`,
                }))}
                w={210}
              />
            </>
          )}
        </Group>
      </Group>

      {loading ? (
        <Skeleton height={380} />
      ) : slots.length === 0 ? (
        <Alert color="blue" variant="light" title="No scheduled classes">
          There are no scheduled class meetings matching the current filter.
        </Alert>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {DAYS_OF_WEEK.map((day) => {
            const items = byDay.get(day) ?? [];
            return (
              <Paper key={day} p="md">
                <Group justify="space-between" mb="sm">
                  <Title order={3}>{DAY_LABELS[day]}</Title>
                  <Badge color={items.length > 0 ? "oxford" : "gray"}>
                    {items.length} {items.length === 1 ? "class" : "classes"}
                  </Badge>
                </Group>

                {items.length === 0 ? (
                  <Text size="xs" c="dimmed" py="sm">
                    No classes scheduled.
                  </Text>
                ) : (
                  <Stack gap="xs">
                    {items.map((item) => {
                      const tint = DEPT_TINTS[item.departmentCode] ?? {
                        bg: "#f4f6f9",
                        border: "#cbd5e1",
                        ink: "#1e293b",
                      };
                      return (
                        <Box
                          key={item.id}
                          p="sm"
                          style={{
                            backgroundColor: tint.bg,
                            border: `1px solid ${tint.border}`,
                            borderRadius: "var(--mantine-radius-sm)",
                          }}
                        >
                          <Group
                            justify="space-between"
                            wrap="nowrap"
                            mb={4}
                          >
                            <Text
                              size="xs"
                              fw={700}
                              className="mono-code"
                              style={{ color: tint.ink }}
                            >
                              {formatMinutes(item.startMinutes)} –{" "}
                              {formatMinutes(item.endMinutes)}
                            </Text>
                            <Badge
                              size="xs"
                              variant="white"
                              color="dark"
                              className="mono-code"
                            >
                              {item.roomCode}
                            </Badge>
                          </Group>
                          <Text
                            size="sm"
                            fw={600}
                            style={{ color: tint.ink }}
                          >
                            <span className="mono-code">
                              {item.courseCode}-{item.sectionCode}
                            </span>{" "}
                            · {item.courseTitle}
                          </Text>
                          <Group justify="space-between" mt={4}>
                            <Text size="xs" c="dark.6">
                              {item.instructorName}
                            </Text>
                            <Text size="xs" c="dark.5" className="tabular">
                              {item.enrolled}/{item.capacity} seats
                            </Text>
                          </Group>
                        </Box>
                      );
                    })}
                  </Stack>
                )}
              </Paper>
            );
          })}
        </SimpleGrid>
      )}
    </Stack>
  );
}
