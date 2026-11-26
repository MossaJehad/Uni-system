"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Divider,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconPrinter } from "@tabler/icons-react";
import type { AuthenticatedUser } from "@/lib/auth/server";
import { apiFetch } from "@/lib/client-api";
import { UniversityCrest } from "./UniversityCrest";

interface StudentOpt {
  id: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  program: string;
}

interface TranscriptResponse {
  issuedAt: string;
  institution: {
    name: string;
    registrar: string;
    location: string;
  };
  student: {
    id: string;
    studentNumber: string;
    name: string;
    email: string;
    program: string;
    department: string;
    admissionYear: number;
    expectedGradYear: number;
    standing: string;
    advisorName: string;
  };
  cumulative: {
    gpa: number;
    attemptedCredits: number;
    earnedCredits: number;
    qualityPoints: number;
  };
  terms: Array<{
    semesterId: string;
    semesterCode: string;
    semesterName: string;
    status: string;
    termGpa: number;
    termAttemptedCredits: number;
    termEarnedCredits: number;
    termQualityPoints: number;
    courses: Array<{
      enrollmentId: string;
      courseCode: string;
      courseTitle: string;
      credits: number;
      status: string;
      numericScore: number | null;
      letterGrade: string | null;
      gradePoints: number | null;
      qualityPoints: number | null;
      instructorName: string;
    }>;
  }>;
}

export function TranscriptsClient({
  user,
  initialStudentId,
}: {
  user: AuthenticatedUser;
  initialStudentId: string | null;
}) {
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    initialStudentId
  );
  const [transcript, setTranscript] = useState<TranscriptResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user.role === "STUDENT") return;
    let active = true;
    apiFetch<{ students: StudentOpt[] }>("/api/students")
      .then((res) => {
        if (!active) return;
        setStudents(res.students);
        if (!selectedStudentId && res.students.length > 0) {
          setSelectedStudentId(res.students[0].id);
        }
      })
      .catch((err) => {
        notifications.show({
          color: "red",
          title: "Load error",
          message: err instanceof Error ? err.message : "Could not load students.",
        });
      });
    return () => {
      active = false;
    };
  }, [user.role, selectedStudentId]);

  const loadTranscript = useCallback(async () => {
    const id =
      user.role === "STUDENT" ? (user.studentProfileId ?? "me") : selectedStudentId;
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<TranscriptResponse>(`/api/transcripts/${id}`);
      setTranscript(res);
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Transcript unavailable",
        message: err instanceof Error ? err.message : "Could not load transcript.",
      });
    } finally {
      setLoading(false);
    }
  }, [user.role, user.studentProfileId, selectedStudentId]);

  useEffect(() => {
    void loadTranscript();
  }, [loadTranscript]);

  return (
    <Stack gap="lg">
      <Group
        justify="space-between"
        align="flex-end"
        wrap="wrap"
        className="no-print"
      >
        <div>
          <Title order={1}>Academic Transcript & GPA Record</Title>
          <Text size="sm" c="dimmed" mt={2}>
            Official term-by-term course record, credit-weighted GPA, and
            print-ready registrar statement
          </Text>
        </div>
        <Group gap="xs" wrap="wrap">
          {user.role !== "STUDENT" && (
            <Select
              placeholder="Select student"
              value={selectedStudentId}
              onChange={setSelectedStudentId}
              data={students.map((s) => ({
                value: s.id,
                label: `${s.studentNumber} — ${s.firstName} ${s.lastName}`,
              }))}
              searchable
              w={300}
            />
          )}
          <Button
            variant="default"
            size="sm"
            leftSection={<IconPrinter size={15} />}
            onClick={() => window.print()}
            disabled={!transcript}
          >
            Print / Save PDF
          </Button>
        </Group>
      </Group>

      {loading ? (
        <Skeleton height={440} />
      ) : !transcript ? (
        <Alert color="blue" variant="light" title="No transcript selected">
          Select a student record to view their academic transcript.
        </Alert>
      ) : (
        <Paper p="xl" className="print-sheet">
          <Stack gap="lg">
            {/* Official Header */}
            <Group justify="space-between" align="flex-start" wrap="wrap">
              <Group gap="sm">
                <UniversityCrest size={42} />
                <Box>
                  <Title order={2} c="oxford.9">
                    {transcript.institution.name}
                  </Title>
                  <Text size="xs" c="dimmed">
                    {transcript.institution.registrar} ·{" "}
                    {transcript.institution.location}
                  </Text>
                </Box>
              </Group>
              <Box ta={{ base: "left", sm: "right" }}>
                <Text fw={700} size="sm" c="oxford.9">
                  ACADEMIC TRANSCRIPT
                </Text>
                <Text size="xs" c="dimmed" className="mono-code">
                  Issued {transcript.issuedAt.slice(0, 10)}
                </Text>
              </Box>
            </Group>

            <Divider />

            {/* Student Metadata */}
            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
              <Box>
                <Text size="xs" c="dimmed">
                  Student Name
                </Text>
                <Text size="sm" fw={600}>
                  {transcript.student.name}
                </Text>
                <Text size="xs" className="mono-code" c="dimmed">
                  {transcript.student.studentNumber}
                </Text>
              </Box>
              <Box>
                <Text size="xs" c="dimmed">
                  Degree Program
                </Text>
                <Text size="sm" fw={600}>
                  {transcript.student.program}
                </Text>
                <Text size="xs" c="dimmed">
                  {transcript.student.department}
                </Text>
              </Box>
              <Box>
                <Text size="xs" c="dimmed">
                  Academic Standing
                </Text>
                <Badge
                  mt={2}
                  color={
                    transcript.student.standing === "DEANS_LIST"
                      ? "teal"
                      : transcript.student.standing === "PROBATION"
                        ? "red"
                        : "oxford"
                  }
                >
                  {transcript.student.standing.replaceAll("_", " ")}
                </Badge>
                <Text size="xs" c="dimmed" mt={2}>
                  Advisor: {transcript.student.advisorName}
                </Text>
              </Box>
              <Box>
                <Text size="xs" c="dimmed">
                  Cumulative GPA
                </Text>
                <Text size="xl" fw={700} c="oxford.9" className="mono-code">
                  {transcript.cumulative.gpa.toFixed(2)}
                </Text>
                <Text size="xs" c="dimmed" className="tabular">
                  {transcript.cumulative.earnedCredits} earned /{" "}
                  {transcript.cumulative.attemptedCredits} attempted cr
                </Text>
              </Box>
            </SimpleGrid>

            <Divider />

            {/* Term-by-Term Tables */}
            {transcript.terms.length === 0 ? (
              <Text size="sm" c="dimmed">
                No coursework has been recorded on this transcript yet.
              </Text>
            ) : (
              <Stack gap="lg">
                {transcript.terms.map((term) => (
                  <Box key={term.semesterId}>
                    <Group justify="space-between" mb="xs" wrap="wrap">
                      <Group gap="xs">
                        <Title order={4}>{term.semesterName}</Title>
                        <Text size="xs" c="dimmed" className="mono-code">
                          ({term.semesterCode})
                        </Text>
                      </Group>
                      <Group gap="md">
                        <Text size="xs" c="dimmed" className="tabular">
                          Term Earned:{" "}
                          <Text span fw={600} c="dark.9">
                            {term.termEarnedCredits} cr
                          </Text>
                        </Text>
                        <Text size="xs" c="dimmed" className="mono-code">
                          Term GPA:{" "}
                          <Text span fw={700} c="oxford.9">
                            {term.termAttemptedCredits > 0
                              ? term.termGpa.toFixed(2)
                              : "IP"}
                          </Text>
                        </Text>
                      </Group>
                    </Group>

                    <Table withTableBorder>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Code</Table.Th>
                          <Table.Th>Course Title</Table.Th>
                          <Table.Th>Instructor</Table.Th>
                          <Table.Th ta="right">Credits</Table.Th>
                          <Table.Th ta="right">Grade</Table.Th>
                          <Table.Th ta="right">Quality Pts</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {term.courses.map((c) => (
                          <Table.Tr key={c.enrollmentId}>
                            <Table.Td className="mono-code" fw={600}>
                              {c.courseCode}
                            </Table.Td>
                            <Table.Td>{c.courseTitle}</Table.Td>
                            <Table.Td>
                              <Text size="xs" c="dimmed">
                                {c.instructorName}
                              </Text>
                            </Table.Td>
                            <Table.Td ta="right" className="tabular">
                              {c.credits.toFixed(1)}
                            </Table.Td>
                            <Table.Td ta="right" className="mono-code" fw={600}>
                              {c.letterGrade ?? "IP"}
                            </Table.Td>
                            <Table.Td ta="right" className="mono-code">
                              {c.qualityPoints !== null
                                ? c.qualityPoints.toFixed(2)
                                : "—"}
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Box>
                ))}
              </Stack>
            )}

            <Divider />

            <Group justify="space-between" wrap="wrap">
              <Text size="xs" c="dimmed">
                Grading Scale: A=4.0, A-=3.7, B+=3.3, B=3.0, B-=2.7, C+=2.3,
                C=2.0, C-=1.7, D+=1.3, D=1.0, F=0.0, IP=In Progress, W=Withdrawn
              </Text>
              <Text size="xs" fw={600} className="mono-code">
                Total Quality Points:{" "}
                {transcript.cumulative.qualityPoints.toFixed(2)} · Cumulative
                GPA: {transcript.cumulative.gpa.toFixed(2)}
              </Text>
            </Group>
          </Stack>
        </Paper>
      )}
    </Stack>
  );
}
