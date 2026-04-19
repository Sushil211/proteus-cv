import { AuthGate } from "@/components/auth-gate";
import { ToastProvider } from "@/components/toast-provider";
import { ProfileWorkspace } from "@/features/profile/profile-workspace";

export default function ProfilePage() {
  return (
    <ToastProvider>
      <AuthGate>
        <ProfileWorkspace />
      </AuthGate>
    </ToastProvider>
  );
}
