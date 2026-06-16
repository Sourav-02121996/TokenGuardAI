"use client";

import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { loginAction, signupAction, type AuthState } from "@/app/(auth)/actions";

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary w-full" disabled={pending}>
      {pending ? "Please wait…" : label}
    </button>
  );
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const action = mode === "login" ? loginAction : signupAction;
  const [state, formAction] = useFormState<AuthState, FormData>(action, {});

  return (
    <div className="w-full max-w-md">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold text-white">
          TG
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">TokenGuard AI</h1>
        <p className="mt-1 text-sm text-slate-500">AI usage governance &amp; budget control</p>
      </div>

      <div className="card card-pad">
        <h2 className="mb-1 text-lg font-semibold text-slate-900">
          {mode === "login" ? "Sign in to your account" : "Create your account"}
        </h2>
        <p className="mb-5 text-sm text-slate-500">
          {mode === "login"
            ? "Welcome back. Enter your credentials to continue."
            : "Start tracking and controlling AI usage in minutes."}
        </p>

        <form action={formAction} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="label" htmlFor="name">Full name</label>
              <input id="name" name="name" className="input" placeholder="Ada Lovelace" required />
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" className="input" placeholder="you@company.com" required />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" className="input" placeholder="••••••••" required />
          </div>

          {state?.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 ring-1 ring-inset ring-red-200">
              {state.error}
            </p>
          )}

          <SubmitButton label={mode === "login" ? "Sign in" : "Create account"} />
        </form>

        {mode === "login" && (
          <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
            Demo account: <span className="font-medium text-slate-700">demo@tokenguard.ai</span> /{" "}
            <span className="font-medium text-slate-700">password123</span>
          </p>
        )}
      </div>

      <p className="mt-4 text-center text-sm text-slate-500">
        {mode === "login" ? (
          <>Don&apos;t have an account?{" "}
            <Link href="/signup" className="font-semibold text-brand-600 hover:text-brand-700">Sign up</Link>
          </>
        ) : (
          <>Already have an account?{" "}
            <Link href="/login" className="font-semibold text-brand-600 hover:text-brand-700">Sign in</Link>
          </>
        )}
      </p>
    </div>
  );
}
