import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/api";
import type { AuditLogEntry } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

const columnHelper = createColumnHelper<AuditLogEntry>();

function actionBadgeVariant(
  action: string
): "success" | "warning" | "danger" | "neutral" {
  const upper = action.toUpperCase();
  if (upper.includes("FAIL") || upper.includes("DENIED") || upper.includes("DETAIN")) {
    return "danger";
  }
  if (upper.includes("OVERRIDE") || upper.includes("RETRAIN")) {
    return "warning";
  }
  if (upper.includes("LOGIN") || upper.includes("CREATED") || upper.includes("UPSERT")) {
    return "success";
  }
  return "neutral";
}

export function AuditPage() {
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [sorting, setSorting] = useState<SortingState>([
    { id: "timestamp", desc: true },
  ]);

  const auditQuery = useQuery({
    queryKey: ["admin", "audit"],
    queryFn: () => api.admin.getAuditLogs(200),
  });

  const logs = auditQuery.data || [];

  const uniqueActions = useMemo(() => {
    const set = new Set<string>();
    for (const row of logs) {
      if (row.action) set.add(row.action);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (actionFilter !== "ALL" && entry.action !== actionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (entry.actor_email || "").toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        (entry.ip_address || "").toLowerCase().includes(q)
      );
    });
  }, [logs, actionFilter, search]);

  const columns = useMemo(
    () => [
      columnHelper.accessor("timestamp", {
        header: "Timestamp",
        cell: (info) => (
          <span className="font-mono text-[11px] text-zinc-600 whitespace-nowrap tabular-nums">
            {formatDateTime(info.getValue())}
          </span>
        ),
      }),
      columnHelper.accessor("action", {
        header: "Action",
        cell: (info) => (
          <Badge variant={actionBadgeVariant(info.getValue())}>
            {info.getValue()}
          </Badge>
        ),
      }),
      columnHelper.accessor("actor_email", {
        header: "Actor",
        cell: (info) => (
          <span className="text-xs font-medium text-zinc-900">
            {info.getValue() || "system"}
          </span>
        ),
      }),
      columnHelper.accessor("target", {
        header: "Target",
        cell: (info) => (
          <span className="font-mono text-[11px] text-zinc-700">
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor("details", {
        header: "Payload / Metadata",
        enableSorting: false,
        cell: (info) => (
          <span className="block max-w-md truncate font-mono text-[11px] text-zinc-500">
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor("ip_address", {
        header: "IP",
        cell: (info) => (
          <span className="font-mono text-[11px] text-zinc-500">
            {info.getValue() || "—"}
          </span>
        ),
      }),
    ],
    []
  );

  const table = useReactTable({
    data: filteredLogs,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 15 },
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
            Append-Only Security &amp; Academic Audit Log
          </h1>
          <p className="text-xs text-zinc-500">
            Immutable trail of authentication, encrypted submission decrypts, marks, attendance gates, and faculty Ed25519 sign-offs
          </p>
        </div>
        <Badge variant="outline" className="self-start sm:self-auto">
          <Lock className="h-3 w-3 text-zinc-600" />
          Append-Only Governance Ledger
        </Badge>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                table.setPageIndex(0);
              }}
              placeholder="Filter by actor email, target, IP, or payload details..."
              className="pl-9"
            />
          </div>
          <div className="w-full sm:w-56">
            <Select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                table.setPageIndex(0);
              }}
            >
              <option value="ALL">All Actions ({logs.length})</option>
              {uniqueActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 hover:text-zinc-950 cursor-pointer"
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                        <ArrowUpDown className="h-3 w-3 text-zinc-400" />
                      </button>
                    ) : (
                      flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {auditQuery.isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-zinc-500">
                  Loading audit entries...
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-zinc-500">
                  No audit entries match the current filters.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500">
          <span>
            Showing {table.getRowModel().rows.length} of {filteredLogs.length} events
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <span className="font-mono text-[11px] tabular-nums">
              Page {table.getState().pagination.pageIndex + 1} /{" "}
              {Math.max(table.getPageCount(), 1)}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
