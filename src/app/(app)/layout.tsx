import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Sidebar } from "@/components/Sidebar";
import { GatewayBanner } from "@/components/GatewayBanner";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  const [alertCount, settings] = await Promise.all([
    prisma.alert.count({ where: { userId: user.id, status: "NEW" } }),
    prisma.userSettings.findUnique({ where: { userId: user.id } }),
  ]);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={{ name: user.name, email: user.email }} alertCount={alertCount} />
      <main className="flex-1 lg:ml-0">
        <GatewayBanner status={settings?.gatewayStatus ?? "OPERATIONAL"} />
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
