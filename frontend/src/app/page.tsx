"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Stethoscope } from "lucide-react";
import { api } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    api.auth
      .me()
      .then((user) => {
        if (!active) return;
        if (user.role === "FACULTY_ADMIN") {
          router.replace("/admin");
        } else {
          router.replace("/student");
        }
      })
      .catch(() => {
        if (!active) return;
        router.replace("/login");
      });

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white px-8 py-7 shadow-sm">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
          <Stethoscope className="h-6 w-6" />
        </div>
        <div className="text-center">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">
            MedCBME Portal
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Verifying encrypted session…
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
          <ShieldCheck className="h-3.5 w-3.5" />
          Argon2id · AES-256-GCM · HttpOnly Session
        </div>
      </div>
    </div>
  );
}
