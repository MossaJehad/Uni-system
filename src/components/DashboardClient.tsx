"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  Progress,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import {
  IconAlertTriangle,
  IconArrowRight,
  IconBook2,
  IconCalendarEvent,
  IconChecklist,
  IconClipboardCheck,
  IconFileCertificate,
  IconReceipt2,
  IconSchool,
} from "@tabler/icons-react";
import type { AuthenticatedUser } from "@/lib/auth/server";
import { apiFetch } from "@/lib/client-api";
import { formatCurrency } from "@/lib/domain/billing";

interface AdminDashboardData {
  role: "ADMIN";
  currentSemester: { name: string; code: string; status: string } | null;
  summary: {
    totalStudents: number;
    totalFaculty: number;
    totalDepartments: number;
    totalCourses: number;
    activeSectionsCount: number;
    activeEnrollments: number;
    totalBilled: number;
    totalCollected: number;
    totalOutstanding: number;
    overdueCount: number;
  };
  standings: Array<{ standing: string; count: number }>;
  departments: Array<{
    id: string;
    code: string;
    name: string;
    building: string;
    students: number;
    faculty: number;
    courses: number;
  }>;
  sectionsOverview: Array<{
    id: string;
    courseCode: string;
    courseTitle: string;
    sectionCode: string;
    instructorName: string;
    enrolled: number;
    capacity: number;
    schedule: string;
  }>;
  overdueInvoices: Array<{
    id: string;
    invoiceNumber: string;
    studentName: string;
    studentNumber: string;
    balanceDue: number;
    dueDate: string;
  }>;
}

interface FacultyDashboardData {
  role: "FACULTY";
  currentSemester: { name: string; code: string; status: string } | null;
  summary: {
    taughtSectionsCount: number;
    totalEnrolledStudents: number;
    adviseesCount: number;
    totalSessionsLogged: number;
  };
  sections: Array<{
    id: string;
    courseCode: string;
    courseTitle: string;
    sectionCode: string;
    credits: number;
    enrolled: number;
    capacity: number;
    assessmentsCount: number;
    sessionsCount: number;
    schedule: Array<{ summary: string; roomCode: string }>;
  }>;
  advisees: Array<{
    id: string;
    studentNumber: string;
    name: string;
    email: string;
    program: string;
    standing: string;
    departmentCode: string;
  }>;
}

interface StudentDashboardData {
  role: "STUDENT";
  currentSemester: { name: string; code: string; status: string } | null;
  profile: {
    studentNumber: string;
    program: string;
    standing: string;
    departmentName: string;
    maxCreditsPerTerm: number;
    advisorName: string;
    advisorEmail: string | null;
  };
  summary: {
    cumulativeGpa: number;
    earnedCredits: number;
    currentCredits: number;
    maxCreditsPerTerm: number;
    attendanceRate: number;
    balanceDue: number;
    invoiceStatus: string | null;
  };
  currentCourses: Array<{
    enrollmentId: string;
    sectionId: string;
    courseCode: string;
    courseTitle: string;
    sectionCode: string;
    credits: number;
    instructorName: string;
    numericScore: number | null;
    letterGrade: string | null;
    schedule: Array<{ summary: string; roomCode: string }>;
  }>;
}

type DashboardResponse =
  | AdminDashboardData
  | FacultyDashboardData
  | StudentDashboardData;

function standingColor(standing: string): string {
  if (standing === "DEANS_LIST") return "teal";
  if (standing === "PROBATION") return "red";
  if (standing === "GRADUATED") return "oxford";
  return "blue";
}

function MetricStrip({
  items,
}: {
  items: Array<{ label: string; value: string; note?: string; tone?: string }>;
}) {
  return (
    <Paper p="md">
      <SimpleGrid cols={{ base: 2, sm: items.length }} spacing="md">
        {items.map((item) => (
          <Stack key={item.label} gap={2}>
            <Text size="xs" c="dimmed" fw={500}>
              {item.label}
            </Text>
            <Text
              size="xl"
              fw={700}
              className="tabular"
              c={item.tone ?? "dark.9"}
            >
              {item.value}
            </Text>
            {item.note && (
              <Text size="xs" c="dimmed">
                {item.note}
              </Text>
            )}
          </Stack>
        ))}
      </SimpleGrid>
    </Paper>
  );
}

export function DashboardClient({ user }: { user: AuthenticatedUser }) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<DashboardResponse>("/api/dashboard")
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof Error ? err.message : "Failed to load dashboard."
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <Stack gap="md">
        <Skeleton height={34} width={280} />
        <Skeleton height={92} />
        <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
          <Skeleton height={280} />
          <Skeleton height={280} />
        </SimpleGrid>
      </Stack>
    );
  }

  if (error || !data) {
    return (
      <Alert color="red" title="Could not load overview">
        {error ?? "No data returned from server."}
      </Alert>
    );
  }

  if (data.role === "ADMIN") {
    const collectionRate =
      data.summary.totalBilled > 0
        ? Math.round((data.summary.totalCollected / data.summary.totalBilled) * 100)
        : 0;

    return (
      <Stack gap="lg">
        <Group justify="space-between" align="flex-end" wrap="wrap">
          <div>
            <Title order={1}>Registrar & Campus Overview</Title>
            <Text size="sm" c="dimmed" mt={2}>
              {data.currentSemester
                ? `Active term: ${data.currentSemester.name} (${data.currentSemester.status.replaceAll("_", " ")})`
                : "No active semester configured"}
            </Text>
          </div>
          <Group gap="xs">
            <Button
              component={Link}
              href="/people"
              variant="default"
              size="sm"
            >
              Manage Directory
            </Button>
            <Button
              component={Link}
              href="/courses"
              size="sm"
              rightSection={<IconArrowRight size={15} />}
            >
              Courses & Sections
            </Button>
          </Group>
        </Group>

        <MetricStrip
          items={[
            {
              label: "Enrolled Students",
              value: String(data.summary.totalStudents),
              note: `${data.summary.activeEnrollments} active registrations`,
            },
            {
              label: "Faculty Members",
              value: String(data.summary.totalFaculty),
              note: `${data.summary.totalDepartments} academic departments`,
            },
            {
              label: "Active Course Sections",
              value: String(data.summary.activeSectionsCount),
              note: `${data.summary.totalCourses} catalog courses`,
            },
            {
              label: "Tuition Collected",
              value: formatCurrency(data.summary.totalCollected),
              note: `${collectionRate}% of ${formatCurrency(data.summary.totalBilled)} billed`,
              tone: "teal.8",
            },
            {
              label: "Outstanding Balance",
              value: formatCurrency(data.summary.totalOutstanding),
              note: `${data.summary.overdueCount} overdue statement${data.summary.overdueCount === 1 ? "" : "s"}`,
              tone: data.summary.overdueCount > 0 ? "red.7" : "dark.9",
            },
          ]}
        />

        {data.overdueInvoices.length > 0 && (
          <Alert
            color="red"
            variant="light"
            icon={<IconAlertTriangle size={18} />}
            title="Past-Due Tuition Statements Require Attention"
          >
            <Group justify="space-between" align="center" wrap="wrap">
              <Text size="sm">
                {data.overdueInvoices
                  .map(
                    (i) =>
                      `${i.studentName} (${i.studentNumber}): ${formatCurrency(i.balanceDue)}`
                  )
                  .join(" · ")}
              </Text>
              <Button
                component={Link}
                href="/billing"
                size="xs"
                color="red"
                variant="outline"
              >
                Review Billing
              </Button>
            </Group>
          </Alert>
        )}

        <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
          <Paper p="md">
            <Group justify="space-between" mb="sm">
              <Title order={3}>Academic Departments</Title>
              <Button
                component={Link}
                href="/departments"
                variant="subtle"
                size="xs"
                rightSection={<IconArrowRight size={14} />}
              >
                All departments
              </Button>
            </Group>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Code</Table.Th>
                  <Table.Th>Department</Table.Th>
                  <Table.Th ta="right">Faculty</Table.Th>
                  <Table.Th ta="right">Students</Table.Th>
                  <Table.Th ta="right">Courses</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.departments.map((d) => (
                  <Table.Tr key={d.id}>
                    <Table.Td className="mono-code" fw={600}>
                      {d.code}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {d.name}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {d.building}
                      </Text>
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {d.faculty}
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {d.students}
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {d.courses}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>

          <Paper p="md">
            <Group justify="space-between" mb="sm">
              <Title order={3}>Current Term Section Enrollment</Title>
              <Button
                component={Link}
                href="/enrollment"
                variant="subtle"
                size="xs"
                rightSection={<IconArrowRight size={14} />}
              >
                Manage enrollment
              </Button>
            </Group>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Course</Table.Th>
                  <Table.Th>Instructor</Table.Th>
                  <Table.Th>Schedule</Table.Th>
                  <Table.Th ta="right">Seats</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.sectionsOverview.map((sec) => (
                  <Table.Tr key={sec.id}>
                    <Table.Td>
                      <Text size="sm" fw={600} className="mono-code">
                        {sec.courseCode}-{sec.sectionCode}
                      </Text>
                      <Text size="xs" c="dimmed" lineClamp={1}>
                        {sec.courseTitle}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{sec.instructorName}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" className="mono-code" c="dimmed">
                        {sec.schedule || "TBA"}
                      </Text>
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      <Badge
                        color={sec.enrolled >= sec.capacity ? "red" : "oxford"}
                      >
                        {sec.enrolled}/{sec.capacity}
                      </Badge>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        </SimpleGrid>
      </Stack>
    );
  }

  if (data.role === "FACULTY") {
    return (
      <Stack gap="lg">
        <Group justify="space-between" align="flex-end" wrap="wrap">
          <div>
            <Title order={1}>
              Welcome, {user.firstName} {user.lastName}
            </Title>
            <Text size="sm" c="dimmed" mt={2}>
              {data.currentSemester
                ? `Teaching workload & advisees for ${data.currentSemester.name}`
                : "Faculty workspace"}
            </Text>
          </div>
          <Group gap="xs">
            <Button
              component={Link}
              href="/attendance"
              variant="default"
              size="sm"
              leftSection={<IconChecklist size={15} />}
            >
              Take Attendance
            </Button>
            <Button
              component={Link}
              href="/grades"
              size="sm"
              leftSection={<IconClipboardCheck size={15} />}
            >
              Open Gradebook
            </Button>
          </Group>
        </Group>

        <MetricStrip
          items={[
            {
              label: "Assigned Sections",
              value: String(data.summary.taughtSectionsCount),
              note: data.currentSemester?.name ?? "Current term",
            },
            {
              label: "Enrolled Students",
              value: String(data.summary.totalEnrolledStudents),
              note: "Across all active sections",
            },
            {
              label: "Academic Advisees",
              value: String(data.summary.adviseesCount),
              note: "Transcript access enabled",
            },
            {
              label: "Logged Sessions",
              value: String(data.summary.totalSessionsLogged),
              note: "Attendance records saved",
            },
          ]}
        />

        <Paper p="md">
          <Group justify="space-between" mb="sm">
            <Title order={3}>Teaching Sections</Title>
            <Button
              component={Link}
              href="/schedule"
              variant="subtle"
              size="xs"
              leftSection={<IconCalendarEvent size={14} />}
            >
              Weekly timetable
            </Button>
          </Group>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Section</Table.Th>
                <Table.Th>Schedule & Room</Table.Th>
                <Table.Th ta="right">Roster</Table.Th>
                <Table.Th ta="right">Assessments</Table.Th>
                <Table.Th ta="right">Actions</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.sections.map((sec) => (
                <Table.Tr key={sec.id}>
                  <Table.Td>
                    <Text fw={600} size="sm" className="mono-code">
                      {sec.courseCode}-{sec.sectionCode}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {sec.courseTitle} ({sec.credits} cr)
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Stack gap={2}>
                      {sec.schedule.map((sl, i) => (
                        <Text key={i} size="xs" className="mono-code">
                          {sl.summary} · {sl.roomCode}
                        </Text>
                      ))}
                    </Stack>
                  </Table.Td>
                  <Table.Td ta="right" className="tabular">
                    {sec.enrolled}/{sec.capacity}
                  </Table.Td>
                  <Table.Td ta="right" className="tabular">
                    {sec.assessmentsCount}
                  </Table.Td>
                  <Table.Td ta="right">
                    <Group gap="xs" justify="flex-end">
                      <Button
                        component={Link}
                        href={`/grades?sectionId=${sec.id}`}
                        size="xs"
                        variant="light"
                      >
                        Gradebook
                      </Button>
                      <Button
                        component={Link}
                        href={`/attendance?sectionId=${sec.id}`}
                        size="xs"
                        variant="default"
                      >
                        Attendance
                      </Button>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Paper>

        <Paper p="md">
          <Group justify="space-between" mb="sm">
            <Title order={3}>Assigned Advisees</Title>
            <Button
              component={Link}
              href="/transcripts"
              variant="subtle"
              size="xs"
              leftSection={<IconFileCertificate size={14} />}
            >
              View transcripts
            </Button>
          </Group>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Student ID</Table.Th>
                <Table.Th>Name</Table.Th>
                <Table.Th>Program</Table.Th>
                <Table.Th>Standing</Table.Th>
                <Table.Th ta="right">Transcript</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.advisees.map((adv) => (
                <Table.Tr key={adv.id}>
                  <Table.Td className="mono-code" fw={500}>
                    {adv.studentNumber}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {adv.name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {adv.email}
                    </Text>
                  </Table.Td>
                  <Table.Td>{adv.program}</Table.Td>
                  <Table.Td>
                    <Badge color={standingColor(adv.standing)}>
                      {adv.standing.replaceAll("_", " ")}
                    </Badge>
                  </Table.Td>
                  <Table.Td ta="right">
                    <Button
                      component={Link}
                      href={`/transcripts?studentId=${adv.id}`}
                      size="xs"
                      variant="subtle"
                    >
                      Inspect
                    </Button>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Paper>
      </Stack>
    );
  }

  // STUDENT DASHBOARD
  const creditPercent = Math.min(
    100,
    Math.round(
      (data.summary.currentCredits / data.summary.maxCreditsPerTerm) * 100
    )
  );

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={1}>
            {user.firstName} {user.lastName}
          </Title>
          <Group gap="xs" mt={4}>
            <Text size="sm" className="mono-code" c="dimmed">
              {data.profile.studentNumber}
            </Text>
            <Text size="sm" c="dimmed">
              · {data.profile.program}
            </Text>
            <Badge color={standingColor(data.profile.standing)}>
              {data.profile.standing.replaceAll("_", " ")}
            </Badge>
          </Group>
        </div>
        <Group gap="xs">
          <Button
            component={Link}
            href="/transcripts"
            variant="default"
            size="sm"
            leftSection={<IconFileCertificate size={15} />}
          >
            Official Transcript
          </Button>
          <Button
            component={Link}
            href="/enrollment"
            size="sm"
            leftSection={<IconSchool size={15} />}
          >
            Add / Drop Courses
          </Button>
        </Group>
      </Group>

      <MetricStrip
        items={[
          {
            label: "Cumulative GPA",
            value: data.summary.cumulativeGpa.toFixed(2),
            note: `${data.summary.earnedCredits} earned credits`,
            tone: "oxford.9",
          },
          {
            label: "Term Credit Load",
            value: `${data.summary.currentCredits} / ${data.summary.maxCreditsPerTerm}`,
            note: data.currentSemester?.name ?? "Active term",
          },
          {
            label: "Term Attendance",
            value: `${data.summary.attendanceRate}%`,
            note: "Present, late, or excused",
            tone: data.summary.attendanceRate < 75 ? "red.7" : "teal.8",
          },
          {
            label: "Tuition Balance Due",
            value: formatCurrency(data.summary.balanceDue),
            note: data.summary.invoiceStatus
              ? data.summary.invoiceStatus.replaceAll("_", " ")
              : "No statement",
            tone: data.summary.balanceDue > 0 ? "oxford.9" : "teal.8",
          },
        ]}
      />

      <SimpleGrid cols={{ base: 1, lg: 3 }} spacing="md">
        <Paper p="md" style={{ gridColumn: "span 2" }}>
          <Group justify="space-between" mb="sm">
            <Title order={3}>
              Current Enrollment ({data.currentSemester?.name ?? "Active Term"})
            </Title>
            <Button
              component={Link}
              href="/schedule"
              variant="subtle"
              size="xs"
              leftSection={<IconCalendarEvent size={14} />}
            >
              Weekly timetable
            </Button>
          </Group>
          {data.currentCourses.length === 0 ? (
            <Alert color="blue" variant="light" title="No active courses yet">
              Browse open sections in Enrollment to build your term schedule.
            </Alert>
          ) : (
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Course</Table.Th>
                  <Table.Th>Instructor</Table.Th>
                  <Table.Th>Meeting Times</Table.Th>
                  <Table.Th ta="right">Credits</Table.Th>
                  <Table.Th ta="right">Standing Grade</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.currentCourses.map((c) => (
                  <Table.Tr key={c.enrollmentId}>
                    <Table.Td>
                      <Text fw={600} size="sm" className="mono-code">
                        {c.courseCode}-{c.sectionCode}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {c.courseTitle}
                      </Text>
                    </Table.Td>
                    <Table.Td>{c.instructorName}</Table.Td>
                    <Table.Td>
                      <Stack gap={2}>
                        {c.schedule.map((sl, i) => (
                          <Text key={i} size="xs" className="mono-code">
                            {sl.summary} · {sl.roomCode}
                          </Text>
                        ))}
                      </Stack>
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {c.credits}
                    </Table.Td>
                    <Table.Td ta="right" className="mono-code">
                      {c.numericScore !== null
                        ? `${c.numericScore.toFixed(1)}%`
                        : "In progress"}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Paper>

        <Stack gap="md">
          <Paper p="md">
            <Title order={4} mb="xs">
              Academic Advising
            </Title>
            <Stack gap={4}>
              <Text size="sm" fw={600}>
                {data.profile.advisorName}
              </Text>
              <Text size="xs" c="dimmed">
                {data.profile.departmentName}
              </Text>
              {data.profile.advisorEmail && (
                <Text size="xs" className="mono-code" c="oxford.8">
                  {data.profile.advisorEmail}
                </Text>
              )}
            </Stack>
            <Stack gap={6} mt="md">
              <Group justify="space-between">
                <Text size="xs" c="dimmed">
                  Credit Load Capacity
                </Text>
                <Text size="xs" fw={600} className="tabular">
                  {data.summary.currentCredits}/{data.summary.maxCreditsPerTerm}{" "}
                  cr
                </Text>
              </Group>
              <Progress value={creditPercent} color="oxford" size="sm" />
            </Stack>
          </Paper>

          <Paper p="md">
            <Title order={4} mb="xs">
              Quick Links
            </Title>
            <Stack gap="xs">
              <Button
                component={Link}
                href="/grades"
                variant="default"
                justify="space-between"
                leftSection={<IconBook2 size={15} />}
                rightSection={<IconArrowRight size={14} />}
              >
                Grades & Assessments
              </Button>
              <Button
                component={Link}
                href="/attendance"
                variant="default"
                justify="space-between"
                leftSection={<IconChecklist size={15} />}
                rightSection={<IconArrowRight size={14} />}
              >
                Attendance Log
              </Button>
              <Button
                component={Link}
                href="/billing"
                variant="default"
                justify="space-between"
                leftSection={<IconReceipt2 size={15} />}
                rightSection={<IconArrowRight size={14} />}
              >
                Tuition & Payments
              </Button>
            </Stack>
          </Paper>
        </Stack>
      </SimpleGrid>
    </Stack>
  );
}
