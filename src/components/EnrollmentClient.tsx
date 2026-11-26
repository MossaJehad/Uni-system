"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Paper,
  Progress,
  Select,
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
  IconAlertCircle,
  IconCheck,
  IconMinus,
  IconPlus,
  IconSearch,
} from "@tabler/icons-react";
import type { DayOfWeek } from "@/generated/prisma/client";
import type { AuthenticatedUser } from "@/lib/auth/server";
import { apiFetch } from "@/lib/client-api";
import { formatSlotSummary } from "@/lib/domain/scheduling";

interface SemesterOpt {
  id: string;
  code: string;
  name: string;
  status: string;
  isCurrent: boolean;
}

interface StudentOpt {
  id: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  program: string;
}

interface CatalogSection {
  id: string;
  sectionCode: string;
  capacity: number;
  enrolledCount: number;
  seatsAvailable: number;
  currentEnrollmentId: string | null;
  currentEnrollmentStatus: string | null;
  course: {
    id: string;
    code: string;
    title: string;
    credits: number;
    department: { code: string; name: string };
    prerequisites: Array<{
      minGrade: string;
      prerequisite: { code: string; title: string };
    }>;
  };
  instructor: { user: { firstName: string; lastName: string } };
  schedules: Array<{
    id: string;
    dayOfWeek: DayOfWeek;
    startMinutes: number;
    endMinutes: number;
    room: { code: string };
  }>;
  eligibility: {
    eligible: boolean;
    reasons: string[];
    missingPrerequisites: string[];
    scheduleConflicts: string[];
    projectedCredits: number;
  };
}

interface StudentEnrollmentResponse {
  semester: SemesterOpt;
  student: {
    id: string;
    studentNumber: string;
    name: string;
    program: string;
    maxCreditsPerTerm: number;
    activeTermCredits: number;
  };
  catalogSections: CatalogSection[];
}

interface FacultyRosterEnrollment {
  id: string;
  status: string;
  enrolledAt: string;
  student: {
    id: string;
    studentNumber: string;
    program: string;
    user: { firstName: string; lastName: string; email: string };
    department: { code: string };
  };
  section: {
    id: string;
    sectionCode: string;
    course: { code: string; title: string; credits: number };
    semester: { name: string };
  };
}

export function EnrollmentClient({ user }: { user: AuthenticatedUser }) {
  const [semesters, setSemesters] = useState<SemesterOpt[]>([]);
  const [semesterId, setSemesterId] = useState<string | null>(null);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    user.role === "STUDENT" ? user.studentProfileId : null
  );
  const [adminOverride, setAdminOverride] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busySectionId, setBusySectionId] = useState<string | null>(null);

  const [studentView, setStudentView] =
    useState<StudentEnrollmentResponse | null>(null);
  const [facultyRows, setFacultyRows] = useState<FacultyRosterEnrollment[]>([]);

  // Initial selectors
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

        if (user.role === "ADMIN") {
          const stuRes = await apiFetch<{ students: StudentOpt[] }>(
            "/api/students"
          );
          if (!active) return;
          setStudents(stuRes.students);
          if (stuRes.students[0]) {
            setSelectedStudentId(stuRes.students[0].id);
          }
        }
      } catch (err) {
        notifications.show({
          color: "red",
          title: "Initialization failed",
          message: err instanceof Error ? err.message : "Could not load terms.",
        });
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [user.role]);

  const loadEnrollments = useCallback(async () => {
    if (!semesterId) return;
    setLoading(true);
    try {
      if (user.role === "FACULTY") {
        const res = await apiFetch<{ enrollments: FacultyRosterEnrollment[] }>(
          `/api/enrollments?semesterId=${semesterId}`
        );
        setFacultyRows(res.enrollments);
      } else {
        const targetStu =
          user.role === "STUDENT" ? user.studentProfileId : selectedStudentId;
        if (!targetStu) {
          setLoading(false);
          return;
        }
        const res = await apiFetch<StudentEnrollmentResponse>(
          `/api/enrollments?semesterId=${semesterId}&studentId=${targetStu}`
        );
        setStudentView(res);
      }
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Load error",
        message:
          err instanceof Error ? err.message : "Could not load enrollments.",
      });
    } finally {
      setLoading(false);
    }
  }, [semesterId, selectedStudentId, user.role, user.studentProfileId]);

  useEffect(() => {
    void loadEnrollments();
  }, [loadEnrollments]);

  async function handleEnroll(sectionId: string, courseCode: string) {
    setBusySectionId(sectionId);
    try {
      await apiFetch("/api/enrollments", {
        method: "POST",
        body: JSON.stringify({
          sectionId,
          ...(user.role === "ADMIN" && selectedStudentId
            ? { studentId: selectedStudentId, adminOverride }
            : {}),
        }),
      });
      notifications.show({
        color: "teal",
        title: "Course added",
        message: `Enrolled in ${courseCode}. Tuition statement automatically updated.`,
      });
      await loadEnrollments();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Enrollment blocked",
        message: err instanceof Error ? err.message : "Could not enroll.",
      });
    } finally {
      setBusySectionId(null);
    }
  }

  async function handleDrop(
    enrollmentId: string,
    sectionId: string,
    courseCode: string
  ) {
    setBusySectionId(sectionId);
    try {
      await apiFetch(`/api/enrollments/${enrollmentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "DROPPED" }),
      });
      notifications.show({
        color: "oxford",
        title: "Course dropped",
        message: `Dropped ${courseCode}. Tuition statement recalculated.`,
      });
      await loadEnrollments();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Drop failed",
        message: err instanceof Error ? err.message : "Could not drop course.",
      });
    } finally {
      setBusySectionId(null);
    }
  }

  if (user.role === "FACULTY") {
    return (
      <Stack gap="lg">
        <Group justify="space-between" align="flex-end" wrap="wrap">
          <div>
            <Title order={1}>Section Enrollment Rosters</Title>
            <Text size="sm" c="dimmed" mt={2}>
              Students currently registered across your assigned sections
            </Text>
          </div>
          <Select
            value={semesterId}
            onChange={setSemesterId}
            data={semesters.map((s) => ({ value: s.id, label: s.name }))}
            w={220}
          />
        </Group>

        {loading ? (
          <Skeleton height={280} />
        ) : (
          <Paper p={0} style={{ overflowX: "auto" }}>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Section</Table.Th>
                  <Table.Th>Student ID</Table.Th>
                  <Table.Th>Student Name</Table.Th>
                  <Table.Th>Program</Table.Th>
                  <Table.Th>Status</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {facultyRows.length === 0 ? (
                  <Table.Tr>
                    <Table.Td colSpan={5}>
                      <Text size="sm" c="dimmed" ta="center" py="md">
                        No students enrolled in your sections for this semester.
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ) : (
                  facultyRows.map((row) => (
                    <Table.Tr key={row.id}>
                      <Table.Td className="mono-code" fw={600}>
                        {row.section.course.code}-{row.section.sectionCode}
                      </Table.Td>
                      <Table.Td className="mono-code">
                        {row.student.studentNumber}
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" fw={500}>
                          {row.student.user.firstName}{" "}
                          {row.student.user.lastName}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {row.student.user.email}
                        </Text>
                      </Table.Td>
                      <Table.Td>{row.student.program}</Table.Td>
                      <Table.Td>
                        <Badge
                          color={
                            row.status === "ENROLLED"
                              ? "oxford"
                              : row.status === "COMPLETED"
                                ? "teal"
                                : "gray"
                          }
                        >
                          {row.status}
                        </Badge>
                      </Table.Td>
                    </Table.Tr>
                  ))
                )}
              </Table.Tbody>
            </Table>
          </Paper>
        )}
      </Stack>
    );
  }

  // Student or Admin registration hub
  const filteredCatalog = (studentView?.catalogSections ?? []).filter((sec) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      sec.course.code.toLowerCase().includes(q) ||
      sec.course.title.toLowerCase().includes(q) ||
      `${sec.instructor.user.firstName} ${sec.instructor.user.lastName}`
        .toLowerCase()
        .includes(q)
    );
  });

  const creditPct = studentView
    ? Math.min(
        100,
        Math.round(
          (studentView.student.activeTermCredits /
            studentView.student.maxCreditsPerTerm) *
            100
        )
      )
    : 0;

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={1}>Course Registration & Add / Drop</Title>
          <Text size="sm" c="dimmed" mt={2}>
            Live prerequisite verification, room seat capacity, credit load
            limits, and schedule conflict checks
          </Text>
        </div>
        <Group gap="sm" wrap="wrap">
          {user.role === "ADMIN" && (
            <Select
              label="Student"
              value={selectedStudentId}
              onChange={setSelectedStudentId}
              data={students.map((s) => ({
                value: s.id,
                label: `${s.studentNumber} — ${s.firstName} ${s.lastName}`,
              }))}
              searchable
              w={280}
            />
          )}
          <Select
            label="Academic Term"
            value={semesterId}
            onChange={setSemesterId}
            data={semesters.map((s) => ({
              value: s.id,
              label: `${s.name}${s.isCurrent ? " (Current)" : ""}`,
            }))}
            w={220}
          />
        </Group>
      </Group>

      {loading || !studentView ? (
        <Skeleton height={340} />
      ) : (
        <>
          <Paper p="md">
            <Group justify="space-between" align="center" wrap="wrap" gap="md">
              <div>
                <Text fw={600} size="sm">
                  {studentView.student.name}{" "}
                  <Text span className="mono-code" c="dimmed">
                    ({studentView.student.studentNumber})
                  </Text>
                </Text>
                <Text size="xs" c="dimmed">
                  {studentView.student.program} · Term:{" "}
                  {studentView.semester.name} (
                  {studentView.semester.status.replaceAll("_", " ")})
                </Text>
              </div>
              <Stack gap={4} w={{ base: "100%", sm: 260 }}>
                <Group justify="space-between">
                  <Text size="xs" fw={500}>
                    Registered Term Credits
                  </Text>
                  <Text size="xs" fw={700} className="mono-code">
                    {studentView.student.activeTermCredits} /{" "}
                    {studentView.student.maxCreditsPerTerm} cr
                  </Text>
                </Group>
                <Progress value={creditPct} color="oxford" size="sm" />
              </Stack>
              {user.role === "ADMIN" && (
                <Checkbox
                  label="Registrar override (bypass prereq / credit limits)"
                  checked={adminOverride}
                  onChange={(e) => setAdminOverride(e.currentTarget.checked)}
                />
              )}
            </Group>
          </Paper>

          <Group justify="space-between" wrap="wrap">
            <TextInput
              placeholder="Filter sections by course code, title, or instructor..."
              leftSection={<IconSearch size={15} />}
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              w={{ base: "100%", sm: 340 }}
            />
            <Text size="xs" c="dimmed">
              Enrolling or dropping automatically updates the student&apos;s term
              tuition statement.
            </Text>
          </Group>

          {filteredCatalog.length === 0 ? (
            <Alert color="blue" variant="light" title="No sections found">
              No course sections match your filter for this semester.
            </Alert>
          ) : (
            <Paper p={0} style={{ overflowX: "auto" }}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Course & Section</Table.Th>
                    <Table.Th>Instructor</Table.Th>
                    <Table.Th>Schedule</Table.Th>
                    <Table.Th ta="right">Cr.</Table.Th>
                    <Table.Th ta="right">Seats</Table.Th>
                    <Table.Th>Eligibility</Table.Th>
                    <Table.Th ta="right">Action</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {filteredCatalog.map((sec) => {
                    const isEnrolled = sec.currentEnrollmentId !== null;
                    const canEnroll =
                      !isEnrolled &&
                      (sec.eligibility.eligible ||
                        (user.role === "ADMIN" &&
                          adminOverride &&
                          sec.seatsAvailable > 0 &&
                          sec.eligibility.scheduleConflicts.length === 0));

                    return (
                      <Table.Tr key={sec.id}>
                        <Table.Td>
                          <Group gap={6} wrap="nowrap">
                            <Text size="sm" fw={600} className="mono-code">
                              {sec.course.code}-{sec.sectionCode}
                            </Text>
                            <Badge size="xs" color="oxford">
                              {sec.course.department.code}
                            </Badge>
                          </Group>
                          <Text size="xs" c="dimmed">
                            {sec.course.title}
                          </Text>
                          {sec.course.prerequisites.length > 0 && (
                            <Text size="xs" c="dimmed" mt={2}>
                              Prereqs:{" "}
                              {sec.course.prerequisites
                                .map(
                                  (p) =>
                                    `${p.prerequisite.code} (${p.minGrade}+)`
                                )
                                .join(", ")}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td>
                          <Text size="sm">
                            {sec.instructor.user.firstName}{" "}
                            {sec.instructor.user.lastName}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <Stack gap={2}>
                            {sec.schedules.map((sl) => (
                              <Text
                                key={sl.id}
                                size="xs"
                                className="mono-code"
                              >
                                {formatSlotSummary(sl)} · {sl.room.code}
                              </Text>
                            ))}
                          </Stack>
                        </Table.Td>
                        <Table.Td ta="right" className="tabular">
                          {sec.course.credits}
                        </Table.Td>
                        <Table.Td ta="right" className="tabular">
                          <Badge
                            color={
                              sec.seatsAvailable === 0 ? "red" : "oxford"
                            }
                          >
                            {sec.enrolledCount}/{sec.capacity}
                          </Badge>
                        </Table.Td>
                        <Table.Td maw={260}>
                          {isEnrolled ? (
                            <Badge
                              color="teal"
                              leftSection={<IconCheck size={12} />}
                            >
                              Enrolled
                            </Badge>
                          ) : sec.eligibility.eligible ? (
                            <Badge color="blue" variant="outline">
                              Eligible
                            </Badge>
                          ) : (
                            <Tooltip
                              multiline
                              w={300}
                              label={sec.eligibility.reasons.join(" • ")}
                            >
                              <Badge
                                color="red"
                                leftSection={<IconAlertCircle size={12} />}
                                style={{ cursor: "help" }}
                              >
                                {sec.eligibility.missingPrerequisites.length > 0
                                  ? "Missing prereq"
                                  : sec.eligibility.scheduleConflicts.length > 0
                                    ? "Schedule conflict"
                                    : sec.seatsAvailable === 0
                                      ? "Section full"
                                      : "Restricted"}
                              </Badge>
                            </Tooltip>
                          )}
                          {!isEnrolled && !sec.eligibility.eligible && (
                            <Text size="xs" c="red.7" mt={3} lineClamp={2}>
                              {sec.eligibility.reasons[0]}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td ta="right">
                          {isEnrolled ? (
                            <Button
                              size="xs"
                              color="red"
                              variant="light"
                              loading={busySectionId === sec.id}
                              leftSection={<IconMinus size={13} />}
                              onClick={() =>
                                handleDrop(
                                  sec.currentEnrollmentId!,
                                  sec.id,
                                  sec.course.code
                                )
                              }
                            >
                              Drop
                            </Button>
                          ) : (
                            <Button
                              size="xs"
                              disabled={!canEnroll}
                              loading={busySectionId === sec.id}
                              leftSection={<IconPlus size={13} />}
                              onClick={() =>
                                handleEnroll(sec.id, sec.course.code)
                              }
                            >
                              Enroll
                            </Button>
                          )}
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </Paper>
          )}
        </>
      )}
    </Stack>
  );
}
