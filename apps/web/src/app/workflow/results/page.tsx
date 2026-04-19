import { AuthGate } from "@/components/auth-gate";
import { ToastProvider } from "@/components/toast-provider";
import { ResultsWorkspace } from "@/features/tailoring/results-workspace";

export default function WorkflowResultsPage() {
  return (
    <ToastProvider>
      <AuthGate>
        <ResultsWorkspace />
      </AuthGate>
    </ToastProvider>
  );
}
