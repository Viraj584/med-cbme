"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Stethoscope } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  AlertBanner,
  Button,
  EncryptionBadge,
  FieldLabel,
  Input,
  SegmentedTabs,
  Select,
  StatusBadge,
  Surface,
  type SemanticTone,
} from "@/components/ui";

interface DemoAccount {
  name: string;
  roleLabel: string;
  tone: SemanticTone;
  email: string;
  password: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    name: "Dr. Mehta",
    roleLabel: "Faculty Admin",
    tone: "neutral",
    email: "dr.mehta@medcbme.edu",
    password: "MedCBME@2026",
  },
  {
    name: "Aarav Patel",
    roleLabel: "Competent",
    tone: "success",
    email: "aarav.patel@medcbme.edu",
    password: "MedCBME@2026",
  },
  {
    name: "Rohan Verma",
    roleLabel: "At-Risk",
    tone: "warning",
    email: "rohan.verma@medcbme.edu",
    password: "MedCBME@2026",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [phase, setPhase] = useState("Phase III Part 1");
  const [loading, setLoading] = useState(false);
  const [demoLoadingEmail, setDemoLoadingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function executeLogin(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    try {
      const user = await api.auth.login({
        email: targetEmail.trim(),
        password: targetPassword,
      });
      if (user.role === "FACULTY_ADMIN") {
        router.push("/admin");
      } else {
        router.push("/student");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError("Unable to sign in. Please verify backend connectivity.");
      }
    } finally {
      setLoading(false);
      setDemoLoadingEmail(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode === "login") {
      await executeLogin(email, password);
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const user = await api.auth.register({
        email: email.trim(),
        password,
        full_name: fullName.trim(),
        roll_number: rollNumber.trim() || undefined,
        phase: phase.trim() || undefined,
        role: "STUDENT",
      });
      if (user.role === "FACULTY_ADMIN") {
        router.push("/admin");
      } else {
        router.push("/student");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError("Registration failed. Please check your inputs.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoClick(account: DemoAccount) {
    setMode("login");
    setEmail(account.email);
    setPassword(account.password);
    setDemoLoadingEmail(account.email);
    await executeLogin(account.email, account.password);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 py-12 text-zinc-900 antialiased">
      <div className="w-full max-w-md space-y-5">
        {/* Crisp Minimal Title */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-900 text-white">
              <Stethoscope className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900">
                MedCBME
              </h1>
              <p className="text-xs text-zinc-500">
                NMC CBME &amp; NExT Clinical Portal
              </p>
            </div>
          </div>
          <EncryptionBadge label="AES-256-GCM" />
        </div>

        {/* Main Auth Surface */}
        <Surface className="p-6">
          <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">
                {mode === "login" ? "Sign in" : "Create student account"}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                {mode === "login"
                  ? "Use institutional credentials"
                  : "Register for diagnostic evaluation"}
              </p>
            </div>
            <SegmentedTabs
              value={mode}
              onChange={(next) => {
                setMode(next);
                setError(null);
              }}
              tabs={[
                { id: "login", label: "Sign In" },
                { id: "register", label: "Register" },
              ]}
            />
          </div>

          {error && (
            <div className="mt-4">
              <AlertBanner tone="danger" message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === "register" && (
              <>
                <div>
                  <FieldLabel htmlFor="full-name">Full Name</FieldLabel>
                  <Input
                    id="full-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ananya Sharma"
                    className="mt-1.5"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="roll-number">Roll Number</FieldLabel>
                    <Input
                      id="roll-number"
                      type="text"
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      placeholder="CBME-2023-042"
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="phase">MBBS Phase</FieldLabel>
                    <Select
                      id="phase"
                      value={phase}
                      onChange={(e) => setPhase(e.target.value)}
                      className="mt-1.5"
                    >
                      <option value="Phase I">Phase I</option>
                      <option value="Phase II">Phase II</option>
                      <option value="Phase III Part 1">Phase III Part 1</option>
                      <option value="Phase III Part 2">Phase III Part 2</option>
                    </Select>
                  </div>
                </div>
              </>
            )}

            <div>
              <FieldLabel htmlFor="email">Institutional Email</FieldLabel>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@medcbme.edu"
                className="mt-1.5"
              />
            </div>

            <div>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input
                id="password"
                type="password"
                required
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="mt-1.5"
              />
            </div>

            <Button type="submit" disabled={loading} className="w-full">
              {mode === "login"
                ? loading && !demoLoadingEmail
                  ? "Signing in…"
                  : "Sign In"
                : loading
                  ? "Creating account…"
                  : "Create Student Account"}
            </Button>
          </form>
        </Surface>

        {/* Compact One-Click Demo Accounts */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Quick Demo Access
            </span>
            <span className="font-mono-clinical text-[11px] text-zinc-400">
              One-click sign in
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {DEMO_ACCOUNTS.map((acc) => {
              const isBusy = loading && demoLoadingEmail === acc.email;
              return (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoClick(acc)}
                  className="flex flex-col items-start gap-1.5 rounded-xl border border-zinc-200/90 bg-white px-3 py-2.5 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="text-xs font-semibold text-zinc-900">
                    {isBusy ? "Signing in…" : acc.name}
                  </span>
                  <StatusBadge tone={acc.tone}>{acc.roleLabel}</StatusBadge>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
