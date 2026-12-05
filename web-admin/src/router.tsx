import { QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link,
  Outlet,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import {
  BookOpenCheck,
  ExternalLink,
  FileSearch,
  LayoutDashboard,
  LogOut,
  ShieldAlert,
  Stethoscope,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { api } from "@/lib/api";
import { isAdminRole, type UserProfile } from "@/lib/types";
import { AuditPage } from "@/pages/AuditPage";
import { CasesPage } from "@/pages/CasesPage";
import { LoginPage } from "@/pages/LoginPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { StudentsPage } from "@/pages/StudentsPage";

export interface RouterContext {
  queryClient: QueryClient;
}

export interface StudentsSearch {
  phase?: string;
  status?: string;
  search?: string;
}

async function fetchCurrentUserSafe(
  queryClient: QueryClient
): Promise<UserProfile | null> {
  try {
    return await queryClient.ensureQueryData({
      queryKey: ["auth", "me"],
      queryFn: () => api.auth.me(),
      staleTime: 30_000,
    });
  } catch {
    return null;
  }
}

async function requireAdminSession(
  queryClient: QueryClient
): Promise<UserProfile> {
  const user = await fetchCurrentUserSafe(queryClient);
  if (!user) {
    throw redirect({ to: "/login" });
  }
  if (!isAdminRole(user.role)) {
    throw redirect({ to: "/student" });
  }
  return user;
}

function AdminShell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const authQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api.auth.me(),
    staleTime: 30_000,
  });

  async function handleLogout() {
    await api.auth.logout();
    queryClient.removeQueries({ queryKey: ["auth", "me"] });
    queryClient.clear();
    await navigate({ to: "/login" });
  }

  const user = authQuery.data;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              to="/"
              className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-950"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-zinc-950 text-white">
                <Stethoscope className="h-4 w-4" />
              </span>
              <span>MedCBME</span>
              <span className="hidden text-xs font-normal text-zinc-400 sm:inline">
                / Admin Governance
              </span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex">
              <Link
                to="/"
                activeOptions={{ exact: true }}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
                activeProps={{
                  className:
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium bg-zinc-950 text-white",
                }}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Overview
              </Link>

              <Link
                to="/students"
                search={{}}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
                activeProps={{
                  className:
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium bg-zinc-950 text-white",
                }}
              >
                <Users className="h-3.5 w-3.5" />
                Students
              </Link>

              <Link
                to="/cases"
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
                activeProps={{
                  className:
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium bg-zinc-950 text-white",
                }}
              >
                <BookOpenCheck className="h-3.5 w-3.5" />
                Cases &amp; Rubrics
              </Link>

              <Link
                to="/audit"
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
                activeProps={{
                  className:
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium bg-zinc-950 text-white",
                }}
              >
                <FileSearch className="h-3.5 w-3.5" />
                Audit Log
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/student"
              className="hidden items-center gap-1 text-xs text-zinc-500 hover:text-zinc-950 lg:inline-flex"
            >
              Student Portal
              <ExternalLink className="h-3 w-3" />
            </Link>

            {user && (
              <div className="hidden items-center gap-2 border-l border-zinc-200 pl-3 sm:flex">
                <div className="text-right leading-tight">
                  <p className="text-xs font-medium text-zinc-950">
                    {user.full_name}
                  </p>
                  <p className="font-mono text-[10px] text-zinc-500">
                    {user.email}
                  </p>
                </div>
                <Badge variant="outline">{user.role}</Badge>
              </div>
            )}

            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-zinc-100 px-4 py-1.5 md:hidden">
          <Link
            to="/"
            activeOptions={{ exact: true }}
            className="rounded px-2.5 py-1 text-xs text-zinc-600"
            activeProps={{
              className: "rounded px-2.5 py-1 text-xs bg-zinc-950 text-white",
            }}
          >
            Overview
          </Link>
          <Link
            to="/students"
            search={{}}
            className="rounded px-2.5 py-1 text-xs text-zinc-600"
            activeProps={{
              className: "rounded px-2.5 py-1 text-xs bg-zinc-950 text-white",
            }}
          >
            Students
          </Link>
          <Link
            to="/cases"
            className="rounded px-2.5 py-1 text-xs text-zinc-600"
            activeProps={{
              className: "rounded px-2.5 py-1 text-xs bg-zinc-950 text-white",
            }}
          >
            Cases
          </Link>
          <Link
            to="/audit"
            className="rounded px-2.5 py-1 text-xs text-zinc-600"
            activeProps={{
              className: "rounded px-2.5 py-1 text-xs bg-zinc-950 text-white",
            }}
          >
            Audit
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

function StudentFallbackPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const studentPortalUrl =
    import.meta.env.VITE_STUDENT_PORTAL_URL || "http://localhost:3000/student";

  async function handleSwitchAccount() {
    await api.auth.logout();
    queryClient.removeQueries({ queryKey: ["auth", "me"] });
    queryClient.clear();
    await navigate({ to: "/login" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-1 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <CardTitle>Student Portal Redirect</CardTitle>
          </div>
          <CardDescription>
            This console is restricted to DEAN_ADMIN, HOD, and FACULTY roles.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs text-zinc-600">
          <p>
            If you are an MBBS student accessing your clinical case logbook,
            75%/80% attendance rings, or NExT readiness score, continue to the
            Student Portal or Android app.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <a href={studentPortalUrl} className="flex-1">
              <Button className="w-full">
                Open Student Portal
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </a>
            <Button
              variant="outline"
              className="flex-1"
              onClick={handleSwitchAccount}
            >
              Sign In as Faculty
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => <Outlet />,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  beforeLoad: async ({ context }) => {
    const user = await fetchCurrentUserSafe(context.queryClient);
    if (user && isAdminRole(user.role)) {
      throw redirect({ to: "/" });
    }
  },
  component: LoginPage,
});

const studentFallbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/student",
  component: StudentFallbackPage,
});

const adminLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "_admin",
  beforeLoad: async ({ context }) => {
    await requireAdminSession(context.queryClient);
  },
  component: AdminShell,
});

const overviewRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: "/",
  component: OverviewPage,
});

const studentsRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: "/students",
  validateSearch: (search: Record<string, unknown>): StudentsSearch => ({
    phase:
      typeof search.phase === "string" && search.phase.trim()
        ? search.phase
        : undefined,
    status:
      typeof search.status === "string" && search.status.trim()
        ? search.status
        : undefined,
    search:
      typeof search.search === "string" && search.search.trim()
        ? search.search
        : undefined,
  }),
  component: StudentsPage,
});

const casesRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: "/cases",
  component: CasesPage,
});

const auditRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: "/audit",
  component: AuditPage,
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  studentFallbackRoute,
  adminLayoutRoute.addChildren([
    overviewRoute,
    studentsRoute,
    casesRoute,
    auditRoute,
  ]),
]);

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
