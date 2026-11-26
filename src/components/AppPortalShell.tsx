"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AppShell,
  Avatar,
  Badge,
  Box,
  Burger,
  Button,
  Divider,
  Group,
  Menu,
  NavLink,
  ScrollArea,
  Stack,
  Text,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import {
  IconBook2,
  IconBuilding,
  IconCalendarEvent,
  IconChecklist,
  IconClipboardCheck,
  IconFileCertificate,
  IconLayoutDashboard,
  IconLogout,
  IconReceipt2,
  IconSchool,
  IconUsers,
} from "@tabler/icons-react";
import type { AuthenticatedUser } from "@/lib/auth/server";
import { apiFetch } from "@/lib/client-api";
import { UniversityCrest } from "./UniversityCrest";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ size?: number; stroke?: number }>;
  roles: Array<"ADMIN" | "FACULTY" | "STUDENT">;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: IconLayoutDashboard,
    roles: ["ADMIN", "FACULTY", "STUDENT"],
  },
  {
    label: "Departments & Rooms",
    href: "/departments",
    icon: IconBuilding,
    roles: ["ADMIN", "FACULTY", "STUDENT"],
  },
  {
    label: "People Directory",
    href: "/people",
    icon: IconUsers,
    roles: ["ADMIN", "FACULTY"],
  },
  {
    label: "Courses & Terms",
    href: "/courses",
    icon: IconBook2,
    roles: ["ADMIN", "FACULTY", "STUDENT"],
  },
  {
    label: "Enrollment",
    href: "/enrollment",
    icon: IconSchool,
    roles: ["ADMIN", "FACULTY", "STUDENT"],
  },
  {
    label: "Weekly Schedule",
    href: "/schedule",
    icon: IconCalendarEvent,
    roles: ["ADMIN", "FACULTY", "STUDENT"],
  },
  {
    label: "Gradebook",
    href: "/grades",
    icon: IconClipboardCheck,
    roles: ["ADMIN", "FACULTY", "STUDENT"],
  },
  {
    label: "Transcripts",
    href: "/transcripts",
    icon: IconFileCertificate,
    roles: ["ADMIN", "FACULTY", "STUDENT"],
  },
  {
    label: "Attendance",
    href: "/attendance",
    icon: IconChecklist,
    roles: ["ADMIN", "FACULTY", "STUDENT"],
  },
  {
    label: "Tuition & Billing",
    href: "/billing",
    icon: IconReceipt2,
    roles: ["ADMIN", "STUDENT"],
  },
];

const ROLE_LABELS: Record<AuthenticatedUser["role"], string> = {
  ADMIN: "Registrar Admin",
  FACULTY: "Faculty",
  STUDENT: "Student",
};

const ROLE_COLORS: Record<AuthenticatedUser["role"], string> = {
  ADMIN: "oxford",
  FACULTY: "teal",
  STUDENT: "blue",
};

interface AppPortalShellProps {
  user: AuthenticatedUser;
  currentSemester: {
    id: string;
    code: string;
    name: string;
    status: string;
  } | null;
  children: React.ReactNode;
}

export function AppPortalShell({
  user,
  currentSemester,
  children,
}: AppPortalShellProps) {
  const [opened, { toggle, close }] = useDisclosure();
  const pathname = usePathname();
  const router = useRouter();

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const initials =
    `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();

  async function handleLogout() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch {
      notifications.show({
        color: "red",
        title: "Sign out failed",
        message: "Could not clear session. Please refresh and try again.",
      });
    }
  }

  return (
    <AppShell
      header={{ height: 58 }}
      navbar={{ width: 252, breakpoint: "md", collapsed: { mobile: !opened } }}
      padding="lg"
    >
      <AppShell.Header
        style={{
          backgroundColor: "#ffffff",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger
              opened={opened}
              onClick={toggle}
              hiddenFrom="md"
              size="sm"
              aria-label="Toggle navigation"
            />
            <Link
              href="/dashboard"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <UniversityCrest size={28} />
              <Box>
                <Text fw={700} size="sm" lh={1.15} c="oxford.9">
                  Alderbrook University
                </Text>
                <Text size="xs" c="dimmed" lh={1.15}>
                  Academic Information System
                </Text>
              </Box>
            </Link>
          </Group>

          <Group gap="sm" wrap="nowrap">
            {currentSemester && (
              <Badge
                variant="outline"
                color="oxford"
                size="md"
                visibleFrom="sm"
                className="mono-code"
              >
                {currentSemester.name} ·{" "}
                {currentSemester.status.replaceAll("_", " ")}
              </Badge>
            )}

            <Badge color={ROLE_COLORS[user.role]} size="md">
              {ROLE_LABELS[user.role]}
            </Badge>

            <Menu shadow="sm" width={220} position="bottom-end">
              <Menu.Target>
                <Button
                  variant="subtle"
                  color="gray"
                  px="xs"
                  leftSection={
                    <Avatar size={26} radius="sm" color="oxford">
                      {initials}
                    </Avatar>
                  }
                >
                  <Text size="sm" fw={500} visibleFrom="xs">
                    {user.firstName} {user.lastName}
                  </Text>
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>
                  {user.email}
                  {user.studentNumber ? ` · ${user.studentNumber}` : ""}
                  {user.employeeNumber ? ` · ${user.employeeNumber}` : ""}
                </Menu.Label>
                <Menu.Divider />
                <Menu.Item
                  color="red"
                  leftSection={<IconLogout size={15} stroke={1.65} />}
                  onClick={handleLogout}
                >
                  Sign out
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar
        p="sm"
        style={{
          backgroundColor: "var(--surface-sidebar)",
          borderRight: "1px solid var(--border-subtle)",
        }}
      >
        <AppShell.Section grow component={ScrollArea}>
          <Stack gap={4}>
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== "/dashboard" &&
                  pathname.startsWith(`${item.href}/`));
              return (
                <NavLink
                  key={item.href}
                  component={Link}
                  href={item.href}
                  label={item.label}
                  leftSection={<Icon size={17} stroke={1.65} />}
                  active={isActive}
                  onClick={close}
                  variant="filled"
                  styles={{
                    root: {
                      borderRadius: "var(--mantine-radius-sm)",
                      fontWeight: isActive ? 600 : 500,
                      paddingTop: 8,
                      paddingBottom: 8,
                    },
                  }}
                />
              );
            })}
          </Stack>
        </AppShell.Section>

        <AppShell.Section>
          <Divider my="sm" color="gray.3" />
          <Stack gap={4} px={6}>
            <Text size="xs" fw={600} c="dark.7">
              {user.firstName} {user.lastName}
            </Text>
            <Text size="xs" c="dimmed" truncate>
              {user.departmentName ?? "Office of the Registrar"}
            </Text>
            <Button
              mt={6}
              variant="default"
              size="xs"
              fullWidth
              leftSection={<IconLogout size={14} stroke={1.65} />}
              onClick={handleLogout}
            >
              Sign out
            </Button>
          </Stack>
        </AppShell.Section>
      </AppShell.Navbar>

      <AppShell.Main
        style={{
          backgroundColor: "var(--surface-canvas)",
          minHeight: "100vh",
        }}
      >
        <Box maw={1360} mx="auto">
          {children}
        </Box>
      </AppShell.Main>
    </AppShell>
  );
}
