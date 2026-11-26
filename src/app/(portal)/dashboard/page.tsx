import { requirePageUser } from "@/lib/auth/server";
import { DashboardClient } from "@/components/DashboardClient";

export default async function DashboardPage() {
  const user = await requirePageUser();
  return <DashboardClient user={user} />;
}
