import { DashboardShell } from "@/components/dashboard-shell";
import { WebDashboardProvider } from "@/components/dashboard-providers";

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <WebDashboardProvider>
      <DashboardShell>{children}</DashboardShell>
    </WebDashboardProvider>
  );
}
