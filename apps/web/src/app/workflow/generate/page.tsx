import { AuthGate } from "@/components/auth-gate";
import { ToastProvider } from "@/components/toast-provider";
import { GenerateWorkspace } from "@/features/tailoring/generate-workspace";

export default function WorkflowGeneratePage() {
  return (
    <ToastProvider>
      <AuthGate>
        <GenerateWorkspace />
      </AuthGate>
    </ToastProvider>
  );
}
