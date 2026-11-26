import { requirePageUser } from "@/lib/auth/server";
import { DepartmentsClient } from "@/components/DepartmentsClient";

export default async function DepartmentsPage() {
  const user = await requirePageUser();
  return <DepartmentsClient role={user.role} />;
}
