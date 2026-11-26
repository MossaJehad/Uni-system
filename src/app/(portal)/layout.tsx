import { requirePageUser } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { AppPortalShell } from "@/components/AppPortalShell";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageUser();
  const currentSemester = await prisma.semester.findFirst({
    where: { isCurrent: true },
    orderBy: { startDate: "desc" },
    select: { id: true, code: true, name: true, status: true },
  });

  return (
    <AppPortalShell user={user} currentSemester={currentSemester}>
      {children}
    </AppPortalShell>
  );
}
