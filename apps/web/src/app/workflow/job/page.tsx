import { AuthGate } from "@/components/auth-gate";
import { ToastProvider } from "@/components/toast-provider";
import { JobWorkspace } from "@/features/tailoring/job-workspace";

export default function WorkflowJobPage() {
  return (
    <ToastProvider>
      <AuthGate>
        <JobWorkspace />
      </AuthGate>
    </ToastProvider>
  );
}
