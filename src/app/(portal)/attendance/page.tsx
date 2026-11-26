import { requirePageUser } from "@/lib/auth/server";
import { AttendanceClient } from "@/components/AttendanceClient";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ sectionId?: string }>;
}) {
  const [user, params] = await Promise.all([requirePageUser(), searchParams]);
  return (
    <AttendanceClient
      role={user.role}
      initialSectionId={params.sectionId ?? null}
    />
  );
}
