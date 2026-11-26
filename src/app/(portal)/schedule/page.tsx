import { requirePageUser } from "@/lib/auth/server";
import { ScheduleClient } from "@/components/ScheduleClient";

export default async function SchedulePage() {
  const user = await requirePageUser();
  return <ScheduleClient role={user.role} />;
}
