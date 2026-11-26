import { requirePageUser } from "@/lib/auth/server";
import { EnrollmentClient } from "@/components/EnrollmentClient";

export default async function EnrollmentPage() {
  const user = await requirePageUser();
  return <EnrollmentClient user={user} />;
}
