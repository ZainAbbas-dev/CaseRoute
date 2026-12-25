import { Suspense } from "react";
import SignUp from "./sign-up";
import { AuthScreen } from "../_auth/appearance";
import { Skeleton } from "../../../components/ui/feedback";

export const metadata = { title: "Create an account" };

export default function SignupPage() {
  return (
    <Suspense fallback={<AuthScreen title="Create your account" wide><Skeleton lines={6} /></AuthScreen>}>
      <SignUp />
    </Suspense>
  );
}
