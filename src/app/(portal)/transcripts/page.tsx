import { requirePageUser } from "@/lib/auth/server";
import { TranscriptsClient } from "@/components/TranscriptsClient";

export default async function TranscriptsPage({
  searchParams,
}: {
  searchParams: Promise<{ studentId?: string }>;
}) {
  const [user, params] = await Promise.all([requirePageUser(), searchParams]);
  return (
    <TranscriptsClient
      user={user}
      initialStudentId={
        params.studentId ??
        (user.role === "STUDENT" ? user.studentProfileId : null)
      }
    />
  );
}
