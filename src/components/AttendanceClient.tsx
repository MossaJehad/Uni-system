"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Drawer,
  Group,
  Paper,
  Progress,
  SegmentedControl,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconAlertTriangle,
  IconDeviceFloppy,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import type { AttendanceStatus, Role } from "@/generated/prisma/client";
import { apiFetch } from "@/lib/client-api";

interface SectionListItem {
  id: string;
  sectionCode: string;
  course: { code: string; title: string };
  semester: { name: string; isCurrent: boolean };
}

interface RosterSummaryRow {
  studentId: string;
  studentNumber: string;
  studentName: string;
  email: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  markedTotal: number;
  attendanceRate: number;
  atRisk: boolean;
}

interface SessionRow {
  id: string;
  sessionDate: string;
  topic: string | null;
  notes: string | null;
  records: Record<string, { status: AttendanceStatus; remarks: string | null }>;
}

interface FacultyAttendanceResponse {
  section: {
    id: string;
    courseCode: string;
    courseTitle: string;
    sectionCode: string;
    semesterName: string;
    instructorName: string;
  };
  rosterSummary: RosterSummaryRow[];
  sessions: SessionRow[];
}

interface StudentAttendanceCourse {
  sectionId: string;
  courseCode: string;
  courseTitle: string;
  sectionCode: string;
  semesterName: string;
  instructorName: string;
  totalSessions: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  attendanceRate: number;
  sessions: Array<{
    sessionId: string;
    sessionDate: string;
    topic: string | null;
    status: string;
    remarks: string | null;
  }>;
}

function attendanceColor(status: string): string {
  if (status === "PRESENT") return "teal";
  if (status === "LATE") return "yellow";
  if (status === "EXCUSED") return "blue";
  if (status === "ABSENT") return "red";
  return "gray";
}

export function AttendanceClient({
  role,
  initialSectionId,
}: {
  role: Role;
  initialSectionId: string | null;
}) {
  const [sections, setSections] = useState<SectionListItem[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    initialSectionId
  );
  const [facultyData, setFacultyData] =
    useState<FacultyAttendanceResponse | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  );
  const [draftMarks, setDraftMarks] = useState<
    Record<string, { status: AttendanceStatus; remarks: string }>
  >({});

  const [studentCourses, setStudentCourses] = useState<
    StudentAttendanceCourse[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [savingMarks, setSavingMarks] = useState(false);

  // New Session Drawer
  const [sessionDrawer, setSessionDrawer] = useState(false);
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newTopic, setNewTopic] = useState("");
  const [creatingSession, setCreatingSession] = useState(false);

  useEffect(() => {
    if (role === "STUDENT") return;
    let active = true;
    const qs = role === "FACULTY" ? "?mine=true" : "";
    apiFetch<{ sections: SectionListItem[] }>(`/api/sections${qs}`)
      .then((res) => {
        if (!active) return;
        setSections(res.sections);
        if (!selectedSectionId && res.sections.length > 0) {
          const cur =
            res.sections.find((s) => s.semester.isCurrent) ?? res.sections[0];
          setSelectedSectionId(cur.id);
        }
      })
      .catch((err) => {
        notifications.show({
          color: "red",
          title: "Load error",
          message: err instanceof Error ? err.message : "Could not load sections.",
        });
      });
    return () => {
      active = false;
    };
  }, [role, selectedSectionId]);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      if (role === "STUDENT") {
        const res = await apiFetch<{ courses: StudentAttendanceCourse[] }>(
          "/api/attendance"
        );
        setStudentCourses(res.courses);
      } else if (selectedSectionId) {
        const res = await apiFetch<FacultyAttendanceResponse>(
          `/api/attendance?sectionId=${selectedSectionId}`
        );
        setFacultyData(res);
        setSelectedSessionId((prev) => {
          const exists = res.sessions.some((s) => s.id === prev);
          return exists ? prev : (res.sessions[0]?.id ?? null);
        });
      }
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Attendance error",
        message:
          err instanceof Error ? err.message : "Failed to load attendance.",
      });
    } finally {
      setLoading(false);
    }
  }, [role, selectedSectionId]);

  useEffect(() => {
    if (role === "STUDENT" || selectedSectionId) {
      void loadAttendance();
    }
  }, [role, selectedSectionId, loadAttendance]);

  // Sync draft marks when active session changes
  useEffect(() => {
    if (!facultyData || !selectedSessionId) return;
    const sess = facultyData.sessions.find((s) => s.id === selectedSessionId);
    if (!sess) return;
    const next: Record<string, { status: AttendanceStatus; remarks: string }> =
      {};
    for (const row of facultyData.rosterSummary) {
      const existing = sess.records[row.studentId];
      next[row.studentId] = {
        status: existing?.status ?? "PRESENT",
        remarks: existing?.remarks ?? "",
      };
    }
    setDraftMarks(next);
  }, [facultyData, selectedSessionId]);

  async function handleCreateSession(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSectionId) return;
    setCreatingSession(true);
    try {
      const res = await apiFetch<{ session: { id: string } }>(
        "/api/attendance/sessions",
        {
          method: "POST",
          body: JSON.stringify({
            sectionId: selectedSectionId,
            sessionDate: new Date(`${newDate}T12:00:00Z`).toISOString(),
            topic: newTopic || null,
          }),
        }
      );
      notifications.show({
        color: "teal",
        title: "Class session created",
        message: "Roster initialized to Present. Adjust statuses and save.",
      });
      setSessionDrawer(false);
      setNewTopic("");
      setSelectedSessionId(res.session.id);
      await loadAttendance();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Cannot create session",
        message: err instanceof Error ? err.message : "Creation failed.",
      });
    } finally {
      setCreatingSession(false);
    }
  }

  async function saveSessionAttendance() {
    if (!selectedSessionId || !facultyData) return;
    setSavingMarks(true);
    try {
      const records = facultyData.rosterSummary.map((r) => ({
        studentId: r.studentId,
        status: draftMarks[r.studentId]?.status ?? "PRESENT",
        remarks: draftMarks[r.studentId]?.remarks || null,
      }));
      await apiFetch(`/api/attendance/sessions/${selectedSessionId}`, {
        method: "PUT",
        body: JSON.stringify({ records }),
      });
      notifications.show({
        color: "teal",
        title: "Attendance saved",
        message: `Updated attendance for ${records.length} student(s).`,
      });
      await loadAttendance();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Save failed",
        message:
          err instanceof Error ? err.message : "Could not save attendance.",
      });
    } finally {
      setSavingMarks(false);
    }
  }

  async function deleteSession(id: string) {
    try {
      await apiFetch(`/api/attendance/sessions/${id}`, { method: "DELETE" });
      notifications.show({
        color: "oxford",
        title: "Session removed",
        message: "Attendance session deleted.",
      });
      await loadAttendance();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Delete failed",
        message: err instanceof Error ? err.message : "Could not delete.",
      });
    }
  }

  // STUDENT VIEW
  if (role === "STUDENT") {
    return (
      <Stack gap="lg">
        <div>
          <Title order={1}>My Attendance Record</Title>
          <Text size="sm" c="dimmed" mt={2}>
            Course-by-course attendance rate and session history
          </Text>
        </div>

        {loading ? (
          <Skeleton height={300} />
        ) : studentCourses.length === 0 ? (
          <Alert color="blue" variant="light" title="No attendance records">
            Attendance records will appear as your instructors log class
            sessions.
          </Alert>
        ) : (
          <Stack gap="md">
            {studentCourses.map((c) => (
              <Paper key={c.sectionId} p="md">
                <Group justify="space-between" mb="sm" wrap="wrap">
                  <div>
                    <Group gap="xs">
                      <Text fw={700} className="mono-code">
                        {c.courseCode}-{c.sectionCode}
                      </Text>
                      <Text fw={600}>{c.courseTitle}</Text>
                      <Badge color="oxford" variant="outline">
                        {c.semesterName}
                      </Badge>
                    </Group>
                    <Text size="xs" c="dimmed">
                      {c.instructorName} · {c.presentCount} Present ·{" "}
                      {c.lateCount} Late · {c.absentCount} Absent ·{" "}
                      {c.excusedCount} Excused
                    </Text>
                  </div>
                  <Stack gap={4} w={160}>
                    <Group justify="space-between">
                      <Text size="xs" c="dimmed">
                        Attendance Rate
                      </Text>
                      <Text
                        size="xs"
                        fw={700}
                        className="mono-code"
                        c={c.attendanceRate < 75 ? "red.7" : "teal.8"}
                      >
                        {c.attendanceRate}%
                      </Text>
                    </Group>
                    <Progress
                      value={c.attendanceRate}
                      color={c.attendanceRate < 75 ? "red" : "teal"}
                      size="sm"
                    />
                  </Stack>
                </Group>

                {c.sessions.length === 0 ? (
                  <Text size="xs" c="dimmed">
                    No class sessions logged yet for this section.
                  </Text>
                ) : (
                  <Table>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Date</Table.Th>
                        <Table.Th>Lecture / Lab Topic</Table.Th>
                        <Table.Th>Status</Table.Th>
                        <Table.Th>Remarks</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {c.sessions.map((s) => (
                        <Table.Tr key={s.sessionId}>
                          <Table.Td className="mono-code">
                            {s.sessionDate.slice(0, 10)}
                          </Table.Td>
                          <Table.Td>{s.topic ?? "Scheduled Class"}</Table.Td>
                          <Table.Td>
                            <Badge color={attendanceColor(s.status)}>
                              {s.status}
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Text size="xs" c="dimmed">
                              {s.remarks ?? "—"}
                            </Text>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                )}
              </Paper>
            ))}
          </Stack>
        )}
      </Stack>
    );
  }

  // FACULTY & ADMIN ATTENDANCE VIEW
  const activeSession = facultyData?.sessions.find(
    (s) => s.id === selectedSessionId
  );

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={1}>Class Attendance Tracking</Title>
          <Text size="sm" c="dimmed" mt={2}>
            Log class sessions, mark roster attendance, and flag students below
            the 75% attendance threshold
          </Text>
        </div>
        <Group gap="xs" wrap="wrap">
          <Select
            label="Course Section"
            value={selectedSectionId}
            onChange={setSelectedSectionId}
            data={sections.map((s) => ({
              value: s.id,
              label: `${s.course.code}-${s.sectionCode} · ${s.course.title} (${s.semester.name})`,
            }))}
            searchable
            w={{ base: "100%", sm: 360 }}
          />
          <Button
            mt={22}
            size="sm"
            leftSection={<IconPlus size={15} />}
            onClick={() => setSessionDrawer(true)}
            disabled={!selectedSectionId}
          >
            New Session
          </Button>
        </Group>
      </Group>

      {loading || !facultyData ? (
        <Skeleton height={340} />
      ) : (
        <SimpleGrid cols={{ base: 1, lg: 3 }} spacing="md">
          {/* Left: Session Picker & Attendance Marking */}
          <Paper p="md" style={{ gridColumn: "span 2" }}>
            <Group justify="space-between" mb="md" wrap="wrap">
              <Select
                label="Select Class Session to Mark"
                placeholder="No sessions yet"
                value={selectedSessionId}
                onChange={setSelectedSessionId}
                data={facultyData.sessions.map((s) => ({
                  value: s.id,
                  label: `${s.sessionDate.slice(0, 10)} — ${s.topic ?? "Class Session"}`,
                }))}
                w={{ base: "100%", sm: 340 }}
              />
              {activeSession && (
                <Group gap="xs" mt={20}>
                  <Tooltip label="Delete this session">
                    <ActionIcon
                      color="red"
                      variant="light"
                      size="lg"
                      onClick={() => deleteSession(activeSession.id)}
                      aria-label="Delete session"
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Tooltip>
                  <Button
                    size="sm"
                    loading={savingMarks}
                    leftSection={<IconDeviceFloppy size={15} />}
                    onClick={saveSessionAttendance}
                  >
                    Save Attendance
                  </Button>
                </Group>
              )}
            </Group>

            {!activeSession ? (
              <Alert color="blue" variant="light" title="No class sessions logged">
                Click &ldquo;New Session&rdquo; to create today&apos;s lecture
                or lab sheet and take attendance.
              </Alert>
            ) : facultyData.rosterSummary.length === 0 ? (
              <Alert color="gray" variant="light" title="Empty roster">
                No students are currently enrolled in this section.
              </Alert>
            ) : (
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Student</Table.Th>
                    <Table.Th>Status</Table.Th>
                    <Table.Th>Remarks</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {facultyData.rosterSummary.map((stu) => {
                    const mark = draftMarks[stu.studentId] ?? {
                      status: "PRESENT" as AttendanceStatus,
                      remarks: "",
                    };
                    return (
                      <Table.Tr key={stu.studentId}>
                        <Table.Td>
                          <Text size="sm" fw={600}>
                            {stu.studentName}
                          </Text>
                          <Text size="xs" c="dimmed" className="mono-code">
                            {stu.studentNumber}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <SegmentedControl
                            size="xs"
                            value={mark.status}
                            onChange={(val) =>
                              setDraftMarks((prev) => ({
                                ...prev,
                                [stu.studentId]: {
                                  ...mark,
                                  status: val as AttendanceStatus,
                                },
                              }))
                            }
                            data={[
                              { label: "Present", value: "PRESENT" },
                              { label: "Late", value: "LATE" },
                              { label: "Absent", value: "ABSENT" },
                              { label: "Excused", value: "EXCUSED" },
                            ]}
                          />
                        </Table.Td>
                        <Table.Td>
                          <TextInput
                            size="xs"
                            placeholder="Optional note..."
                            value={mark.remarks}
                            onChange={(e) => {
                              const val = e.currentTarget.value;
                              setDraftMarks((prev) => ({
                                ...prev,
                                [stu.studentId]: {
                                  ...mark,
                                  remarks: val,
                                },
                              }));
                            }}
                          />
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            )}
          </Paper>

          {/* Right: Cumulative Roster Summary */}
          <Paper p="md">
            <Title order={3} mb="sm">
              Roster Attendance Summary
            </Title>
            <Stack gap="sm">
              {facultyData.rosterSummary.map((row) => (
                <Paper key={row.studentId} p="xs">
                  <Group justify="space-between" mb={4}>
                    <div>
                      <Text size="sm" fw={600}>
                        {row.studentName}
                      </Text>
                      <Text size="xs" c="dimmed" className="mono-code">
                        P:{row.present} L:{row.late} A:{row.absent} E:
                        {row.excused}
                      </Text>
                    </div>
                    <Badge
                      color={row.atRisk ? "red" : "teal"}
                      leftSection={
                        row.atRisk ? <IconAlertTriangle size={12} /> : undefined
                      }
                    >
                      {row.attendanceRate}%
                    </Badge>
                  </Group>
                  <Progress
                    value={row.attendanceRate}
                    color={row.atRisk ? "red" : "teal"}
                    size="xs"
                  />
                </Paper>
              ))}
            </Stack>
          </Paper>
        </SimpleGrid>
      )}

      <Drawer
        opened={sessionDrawer}
        onClose={() => setSessionDrawer(false)}
        title="Log New Class Session"
      >
        <form onSubmit={handleCreateSession}>
          <Stack gap="md">
            <TextInput
              label="Session Date"
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.currentTarget.value)}
              required
            />
            <TextInput
              label="Lecture / Lab Topic"
              placeholder="Virtual Memory & Page Replacement"
              value={newTopic}
              onChange={(e) => setNewTopic(e.currentTarget.value)}
            />
            <Group justify="flex-end" mt="sm">
              <Button variant="default" onClick={() => setSessionDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={creatingSession}>
                Create Session
              </Button>
            </Group>
          </Stack>
        </form>
      </Drawer>
    </Stack>
  );
}
