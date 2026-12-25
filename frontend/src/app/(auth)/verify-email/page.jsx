import { Suspense } from "react";
import Verification from "./verification";
import { AuthScreen } from "../_auth/appearance";
import { Skeleton } from "../../../components/ui/feedback";

export const metadata = { title: "Verify your email" };

export default function VerifyEmailPage() {
  return <Suspense fallback={<AuthScreen title="Verify your email"><Skeleton /></AuthScreen>}><Verification /></Suspense>;
}
