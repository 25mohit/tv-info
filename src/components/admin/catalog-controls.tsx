"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowDown, ArrowUp, ArrowUpDown, CalendarClock, ChevronLeft, ChevronRight, Database, Eye, LoaderCircle, ServerCog, type LucideIcon } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ImportRunSummary, PaginationMeta, TmdbUsageSummary } from "@/lib/ingestion/contracts";

type RunDetail = {
  run?: ImportRunSummary & { filters?: Record<string, unknown> };
  items: { jobKey: string; entityType: string; tmdbId?: number; title?: string; status: string; operation?: string; stage: string; apiRequests: number; fetched?: Record<string, number>; durationMs?: number; error?: string }[];
  requests: { requestId?: string; endpoint: string; status: number; durationMs: number; responseBytes: number; requestedAt: string; error?: string }[];
};
type AdminStatus = {
  runs: ImportRunSummary[];
  runsPagination?: PaginationMeta;
  usage: TmdbUsageSummary[];
  usageToday?: TmdbUsageSummary[];
  services: { database: "connected"; tmdbConfigured: boolean; auditLog: "active" };
  automation: {
    enabled: boolean;
    schedule: string;
    timezone: string;
    maxItems: number;
    scheduler: "external";
    latestRun: { status: string; startedAt: string; finishedAt?: string } | null;
  };
};
type SortDirection = "asc" | "desc";
type RunSort = "startedAt" | "type" | "status" | "created" | "updated" | "skipped" | "failed" | "apiRequests";
type UsageMetric = "all" | "requests" | "successful" | "failed" | "rateLimited";

const EMPTY_STATUS: AdminStatus = {
  runs: [], usage: [],
  services: { database: "connected", tmdbConfigured: false, auditLog: "active" },
  automation: { enabled: false, schedule: "0 9 * * *", timezone: "Asia/Kolkata", maxItems: 500, scheduler: "external", latestRun: null },
};
const PAGE_SIZES = [5, 10, 20, 50];
const USAGE_METRICS: { key: UsageMetric; label: string; color: string }[] = [
  { key: "all", label: "All metrics", color: "#94a3b8" },
  { key: "requests", label: "Requests", color: "#fbbf24" },
  { key: "successful", label: "Successful", color: "#10b981" },
  { key: "failed", label: "Failed", color: "#ef4444" },
  { key: "rateLimited", label: "Rate limited", color: "#8b5cf6" },
];

function relativeTime(value: string) {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1_000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (Math.abs(seconds) < 60) return formatter.format(seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  return Math.abs(hours) < 24 ? formatter.format(hours, "hour") : formatter.format(Math.round(hours / 24), "day");
}

function badgeVariant(state: string): "default" | "secondary" | "destructive" | "outline" {
  if (state === "completed") return "default";
  if (state.includes("failed") || state === "completed-with-errors") return "destructive";
  if (["running", "active", "processing"].includes(state)) return "secondary";
  return "outline";
}

function SortButton({ label, column, active, direction, onSort }: { label: string; column: string; active: boolean; direction: SortDirection; onSort: (column: string) => void }) {
  const Icon = active ? direction === "asc" ? ArrowUp : ArrowDown : ArrowUpDown;
  return <button type="button" onClick={() => onSort(column)} className="inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-primary">{label}<Icon className="size-3.5" aria-hidden /></button>;
}

function TablePagination({ pagination, onPage, pageSize, onPageSize }: { pagination?: PaginationMeta; onPage: (page: number) => void; pageSize: number; onPageSize: (size: number) => void }) {
  const page = pagination?.page ?? 1, totalPages = pagination?.totalPages ?? 1, total = pagination?.total ?? 0;
  return <div className="flex flex-col gap-3 border-t pt-4 text-sm sm:flex-row sm:items-center sm:justify-between"><p className="text-muted-foreground">{total.toLocaleString()} records · Page {page} of {totalPages}</p><div className="flex items-center gap-2"><Select value={String(pageSize)} onValueChange={(value) => onPageSize(Number(value))}><SelectTrigger className="h-8 w-[110px]"><SelectValue /></SelectTrigger><SelectContent>{PAGE_SIZES.map((size) => <SelectItem key={size} value={String(size)}>{size} / page</SelectItem>)}</SelectContent></Select><Button type="button" variant="outline" size="sm" onClick={() => onPage(page - 1)} disabled={page <= 1}><ChevronLeft className="size-4" />Previous</Button><Button type="button" variant="outline" size="sm" onClick={() => onPage(page + 1)} disabled={page >= totalPages}>Next<ChevronRight className="size-4" /></Button></div></div>;
}

function usageWindow(usage: TmdbUsageSummary[], days: number) {
  const byDay = new Map(usage.map((item) => [item.day, item]));
  const end = new Date(); end.setUTCHours(0, 0, 0, 0);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(end); date.setUTCDate(end.getUTCDate() - (days - index - 1));
    const day = date.toISOString().slice(0, 10);
    return byDay.get(day) ?? { day, requests: 0, successful: 0, failed: 0, rateLimited: 0, bytes: 0, durationMs: 0 };
  });
}

function todayUsageWindow(usage: TmdbUsageSummary[]) {
  const now = new Date(), day = now.toISOString().slice(0, 10);
  const byHour = new Map(usage.map((item) => [item.day, item]));
  return Array.from({ length: now.getUTCHours() + 1 }, (_, hour) => {
    const key = `${day}T${String(hour).padStart(2, "0")}:00`;
    return byHour.get(key) ?? { day: key, requests: 0, successful: 0, failed: 0, rateLimited: 0, bytes: 0, durationMs: 0 };
  });
}

function UsageChart({ usage, metric }: { usage: TmdbUsageSummary[]; metric: UsageMetric }) {
  if (!usage.some((item) => item.requests > 0)) return <p className="py-12 text-center text-sm text-muted-foreground">API usage will appear after the first automatic run.</p>;
  const selected = USAGE_METRICS.find((item) => item.key === metric) ?? USAGE_METRICS[0];
  return <div className="h-80 w-full" role="img" aria-label={`${selected.label} TMDB API usage chart`}><ResponsiveContainer width="100%" height="100%"><AreaChart data={usage} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}><defs>{USAGE_METRICS.filter((item) => item.key !== "all").map((item) => <linearGradient key={item.key} id={`usage-${item.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={item.color} stopOpacity={0.55} /><stop offset="95%" stopColor={item.color} stopOpacity={0.04} /></linearGradient>)}</defs><CartesianGrid stroke="var(--border)" strokeDasharray="4 5" vertical={false} /><XAxis dataKey="day" tickFormatter={(value: string) => value.includes("T") ? value.slice(11, 16) : value.slice(5)} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={{ stroke: "var(--border)" }} tickLine={false} minTickGap={24} /><YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} width={48} /><Tooltip labelFormatter={(label) => String(label).includes("T") ? `${String(label).slice(0, 10)} ${String(label).slice(11)} UTC` : `Date: ${String(label)}`} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--popover-foreground)" }} /><Legend wrapperStyle={{ color: "var(--muted-foreground)", fontSize: 12, paddingTop: 12 }} />{metric === "all" ? <><Area type="monotone" dataKey="successful" name="Successful" stackId="requests" stroke="#10b981" fill="url(#usage-successful)" fillOpacity={0.8} /><Area type="monotone" dataKey="failed" name="Failed" stackId="requests" stroke="#ef4444" fill="url(#usage-failed)" fillOpacity={0.9} /><Line type="monotone" dataKey="requests" name="Total requests" stroke="#fbbf24" strokeWidth={2.5} dot={{ r: usage.length <= 24 ? 2.5 : 0 }} activeDot={{ r: 5 }} /></> : <Area type="monotone" dataKey={metric} name={selected.label} stroke={selected.color} strokeWidth={2.5} fill={`url(#usage-${metric})`} activeDot={{ r: 5 }} dot={{ r: usage.length <= 24 ? 2.5 : 0 }} />}</AreaChart></ResponsiveContainer></div>;
}

export function CatalogControls() {
  const [status, setStatus] = useState<AdminStatus>(EMPTY_STATUS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [runPage, setRunPage] = useState(1);
  const [runPageSize, setRunPageSize] = useState(10);
  const [runStatus, setRunStatus] = useState("all");
  const [runType, setRunType] = useState("all");
  const [runSort, setRunSort] = useState<RunSort>("startedAt");
  const [runDirection, setRunDirection] = useState<SortDirection>("desc");
  const [usageRange, setUsageRange] = useState<1 | 7 | 30>(7);
  const [usageMetric, setUsageMetric] = useState<UsageMetric>("all");
  const statusInFlight = useRef(false);

  const loadStatus = useCallback(async () => {
    if (statusInFlight.current) return;
    statusInFlight.current = true;
    try {
      const query = new URLSearchParams({ runPage: String(runPage), runPageSize: String(runPageSize), runStatus, runType, runSort, runDirection });
      const response = await fetch(`/api/admin/ingestion?${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load automation activity.");
      setStatus(await response.json()); setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load automation activity.");
    } finally {
      setLoading(false); statusInFlight.current = false;
    }
  }, [runDirection, runPage, runPageSize, runSort, runStatus, runType]);

  useEffect(() => {
    const initial = window.setTimeout(() => void loadStatus(), 0);
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") void loadStatus(); }, 30_000);
    return () => { window.clearTimeout(initial); window.clearInterval(interval); };
  }, [loadStatus]);

  async function openRun(runId: string) {
    setDetailOpen(true); setDetail(null);
    const response = await fetch(`/api/admin/ingestion?runId=${encodeURIComponent(runId)}`, { cache: "no-store" });
    if (response.ok) setDetail(await response.json());
  }

  const chartUsage = usageRange === 1 ? todayUsageWindow(status.usageToday ?? []) : usageWindow(status.usage, usageRange);
  const usageTotals = chartUsage.reduce((totals, day) => ({ requests: totals.requests + day.requests, successful: totals.successful + day.successful, failed: totals.failed + day.failed, rateLimited: totals.rateLimited + day.rateLimited }), { requests: 0, successful: 0, failed: 0, rateLimited: 0 });
  const changeRunSort = (column: string) => { const next = column as RunSort; if (runSort === next) setRunDirection((current) => current === "asc" ? "desc" : "asc"); else { setRunSort(next); setRunDirection("asc"); } setRunPage(1); };
  const latestRun = status.automation.latestRun;
  const serviceCards: { label: string; value: string; icon: LucideIcon; healthy: boolean }[] = [
    { label: "Database", value: loading ? "Checking…" : "Connected", icon: Database, healthy: true },
    { label: "TMDB API", value: status.services.tmdbConfigured ? "Configured" : "Not configured", icon: ServerCog, healthy: status.services.tmdbConfigured },
    { label: "Audit logging", value: "Active", icon: Activity, healthy: true },
    { label: "Daily automation", value: status.automation.enabled ? "Ready" : "Disabled", icon: CalendarClock, healthy: status.automation.enabled },
  ];

  return <div className="space-y-6">
    <div><h2 className="font-heading text-xl font-semibold">Automation activity</h2><p className="text-sm text-muted-foreground">Read-only health, usage, run history, and event logs for scheduled catalog processing.</p></div>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{serviceCards.map(({ label, value, icon: Icon, healthy }) => <Card key={label} size="sm"><CardHeader><CardDescription>{label}</CardDescription><CardTitle className="flex items-center justify-between text-base">{value}<Icon className={`size-5 ${healthy ? "text-emerald-500" : "text-muted-foreground"}`} /></CardTitle></CardHeader></Card>)}</div>

    {loadError ? <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{loadError}</div> : null}

    <Card><CardHeader><CardTitle>Daily schedule</CardTitle><CardDescription>The schedule is invoked outside the web app by AWS Lambda/EventBridge; Admin observes results and does not start jobs.</CardDescription></CardHeader><CardContent className="grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4"><div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Schedule</p><p className="mt-1 font-mono font-medium">{status.automation.schedule}</p></div><div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Timezone</p><p className="mt-1 font-medium">{status.automation.timezone}</p></div><div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Daily safety limit</p><p className="mt-1 font-medium">{status.automation.maxItems.toLocaleString()} records</p></div><div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Latest scheduled run</p><p className="mt-1 flex items-center gap-2 font-medium">{latestRun ? <><Badge variant={badgeVariant(latestRun.status)} className="capitalize">{latestRun.status.replaceAll("-", " ")}</Badge><span className="text-xs text-muted-foreground">{relativeTime(latestRun.startedAt)}</span></> : "Awaiting first run"}</p></div></CardContent></Card>

    <Card><CardHeader><CardTitle>TMDB API usage</CardTitle><CardDescription>Tracked requests, failures, rate limits, and daily consumption.</CardDescription><CardAction><Label htmlFor="usage-range" className="sr-only">Chart range</Label><Select value={String(usageRange)} onValueChange={(value) => setUsageRange(Number(value) as 1 | 7 | 30)}><SelectTrigger id="usage-range" className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="1">Today</SelectItem><SelectItem value="7">Last 7 days</SelectItem><SelectItem value="30">Last 30 days</SelectItem></SelectContent></Select></CardAction></CardHeader><CardContent><div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{USAGE_METRICS.map((item) => { const active = usageMetric === item.key; const value = item.key === "all" ? "Combined view" : Number(usageTotals[item.key]).toLocaleString(); return <button key={item.key} type="button" aria-pressed={active} onClick={() => setUsageMetric(item.key)} className={`rounded-lg bg-muted/50 p-3 text-left transition-[background-color,box-shadow] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "shadow-sm" : ""}`} style={active ? { boxShadow: `inset 0 0 0 1px ${item.color}66`, backgroundColor: `${item.color}0d` } : undefined}><span className="flex items-center gap-2 text-xs text-muted-foreground"><span className="size-2 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</span><span className={`mt-1 block font-semibold text-foreground ${item.key === "all" ? "text-base" : "text-xl tabular-nums"}`}>{value}</span></button>; })}</div><UsageChart usage={chartUsage} metric={usageMetric} /></CardContent></Card>

    <Card><CardHeader><CardTitle>Processing history</CardTitle><CardDescription>Every automatic run, its result counters, timing, fetched records, and TMDB requests.</CardDescription><CardAction className="col-span-2 col-start-1 row-span-1 row-start-3 mt-3 w-full justify-self-stretch lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:w-auto lg:justify-self-end"><div className="flex flex-col gap-3 sm:flex-row sm:items-end"><div className="w-full space-y-1.5 sm:w-44"><Label htmlFor="run-status-filter" className="text-xs text-muted-foreground">Status</Label><Select value={runStatus} onValueChange={(value) => { setRunStatus(value); setRunPage(1); }}><SelectTrigger id="run-status-filter" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{["queued", "running", "completed", "completed-with-errors", "failed", "cancelled"].map((value) => <SelectItem key={value} value={value} className="capitalize">{value.replaceAll("-", " ")}</SelectItem>)}</SelectContent></Select></div><div className="w-full space-y-1.5 sm:w-52"><Label htmlFor="run-type-filter" className="text-xs text-muted-foreground">Process type</Label><Select value={runType} onValueChange={(value) => { setRunType(value); setRunPage(1); }}><SelectTrigger id="run-type-filter" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All process types</SelectItem>{["historical-series", "historical-movies", "historical-people", "daily-changes", "manual-entity"].map((value) => <SelectItem key={value} value={value} className="capitalize">{value.replaceAll("-", " ")}</SelectItem>)}</SelectContent></Select></div></div></CardAction></CardHeader><CardContent className="space-y-4">{status.runs.length ? <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[960px] text-sm"><thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-3 py-2.5"><SortButton label="Type / run" column="type" active={runSort === "type"} direction={runDirection} onSort={changeRunSort} /></th><th className="px-3 py-2.5"><SortButton label="Status" column="status" active={runSort === "status"} direction={runDirection} onSort={changeRunSort} /></th>{(["created", "updated", "skipped", "failed", "apiRequests"] as RunSort[]).map((column) => <th key={column} className="px-3 py-2.5 text-right"><SortButton label={column === "apiRequests" ? "API calls" : column[0].toUpperCase() + column.slice(1)} column={column} active={runSort === column} direction={runDirection} onSort={changeRunSort} /></th>)}<th className="px-3 py-2.5 text-right"><SortButton label="Started" column="startedAt" active={runSort === "startedAt"} direction={runDirection} onSort={changeRunSort} /></th><th className="px-3 py-2.5"><span className="sr-only">Details</span></th></tr></thead><tbody className="divide-y">{status.runs.map((run) => <tr key={run.runId} className="transition-colors hover:bg-muted/30"><td className="max-w-64 px-3 py-3"><p className="truncate font-medium capitalize">{run.type.replaceAll("-", " ")}</p><p className="truncate font-mono text-[11px] text-muted-foreground">{run.runId}</p></td><td className="px-3 py-3"><Badge variant={badgeVariant(run.status)} className="capitalize">{run.status.replaceAll("-", " ")}</Badge></td>{(["created", "updated", "skipped", "failed", "apiRequests"] as const).map((counter) => <td key={counter} className="px-3 py-3 text-right tabular-nums">{Number(run.counters[counter] ?? 0).toLocaleString()}</td>)}<td className="whitespace-nowrap px-3 py-3 text-right text-xs text-muted-foreground">{relativeTime(run.startedAt)}</td><td className="px-3 py-3"><Button type="button" variant="ghost" size="sm" onClick={() => void openRun(run.runId)}><Eye className="size-4" />View log</Button></td></tr>)}</tbody></table></div> : <p className="py-10 text-center text-sm text-muted-foreground">No processing runs match these filters.</p>}<TablePagination pagination={status.runsPagination} pageSize={runPageSize} onPage={setRunPage} onPageSize={(size) => { setRunPageSize(size); setRunPage(1); }} /></CardContent></Card>

    <Dialog open={detailOpen} onOpenChange={setDetailOpen}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-6xl"><DialogHeader><DialogTitle>Processing run log</DialogTitle><DialogDescription>{detail?.run?.runId ?? "Loading run…"}</DialogDescription></DialogHeader>{detail ? <div className="space-y-6"><div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{Object.entries(detail.run?.counters ?? {}).slice(0, 10).map(([key, value]) => <div key={key} className="rounded-lg bg-muted/50 p-3"><p className="text-[11px] capitalize text-muted-foreground">{key}</p><p className="text-lg font-semibold">{Number(value).toLocaleString()}</p></div>)}</div><section><h3 className="mb-2 font-semibold">Fetched records and processing events</h3><div className="max-h-80 overflow-auto rounded-lg border"><div className="divide-y">{detail.items.length ? detail.items.map((item) => <div key={item.jobKey} className="grid gap-2 p-3 text-sm sm:grid-cols-[minmax(0,1fr)_110px_100px_90px]"><div className="min-w-0"><p className="truncate font-medium">{item.title || item.jobKey}</p><p className="truncate text-xs text-muted-foreground">{item.stage}{item.tmdbId ? ` · TMDB ${item.tmdbId}` : ""}{item.operation ? ` · ${item.operation}` : ""}</p>{item.error ? <p className="mt-1 text-xs text-destructive">{item.error}</p> : null}</div><Badge variant={badgeVariant(item.status)} className="w-fit capitalize">{item.status}</Badge><span className="text-xs text-muted-foreground">{item.apiRequests} requests</span><span className="text-xs text-muted-foreground">{item.durationMs ? `${(item.durationMs / 1000).toFixed(1)}s` : "—"}</span></div>) : <p className="p-6 text-center text-sm text-muted-foreground">No record events were logged.</p>}</div></div></section><section><h3 className="mb-2 font-semibold">TMDB request events</h3><div className="max-h-80 overflow-auto rounded-lg border">{detail.requests.length ? <table className="w-full min-w-[760px] text-sm"><thead className="sticky top-0 bg-muted"><tr className="text-left text-xs text-muted-foreground"><th className="px-3 py-2">Endpoint</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Duration</th><th className="px-3 py-2 text-right">Response</th><th className="px-3 py-2 text-right">Time</th></tr></thead><tbody className="divide-y">{detail.requests.map((request, index) => <tr key={request.requestId ?? `${request.endpoint}-${request.requestedAt}-${index}`}><td className="max-w-md px-3 py-2"><p className="truncate font-medium">{request.endpoint}</p>{request.error ? <p className="truncate text-xs text-destructive">{request.error}</p> : null}</td><td className="px-3 py-2"><Badge variant={request.status >= 200 && request.status < 300 ? "outline" : "destructive"}>{request.status || "Network"}</Badge></td><td className="px-3 py-2 text-right tabular-nums">{request.durationMs.toLocaleString()} ms</td><td className="px-3 py-2 text-right tabular-nums">{request.responseBytes.toLocaleString()} B</td><td className="whitespace-nowrap px-3 py-2 text-right text-xs text-muted-foreground">{new Date(request.requestedAt).toLocaleString()}</td></tr>)}</tbody></table> : <p className="p-6 text-center text-sm text-muted-foreground">No TMDB request events were logged.</p>}</div></section></div> : <div className="flex items-center justify-center py-20"><LoaderCircle className="size-5 animate-spin" /></div>}</DialogContent></Dialog>
  </div>;
}
