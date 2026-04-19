import { AuthGate } from "@/components/auth-gate";
import { ToastProvider } from "@/components/toast-provider";
import { DashboardWorkspace } from "@/features/tailoring/dashboard-workspace";

export default function HomePage() {
  return (
    <ToastProvider>
      <AuthGate>
        <DashboardWorkspace />
      </AuthGate>
    </ToastProvider>
  );
}
