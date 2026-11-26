import { requirePageUser } from "@/lib/auth/server";
import { PeopleClient } from "@/components/PeopleClient";

export default async function PeoplePage() {
  const user = await requirePageUser(["ADMIN", "FACULTY"]);
  return <PeopleClient role={user.role} />;
}
