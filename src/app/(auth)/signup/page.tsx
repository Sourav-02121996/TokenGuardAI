import { redirect } from "next/navigation";
import { getUserId } from "@/lib/session";
import { AuthForm } from "@/components/AuthForm";

export default async function SignupPage() {
  if (await getUserId()) redirect("/dashboard");
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-brand-50 px-4 py-12">
      <AuthForm mode="signup" />
    </main>
  );
}
