"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Badge,
  Box,
  Button,
  Container,
  Divider,
  Group,
  Paper,
  PasswordInput,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconAlertCircle,
  IconArrowRight,
  IconLock,
  IconMail,
} from "@tabler/icons-react";
import { apiFetch } from "@/lib/client-api";
import { UniversityCrest } from "@/components/UniversityCrest";

const DEMO_ACCOUNTS = [
  {
    label: "Dr. Eleanor Vance",
    role: "Registrar Admin",
    badgeColor: "oxford",
    email: "admin@alderbrook.edu",
    detail: "Full campus administration, scheduling, billing",
  },
  {
    label: "Prof. David Chen",
    role: "Faculty · CS",
    badgeColor: "teal",
    email: "d.chen@alderbrook.edu",
    detail: "Gradebooks, attendance, CS section rosters & advisees",
  },
  {
    label: "Maya Lin",
    role: "Student · Junior CS",
    badgeColor: "blue",
    email: "maya.lin@alderbrook.edu",
    detail: "Dean's List, 3.8+ GPA, Fall 2026 schedule & billing",
  },
  {
    label: "Liam Carter",
    role: "Student · Sophomore CS",
    badgeColor: "blue",
    email: "liam.carter@alderbrook.edu",
    detail: "Prerequisite checks visible on upper-level CS courses",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@alderbrook.edu");
  const [password, setPassword] = useState("Password123!");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function performLogin(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: targetEmail,
          password: targetPassword,
        }),
      });
      notifications.show({
        color: "teal",
        title: "Signed in",
        message: `Welcome back to Alderbrook University Portal.`,
      });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void performLogin(email, password);
  }

  return (
    <Box
      mih="100vh"
      style={{
        backgroundColor: "var(--surface-canvas)",
        display: "flex",
        alignItems: "center",
        paddingBlock: 32,
      }}
    >
      <Container size={920} w="100%">
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
          <Paper p="xl" radius="sm">
            <Stack gap="lg">
              <Group gap="sm">
                <UniversityCrest size={38} />
                <Box>
                  <Title order={2} c="oxford.9">
                    Alderbrook University
                  </Title>
                  <Text size="sm" c="dimmed">
                    Academic & Administrative Portal
                  </Text>
                </Box>
              </Group>

              <Divider />

              <Box>
                <Title order={3} mb={4}>
                  Sign in with your institutional account
                </Title>
                <Text size="sm" c="dimmed">
                  Access registration, timetables, gradebooks, transcripts,
                  attendance, and student accounts.
                </Text>
              </Box>

              {error && (
                <Alert
                  color="red"
                  variant="light"
                  icon={<IconAlertCircle size={16} />}
                >
                  {error}
                </Alert>
              )}

              <form onSubmit={handleSubmit}>
                <Stack gap="md">
                  <TextInput
                    label="Institutional Email"
                    placeholder="name@alderbrook.edu"
                    leftSection={<IconMail size={16} stroke={1.65} />}
                    value={email}
                    onChange={(e) => setEmail(e.currentTarget.value)}
                    required
                    type="email"
                  />
                  <PasswordInput
                    label="Password"
                    placeholder="Enter your password"
                    leftSection={<IconLock size={16} stroke={1.65} />}
                    value={password}
                    onChange={(e) => setPassword(e.currentTarget.value)}
                    required
                  />
                  <Button
                    type="submit"
                    loading={loading}
                    fullWidth
                    rightSection={<IconArrowRight size={16} />}
                  >
                    Sign in
                  </Button>
                </Stack>
              </form>
            </Stack>
          </Paper>

          <Stack justify="center" gap="md">
            <Box>
              <Title order={3} mb={4}>
                Demo Role Accounts
              </Title>
              <Text size="sm" c="dimmed">
                Select any seeded account below to sign in immediately and
                inspect role-based permissions. All demo accounts use password{" "}
                <Text span fw={600} className="mono-code">
                  Password123!
                </Text>
                .
              </Text>
            </Box>

            <Stack gap="xs">
              {DEMO_ACCOUNTS.map((acct) => (
                <Paper
                  key={acct.email}
                  p="sm"
                  radius="sm"
                  style={{
                    transition: "border-color 150ms ease",
                  }}
                >
                  <UnstyledButton
                    w="100%"
                    disabled={loading}
                    onClick={() => {
                      setEmail(acct.email);
                      setPassword("Password123!");
                      void performLogin(acct.email, "Password123!");
                    }}
                  >
                    <Group justify="space-between" mb={4} wrap="nowrap">
                      <Text fw={600} size="sm" c="dark.9">
                        {acct.label}
                      </Text>
                      <Badge color={acct.badgeColor} size="sm">
                        {acct.role}
                      </Badge>
                    </Group>
                    <Text size="xs" className="mono-code" c="oxford.8">
                      {acct.email}
                    </Text>
                    <Text size="xs" c="dimmed" mt={2}>
                      {acct.detail}
                    </Text>
                  </UnstyledButton>
                </Paper>
              ))}
            </Stack>
          </Stack>
        </SimpleGrid>
      </Container>
    </Box>
  );
}
