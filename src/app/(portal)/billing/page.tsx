import { requirePageUser } from "@/lib/auth/server";
import { BillingClient } from "@/components/BillingClient";

export default async function BillingPage() {
  const user = await requirePageUser(["ADMIN", "STUDENT"]);
  return <BillingClient role={user.role} />;
}
