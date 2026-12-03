import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { AlertTriangle, CheckCircle2, Lock, X } from "lucide-react";
import type { AttendanceStatus, CompetencyVerdict } from "@/lib/types";

export type SemanticTone = "success" | "warning" | "danger" | "neutral";

const TONE_CLASSES: Record<SemanticTone, string> = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  danger: "bg-rose-50 text-rose-700 border-rose-200",
  neutral: "bg-zinc-100 text-zinc-600 border-zinc-200",
};

const TONE_DOT_CLASSES: Record<SemanticTone, string> = {
  success: "bg-emerald-600",
  warning: "bg-amber-500",
  danger: "bg-rose-600",
  neutral: "bg-zinc-400",
};

const TONE_BAR_CLASSES: Record<SemanticTone, string> = {
  success: "bg-emerald-600",
  warning: "bg-amber-500",
  danger: "bg-rose-600",
  neutral: "bg-zinc-900",
};

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function getVerdictTone(
  verdict?: CompetencyVerdict | string | null
): SemanticTone {
  switch (verdict) {
    case "COMPETENT":
      return "success";
    case "NEEDS_REMEDIATION":
      return "warning";
    case "NOT_COMPETENT":
      return "danger";
    default:
      return "neutral";
  }
}

export function getAttendanceTone(
  status?: AttendanceStatus | string | null
): SemanticTone {
  switch (status) {
    case "ELIGIBLE":
      return "success";
    case "REMEDIAL_REQUIRED":
      return "warning";
    case "DETAINED":
      return "danger";
    default:
      return "neutral";
  }
}

export function getRiskTone(risk?: string | null): SemanticTone {
  switch ((risk || "").toUpperCase()) {
    case "LOW":
      return "success";
    case "MEDIUM":
    case "MODERATE":
      return "warning";
    case "HIGH":
    case "DETAINED":
      return "danger";
    default:
      return "neutral";
  }
}

export function Surface({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-zinc-200/90 bg-white",
        className
      )}
    >
      {children}
    </div>
  );
}

export function StatusBadge({
  children,
  tone = "neutral",
  dot = false,
  className,
}: {
  children: ReactNode;
  tone?: SemanticTone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight",
        TONE_CLASSES[tone],
        className
      )}
    >
      {dot && (
        <span className={cn("h-1.5 w-1.5 rounded-full", TONE_DOT_CLASSES[tone])} />
      )}
      {children}
    </span>
  );
}

export function EncryptionBadge({
  label = "AES-256-GCM",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600",
        className
      )}
    >
      <Lock className="h-3 w-3 text-zinc-500" />
      <span>{label}</span>
    </span>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
}) {
  const variantClass =
    variant === "primary"
      ? "bg-zinc-900 text-white hover:bg-zinc-800"
      : variant === "secondary"
        ? "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900";

  const sizeClass =
    size === "sm"
      ? variant === "secondary"
        ? "px-3 py-1.5 text-xs"
        : "px-3 py-1.5 text-xs"
      : variant === "secondary"
        ? "px-3.5 py-2 text-sm"
        : "px-4 py-2 text-sm";

  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variantClass,
        sizeClass,
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export interface TabOption<T extends string> {
  id: T;
  label: string;
  badge?: string | number;
}

export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: TabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-zinc-100 p-1",
        className
      )}
    >
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
              active
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-500 hover:text-zinc-900"
            )}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={cn(
                  "tabular-nums rounded px-1.5 py-0.2 text-[11px]",
                  active
                    ? "bg-zinc-100 text-zinc-700"
                    : "bg-zinc-200/70 text-zinc-600"
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const inputBaseClass =
  "w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none";

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputBaseClass, className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputBaseClass, className)} {...props} />;
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(inputBaseClass, className)} {...props}>
      {children}
    </select>
  );
}

export function FieldLabel({
  htmlFor,
  children,
  className,
}: {
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn("block text-xs font-medium text-zinc-700", className)}
    >
      {children}
    </label>
  );
}

export function ProgressBar({
  value,
  tone = "neutral",
  className,
}: {
  value: number;
  tone?: SemanticTone;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-zinc-100",
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300",
          TONE_BAR_CLASSES[tone]
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function AlertBanner({
  tone,
  message,
  onDismiss,
}: {
  tone: "danger" | "success" | "warning";
  message: string;
  onDismiss?: () => void;
}) {
  const Icon = tone === "success" ? CheckCircle2 : AlertTriangle;
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs",
        TONE_CLASSES[tone]
      )}
    >
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded p-1 hover:bg-black/5"
          aria-label="Dismiss message"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
