"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Divider,
  Drawer,
  Group,
  MultiSelect,
  NumberInput,
  Paper,
  Select,
  Skeleton,
  Stack,
  Switch,
  Table,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconBook2,
  IconCalendar,
  IconChalkboard,
  IconEdit,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import type { DayOfWeek, Role } from "@/generated/prisma/client";
import { apiFetch } from "@/lib/client-api";
import {
  DAYS_OF_WEEK,
  DAY_LABELS,
  formatMinutes,
  formatSlotSummary,
  parseTimeToMinutes,
} from "@/lib/domain/scheduling";
import { formatCurrency } from "@/lib/domain/billing";

interface DepartmentOpt {
  id: string;
  code: string;
  name: string;
}

interface RoomOpt {
  id: string;
  code: string;
  building: string;
  capacity: number;
}

interface FacultyOpt {
  id: string;
  firstName: string;
  lastName: string;
  department: { code: string };
}

interface SemesterRow {
  id: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  addDropDeadline: string;
  tuitionPerCredit: number;
  mandatoryFees: number;
  status: string;
  isCurrent: boolean;
  _count: { sections: number; invoices: number };
}

interface CourseRow {
  id: string;
  code: string;
  title: string;
  description: string;
  credits: number;
  level: number;
  isActive: boolean;
  department: { id: string; code: string; name: string };
  prerequisites: Array<{
    prerequisiteId: string;
    minGrade: string;
    prerequisite: { id: string; code: string; title: string };
  }>;
  _count: { sections: number };
}

interface SectionRow {
  id: string;
  sectionCode: string;
  capacity: number;
  syllabusSummary: string | null;
  course: { id: string; code: string; title: string; credits: number };
  semester: { id: string; code: string; name: string };
  instructor: {
    id: string;
    user: { firstName: string; lastName: string };
  };
  schedules: Array<{
    id: string;
    roomId: string;
    dayOfWeek: DayOfWeek;
    startMinutes: number;
    endMinutes: number;
    room: { id: string; code: string };
  }>;
  _count: { enrollments: number };
}

interface DraftSlot {
  roomId: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
}

export function CoursesClient({ role }: { role: Role }) {
  const isAdmin = role === "ADMIN";
  const [departments, setDepartments] = useState<DepartmentOpt[]>([]);
  const [rooms, setRooms] = useState<RoomOpt[]>([]);
  const [faculty, setFaculty] = useState<FacultyOpt[]>([]);
  const [semesters, setSemesters] = useState<SemesterRow[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string | null>(
    null
  );
  const [loading, setLoading] = useState(true);

  // Course Drawer
  const [courseDrawer, setCourseDrawer] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseRow | null>(null);
  const [courseCode, setCourseCode] = useState("");
  const [courseTitle, setCourseTitle] = useState("");
  const [courseDesc, setCourseDesc] = useState("");
  const [courseCredits, setCourseCredits] = useState(3);
  const [courseLevel, setCourseLevel] = useState(100);
  const [courseDeptId, setCourseDeptId] = useState<string | null>(null);
  const [coursePrereqs, setCoursePrereqs] = useState<string[]>([]);
  const [courseMinGrade, setCourseMinGrade] = useState("C");
  const [savingCourse, setSavingCourse] = useState(false);

  // Semester Drawer
  const [semDrawer, setSemDrawer] = useState(false);
  const [editingSem, setEditingSem] = useState<SemesterRow | null>(null);
  const [semCode, setSemCode] = useState("");
  const [semName, setSemName] = useState("");
  const [semStart, setSemStart] = useState("2027-01-18");
  const [semEnd, setSemEnd] = useState("2027-05-10");
  const [semDeadline, setSemDeadline] = useState("2027-02-01");
  const [semTuition, setSemTuition] = useState(460);
  const [semFees, setSemFees] = useState(330);
  const [semStatus, setSemStatus] = useState("PLANNING");
  const [semCurrent, setSemCurrent] = useState(false);
  const [savingSem, setSavingSem] = useState(false);

  // Section Drawer
  const [secDrawer, setSecDrawer] = useState(false);
  const [editingSec, setEditingSec] = useState<SectionRow | null>(null);
  const [secCourseId, setSecCourseId] = useState<string | null>(null);
  const [secSemesterId, setSecSemesterId] = useState<string | null>(null);
  const [secCode, setSecCode] = useState("01");
  const [secInstructorId, setSecInstructorId] = useState<string | null>(null);
  const [secCapacity, setSecCapacity] = useState(30);
  const [secSyllabus, setSecSyllabus] = useState("");
  const [secSlots, setSecSlots] = useState<DraftSlot[]>([]);
  const [savingSec, setSavingSec] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [deptRes, roomRes, facRes, semRes, courseRes, secRes] =
        await Promise.all([
          apiFetch<{ departments: DepartmentOpt[] }>("/api/departments"),
          apiFetch<{ rooms: RoomOpt[] }>("/api/rooms"),
          apiFetch<{ faculty: FacultyOpt[] }>("/api/faculty"),
          apiFetch<{ semesters: SemesterRow[] }>("/api/semesters"),
          apiFetch<{ courses: CourseRow[] }>("/api/courses"),
          apiFetch<{ sections: SectionRow[] }>("/api/sections"),
        ]);
      setDepartments(deptRes.departments);
      setRooms(roomRes.rooms);
      setFaculty(facRes.faculty);
      setSemesters(semRes.semesters);
      setCourses(courseRes.courses);
      setSections(secRes.sections);

      const current = semRes.semesters.find((s) => s.isCurrent);
      setSelectedSemesterId((prev) => prev ?? current?.id ?? semRes.semesters[0]?.id ?? null);
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Load error",
        message: err instanceof Error ? err.message : "Failed to load catalog.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Course CRUD
  function openNewCourse() {
    setEditingCourse(null);
    setCourseCode("");
    setCourseTitle("");
    setCourseDesc("");
    setCourseCredits(3);
    setCourseLevel(100);
    setCourseDeptId(departments[0]?.id ?? null);
    setCoursePrereqs([]);
    setCourseMinGrade("C");
    setCourseDrawer(true);
  }

  function openEditCourse(c: CourseRow) {
    setEditingCourse(c);
    setCourseCode(c.code);
    setCourseTitle(c.title);
    setCourseDesc(c.description);
    setCourseCredits(c.credits);
    setCourseLevel(c.level);
    setCourseDeptId(c.department.id);
    setCoursePrereqs(c.prerequisites.map((p) => p.prerequisiteId));
    setCourseMinGrade(c.prerequisites[0]?.minGrade ?? "C");
    setCourseDrawer(true);
  }

  async function saveCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!courseDeptId) return;
    setSavingCourse(true);
    try {
      const payload = {
        code: courseCode,
        title: courseTitle,
        description: courseDesc,
        credits: courseCredits,
        level: courseLevel,
        departmentId: courseDeptId,
        prerequisites: coursePrereqs.map((pid) => ({
          prerequisiteId: pid,
          minGrade: courseMinGrade,
        })),
      };
      if (editingCourse) {
        await apiFetch(`/api/courses/${editingCourse.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        notifications.show({
          color: "teal",
          title: "Course updated",
          message: `${courseCode.toUpperCase()} saved.`,
        });
      } else {
        await apiFetch("/api/courses", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notifications.show({
          color: "teal",
          title: "Course added",
          message: `${courseCode.toUpperCase()} added to catalog.`,
        });
      }
      setCourseDrawer(false);
      await loadData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Save failed",
        message: err instanceof Error ? err.message : "Could not save course.",
      });
    } finally {
      setSavingCourse(false);
    }
  }

  // Semester CRUD
  function openNewSemester() {
    setEditingSem(null);
    setSemCode("2027-SPRING");
    setSemName("Spring 2027");
    setSemStart("2027-01-18");
    setSemEnd("2027-05-12");
    setSemDeadline("2027-02-01");
    setSemTuition(460);
    setSemFees(330);
    setSemStatus("PLANNING");
    setSemCurrent(false);
    setSemDrawer(true);
  }

  function openEditSemester(s: SemesterRow) {
    setEditingSem(s);
    setSemCode(s.code);
    setSemName(s.name);
    setSemStart(s.startDate.slice(0, 10));
    setSemEnd(s.endDate.slice(0, 10));
    setSemDeadline(s.addDropDeadline.slice(0, 10));
    setSemTuition(s.tuitionPerCredit);
    setSemFees(s.mandatoryFees);
    setSemStatus(s.status);
    setSemCurrent(s.isCurrent);
    setSemDrawer(true);
  }

  async function saveSemester(e: React.FormEvent) {
    e.preventDefault();
    setSavingSem(true);
    try {
      const payload = {
        code: semCode,
        name: semName,
        startDate: new Date(`${semStart}T00:00:00Z`).toISOString(),
        endDate: new Date(`${semEnd}T23:59:59Z`).toISOString(),
        addDropDeadline: new Date(`${semDeadline}T23:59:59Z`).toISOString(),
        tuitionPerCredit: semTuition,
        mandatoryFees: semFees,
        status: semStatus,
        isCurrent: semCurrent,
      };
      if (editingSem) {
        await apiFetch(`/api/semesters/${editingSem.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        notifications.show({
          color: "teal",
          title: "Semester updated",
          message: `${semName} updated.`,
        });
      } else {
        await apiFetch("/api/semesters", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notifications.show({
          color: "teal",
          title: "Semester created",
          message: `${semName} added.`,
        });
      }
      setSemDrawer(false);
      await loadData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Save failed",
        message: err instanceof Error ? err.message : "Could not save semester.",
      });
    } finally {
      setSavingSem(false);
    }
  }

  // Section CRUD
  function openNewSection() {
    setEditingSec(null);
    setSecCourseId(courses[0]?.id ?? null);
    setSecSemesterId(selectedSemesterId ?? semesters[0]?.id ?? null);
    setSecCode("02");
    setSecInstructorId(faculty[0]?.id ?? null);
    setSecCapacity(25);
    setSecSyllabus("");
    setSecSlots(
      rooms[0]
        ? [
            {
              roomId: rooms[0].id,
              dayOfWeek: "FRI",
              startTime: "09:00",
              endTime: "10:30",
            },
          ]
        : []
    );
    setSecDrawer(true);
  }

  function openEditSection(sec: SectionRow) {
    setEditingSec(sec);
    setSecCourseId(sec.course.id);
    setSecSemesterId(sec.semester.id);
    setSecCode(sec.sectionCode);
    setSecInstructorId(sec.instructor.id);
    setSecCapacity(sec.capacity);
    setSecSyllabus(sec.syllabusSummary ?? "");
    setSecSlots(
      sec.schedules.map((sl) => ({
        roomId: sl.roomId,
        dayOfWeek: sl.dayOfWeek,
        startTime: formatMinutes(sl.startMinutes),
        endTime: formatMinutes(sl.endMinutes),
      }))
    );
    setSecDrawer(true);
  }

  async function saveSection(e: React.FormEvent) {
    e.preventDefault();
    if (!secCourseId || !secSemesterId || !secInstructorId) return;

    const parsedSlots = [];
    for (let i = 0; i < secSlots.length; i++) {
      const s = secSlots[i];
      const startMinutes = parseTimeToMinutes(s.startTime);
      const endMinutes = parseTimeToMinutes(s.endTime);
      if (startMinutes === null || endMinutes === null) {
        notifications.show({
          color: "red",
          title: "Invalid time",
          message: `Slot #${i + 1} must use HH:MM format (e.g., 09:00).`,
        });
        return;
      }
      parsedSlots.push({
        roomId: s.roomId,
        dayOfWeek: s.dayOfWeek,
        startMinutes,
        endMinutes,
      });
    }

    setSavingSec(true);
    try {
      if (editingSec) {
        await apiFetch(`/api/sections/${editingSec.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            instructorId: secInstructorId,
            capacity: secCapacity,
            syllabusSummary: secSyllabus || null,
            schedules: parsedSlots,
          }),
        });
        notifications.show({
          color: "teal",
          title: "Section updated",
          message: "Schedule and capacity verified conflict-free.",
        });
      } else {
        await apiFetch("/api/sections", {
          method: "POST",
          body: JSON.stringify({
            courseId: secCourseId,
            semesterId: secSemesterId,
            sectionCode: secCode,
            instructorId: secInstructorId,
            capacity: secCapacity,
            syllabusSummary: secSyllabus || null,
            schedules: parsedSlots,
          }),
        });
        notifications.show({
          color: "teal",
          title: "Section scheduled",
          message: "New course section created with zero room or instructor conflicts.",
        });
      }
      setSecDrawer(false);
      await loadData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Scheduling conflict or error",
        message: err instanceof Error ? err.message : "Could not save section.",
      });
    } finally {
      setSavingSec(false);
    }
  }

  async function deleteSection(sec: SectionRow) {
    try {
      await apiFetch(`/api/sections/${sec.id}`, { method: "DELETE" });
      notifications.show({
        color: "teal",
        title: "Section removed",
        message: `${sec.course.code}-${sec.sectionCode} deleted.`,
      });
      await loadData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Cannot delete",
        message: err instanceof Error ? err.message : "Delete failed.",
      });
    }
  }

  const visibleSections = selectedSemesterId
    ? sections.filter((s) => s.semester.id === selectedSemesterId)
    : sections;

  if (loading) {
    return (
      <Stack gap="md">
        <Skeleton height={34} width={280} />
        <Skeleton height={340} />
      </Stack>
    );
  }

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={1}>Courses, Semesters & Sections</Title>
          <Text size="sm" c="dimmed" mt={2}>
            Course catalog with prerequisite rules, academic terms, and
            conflict-checked section offerings
          </Text>
        </div>
        {isAdmin && (
          <Group gap="xs">
            <Button
              variant="default"
              size="sm"
              leftSection={<IconPlus size={15} />}
              onClick={openNewSemester}
            >
              New Term
            </Button>
            <Button
              variant="default"
              size="sm"
              leftSection={<IconPlus size={15} />}
              onClick={openNewCourse}
            >
              New Course
            </Button>
            <Button
              size="sm"
              leftSection={<IconPlus size={15} />}
              onClick={openNewSection}
            >
              Schedule Section
            </Button>
          </Group>
        )}
      </Group>

      <Tabs defaultValue="sections">
        <Tabs.List mb="md">
          <Tabs.Tab value="sections" leftSection={<IconChalkboard size={15} />}>
            Scheduled Sections ({visibleSections.length})
          </Tabs.Tab>
          <Tabs.Tab value="catalog" leftSection={<IconBook2 size={15} />}>
            Course Catalog ({courses.length})
          </Tabs.Tab>
          <Tabs.Tab value="semesters" leftSection={<IconCalendar size={15} />}>
            Academic Terms ({semesters.length})
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="sections">
          <Stack gap="sm">
            <Group>
              <Select
                label="Filter by Term"
                value={selectedSemesterId}
                onChange={setSelectedSemesterId}
                data={semesters.map((s) => ({
                  value: s.id,
                  label: `${s.name}${s.isCurrent ? " (Current)" : ""}`,
                }))}
                w={260}
              />
            </Group>
            <Paper p={0} style={{ overflowX: "auto" }}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Section</Table.Th>
                    <Table.Th>Instructor</Table.Th>
                    <Table.Th>Meeting Schedule & Room</Table.Th>
                    <Table.Th ta="right">Credits</Table.Th>
                    <Table.Th ta="right">Enrolled</Table.Th>
                    {isAdmin && <Table.Th ta="right">Actions</Table.Th>}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {visibleSections.map((sec) => (
                    <Table.Tr key={sec.id}>
                      <Table.Td>
                        <Text size="sm" fw={600} className="mono-code">
                          {sec.course.code}-{sec.sectionCode}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {sec.course.title}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        {sec.instructor.user.firstName}{" "}
                        {sec.instructor.user.lastName}
                      </Table.Td>
                      <Table.Td>
                        {sec.schedules.length === 0 ? (
                          <Text size="xs" c="dimmed">
                            Unscheduled / Historical
                          </Text>
                        ) : (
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
                        )}
                      </Table.Td>
                      <Table.Td ta="right" className="tabular">
                        {sec.course.credits}
                      </Table.Td>
                      <Table.Td ta="right" className="tabular">
                        <Badge
                          color={
                            sec._count.enrollments >= sec.capacity
                              ? "red"
                              : "oxford"
                          }
                        >
                          {sec._count.enrollments}/{sec.capacity}
                        </Badge>
                      </Table.Td>
                      {isAdmin && (
                        <Table.Td ta="right">
                          <Group gap={4} justify="flex-end" wrap="nowrap">
                            <Tooltip label="Edit section & schedule">
                              <ActionIcon
                                variant="subtle"
                                onClick={() => openEditSection(sec)}
                                aria-label="Edit section"
                              >
                                <IconEdit size={16} />
                              </ActionIcon>
                            </Tooltip>
                            <Tooltip label="Delete section">
                              <ActionIcon
                                variant="subtle"
                                color="red"
                                onClick={() => deleteSection(sec)}
                                aria-label="Delete section"
                              >
                                <IconTrash size={16} />
                              </ActionIcon>
                            </Tooltip>
                          </Group>
                        </Table.Td>
                      )}
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Paper>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="catalog">
          <Paper p={0} style={{ overflowX: "auto" }}>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Code</Table.Th>
                  <Table.Th>Course Title & Description</Table.Th>
                  <Table.Th>Dept</Table.Th>
                  <Table.Th ta="right">Credits</Table.Th>
                  <Table.Th>Prerequisites</Table.Th>
                  {isAdmin && <Table.Th ta="right">Actions</Table.Th>}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {courses.map((c) => (
                  <Table.Tr key={c.id}>
                    <Table.Td className="mono-code" fw={600}>
                      {c.code}
                    </Table.Td>
                    <Table.Td maw={380}>
                      <Text size="sm" fw={600}>
                        {c.title}
                      </Text>
                      <Text size="xs" c="dimmed" lineClamp={2}>
                        {c.description}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge color="oxford">{c.department.code}</Badge>
                    </Table.Td>
                    <Table.Td ta="right" className="tabular" fw={500}>
                      {c.credits}
                    </Table.Td>
                    <Table.Td>
                      {c.prerequisites.length === 0 ? (
                        <Text size="xs" c="dimmed">
                          None
                        </Text>
                      ) : (
                        <Group gap={4}>
                          {c.prerequisites.map((p) => (
                            <Badge
                              key={p.prerequisiteId}
                              variant="outline"
                              color="gray"
                              className="mono-code"
                            >
                              {p.prerequisite.code} ({p.minGrade}+)
                            </Badge>
                          ))}
                        </Group>
                      )}
                    </Table.Td>
                    {isAdmin && (
                      <Table.Td ta="right">
                        <ActionIcon
                          variant="subtle"
                          onClick={() => openEditCourse(c)}
                          aria-label={`Edit ${c.code}`}
                        >
                          <IconEdit size={16} />
                        </ActionIcon>
                      </Table.Td>
                    )}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        </Tabs.Panel>

        <Tabs.Panel value="semesters">
          <Paper p={0} style={{ overflowX: "auto" }}>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Code</Table.Th>
                  <Table.Th>Academic Term</Table.Th>
                  <Table.Th>Dates</Table.Th>
                  <Table.Th ta="right">Tuition / Cr.</Table.Th>
                  <Table.Th ta="right">Fees</Table.Th>
                  <Table.Th>Status</Table.Th>
                  <Table.Th ta="right">Sections</Table.Th>
                  {isAdmin && <Table.Th ta="right">Actions</Table.Th>}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {semesters.map((s) => (
                  <Table.Tr key={s.id}>
                    <Table.Td className="mono-code" fw={600}>
                      {s.code}
                    </Table.Td>
                    <Table.Td>
                      <Group gap={6}>
                        <Text size="sm" fw={600}>
                          {s.name}
                        </Text>
                        {s.isCurrent && (
                          <Badge color="teal" size="xs">
                            Current
                          </Badge>
                        )}
                      </Group>
                    </Table.Td>
                    <Table.Td className="mono-code">
                      <Text size="xs">
                        {s.startDate.slice(0, 10)} → {s.endDate.slice(0, 10)}
                      </Text>
                      <Text size="xs" c="dimmed">
                        Add/Drop: {s.addDropDeadline.slice(0, 10)}
                      </Text>
                    </Table.Td>
                    <Table.Td ta="right" className="mono-code">
                      {formatCurrency(s.tuitionPerCredit)}
                    </Table.Td>
                    <Table.Td ta="right" className="mono-code">
                      {formatCurrency(s.mandatoryFees)}
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        color={
                          s.status === "REGISTRATION_OPEN"
                            ? "teal"
                            : s.status === "COMPLETED"
                              ? "gray"
                              : "oxford"
                        }
                      >
                        {s.status.replaceAll("_", " ")}
                      </Badge>
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {s._count.sections}
                    </Table.Td>
                    {isAdmin && (
                      <Table.Td ta="right">
                        <ActionIcon
                          variant="subtle"
                          onClick={() => openEditSemester(s)}
                          aria-label={`Edit ${s.name}`}
                        >
                          <IconEdit size={16} />
                        </ActionIcon>
                      </Table.Td>
                    )}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        </Tabs.Panel>
      </Tabs>

      {/* Course Drawer */}
      <Drawer
        opened={courseDrawer}
        onClose={() => setCourseDrawer(false)}
        title={editingCourse ? "Edit Course" : "Create Catalog Course"}
      >
        <form onSubmit={saveCourse}>
          <Stack gap="sm">
            <Group grow>
              <TextInput
                label="Course Code"
                placeholder="CS-401"
                value={courseCode}
                onChange={(e) => setCourseCode(e.currentTarget.value)}
                required
              />
              <NumberInput
                label="Credits"
                value={courseCredits}
                onChange={(v) => setCourseCredits(Number(v) || 3)}
                min={1}
                max={6}
                required
              />
            </Group>
            <TextInput
              label="Course Title"
              value={courseTitle}
              onChange={(e) => setCourseTitle(e.currentTarget.value)}
              required
            />
            <Select
              label="Department"
              value={courseDeptId}
              onChange={setCourseDeptId}
              data={departments.map((d) => ({
                value: d.id,
                label: `${d.code} — ${d.name}`,
              }))}
              required
            />
            <NumberInput
              label="Course Level"
              value={courseLevel}
              onChange={(v) => setCourseLevel(Number(v) || 100)}
              min={100}
              max={600}
              step={100}
            />
            <Textarea
              label="Catalog Description"
              value={courseDesc}
              onChange={(e) => setCourseDesc(e.currentTarget.value)}
              rows={3}
              required
            />
            <MultiSelect
              label="Prerequisite Courses"
              placeholder="Select required prior courses"
              value={coursePrereqs}
              onChange={setCoursePrereqs}
              data={courses
                .filter((c) => c.id !== editingCourse?.id)
                .map((c) => ({
                  value: c.id,
                  label: `${c.code} — ${c.title}`,
                }))}
              searchable
            />
            {coursePrereqs.length > 0 && (
              <Select
                label="Minimum Prerequisite Grade"
                value={courseMinGrade}
                onChange={(v) => setCourseMinGrade(v ?? "C")}
                data={["A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D"]}
              />
            )}
            <Group justify="flex-end" mt="md">
              <Button variant="default" onClick={() => setCourseDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingCourse}>
                {editingCourse ? "Save Course" : "Create Course"}
              </Button>
            </Group>
          </Stack>
        </form>
      </Drawer>

      {/* Semester Drawer */}
      <Drawer
        opened={semDrawer}
        onClose={() => setSemDrawer(false)}
        title={editingSem ? "Edit Academic Term" : "Create Academic Term"}
      >
        <form onSubmit={saveSemester}>
          <Stack gap="sm">
            {!editingSem && (
              <TextInput
                label="Term Code"
                placeholder="2027-SPRING"
                value={semCode}
                onChange={(e) => setSemCode(e.currentTarget.value)}
                required
              />
            )}
            <TextInput
              label="Term Name"
              placeholder="Spring 2027"
              value={semName}
              onChange={(e) => setSemName(e.currentTarget.value)}
              required
            />
            <Group grow>
              <TextInput
                label="Start Date"
                type="date"
                value={semStart}
                onChange={(e) => setSemStart(e.currentTarget.value)}
                required
              />
              <TextInput
                label="End Date"
                type="date"
                value={semEnd}
                onChange={(e) => setSemEnd(e.currentTarget.value)}
                required
              />
            </Group>
            <TextInput
              label="Add / Drop Deadline"
              type="date"
              value={semDeadline}
              onChange={(e) => setSemDeadline(e.currentTarget.value)}
              required
            />
            <Group grow>
              <NumberInput
                label="Tuition per Credit ($)"
                value={semTuition}
                onChange={(v) => setSemTuition(Number(v) || 0)}
                min={0}
              />
              <NumberInput
                label="Mandatory Term Fees ($)"
                value={semFees}
                onChange={(v) => setSemFees(Number(v) || 0)}
                min={0}
              />
            </Group>
            <Select
              label="Registration Status"
              value={semStatus}
              onChange={(v) => setSemStatus(v ?? "PLANNING")}
              data={[
                { value: "PLANNING", label: "Planning" },
                { value: "REGISTRATION_OPEN", label: "Registration Open" },
                { value: "IN_PROGRESS", label: "In Progress" },
                { value: "COMPLETED", label: "Completed" },
              ]}
            />
            <Switch
              label="Set as Current Active Academic Term"
              checked={semCurrent}
              onChange={(e) => setSemCurrent(e.currentTarget.checked)}
            />
            <Group justify="flex-end" mt="md">
              <Button variant="default" onClick={() => setSemDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingSem}>
                {editingSem ? "Save Term" : "Create Term"}
              </Button>
            </Group>
          </Stack>
        </form>
      </Drawer>

      {/* Section & Schedule Drawer */}
      <Drawer
        opened={secDrawer}
        onClose={() => setSecDrawer(false)}
        title={
          editingSec
            ? `Edit Section ${editingSec.course.code}-${editingSec.sectionCode}`
            : "Schedule Course Section"
        }
        size="lg"
      >
        <form onSubmit={saveSection}>
          <Stack gap="sm">
            {!editingSec && (
              <>
                <Select
                  label="Course"
                  value={secCourseId}
                  onChange={setSecCourseId}
                  data={courses.map((c) => ({
                    value: c.id,
                    label: `${c.code} — ${c.title} (${c.credits} cr)`,
                  }))}
                  searchable
                  required
                />
                <Group grow>
                  <Select
                    label="Semester"
                    value={secSemesterId}
                    onChange={setSecSemesterId}
                    data={semesters.map((s) => ({
                      value: s.id,
                      label: s.name,
                    }))}
                    required
                  />
                  <TextInput
                    label="Section Code"
                    placeholder="01"
                    value={secCode}
                    onChange={(e) => setSecCode(e.currentTarget.value)}
                    required
                  />
                </Group>
              </>
            )}

            <Group grow>
              <Select
                label="Instructor"
                value={secInstructorId}
                onChange={setSecInstructorId}
                data={faculty.map((f) => ({
                  value: f.id,
                  label: `${f.firstName} ${f.lastName} (${f.department.code})`,
                }))}
                searchable
                required
              />
              <NumberInput
                label="Seat Capacity"
                value={secCapacity}
                onChange={(v) => setSecCapacity(Number(v) || 20)}
                min={1}
                max={400}
                required
              />
            </Group>

            <Textarea
              label="Syllabus Summary"
              value={secSyllabus}
              onChange={(e) => setSecSyllabus(e.currentTarget.value)}
              rows={2}
            />

            <Divider my="xs" label="Weekly Meeting Slots (Conflict-Checked)" />

            <Stack gap="xs">
              {secSlots.map((slot, idx) => (
                <Paper key={idx} p="xs">
                  <Group gap="xs" align="flex-end" wrap="wrap">
                    <Select
                      label="Day"
                      size="xs"
                      w={115}
                      value={slot.dayOfWeek}
                      onChange={(v) => {
                        const copy = [...secSlots];
                        copy[idx] = {
                          ...copy[idx],
                          dayOfWeek: (v as DayOfWeek) ?? "MON",
                        };
                        setSecSlots(copy);
                      }}
                      data={DAYS_OF_WEEK.map((d) => ({
                        value: d,
                        label: DAY_LABELS[d],
                      }))}
                    />
                    <TextInput
                      label="Start"
                      size="xs"
                      w={85}
                      value={slot.startTime}
                      onChange={(e) => {
                        const copy = [...secSlots];
                        copy[idx] = {
                          ...copy[idx],
                          startTime: e.currentTarget.value,
                        };
                        setSecSlots(copy);
                      }}
                      placeholder="09:00"
                    />
                    <TextInput
                      label="End"
                      size="xs"
                      w={85}
                      value={slot.endTime}
                      onChange={(e) => {
                        const copy = [...secSlots];
                        copy[idx] = {
                          ...copy[idx],
                          endTime: e.currentTarget.value,
                        };
                        setSecSlots(copy);
                      }}
                      placeholder="10:30"
                    />
                    <Select
                      label="Room"
                      size="xs"
                      style={{ flex: 1, minWidth: 140 }}
                      value={slot.roomId}
                      onChange={(v) => {
                        const copy = [...secSlots];
                        copy[idx] = { ...copy[idx], roomId: v ?? "" };
                        setSecSlots(copy);
                      }}
                      data={rooms.map((r) => ({
                        value: r.id,
                        label: `${r.code} (${r.capacity} seats)`,
                      }))}
                    />
                    <ActionIcon
                      color="red"
                      variant="subtle"
                      onClick={() =>
                        setSecSlots(secSlots.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove slot"
                    >
                      <IconTrash size={15} />
                    </ActionIcon>
                  </Group>
                </Paper>
              ))}
              <Button
                variant="default"
                size="xs"
                leftSection={<IconPlus size={14} />}
                onClick={() =>
                  setSecSlots([
                    ...secSlots,
                    {
                      roomId: rooms[0]?.id ?? "",
                      dayOfWeek: "MON",
                      startTime: "15:00",
                      endTime: "16:30",
                    },
                  ])
                }
              >
                Add Meeting Slot
              </Button>
            </Stack>

            <Group justify="flex-end" mt="md">
              <Button variant="default" onClick={() => setSecDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingSec}>
                {editingSec ? "Update Section" : "Create Section"}
              </Button>
            </Group>
          </Stack>
        </form>
      </Drawer>
    </Stack>
  );
}
