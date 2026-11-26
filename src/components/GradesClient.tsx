"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ActionIcon,
  Alert,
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
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconAward,
  IconDeviceFloppy,
  IconFileCertificate,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import type { Role } from "@/generated/prisma/client";
import { apiFetch } from "@/lib/client-api";

interface SectionListItem {
  id: string;
  sectionCode: string;
  course: { code: string; title: string };
  semester: { name: string; isCurrent: boolean };
  instructor: { user: { firstName: string; lastName: string } };
}

interface AssessmentRow {
  id: string;
  title: string;
  category: string;
  weight: number;
  maxScore: number;
  dueDate: string | null;
}

interface GradebookRosterRow {
  enrollmentId: string;
  studentId: string;
  studentNumber: string;
  studentName: string;
  email: string;
  status: string;
  numericScore: number | null;
  letterGrade: string | null;
  gradePoints: number | null;
  projectedLetter: string | null;
  grades: Record<string, { score: number; feedback: string | null }>;
}

interface GradebookResponse {
  section: {
    id: string;
    courseCode: string;
    courseTitle: string;
    sectionCode: string;
    credits: number;
    semesterName: string;
    instructorName: string;
    totalWeight: number;
  };
  assessments: AssessmentRow[];
  roster: GradebookRosterRow[];
}

interface StudentGradeEnrollment {
  enrollmentId: string;
  status: string;
  semester: { name: string; code: string };
  courseCode: string;
  courseTitle: string;
  sectionCode: string;
  credits: number;
  instructorName: string;
  numericScore: number | null;
  letterGrade: string | null;
  isFinalized: boolean;
  assessments: Array<{
    assessmentId: string;
    title: string;
    category: string;
    weight: number;
    maxScore: number;
    score: number | null;
    feedback: string | null;
  }>;
}

export function GradesClient({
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
  const [gradebook, setGradebook] = useState<GradebookResponse | null>(null);
  const [studentEnrollments, setStudentEnrollments] = useState<
    StudentGradeEnrollment[]
  >([]);
  const [draftScores, setDraftScores] = useState<Record<string, number | "">>(
    {}
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  // New Assessment drawer
  const [asmDrawer, setAsmDrawer] = useState(false);
  const [asmTitle, setAsmTitle] = useState("");
  const [asmCategory, setAsmCategory] = useState("ASSIGNMENT");
  const [asmWeight, setAsmWeight] = useState(20);
  const [asmMaxScore, setAsmMaxScore] = useState(100);
  const [asmDueDate, setAsmDueDate] = useState("");
  const [creatingAsm, setCreatingAsm] = useState(false);

  // Load sections list for Faculty/Admin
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

  const loadGradeData = useCallback(async () => {
    setLoading(true);
    try {
      if (role === "STUDENT") {
        const res = await apiFetch<{ enrollments: StudentGradeEnrollment[] }>(
          "/api/grades"
        );
        setStudentEnrollments(res.enrollments);
      } else if (selectedSectionId) {
        const res = await apiFetch<GradebookResponse>(
          `/api/grades?sectionId=${selectedSectionId}`
        );
        setGradebook(res);
        const initialDraft: Record<string, number | ""> = {};
        for (const row of res.roster) {
          for (const asm of res.assessments) {
            const existing = row.grades[asm.id];
            initialDraft[`${row.enrollmentId}::${asm.id}`] =
              existing !== undefined ? existing.score : "";
          }
        }
        setDraftScores(initialDraft);
      }
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Gradebook error",
        message: err instanceof Error ? err.message : "Failed to load grades.",
      });
    } finally {
      setLoading(false);
    }
  }, [role, selectedSectionId]);

  useEffect(() => {
    if (role === "STUDENT" || selectedSectionId) {
      void loadGradeData();
    }
  }, [role, selectedSectionId, loadGradeData]);

  async function saveScores() {
    if (!gradebook) return;
    const entries: Array<{
      enrollmentId: string;
      assessmentId: string;
      score: number;
    }> = [];

    for (const row of gradebook.roster) {
      for (const asm of gradebook.assessments) {
        const key = `${row.enrollmentId}::${asm.id}`;
        const val = draftScores[key];
        if (val !== "" && val !== undefined && Number.isFinite(Number(val))) {
          entries.push({
            enrollmentId: row.enrollmentId,
            assessmentId: asm.id,
            score: Number(val),
          });
        }
      }
    }

    if (entries.length === 0) {
      notifications.show({
        color: "yellow",
        title: "No scores entered",
        message: "Enter at least one assessment score before saving.",
      });
      return;
    }

    setSaving(true);
    try {
      await apiFetch("/api/grades", {
        method: "PUT",
        body: JSON.stringify({
          sectionId: gradebook.section.id,
          entries,
        }),
      });
      notifications.show({
        color: "teal",
        title: "Gradebook saved",
        message: `Updated ${entries.length} assessment scores and recalculated weighted totals.`,
      });
      await loadGradeData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Save failed",
        message: err instanceof Error ? err.message : "Could not save grades.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function finalizeSectionGrades() {
    if (!gradebook) return;
    setFinalizing(true);
    try {
      const res = await apiFetch<{ finalizedCount: number }>(
        "/api/grades/finalize",
        {
          method: "POST",
          body: JSON.stringify({ sectionId: gradebook.section.id }),
        }
      );
      notifications.show({
        color: "teal",
        title: "Final grades posted",
        message: `Finalized ${res.finalizedCount} student record(s), updated GPA transcripts, and recalculated academic standing.`,
      });
      await loadGradeData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Finalization failed",
        message: err instanceof Error ? err.message : "Could not finalize grades.",
      });
    } finally {
      setFinalizing(false);
    }
  }

  async function createAssessment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSectionId) return;
    setCreatingAsm(true);
    try {
      await apiFetch("/api/assessments", {
        method: "POST",
        body: JSON.stringify({
          sectionId: selectedSectionId,
          title: asmTitle,
          category: asmCategory,
          weight: asmWeight,
          maxScore: asmMaxScore,
          dueDate: asmDueDate ? new Date(asmDueDate).toISOString() : null,
        }),
      });
      notifications.show({
        color: "teal",
        title: "Assessment created",
        message: `${asmTitle} (${asmWeight}%) added to gradebook.`,
      });
      setAsmDrawer(false);
      setAsmTitle("");
      await loadGradeData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Cannot create assessment",
        message: err instanceof Error ? err.message : "Save failed.",
      });
    } finally {
      setCreatingAsm(false);
    }
  }

  async function deleteAssessment(id: string, title: string) {
    try {
      await apiFetch(`/api/assessments/${id}`, { method: "DELETE" });
      notifications.show({
        color: "oxford",
        title: "Assessment removed",
        message: `${title} deleted from gradebook.`,
      });
      await loadGradeData();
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
        <Group justify="space-between" align="flex-end" wrap="wrap">
          <div>
            <Title order={1}>Grades & Course Assessments</Title>
            <Text size="sm" c="dimmed" mt={2}>
              Assessment breakdown, instructor feedback, and posted term grades
            </Text>
          </div>
          <Button
            component={Link}
            href="/transcripts"
            size="sm"
            leftSection={<IconFileCertificate size={15} />}
          >
            Official GPA Transcript
          </Button>
        </Group>

        {loading ? (
          <Skeleton height={320} />
        ) : studentEnrollments.length === 0 ? (
          <Alert color="blue" variant="light" title="No graded courses">
            Your enrolled courses and assessment scores will appear here.
          </Alert>
        ) : (
          <Stack gap="md">
            {studentEnrollments.map((enr) => (
              <Paper key={enr.enrollmentId} p="md">
                <Group justify="space-between" mb="sm" wrap="wrap">
                  <div>
                    <Group gap="xs">
                      <Text fw={700} className="mono-code">
                        {enr.courseCode}-{enr.sectionCode}
                      </Text>
                      <Text fw={600}>{enr.courseTitle}</Text>
                      <Badge color="oxford" variant="outline">
                        {enr.semester.name}
                      </Badge>
                    </Group>
                    <Text size="xs" c="dimmed">
                      {enr.instructorName} · {enr.credits} credits
                    </Text>
                  </div>
                  <Group gap="sm">
                    <Text size="sm" className="mono-code" fw={600}>
                      {enr.numericScore !== null
                        ? `${enr.numericScore.toFixed(1)}%`
                        : "—"}
                    </Text>
                    <Badge
                      size="lg"
                      color={enr.isFinalized ? "teal" : "oxford"}
                    >
                      {enr.letterGrade
                        ? `${enr.letterGrade}${enr.isFinalized ? " (Final)" : " (Proj.)"}`
                        : "In Progress"}
                    </Badge>
                  </Group>
                </Group>

                {enr.assessments.length > 0 && (
                  <Table>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Assessment</Table.Th>
                        <Table.Th>Category</Table.Th>
                        <Table.Th ta="right">Weight</Table.Th>
                        <Table.Th ta="right">Score</Table.Th>
                        <Table.Th>Feedback</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {enr.assessments.map((a) => (
                        <Table.Tr key={a.assessmentId}>
                          <Table.Td fw={500}>{a.title}</Table.Td>
                          <Table.Td>
                            <Badge color="gray" variant="outline" size="xs">
                              {a.category}
                            </Badge>
                          </Table.Td>
                          <Table.Td ta="right" className="mono-code">
                            {a.weight}%
                          </Table.Td>
                          <Table.Td ta="right" className="mono-code" fw={600}>
                            {a.score !== null
                              ? `${a.score} / ${a.maxScore}`
                              : "Pending"}
                          </Table.Td>
                          <Table.Td>
                            <Text size="xs" c="dimmed">
                              {a.feedback ?? "—"}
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

  // FACULTY & ADMIN GRADEBOOK
  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={1}>Faculty Gradebook</Title>
          <Text size="sm" c="dimmed" mt={2}>
            Define weighted assessments, record student scores, and post final
            letter grades to official transcripts
          </Text>
        </div>
        <Select
          label="Course Section"
          value={selectedSectionId}
          onChange={setSelectedSectionId}
          data={sections.map((s) => ({
            value: s.id,
            label: `${s.course.code}-${s.sectionCode} · ${s.course.title} (${s.semester.name})`,
          }))}
          searchable
          w={{ base: "100%", sm: 380 }}
        />
      </Group>

      {loading || !gradebook ? (
        <Skeleton height={340} />
      ) : (
        <>
          <Paper p="md">
            <Group justify="space-between" align="center" wrap="wrap" gap="md">
              <div>
                <Group gap="xs">
                  <Text fw={700} className="mono-code">
                    {gradebook.section.courseCode}-{gradebook.section.sectionCode}
                  </Text>
                  <Text fw={600}>{gradebook.section.courseTitle}</Text>
                  <Badge
                    color={
                      Math.abs(gradebook.section.totalWeight - 100) < 0.01
                        ? "teal"
                        : "yellow"
                    }
                  >
                    Weight Allocated: {gradebook.section.totalWeight}% / 100%
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed" mt={2}>
                  {gradebook.section.semesterName} · Instructor:{" "}
                  {gradebook.section.instructorName} ·{" "}
                  {gradebook.roster.length} students
                </Text>
              </div>
              <Group gap="xs">
                <Button
                  variant="default"
                  size="sm"
                  leftSection={<IconPlus size={15} />}
                  onClick={() => setAsmDrawer(true)}
                >
                  Add Assessment
                </Button>
                <Button
                  variant="light"
                  size="sm"
                  loading={saving}
                  leftSection={<IconDeviceFloppy size={15} />}
                  onClick={saveScores}
                >
                  Save Scores
                </Button>
                <Button
                  size="sm"
                  color="teal"
                  loading={finalizing}
                  leftSection={<IconAward size={15} />}
                  onClick={finalizeSectionGrades}
                >
                  Post Final Grades
                </Button>
              </Group>
            </Group>
          </Paper>

          {gradebook.assessments.length === 0 ? (
            <Alert color="blue" variant="light" title="No assessments defined">
              Add at least one weighted assessment (Exam, Lab, Project, or
              Assignment) to begin entering scores.
            </Alert>
          ) : (
            <Paper p={0} style={{ overflowX: "auto" }}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Student</Table.Th>
                    {gradebook.assessments.map((asm) => (
                      <Table.Th key={asm.id} miw={140}>
                        <Group
                          justify="space-between"
                          gap={4}
                          wrap="nowrap"
                          align="flex-start"
                        >
                          <div>
                            <Text size="xs" fw={600}>
                              {asm.title}
                            </Text>
                            <Text size="xs" c="dimmed" className="mono-code">
                              {asm.weight}% · /{asm.maxScore}
                            </Text>
                          </div>
                          <Tooltip label="Remove assessment">
                            <ActionIcon
                              size="xs"
                              color="red"
                              variant="subtle"
                              onClick={() => deleteAssessment(asm.id, asm.title)}
                              aria-label={`Delete ${asm.title}`}
                            >
                              <IconTrash size={12} />
                            </ActionIcon>
                          </Tooltip>
                        </Group>
                      </Table.Th>
                    ))}
                    <Table.Th ta="right">Weighted %</Table.Th>
                    <Table.Th ta="right">Grade</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {gradebook.roster.map((row) => (
                    <Table.Tr key={row.enrollmentId}>
                      <Table.Td miw={190}>
                        <Text size="sm" fw={600}>
                          {row.studentName}
                        </Text>
                        <Text size="xs" c="dimmed" className="mono-code">
                          {row.studentNumber}
                        </Text>
                      </Table.Td>
                      {gradebook.assessments.map((asm) => {
                        const key = `${row.enrollmentId}::${asm.id}`;
                        return (
                          <Table.Td key={asm.id}>
                            <NumberInput
                              size="xs"
                              min={0}
                              max={asm.maxScore * 1.2}
                              decimalScale={1}
                              placeholder="—"
                              value={draftScores[key] ?? ""}
                              onChange={(val) =>
                                setDraftScores((prev) => ({
                                  ...prev,
                                  [key]: val === "" ? "" : Number(val),
                                }))
                              }
                              w={92}
                            />
                          </Table.Td>
                        );
                      })}
                      <Table.Td ta="right" className="mono-code" fw={600}>
                        {row.numericScore !== null
                          ? `${row.numericScore.toFixed(1)}%`
                          : "—"}
                      </Table.Td>
                      <Table.Td ta="right">
                        {row.letterGrade ? (
                          <Badge color="teal">{row.letterGrade} (Final)</Badge>
                        ) : row.projectedLetter ? (
                          <Badge color="oxford" variant="outline">
                            {row.projectedLetter} (Est.)
                          </Badge>
                        ) : (
                          <Text size="xs" c="dimmed">
                            Ungraded
                          </Text>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Paper>
          )}
        </>
      )}

      <Drawer
        opened={asmDrawer}
        onClose={() => setAsmDrawer(false)}
        title="Add Weighted Assessment"
      >
        <form onSubmit={createAssessment}>
          <Stack gap="md">
            <TextInput
              label="Assessment Title"
              placeholder="Lab 2: Virtual Memory"
              value={asmTitle}
              onChange={(e) => setAsmTitle(e.currentTarget.value)}
              required
            />
            <Select
              label="Category"
              value={asmCategory}
              onChange={(v) => setAsmCategory(v ?? "ASSIGNMENT")}
              data={[
                { value: "EXAM", label: "Exam" },
                { value: "ASSIGNMENT", label: "Assignment" },
                { value: "PROJECT", label: "Project" },
                { value: "LAB", label: "Lab" },
                { value: "QUIZ", label: "Quiz" },
                { value: "PARTICIPATION", label: "Participation" },
              ]}
            />
            <Group grow>
              <NumberInput
                label="Weight (%)"
                value={asmWeight}
                onChange={(v) => setAsmWeight(Number(v) || 10)}
                min={1}
                max={100}
                required
              />
              <NumberInput
                label="Max Points"
                value={asmMaxScore}
                onChange={(v) => setAsmMaxScore(Number(v) || 100)}
                min={1}
                max={1000}
                required
              />
            </Group>
            <TextInput
              label="Due Date (Optional)"
              type="date"
              value={asmDueDate}
              onChange={(e) => setAsmDueDate(e.currentTarget.value)}
            />
            <Group justify="flex-end" mt="sm">
              <Button variant="default" onClick={() => setAsmDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={creatingAsm}>
                Add Assessment
              </Button>
            </Group>
          </Stack>
        </form>
      </Drawer>
    </Stack>
  );
}
