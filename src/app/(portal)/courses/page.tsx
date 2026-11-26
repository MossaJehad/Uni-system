import { requirePageUser } from "@/lib/auth/server";
import { CoursesClient } from "@/components/CoursesClient";

export default async function CoursesPage() {
  const user = await requirePageUser();
  return <CoursesClient role={user.role} />;
}
