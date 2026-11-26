import { requirePageUser } from "@/lib/auth/server";
import { GradesClient } from "@/components/GradesClient";

export default async function GradesPage({
  searchParams,
}: {
  searchParams: Promise<{ sectionId?: string }>;
}) {
  const [user, params] = await Promise.all([requirePageUser(), searchParams]);
  return (
    <GradesClient role={user.role} initialSectionId={params.sectionId ?? null} />
  );
}
