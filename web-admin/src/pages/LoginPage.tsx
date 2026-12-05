import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Loader2, ShieldCheck, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError, api } from "@/lib/api";
import { LoginSchema, type LoginFormValues } from "@/lib/schemas";
import { isAdminRole } from "@/lib/types";

export function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(LoginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  async function performLogin(values: LoginFormValues) {
    setServerError(null);
    try {
      const user = await api.auth.login(values);
      queryClient.setQueryData(["auth", "me"], user);
      if (!isAdminRole(user.role)) {
        await navigate({ to: "/student" });
        return;
      }
      await navigate({ to: "/" });
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.detail);
      } else {
        setServerError("Unable to reach authentication service.");
      }
    }
  }

  async function handleDemoFacultyLogin() {
    const demoCreds: LoginFormValues = {
      email: "dr.mehta@medcbme.edu",
      password: "MedCBME@2026",
    };
    setValue("email", demoCreds.email);
    setValue("password", demoCreds.password);
    await performLogin(demoCreds);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-white shadow-xs">
            <Stethoscope className="h-5 w-5 text-zinc-950" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-950">
            MedCBME Governance Portal
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            NMC CBME 2024–2026 • Dean, HOD &amp; Faculty Administration
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Institutional Sign In</CardTitle>
            <CardDescription>
              Authenticate via JWT Bearer or secure session cookie (Argon2id verified)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {serverError && (
              <div
                role="alert"
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {serverError}
              </div>
            )}

            <form
              onSubmit={handleSubmit(performLogin)}
              className="space-y-3.5"
              noValidate
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="block text-xs font-medium text-zinc-700"
                >
                  Institutional Email
                </label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="dr.mehta@medcbme.edu"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-[11px] text-rose-600">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="password"
                  className="block text-xs font-medium text-zinc-700"
                >
                  Password
                </label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-[11px] text-rose-600">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={isSubmitting}
              >
                {isSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Sign In to Admin Console
              </Button>
            </form>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-zinc-200" />
              </div>
              <div className="relative flex justify-center text-[11px] uppercase">
                <span className="bg-white px-2 text-zinc-400">
                  Quick Evaluation Access
                </span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full justify-between"
              disabled={isSubmitting}
              onClick={handleDemoFacultyLogin}
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-zinc-700" />
                Demo Faculty Login (Dr. Mehta)
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                dr.mehta@medcbme.edu
              </span>
            </Button>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between px-1 text-xs text-zinc-500">
          <span>Allowed Roles: DEAN_ADMIN, HOD, FACULTY</span>
          <Link
            to="/student"
            className="font-medium text-zinc-700 underline-offset-4 hover:text-zinc-950 hover:underline"
          >
            Student Portal →
          </Link>
        </div>
      </div>
    </div>
  );
}
