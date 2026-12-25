import { Suspense } from "react";
import ResetPassword from "./reset-password";
import { AuthScreen } from "../_auth/appearance";
import { Skeleton } from "../../../components/ui/feedback";

export const metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthScreen title="Choose a new password"><Skeleton /></AuthScreen>}>
      <ResetPassword />
    </Suspense>
  );
}
