"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ActionIcon,
  Badge,
  Button,
  Drawer,
  Group,
  NumberInput,
  Paper,
  Select,
  Skeleton,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconEdit,
  IconFileCertificate,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUserCheck,
  IconUsers,
} from "@tabler/icons-react";
import type { Role } from "@/generated/prisma/client";
import { apiFetch } from "@/lib/client-api";

interface DepartmentOption {
  id: string;
  code: string;
  name: string;
}

interface StudentRow {
  id: string;
  studentNumber: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  phone: string | null;
  department: { id: string; code: string; name: string };
  advisor: { id: string; name: string; email: string } | null;
  program: string;
  admissionYear: number;
  expectedGradYear: number;
  standing: string;
  maxCreditsPerTerm: number;
  cumulativeGpa: number;
  earnedCredits: number;
  currentCredits: number;
}

interface FacultyRow {
  id: string;
  employeeNumber: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  phone: string | null;
  department: { id: string; code: string; name: string };
  title: string;
  officeLocation: string;
  officeHours: string | null;
  specialization: string | null;
  sectionsCount: number;
  adviseesCount: number;
}

function standingBadgeColor(standing: string): string {
  if (standing === "DEANS_LIST") return "teal";
  if (standing === "PROBATION") return "red";
  if (standing === "GRADUATED") return "oxford";
  return "blue";
}

export function PeopleClient({ role }: { role: Role }) {
  const isAdmin = role === "ADMIN";
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [faculty, setFaculty] = useState<FacultyRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState<string | null>(null);

  // Student drawer
  const [stuDrawer, setStuDrawer] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null);
  const [stuFirst, setStuFirst] = useState("");
  const [stuLast, setStuLast] = useState("");
  const [stuEmail, setStuEmail] = useState("");
  const [stuPhone, setStuPhone] = useState("");
  const [stuDeptId, setStuDeptId] = useState<string | null>(null);
  const [stuAdvisorId, setStuAdvisorId] = useState<string | null>(null);
  const [stuProgram, setStuProgram] = useState("");
  const [stuAdmission, setStuAdmission] = useState(2026);
  const [stuGrad, setStuGrad] = useState(2030);
  const [stuMaxCredits, setStuMaxCredits] = useState(18);
  const [stuStanding, setStuStanding] = useState("GOOD_STANDING");
  const [savingStu, setSavingStu] = useState(false);

  // Faculty drawer
  const [facDrawer, setFacDrawer] = useState(false);
  const [editingFac, setEditingFac] = useState<FacultyRow | null>(null);
  const [facFirst, setFacFirst] = useState("");
  const [facLast, setFacLast] = useState("");
  const [facEmail, setFacEmail] = useState("");
  const [facPhone, setFacPhone] = useState("");
  const [facDeptId, setFacDeptId] = useState<string | null>(null);
  const [facTitle, setFacTitle] = useState("");
  const [facOffice, setFacOffice] = useState("");
  const [facHours, setFacHours] = useState("");
  const [facSpec, setFacSpec] = useState("");
  const [savingFac, setSavingFac] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [stuRes, facRes, deptRes] = await Promise.all([
        apiFetch<{ students: StudentRow[] }>("/api/students"),
        apiFetch<{ faculty: FacultyRow[] }>("/api/faculty"),
        apiFetch<{ departments: DepartmentOption[] }>("/api/departments"),
      ]);
      setStudents(stuRes.students);
      setFaculty(facRes.faculty);
      setDepartments(deptRes.departments);
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Load error",
        message: err instanceof Error ? err.message : "Failed to load people.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredStudents = students.filter((s) => {
    if (deptFilter && s.department.id !== deptFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) ||
      s.studentNumber.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.program.toLowerCase().includes(q)
    );
  });

  const filteredFaculty = faculty.filter((f) => {
    if (deptFilter && f.department.id !== deptFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      `${f.firstName} ${f.lastName}`.toLowerCase().includes(q) ||
      f.employeeNumber.toLowerCase().includes(q) ||
      f.email.toLowerCase().includes(q) ||
      f.title.toLowerCase().includes(q)
    );
  });

  function openNewStudent() {
    setEditingStudent(null);
    setStuFirst("");
    setStuLast("");
    setStuEmail("");
    setStuPhone("");
    setStuDeptId(departments[0]?.id ?? null);
    setStuAdvisorId(faculty[0]?.id ?? null);
    setStuProgram("B.S. Computer Science");
    setStuAdmission(2026);
    setStuGrad(2030);
    setStuMaxCredits(18);
    setStuStanding("GOOD_STANDING");
    setStuDrawer(true);
  }

  function openEditStudent(s: StudentRow) {
    setEditingStudent(s);
    setStuFirst(s.firstName);
    setStuLast(s.lastName);
    setStuEmail(s.email);
    setStuPhone(s.phone ?? "");
    setStuDeptId(s.department.id);
    setStuAdvisorId(s.advisor?.id ?? null);
    setStuProgram(s.program);
    setStuAdmission(s.admissionYear);
    setStuGrad(s.expectedGradYear);
    setStuMaxCredits(s.maxCreditsPerTerm);
    setStuStanding(s.standing);
    setStuDrawer(true);
  }

  async function saveStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!stuDeptId) return;
    setSavingStu(true);
    try {
      if (editingStudent) {
        await apiFetch(`/api/students/${editingStudent.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            firstName: stuFirst,
            lastName: stuLast,
            phone: stuPhone || null,
            departmentId: stuDeptId,
            advisorId: stuAdvisorId || null,
            program: stuProgram,
            expectedGradYear: stuGrad,
            maxCreditsPerTerm: stuMaxCredits,
            standing: stuStanding,
          }),
        });
        notifications.show({
          color: "teal",
          title: "Student updated",
          message: `${stuFirst} ${stuLast}'s record has been saved.`,
        });
      } else {
        await apiFetch("/api/students", {
          method: "POST",
          body: JSON.stringify({
            email: stuEmail,
            firstName: stuFirst,
            lastName: stuLast,
            phone: stuPhone || null,
            departmentId: stuDeptId,
            advisorId: stuAdvisorId || null,
            program: stuProgram,
            admissionYear: stuAdmission,
            expectedGradYear: stuGrad,
            maxCreditsPerTerm: stuMaxCredits,
          }),
        });
        notifications.show({
          color: "teal",
          title: "Student admitted",
          message: `${stuFirst} ${stuLast} added (initial password: Password123!).`,
        });
      }
      setStuDrawer(false);
      await loadData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Save failed",
        message: err instanceof Error ? err.message : "Could not save student.",
      });
    } finally {
      setSavingStu(false);
    }
  }

  async function deleteStudent(s: StudentRow) {
    try {
      await apiFetch(`/api/students/${s.id}`, { method: "DELETE" });
      notifications.show({
        color: "teal",
        title: "Student removed",
        message: `${s.firstName} ${s.lastName} deleted.`,
      });
      await loadData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Delete failed",
        message: err instanceof Error ? err.message : "Could not delete student.",
      });
    }
  }

  function openNewFaculty() {
    setEditingFac(null);
    setFacFirst("");
    setFacLast("");
    setFacEmail("");
    setFacPhone("");
    setFacDeptId(departments[0]?.id ?? null);
    setFacTitle("Assistant Professor");
    setFacOffice("");
    setFacHours("");
    setFacSpec("");
    setFacDrawer(true);
  }

  function openEditFaculty(f: FacultyRow) {
    setEditingFac(f);
    setFacFirst(f.firstName);
    setFacLast(f.lastName);
    setFacEmail(f.email);
    setFacPhone(f.phone ?? "");
    setFacDeptId(f.department.id);
    setFacTitle(f.title);
    setFacOffice(f.officeLocation);
    setFacHours(f.officeHours ?? "");
    setFacSpec(f.specialization ?? "");
    setFacDrawer(true);
  }

  async function saveFaculty(e: React.FormEvent) {
    e.preventDefault();
    if (!facDeptId) return;
    setSavingFac(true);
    try {
      if (editingFac) {
        await apiFetch(`/api/faculty/${editingFac.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            firstName: facFirst,
            lastName: facLast,
            phone: facPhone || null,
            departmentId: facDeptId,
            title: facTitle,
            officeLocation: facOffice,
            officeHours: facHours || null,
            specialization: facSpec || null,
          }),
        });
        notifications.show({
          color: "teal",
          title: "Faculty updated",
          message: `${facFirst} ${facLast} updated.`,
        });
      } else {
        await apiFetch("/api/faculty", {
          method: "POST",
          body: JSON.stringify({
            email: facEmail,
            firstName: facFirst,
            lastName: facLast,
            phone: facPhone || null,
            departmentId: facDeptId,
            title: facTitle,
            officeLocation: facOffice,
            officeHours: facHours || null,
            specialization: facSpec || null,
          }),
        });
        notifications.show({
          color: "teal",
          title: "Faculty appointed",
          message: `${facFirst} ${facLast} added (initial password: Password123!).`,
        });
      }
      setFacDrawer(false);
      await loadData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Save failed",
        message: err instanceof Error ? err.message : "Could not save faculty.",
      });
    } finally {
      setSavingFac(false);
    }
  }

  async function deleteFaculty(f: FacultyRow) {
    try {
      await apiFetch(`/api/faculty/${f.id}`, { method: "DELETE" });
      notifications.show({
        color: "teal",
        title: "Faculty removed",
        message: `${f.firstName} ${f.lastName} deleted.`,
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

  if (loading) {
    return (
      <Stack gap="md">
        <Skeleton height={34} width={240} />
        <Skeleton height={340} />
      </Stack>
    );
  }

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={1}>People Directory</Title>
          <Text size="sm" c="dimmed" mt={2}>
            {isAdmin
              ? "Student admissions, academic standing, advisors, and faculty appointments"
              : "Your advisees, enrolled students, and faculty colleagues"}
          </Text>
        </div>
        {isAdmin && (
          <Group gap="xs">
            <Button
              variant="default"
              size="sm"
              leftSection={<IconPlus size={15} />}
              onClick={openNewFaculty}
            >
              Appoint Faculty
            </Button>
            <Button
              size="sm"
              leftSection={<IconPlus size={15} />}
              onClick={openNewStudent}
            >
              Admit Student
            </Button>
          </Group>
        )}
      </Group>

      <Group gap="sm" wrap="wrap">
        <TextInput
          placeholder="Search by name, ID, email, or program..."
          leftSection={<IconSearch size={15} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          w={{ base: "100%", sm: 320 }}
        />
        <Select
          placeholder="All departments"
          clearable
          value={deptFilter}
          onChange={setDeptFilter}
          data={departments.map((d) => ({
            value: d.id,
            label: `${d.code} — ${d.name}`,
          }))}
          w={{ base: "100%", sm: 240 }}
        />
      </Group>

      <Tabs defaultValue="students">
        <Tabs.List mb="md">
          <Tabs.Tab value="students" leftSection={<IconUsers size={15} />}>
            Students ({filteredStudents.length})
          </Tabs.Tab>
          <Tabs.Tab value="faculty" leftSection={<IconUserCheck size={15} />}>
            Faculty ({filteredFaculty.length})
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="students">
          <Paper p={0} style={{ overflowX: "auto" }}>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Student ID</Table.Th>
                  <Table.Th>Student</Table.Th>
                  <Table.Th>Department & Program</Table.Th>
                  <Table.Th>Advisor</Table.Th>
                  <Table.Th ta="right">GPA</Table.Th>
                  <Table.Th ta="right">Term Cr.</Table.Th>
                  <Table.Th>Standing</Table.Th>
                  <Table.Th ta="right">Actions</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {filteredStudents.map((s) => (
                  <Table.Tr key={s.id}>
                    <Table.Td className="mono-code" fw={600}>
                      {s.studentNumber}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={600}>
                        {s.firstName} {s.lastName}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {s.email}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{s.program}</Text>
                      <Text size="xs" c="dimmed">
                        {s.department.name} · Class of {s.expectedGradYear}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{s.advisor?.name ?? "Unassigned"}</Text>
                    </Table.Td>
                    <Table.Td ta="right" className="mono-code" fw={600}>
                      {s.cumulativeGpa.toFixed(2)}
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {s.currentCredits}/{s.maxCreditsPerTerm}
                    </Table.Td>
                    <Table.Td>
                      <Badge color={standingBadgeColor(s.standing)}>
                        {s.standing.replaceAll("_", " ")}
                      </Badge>
                    </Table.Td>
                    <Table.Td ta="right">
                      <Group gap={4} justify="flex-end" wrap="nowrap">
                        <Tooltip label="Official transcript">
                          <ActionIcon
                            component={Link}
                            href={`/transcripts?studentId=${s.id}`}
                            variant="subtle"
                            color="oxford"
                            aria-label={`Transcript for ${s.firstName} ${s.lastName}`}
                          >
                            <IconFileCertificate size={16} />
                          </ActionIcon>
                        </Tooltip>
                        {isAdmin && (
                          <>
                            <Tooltip label="Edit student">
                              <ActionIcon
                                variant="subtle"
                                onClick={() => openEditStudent(s)}
                                aria-label={`Edit ${s.firstName} ${s.lastName}`}
                              >
                                <IconEdit size={16} />
                              </ActionIcon>
                            </Tooltip>
                            <Tooltip label="Delete student">
                              <ActionIcon
                                variant="subtle"
                                color="red"
                                onClick={() => deleteStudent(s)}
                                aria-label={`Delete ${s.firstName} ${s.lastName}`}
                              >
                                <IconTrash size={16} />
                              </ActionIcon>
                            </Tooltip>
                          </>
                        )}
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        </Tabs.Panel>

        <Tabs.Panel value="faculty">
          <Paper p={0} style={{ overflowX: "auto" }}>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Emp. ID</Table.Th>
                  <Table.Th>Faculty Member</Table.Th>
                  <Table.Th>Department & Title</Table.Th>
                  <Table.Th>Office & Hours</Table.Th>
                  <Table.Th ta="right">Sections</Table.Th>
                  <Table.Th ta="right">Advisees</Table.Th>
                  {isAdmin && <Table.Th ta="right">Actions</Table.Th>}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {filteredFaculty.map((f) => (
                  <Table.Tr key={f.id}>
                    <Table.Td className="mono-code" fw={600}>
                      {f.employeeNumber}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={600}>
                        {f.firstName} {f.lastName}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {f.email}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{f.title}</Text>
                      <Text size="xs" c="dimmed">
                        {f.department.name}
                        {f.specialization ? ` · ${f.specialization}` : ""}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" className="mono-code">
                        {f.officeLocation}
                      </Text>
                      {f.officeHours && (
                        <Text size="xs" c="dimmed">
                          {f.officeHours}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {f.sectionsCount}
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {f.adviseesCount}
                    </Table.Td>
                    {isAdmin && (
                      <Table.Td ta="right">
                        <Group gap={4} justify="flex-end" wrap="nowrap">
                          <ActionIcon
                            variant="subtle"
                            onClick={() => openEditFaculty(f)}
                            aria-label={`Edit ${f.firstName} ${f.lastName}`}
                          >
                            <IconEdit size={16} />
                          </ActionIcon>
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            onClick={() => deleteFaculty(f)}
                            aria-label={`Delete ${f.firstName} ${f.lastName}`}
                          >
                            <IconTrash size={16} />
                          </ActionIcon>
                        </Group>
                      </Table.Td>
                    )}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        </Tabs.Panel>
      </Tabs>

      {/* Student Drawer */}
      <Drawer
        opened={stuDrawer}
        onClose={() => setStuDrawer(false)}
        title={editingStudent ? "Edit Student Record" : "Admit New Student"}
      >
        <form onSubmit={saveStudent}>
          <Stack gap="sm">
            <Group grow>
              <TextInput
                label="First Name"
                value={stuFirst}
                onChange={(e) => setStuFirst(e.currentTarget.value)}
                required
              />
              <TextInput
                label="Last Name"
                value={stuLast}
                onChange={(e) => setStuLast(e.currentTarget.value)}
                required
              />
            </Group>
            {!editingStudent && (
              <TextInput
                label="Institutional Email"
                type="email"
                placeholder="j.smith@alderbrook.edu"
                value={stuEmail}
                onChange={(e) => setStuEmail(e.currentTarget.value)}
                required
              />
            )}
            <TextInput
              label="Phone"
              value={stuPhone}
              onChange={(e) => setStuPhone(e.currentTarget.value)}
            />
            <Select
              label="Department"
              value={stuDeptId}
              onChange={setStuDeptId}
              data={departments.map((d) => ({
                value: d.id,
                label: `${d.code} — ${d.name}`,
              }))}
              required
            />
            <Select
              label="Faculty Advisor"
              clearable
              value={stuAdvisorId}
              onChange={setStuAdvisorId}
              data={faculty.map((f) => ({
                value: f.id,
                label: `${f.firstName} ${f.lastName} (${f.department.code})`,
              }))}
            />
            <TextInput
              label="Degree Program"
              value={stuProgram}
              onChange={(e) => setStuProgram(e.currentTarget.value)}
              required
            />
            <Group grow>
              {!editingStudent && (
                <NumberInput
                  label="Admission Year"
                  value={stuAdmission}
                  onChange={(v) => setStuAdmission(Number(v) || 2026)}
                  min={2015}
                  max={2035}
                />
              )}
              <NumberInput
                label="Expected Grad Year"
                value={stuGrad}
                onChange={(v) => setStuGrad(Number(v) || 2030)}
                min={2020}
                max={2040}
              />
              <NumberInput
                label="Max Term Credits"
                value={stuMaxCredits}
                onChange={(v) => setStuMaxCredits(Number(v) || 18)}
                min={6}
                max={24}
              />
            </Group>
            {editingStudent && (
              <Select
                label="Academic Standing"
                value={stuStanding}
                onChange={(v) => setStuStanding(v ?? "GOOD_STANDING")}
                data={[
                  { value: "GOOD_STANDING", label: "Good Standing" },
                  { value: "DEANS_LIST", label: "Dean's List" },
                  { value: "PROBATION", label: "Academic Probation" },
                  { value: "GRADUATED", label: "Graduated" },
                  { value: "LEAVE_OF_ABSENCE", label: "Leave of Absence" },
                ]}
              />
            )}
            <Group justify="flex-end" mt="md">
              <Button variant="default" onClick={() => setStuDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingStu}>
                {editingStudent ? "Save Record" : "Admit Student"}
              </Button>
            </Group>
          </Stack>
        </form>
      </Drawer>

      {/* Faculty Drawer */}
      <Drawer
        opened={facDrawer}
        onClose={() => setFacDrawer(false)}
        title={editingFac ? "Edit Faculty Appointment" : "Appoint Faculty Member"}
      >
        <form onSubmit={saveFaculty}>
          <Stack gap="sm">
            <Group grow>
              <TextInput
                label="First Name"
                value={facFirst}
                onChange={(e) => setFacFirst(e.currentTarget.value)}
                required
              />
              <TextInput
                label="Last Name"
                value={facLast}
                onChange={(e) => setFacLast(e.currentTarget.value)}
                required
              />
            </Group>
            {!editingFac && (
              <TextInput
                label="Institutional Email"
                type="email"
                placeholder="a.davis@alderbrook.edu"
                value={facEmail}
                onChange={(e) => setFacEmail(e.currentTarget.value)}
                required
              />
            )}
            <TextInput
              label="Phone"
              value={facPhone}
              onChange={(e) => setFacPhone(e.currentTarget.value)}
            />
            <Select
              label="Department"
              value={facDeptId}
              onChange={setFacDeptId}
              data={departments.map((d) => ({
                value: d.id,
                label: `${d.code} — ${d.name}`,
              }))}
              required
            />
            <TextInput
              label="Academic Title"
              placeholder="Associate Professor of Economics"
              value={facTitle}
              onChange={(e) => setFacTitle(e.currentTarget.value)}
              required
            />
            <TextInput
              label="Office Location"
              placeholder="ENG-320"
              value={facOffice}
              onChange={(e) => setFacOffice(e.currentTarget.value)}
              required
            />
            <TextInput
              label="Office Hours"
              placeholder="Tue/Thu 14:00–16:00"
              value={facHours}
              onChange={(e) => setFacHours(e.currentTarget.value)}
            />
            <TextInput
              label="Research Specialization"
              value={facSpec}
              onChange={(e) => setFacSpec(e.currentTarget.value)}
            />
            <Group justify="flex-end" mt="md">
              <Button variant="default" onClick={() => setFacDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingFac}>
                {editingFac ? "Save Changes" : "Appoint Faculty"}
              </Button>
            </Group>
          </Stack>
        </form>
      </Drawer>
    </Stack>
  );
}
