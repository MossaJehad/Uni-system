"use client";

import { useCallback, useEffect, useState } from "react";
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
  IconBuilding,
  IconDoor,
  IconEdit,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import type { Role } from "@/generated/prisma/client";
import { apiFetch } from "@/lib/client-api";
import { formatCurrency } from "@/lib/domain/billing";

interface DepartmentRow {
  id: string;
  code: string;
  name: string;
  building: string;
  officeRoom: string;
  budget: number;
  description: string | null;
  _count: { students: number; faculty: number; courses: number };
}

interface RoomRow {
  id: string;
  code: string;
  building: string;
  roomNumber: string;
  capacity: number;
  roomType: "LECTURE_HALL" | "CLASSROOM" | "LAB" | "SEMINAR" | "AUDITORIUM";
  hasProjector: boolean;
  isAccessible: boolean;
  _count: { scheduleSlots: number };
}

export function DepartmentsClient({ role }: { role: Role }) {
  const isAdmin = role === "ADMIN";
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Department Drawer State
  const [deptDrawer, setDeptDrawer] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentRow | null>(null);
  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [deptBuilding, setDeptBuilding] = useState("");
  const [deptOffice, setDeptOffice] = useState("");
  const [deptBudget, setDeptBudget] = useState<number>(500000);
  const [deptDesc, setDeptDesc] = useState("");
  const [savingDept, setSavingDept] = useState(false);

  // Room Drawer State
  const [roomDrawer, setRoomDrawer] = useState(false);
  const [editingRoom, setEditingRoom] = useState<RoomRow | null>(null);
  const [roomCode, setRoomCode] = useState("");
  const [roomBuilding, setRoomBuilding] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [roomCapacity, setRoomCapacity] = useState<number>(30);
  const [roomType, setRoomType] = useState<string>("CLASSROOM");
  const [hasProjector, setHasProjector] = useState(true);
  const [isAccessible, setIsAccessible] = useState(true);
  const [savingRoom, setSavingRoom] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [deptRes, roomRes] = await Promise.all([
        apiFetch<{ departments: DepartmentRow[] }>("/api/departments"),
        apiFetch<{ rooms: RoomRow[] }>("/api/rooms"),
      ]);
      setDepartments(deptRes.departments);
      setRooms(roomRes.rooms);
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Load error",
        message: err instanceof Error ? err.message : "Failed to load data.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openNewDept() {
    setEditingDept(null);
    setDeptCode("");
    setDeptName("");
    setDeptBuilding("");
    setDeptOffice("");
    setDeptBudget(500000);
    setDeptDesc("");
    setDeptDrawer(true);
  }

  function openEditDept(d: DepartmentRow) {
    setEditingDept(d);
    setDeptCode(d.code);
    setDeptName(d.name);
    setDeptBuilding(d.building);
    setDeptOffice(d.officeRoom);
    setDeptBudget(d.budget);
    setDeptDesc(d.description ?? "");
    setDeptDrawer(true);
  }

  async function saveDepartment(e: React.FormEvent) {
    e.preventDefault();
    setSavingDept(true);
    try {
      const payload = {
        code: deptCode,
        name: deptName,
        building: deptBuilding,
        officeRoom: deptOffice,
        budget: Number(deptBudget) || 0,
        description: deptDesc || null,
      };
      if (editingDept) {
        await apiFetch(`/api/departments/${editingDept.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        notifications.show({
          color: "teal",
          title: "Department updated",
          message: `${deptCode.toUpperCase()} — ${deptName} saved.`,
        });
      } else {
        await apiFetch("/api/departments", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notifications.show({
          color: "teal",
          title: "Department created",
          message: `${deptCode.toUpperCase()} — ${deptName} added.`,
        });
      }
      setDeptDrawer(false);
      await loadData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Save failed",
        message: err instanceof Error ? err.message : "Could not save department.",
      });
    } finally {
      setSavingDept(false);
    }
  }

  async function deleteDepartment(d: DepartmentRow) {
    try {
      await apiFetch(`/api/departments/${d.id}`, { method: "DELETE" });
      notifications.show({
        color: "teal",
        title: "Department removed",
        message: `${d.code} deleted.`,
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

  function openNewRoom() {
    setEditingRoom(null);
    setRoomCode("");
    setRoomBuilding("");
    setRoomNumber("");
    setRoomCapacity(30);
    setRoomType("CLASSROOM");
    setHasProjector(true);
    setIsAccessible(true);
    setRoomDrawer(true);
  }

  function openEditRoom(r: RoomRow) {
    setEditingRoom(r);
    setRoomCode(r.code);
    setRoomBuilding(r.building);
    setRoomNumber(r.roomNumber);
    setRoomCapacity(r.capacity);
    setRoomType(r.roomType);
    setHasProjector(r.hasProjector);
    setIsAccessible(r.isAccessible);
    setRoomDrawer(true);
  }

  async function saveRoom(e: React.FormEvent) {
    e.preventDefault();
    setSavingRoom(true);
    try {
      const payload = {
        code: roomCode,
        building: roomBuilding,
        roomNumber,
        capacity: Number(roomCapacity) || 20,
        roomType,
        hasProjector,
        isAccessible,
      };
      if (editingRoom) {
        await apiFetch(`/api/rooms/${editingRoom.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        notifications.show({
          color: "teal",
          title: "Room updated",
          message: `Room ${roomCode.toUpperCase()} updated.`,
        });
      } else {
        await apiFetch("/api/rooms", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notifications.show({
          color: "teal",
          title: "Room added",
          message: `Room ${roomCode.toUpperCase()} created.`,
        });
      }
      setRoomDrawer(false);
      await loadData();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Save failed",
        message: err instanceof Error ? err.message : "Could not save room.",
      });
    } finally {
      setSavingRoom(false);
    }
  }

  async function deleteRoom(r: RoomRow) {
    try {
      await apiFetch(`/api/rooms/${r.id}`, { method: "DELETE" });
      notifications.show({
        color: "teal",
        title: "Room removed",
        message: `Room ${r.code} deleted.`,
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
        <Skeleton height={34} width={260} />
        <Skeleton height={320} />
      </Stack>
    );
  }

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={1}>Departments & Campus Rooms</Title>
          <Text size="sm" c="dimmed" mt={2}>
            Academic units, departmental offices, and instructional facilities
          </Text>
        </div>
        {isAdmin && (
          <Group gap="xs">
            <Button
              variant="default"
              size="sm"
              leftSection={<IconPlus size={15} />}
              onClick={openNewRoom}
            >
              Add Room
            </Button>
            <Button
              size="sm"
              leftSection={<IconPlus size={15} />}
              onClick={openNewDept}
            >
              Add Department
            </Button>
          </Group>
        )}
      </Group>

      <Tabs defaultValue="departments">
        <Tabs.List mb="md">
          <Tabs.Tab
            value="departments"
            leftSection={<IconBuilding size={15} />}
          >
            Departments ({departments.length})
          </Tabs.Tab>
          <Tabs.Tab value="rooms" leftSection={<IconDoor size={15} />}>
            Classrooms & Labs ({rooms.length})
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="departments">
          <Paper p={0} style={{ overflowX: "auto" }}>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Code</Table.Th>
                  <Table.Th>Department</Table.Th>
                  <Table.Th>Location</Table.Th>
                  {isAdmin && <Table.Th ta="right">Annual Budget</Table.Th>}
                  <Table.Th ta="right">Faculty</Table.Th>
                  <Table.Th ta="right">Students</Table.Th>
                  <Table.Th ta="right">Courses</Table.Th>
                  {isAdmin && <Table.Th ta="right">Actions</Table.Th>}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {departments.map((d) => (
                  <Table.Tr key={d.id}>
                    <Table.Td className="mono-code" fw={600}>
                      {d.code}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={600}>
                        {d.name}
                      </Text>
                      {d.description && (
                        <Text size="xs" c="dimmed" maw={380} lineClamp={1}>
                          {d.description}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{d.building}</Text>
                      <Text size="xs" c="dimmed" className="mono-code">
                        Office {d.officeRoom}
                      </Text>
                    </Table.Td>
                    {isAdmin && (
                      <Table.Td ta="right" className="mono-code">
                        {formatCurrency(d.budget)}
                      </Table.Td>
                    )}
                    <Table.Td ta="right" className="tabular">
                      {d._count.faculty}
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {d._count.students}
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {d._count.courses}
                    </Table.Td>
                    {isAdmin && (
                      <Table.Td ta="right">
                        <Group gap={4} justify="flex-end" wrap="nowrap">
                          <Tooltip label="Edit department">
                            <ActionIcon
                              variant="subtle"
                              onClick={() => openEditDept(d)}
                              aria-label={`Edit ${d.name}`}
                            >
                              <IconEdit size={16} />
                            </ActionIcon>
                          </Tooltip>
                          <Tooltip label="Delete department">
                            <ActionIcon
                              variant="subtle"
                              color="red"
                              onClick={() => deleteDepartment(d)}
                              aria-label={`Delete ${d.name}`}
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
        </Tabs.Panel>

        <Tabs.Panel value="rooms">
          <Paper p={0} style={{ overflowX: "auto" }}>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Room Code</Table.Th>
                  <Table.Th>Building</Table.Th>
                  <Table.Th>Type</Table.Th>
                  <Table.Th ta="right">Capacity</Table.Th>
                  <Table.Th>Facilities</Table.Th>
                  <Table.Th ta="right">Scheduled Slots</Table.Th>
                  {isAdmin && <Table.Th ta="right">Actions</Table.Th>}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rooms.map((r) => (
                  <Table.Tr key={r.id}>
                    <Table.Td className="mono-code" fw={600}>
                      {r.code}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{r.building}</Text>
                      <Text size="xs" c="dimmed">
                        Room {r.roomNumber}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge color="oxford">
                        {r.roomType.replaceAll("_", " ")}
                      </Badge>
                    </Table.Td>
                    <Table.Td ta="right" className="tabular" fw={500}>
                      {r.capacity} seats
                    </Table.Td>
                    <Table.Td>
                      <Group gap={6}>
                        {r.hasProjector && (
                          <Badge color="gray" variant="outline">
                            AV / Projector
                          </Badge>
                        )}
                        {r.isAccessible && (
                          <Badge color="teal" variant="outline">
                            ADA Accessible
                          </Badge>
                        )}
                      </Group>
                    </Table.Td>
                    <Table.Td ta="right" className="tabular">
                      {r._count.scheduleSlots}
                    </Table.Td>
                    {isAdmin && (
                      <Table.Td ta="right">
                        <Group gap={4} justify="flex-end" wrap="nowrap">
                          <ActionIcon
                            variant="subtle"
                            onClick={() => openEditRoom(r)}
                            aria-label={`Edit ${r.code}`}
                          >
                            <IconEdit size={16} />
                          </ActionIcon>
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            onClick={() => deleteRoom(r)}
                            aria-label={`Delete ${r.code}`}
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

      <Drawer
        opened={deptDrawer}
        onClose={() => setDeptDrawer(false)}
        title={editingDept ? "Edit Department" : "Create Department"}
      >
        <form onSubmit={saveDepartment}>
          <Stack gap="md">
            <TextInput
              label="Department Code"
              placeholder="PHYS"
              value={deptCode}
              onChange={(e) => setDeptCode(e.currentTarget.value)}
              required
            />
            <TextInput
              label="Department Name"
              placeholder="Physics & Astronomy"
              value={deptName}
              onChange={(e) => setDeptName(e.currentTarget.value)}
              required
            />
            <TextInput
              label="Building"
              placeholder="Maxwell Science Hall"
              value={deptBuilding}
              onChange={(e) => setDeptBuilding(e.currentTarget.value)}
              required
            />
            <TextInput
              label="Office Room"
              placeholder="PHY-200"
              value={deptOffice}
              onChange={(e) => setDeptOffice(e.currentTarget.value)}
              required
            />
            <NumberInput
              label="Annual Budget (USD)"
              value={deptBudget}
              onChange={(v) => setDeptBudget(Number(v) || 0)}
              min={0}
              prefix="$"
              thousandSeparator=","
            />
            <Textarea
              label="Description"
              value={deptDesc}
              onChange={(e) => setDeptDesc(e.currentTarget.value)}
              rows={3}
            />
            <Group justify="flex-end" mt="sm">
              <Button variant="default" onClick={() => setDeptDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingDept}>
                {editingDept ? "Save Changes" : "Create Department"}
              </Button>
            </Group>
          </Stack>
        </form>
      </Drawer>

      <Drawer
        opened={roomDrawer}
        onClose={() => setRoomDrawer(false)}
        title={editingRoom ? "Edit Room" : "Add Campus Room"}
      >
        <form onSubmit={saveRoom}>
          <Stack gap="md">
            <TextInput
              label="Room Code"
              placeholder="ENG-210"
              value={roomCode}
              onChange={(e) => setRoomCode(e.currentTarget.value)}
              required
            />
            <TextInput
              label="Building"
              placeholder="Turing Engineering Hall"
              value={roomBuilding}
              onChange={(e) => setRoomBuilding(e.currentTarget.value)}
              required
            />
            <TextInput
              label="Room Number"
              placeholder="210"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.currentTarget.value)}
              required
            />
            <NumberInput
              label="Seating Capacity"
              value={roomCapacity}
              onChange={(v) => setRoomCapacity(Number(v) || 20)}
              min={4}
              max={1000}
              required
            />
            <Select
              label="Room Type"
              value={roomType}
              onChange={(v) => setRoomType(v ?? "CLASSROOM")}
              data={[
                { value: "LECTURE_HALL", label: "Lecture Hall" },
                { value: "CLASSROOM", label: "Classroom" },
                { value: "LAB", label: "Laboratory" },
                { value: "SEMINAR", label: "Seminar Room" },
                { value: "AUDITORIUM", label: "Auditorium" },
              ]}
            />
            <Switch
              label="Equipped with AV / Projector"
              checked={hasProjector}
              onChange={(e) => setHasProjector(e.currentTarget.checked)}
            />
            <Switch
              label="Wheelchair / ADA Accessible"
              checked={isAccessible}
              onChange={(e) => setIsAccessible(e.currentTarget.checked)}
            />
            <Group justify="flex-end" mt="sm">
              <Button variant="default" onClick={() => setRoomDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingRoom}>
                {editingRoom ? "Save Changes" : "Add Room"}
              </Button>
            </Group>
          </Stack>
        </form>
      </Drawer>
    </Stack>
  );
}
