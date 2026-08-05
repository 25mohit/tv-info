"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, ArrowUpDown, CalendarClock, ChevronLeft, ChevronRight,
  CircleCheck, CircleX, CloudDownload, Eye, LoaderCircle, Pause, Play,
  RefreshCw, RotateCcw, ServerCog, ShieldCheck,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Legend, Line, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  FUTURE_TMDB_JOB_NAMES,
  MAINTENANCE_JOB_NAMES,
  type ImportRunSummary,
  type IngestionStatus,
  type PaginationMeta,
  type TmdbUsageSummary,
} from "@/lib/ingestion/contracts";

type EntityType = "series" | "movie" | "person";
type RunDetail = {
  run?: ImportRunSummary & { filters?: Record<string, unknown> };
  items: { jobKey: string; entityType: string; tmdbId?: number; title?: string; status: string; operation?: string; stage: string; apiRequests: number; fetched?: Record<string, number>; durationMs?: number; error?: string }[];
  requests: { endpoint: string; status: number; durationMs: number; responseBytes: number; requestedAt: string }[];
};

type AdminStatus = IngestionStatus & {
  runsPagination?: PaginationMeta;
  jobsPagination?: PaginationMeta;
};
type SortDirection = "asc" | "desc";
type RunSort = "startedAt" | "type" | "status" | "created" | "updated" | "skipped" | "failed" | "apiRequests";
type JobSort = "createdAt" | "name" | "state" | "attempts";
type UsageMetric = "all" | "requests" | "successful" | "failed" | "rateLimited";

const EMPTY_STATUS: AdminStatus = { configured: false, tmdbEnabled: false, paused: false, workerCount: 0, schedulerCount: 0, counts: {}, jobs: [], runs: [], usage: [] };
const PAGE_SIZES = [5, 10, 20, 50];
const JOB_NAMES = [...MAINTENANCE_JOB_NAMES, ...FUTURE_TMDB_JOB_NAMES];
const USAGE_METRICS: { key: UsageMetric; label: string; color: string }[] = [
  { key: "all", label: "All metrics", color: "#94a3b8" },
  { key: "requests", label: "Requests", color: "#fbbf24" },
  { key: "successful", label: "Successful", color: "#10b981" },
  { key: "failed", label: "Failed", color: "#ef4444" },
  { key: "rateLimited", label: "Rate limited", color: "#8b5cf6" },
];

const relativeTime = (value: string) => {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1_000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (Math.abs(seconds) < 60) return formatter.format(seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  return Math.abs(hours) < 24 ? formatter.format(hours, "hour") : formatter.format(Math.round(hours / 24), "day");
};

const badgeVariant = (state: string): "default" | "secondary" | "destructive" | "outline" => state === "completed" ? "default" : state.includes("failed") || state === "completed-with-errors" ? "destructive" : state === "running" || state === "active" || state === "processing" ? "secondary" : "outline";

function SortButton({ label, column, active, direction, onSort }: { label: string; column: string; active: boolean; direction: SortDirection; onSort: (column: string) => void }) {
  const Icon = active ? direction === "asc" ? ArrowUp : ArrowDown : ArrowUpDown;
  return <button type="button" onClick={() => onSort(column)} className="inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-primary">{label}<Icon className="size-3.5" aria-hidden/></button>;
}

function TablePagination({ pagination, onPage, pageSize, onPageSize }: { pagination?: PaginationMeta; onPage: (page: number) => void; pageSize: number; onPageSize: (size: number) => void }) {
  const page = pagination?.page ?? 1, totalPages = pagination?.totalPages ?? 1, total = pagination?.total ?? 0;
  return <div className="flex flex-col gap-3 border-t pt-4 text-sm sm:flex-row sm:items-center sm:justify-between"><p className="text-muted-foreground">{total.toLocaleString()} records · Page {page} of {totalPages}</p><div className="flex items-center gap-2"><Select value={String(pageSize)} onValueChange={(value) => onPageSize(Number(value))}><SelectTrigger className="h-8 w-[110px]"><SelectValue/></SelectTrigger><SelectContent>{PAGE_SIZES.map((size) => <SelectItem key={size} value={String(size)}>{size} / page</SelectItem>)}</SelectContent></Select><Button type="button" variant="outline" size="sm" onClick={() => onPage(page-1)} disabled={page <= 1}><ChevronLeft className="size-4"/>Previous</Button><Button type="button" variant="outline" size="sm" onClick={() => onPage(page+1)} disabled={page >= totalPages}>Next<ChevronRight className="size-4"/></Button></div></div>;
}

function usageWindow(usage: TmdbUsageSummary[], days: number) {
  const byDay = new Map(usage.map((item) => [item.day, item]));
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(end);
    date.setUTCDate(end.getUTCDate() - (days - index - 1));
    const day = date.toISOString().slice(0, 10);
    return byDay.get(day) ?? { day, requests: 0, successful: 0, failed: 0, rateLimited: 0, bytes: 0, durationMs: 0 };
  });
}

function todayUsageWindow(usage: TmdbUsageSummary[]) {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const byHour = new Map(usage.map((item) => [item.day, item]));
  return Array.from({ length: now.getUTCHours() + 1 }, (_, hour) => {
    const key = `${day}T${String(hour).padStart(2, "0")}:00`;
    return byHour.get(key) ?? { day: key, requests: 0, successful: 0, failed: 0, rateLimited: 0, bytes: 0, durationMs: 0 };
  });
}

function UsageChart({ usage, hasTrackedData, metric }: { usage: TmdbUsageSummary[]; hasTrackedData: boolean; metric: UsageMetric }) {
  if (!hasTrackedData) return <p className="py-12 text-center text-sm text-muted-foreground">API usage will appear after the first tracked request.</p>;
  const selected = USAGE_METRICS.find((item) => item.key === metric) ?? USAGE_METRICS[0];
  return <div className="h-80 w-full" role="img" aria-label={`${selected.label} TMDB API usage area chart`}><ResponsiveContainer width="100%" height="100%"><AreaChart data={usage} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}><defs>{USAGE_METRICS.filter((item) => item.key !== "all").map((item) => <linearGradient key={item.key} id={`usage-${item.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={item.color} stopOpacity={0.55}/><stop offset="95%" stopColor={item.color} stopOpacity={0.04}/></linearGradient>)}</defs><CartesianGrid stroke="var(--border)" strokeDasharray="4 5" vertical={false}/><XAxis dataKey="day" tickFormatter={(value: string) => value.includes("T") ? value.slice(11, 16) : value.slice(5)} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={{ stroke: "var(--border)" }} tickLine={false} minTickGap={24}/><YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} width={48}/><Tooltip labelFormatter={(label) => String(label).includes("T") ? `${String(label).slice(0,10)} ${String(label).slice(11)} UTC` : `Date: ${String(label)}`} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--popover-foreground)" }}/><Legend wrapperStyle={{ color: "var(--muted-foreground)", fontSize: 12, paddingTop: 12 }}/>{metric === "all" ? <><Area type="monotone" dataKey="successful" name="Successful" stackId="requests" stroke="#10b981" fill="url(#usage-successful)" fillOpacity={0.8}/><Area type="monotone" dataKey="failed" name="Failed" stackId="requests" stroke="#ef4444" fill="url(#usage-failed)" fillOpacity={0.9}/><Line type="monotone" dataKey="requests" name="Total requests" stroke="#fbbf24" strokeWidth={2.5} dot={{ r: usage.length <= 24 ? 2.5 : 0 }} activeDot={{ r: 5 }}/></> : <Area type="monotone" dataKey={metric} name={selected.label} stroke={selected.color} strokeWidth={2.5} fill={`url(#usage-${metric})`} activeDot={{ r: 5 }} dot={{ r: usage.length <= 24 ? 2.5 : 0 }}/>}</AreaChart></ResponsiveContainer></div>;
}

export function CatalogControls() {
  const [status, setStatus] = useState<AdminStatus>(EMPTY_STATUS);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [entityType, setEntityType] = useState<EntityType>("series");
  const [maxItems, setMaxItems] = useState("100");
  const [tmdbId, setTmdbId] = useState("");
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [runPage, setRunPage] = useState(1);
  const [runPageSize, setRunPageSize] = useState(10);
  const [runStatus, setRunStatus] = useState("all");
  const [runType, setRunType] = useState("all");
  const [runSort, setRunSort] = useState<RunSort>("startedAt");
  const [runDirection, setRunDirection] = useState<SortDirection>("desc");
  const [jobPage, setJobPage] = useState(1);
  const [jobPageSize, setJobPageSize] = useState(10);
  const [jobState, setJobState] = useState("all");
  const [jobName, setJobName] = useState("all");
  const [jobSort, setJobSort] = useState<JobSort>("createdAt");
  const [jobDirection, setJobDirection] = useState<SortDirection>("desc");
  const [usageRange, setUsageRange] = useState<1 | 7 | 30>(7);
  const [usageMetric, setUsageMetric] = useState<UsageMetric>("all");

  // Prevents polls from stacking when the server is slow: overlapping pending
  // requests exhaust the browser's per-origin connection budget and starve
  // every other request from this tab (session checks, actions, …).
  const statusInFlight = useRef(false);

  const loadStatus = useCallback(async () => {
    if (statusInFlight.current) return;
    statusInFlight.current = true;
    try {
      const query = new URLSearchParams({
        runPage: String(runPage), runPageSize: String(runPageSize), runStatus, runType, runSort, runDirection,
        jobPage: String(jobPage), jobPageSize: String(jobPageSize), jobState, jobName, jobSort, jobDirection,
      });
      const response = await fetch(`/api/admin/ingestion?${query}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) setStatus(await response.json());
      setLoadingStatus(false);
    } catch {
      // Timed out or offline — the next poll retries.
    } finally {
      statusInFlight.current = false;
    }
  }, [jobDirection, jobName, jobPage, jobPageSize, jobSort, jobState, runDirection, runPage, runPageSize, runSort, runStatus, runType]);

  useEffect(() => {
    const initial = window.setTimeout(() => void loadStatus(), 0);
    const interval = window.setInterval(() => void loadStatus(), 5_000);
    return () => { window.clearTimeout(initial); window.clearInterval(interval); };
  }, [loadStatus]);

  async function runAction(action: string, values: Record<string, unknown> = {}) {
    setPending(action); setMessage(null);
    try {
      const response = await fetch("/api/admin/ingestion", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...values }), signal: AbortSignal.timeout(15_000) });
      const payload = await response.json() as { error?: string; status?: IngestionStatus; runId?: string; runIds?: string[] };
      if (payload.status) setStatus((current) => ({ ...current, ...payload.status }));
      setMessage(response.ok ? action === "cancel-run" && payload.runId ? `Cancellation and queue cleanup requested for ${payload.runId}.` : payload.runId ? `Import ${payload.runId} queued.` : payload.runIds ? `${payload.runIds.length} daily runs queued.` : `${action.replaceAll("-", " ")} requested.` : payload.error || "Operation failed.");
    } catch {
      setMessage("Request timed out — the server may be busy or Redis unreachable.");
    }
    setPending(null); window.setTimeout(() => void loadStatus(), 700);
  }

  function cancelRun(runId: string) {
    if (!window.confirm("Cancel this import run and remove all of its waiting jobs? Completed catalog changes and audit history will be retained.")) return;
    void runAction("cancel-run", { runId });
  }

  async function openRun(runId: string) {
    setDetailOpen(true); setDetail(null);
    const response = await fetch(`/api/admin/ingestion?runId=${encodeURIComponent(runId)}`, { cache: "no-store" });
    if (response.ok) setDetail(await response.json());
  }

  const queueHealthy = status.configured && !status.error;
  const workerHealthy = queueHealthy && status.workerCount > 0;
  const canImport = workerHealthy && status.tmdbEnabled;
  const usage = status.usage ?? [];
  const chartUsage = usageRange === 1
    ? todayUsageWindow(status.usageToday ?? [])
    : usageWindow(usage, usageRange);
  const usageTotals = chartUsage.reduce((totals, day) => ({ requests: totals.requests + day.requests, successful: totals.successful + day.successful, failed: totals.failed + day.failed, rateLimited: totals.rateLimited + day.rateLimited }), { requests: 0, successful: 0, failed: 0, rateLimited: 0 });
  const changeRunSort = (column: string) => {
    const next = column as RunSort;
    if (runSort === next) setRunDirection((current) => current === "asc" ? "desc" : "asc");
    else { setRunSort(next); setRunDirection("asc"); }
    setRunPage(1);
  };
  const changeJobSort = (column: string) => {
    const next = column as JobSort;
    if (jobSort === next) setJobDirection((current) => current === "asc" ? "desc" : "asc");
    else { setJobSort(next); setJobDirection("asc"); }
    setJobPage(1);
  };

  return <div className="space-y-6">
    <div><h2 className="font-heading text-xl font-semibold">TMDB ingestion</h2><p className="text-sm text-muted-foreground">Import, synchronize, and audit catalog data through the tracked background pipeline.</p></div>

    <div className="grid gap-3 sm:grid-cols-4">
      {[
        ["Redis queue", loadingStatus ? "Checking…" : queueHealthy ? "Connected" : "Unavailable", queueHealthy ? CircleCheck : CircleX],
        ["Workers", workerHealthy ? `${status.workerCount} online` : "Offline", ServerCog],
        ["TMDB processors", status.tmdbEnabled ? "Enabled" : "Disabled", ShieldCheck],
        ["Daily schedule", status.schedulerCount ? "Active" : "Not scheduled", CalendarClock],
      ].map(([label,value,Icon]) => <Card key={String(label)} size="sm"><CardHeader><CardDescription>{String(label)}</CardDescription><CardTitle className="flex items-center justify-between text-base">{String(value)}<Icon className={`size-5 ${String(value).includes("Connected") || String(value).includes("online") || String(value).includes("Enabled") || String(value).includes("Active") ? "text-emerald-500" : "text-muted-foreground"}`}/></CardTitle></CardHeader></Card>)}
    </div>

    {!queueHealthy ? <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{status.error || "Redis is not configured."}</div> : !status.tmdbEnabled ? <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">The pipeline is installed but TMDB execution is disabled by <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">INGESTION_TMDB_ENABLED</code>.</div> : null}

    <Card><CardHeader><CardTitle>Start an import</CardTitle><CardDescription>Historical imports use TMDB’s daily ID export, skip completed records, and exclude adult content.</CardDescription></CardHeader><CardContent className="space-y-5">
      <div className="grid gap-4 md:grid-cols-[180px_180px_1fr]"><div className="space-y-2"><Label>Content type</Label><Select value={entityType} onValueChange={(value) => setEntityType(value as EntityType)}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="series">Series</SelectItem><SelectItem value="movie">Movies</SelectItem><SelectItem value="person">People</SelectItem></SelectContent></Select></div><div className="space-y-2"><Label htmlFor="import-limit">Batch size</Label><Input id="import-limit" type="number" min="1" max="100000" value={maxItems} onChange={(event) => setMaxItems(event.target.value)}/></div><div className="flex items-end"><Button onClick={() => void runAction("start-import", { entityType, maxItems: Number(maxItems) })} disabled={!canImport || Boolean(pending)}>{pending === "start-import" ? <LoaderCircle className="size-4 animate-spin"/> : <CloudDownload className="size-4"/>}Start tracked batch</Button></div></div>
      <div className="border-t pt-5"><p className="mb-3 text-sm font-medium">Import or refresh one TMDB record</p><div className="flex max-w-xl flex-col gap-3 sm:flex-row"><Input type="number" min="1" placeholder="TMDB ID" value={tmdbId} onChange={(event) => setTmdbId(event.target.value)}/><Button variant="outline" disabled={!canImport || !Number(tmdbId) || Boolean(pending)} onClick={() => void runAction("import-one", { entityType, tmdbId: Number(tmdbId), force: true })}>Import one</Button></div></div>
    </CardContent></Card>

    <Card><CardHeader><CardTitle>Automation and queue</CardTitle><CardDescription>Daily sync consumes TMDB’s change lists; queue controls apply to every background job.</CardDescription></CardHeader><CardContent className="space-y-4"><div className="flex flex-wrap gap-2"><Button onClick={() => void runAction("daily-sync")} disabled={!canImport || Boolean(pending)}><RefreshCw className="size-4"/>Sync changes now</Button><Button variant="outline" onClick={() => void runAction(status.schedulerCount ? "disable-schedule" : "enable-schedule")} disabled={!canImport || Boolean(pending)}><CalendarClock className="size-4"/>{status.schedulerCount ? "Disable daily schedule" : "Enable daily schedule"}</Button><Button variant="outline" onClick={() => void runAction(status.paused ? "resume" : "pause")} disabled={!queueHealthy || Boolean(pending)}>{status.paused ? <Play className="size-4"/> : <Pause className="size-4"/>}{status.paused ? "Resume queue" : "Pause queue"}</Button><Button variant="outline" onClick={() => void runAction("retry-failed")} disabled={!queueHealthy || !(status.counts.failed ?? 0) || Boolean(pending)}><RotateCcw className="size-4"/>Retry failed ({status.counts.failed ?? 0})</Button><Button variant="ghost" onClick={() => void runAction("healthcheck")} disabled={!workerHealthy || Boolean(pending)}><ServerCog className="size-4"/>Test worker</Button></div><div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">{(["waiting","active","delayed","completed","failed"] as const).map((state) => <div key={state} className="rounded-lg bg-muted/50 px-3 py-2"><p className="capitalize text-muted-foreground">{state}</p><p className="text-lg font-semibold tabular-nums">{status.counts[state] ?? 0}</p></div>)}</div>{message ? <p role="status" className="text-sm">{message}</p> : null}</CardContent></Card>

    <Card><CardHeader><CardTitle>TMDB API usage</CardTitle><CardDescription>Select a metric to inspect it across the chosen calendar period.</CardDescription><CardAction><Label htmlFor="usage-range" className="sr-only">Chart range</Label><Select value={String(usageRange)} onValueChange={(value) => setUsageRange(Number(value) as 1 | 7 | 30)}><SelectTrigger id="usage-range" className="w-36"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="1">Today</SelectItem><SelectItem value="7">Last 7 days</SelectItem><SelectItem value="30">Last 30 days</SelectItem></SelectContent></Select></CardAction></CardHeader><CardContent><div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{USAGE_METRICS.map((item) => { const active = usageMetric === item.key; const value = item.key === "all" ? "Combined view" : Number(usageTotals[item.key]).toLocaleString(); return <button key={item.key} type="button" aria-pressed={active} onClick={() => setUsageMetric(item.key)} className={`rounded-lg bg-muted/50 p-3 text-left transition-[background-color,box-shadow] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "shadow-sm" : ""}`} style={active ? { boxShadow: `inset 0 0 0 1px ${item.color}66`, backgroundColor: `${item.color}0d` } : undefined}><span className="flex items-center gap-2 text-xs text-muted-foreground"><span className="size-2 rounded-full" style={{ backgroundColor: item.color }}/>{item.label}</span><span className={`mt-1 block font-semibold text-foreground ${item.key === "all" ? "text-base" : "text-xl tabular-nums"}`}>{value}</span></button>; })}</div><UsageChart usage={chartUsage} hasTrackedData={chartUsage.some((item) => item.requests > 0)} metric={usageMetric}/></CardContent></Card>

    <Card><CardHeader><CardTitle>Import history</CardTitle><CardDescription>Filter, sort, and inspect every tracked import run.</CardDescription><CardAction className="col-span-2 col-start-1 row-span-1 row-start-3 mt-3 w-full justify-self-stretch lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:w-auto lg:justify-self-end"><div className="flex flex-col gap-3 sm:flex-row sm:items-end"><div className="w-full space-y-1.5 sm:w-44"><Label htmlFor="run-status-filter" className="text-xs text-muted-foreground">Status</Label><Select value={runStatus} onValueChange={(value) => { setRunStatus(value); setRunPage(1); }}><SelectTrigger id="run-status-filter" className="w-full"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{["queued","running","completed","completed-with-errors","failed","cancelled"].map((value) => <SelectItem key={value} value={value} className="capitalize">{value.replaceAll("-", " ")}</SelectItem>)}</SelectContent></Select></div><div className="w-full space-y-1.5 sm:w-52"><Label htmlFor="run-type-filter" className="text-xs text-muted-foreground">Import type</Label><Select value={runType} onValueChange={(value) => { setRunType(value); setRunPage(1); }}><SelectTrigger id="run-type-filter" className="w-full"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All import types</SelectItem>{["historical-series","historical-movies","historical-people","daily-changes","manual-entity"].map((value) => <SelectItem key={value} value={value} className="capitalize">{value.replaceAll("-", " ")}</SelectItem>)}</SelectContent></Select></div></div></CardAction></CardHeader><CardContent className="space-y-4">
      {status.runs?.length ? <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[960px] text-sm"><thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-3 py-2.5"><SortButton label="Type / run" column="type" active={runSort === "type"} direction={runDirection} onSort={changeRunSort}/></th><th className="px-3 py-2.5"><SortButton label="Status" column="status" active={runSort === "status"} direction={runDirection} onSort={changeRunSort}/></th>{(["created","updated","skipped","failed","apiRequests"] as RunSort[]).map((column) => <th key={column} className="px-3 py-2.5 text-right"><SortButton label={column === "apiRequests" ? "API calls" : column[0].toUpperCase()+column.slice(1)} column={column} active={runSort === column} direction={runDirection} onSort={changeRunSort}/></th>)}<th className="px-3 py-2.5 text-right"><SortButton label="Started" column="startedAt" active={runSort === "startedAt"} direction={runDirection} onSort={changeRunSort}/></th><th className="px-3 py-2.5"><span className="sr-only">Actions</span></th></tr></thead><tbody className="divide-y">{status.runs.map((run) => { const normalizedStatus = run.status.toLowerCase(); const cancellable = ["queued", "running", "cancelled"].includes(normalizedStatus); return <tr key={run.runId} className="transition-colors hover:bg-muted/30"><td className="max-w-64 px-3 py-3"><p className="truncate font-medium capitalize">{run.type.replaceAll("-", " ")}</p><p className="truncate font-mono text-[11px] text-muted-foreground">{run.runId}</p></td><td className="px-3 py-3"><Badge variant={badgeVariant(run.status)} className="capitalize">{run.status.replaceAll("-", " ")}</Badge></td>{(["created","updated","skipped","failed","apiRequests"] as const).map((counter) => <td key={counter} className="px-3 py-3 text-right tabular-nums">{Number(run.counters[counter] ?? 0).toLocaleString()}</td>)}<td className="whitespace-nowrap px-3 py-3 text-right text-xs text-muted-foreground">{relativeTime(run.startedAt)}</td><td className="px-3 py-3"><div className="flex justify-end gap-1"><Button type="button" variant="ghost" size="sm" onClick={() => void openRun(run.runId)}><Eye className="size-4"/>View</Button>{cancellable ? <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={Boolean(pending)} onClick={() => cancelRun(run.runId)}>{pending === "cancel-run" ? <LoaderCircle className="size-4 animate-spin"/> : <CircleX className="size-4"/>}{normalizedStatus === "cancelled" ? "Clean jobs" : "Cancel"}</Button> : null}</div></td></tr>; })}</tbody></table></div> : <p className="py-10 text-center text-sm text-muted-foreground">No imports match these filters.</p>}
      <TablePagination pagination={status.runsPagination} pageSize={runPageSize} onPage={setRunPage} onPageSize={(size) => { setRunPageSize(size); setRunPage(1); }}/>
    </CardContent></Card>

    <Card><CardHeader><CardTitle>Recent queue jobs</CardTitle><CardDescription>Filter and sort current and retained BullMQ jobs.</CardDescription><CardAction className="col-span-2 col-start-1 row-span-1 row-start-3 mt-3 w-full justify-self-stretch lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:w-auto lg:justify-self-end"><div className="flex flex-col gap-3 sm:flex-row sm:items-end"><div className="w-full space-y-1.5 sm:w-44"><Label htmlFor="job-state-filter" className="text-xs text-muted-foreground">State</Label><Select value={jobState} onValueChange={(value) => { setJobState(value); setJobPage(1); }}><SelectTrigger id="job-state-filter" className="w-full"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All states</SelectItem>{["waiting","active","delayed","completed","failed"].map((value) => <SelectItem key={value} value={value} className="capitalize">{value}</SelectItem>)}</SelectContent></Select></div><div className="w-full space-y-1.5 sm:w-52"><Label htmlFor="job-name-filter" className="text-xs text-muted-foreground">Job type</Label><Select value={jobName} onValueChange={(value) => { setJobName(value); setJobPage(1); }}><SelectTrigger id="job-name-filter" className="w-full"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All job types</SelectItem>{JOB_NAMES.map((value) => <SelectItem key={value} value={value} className="capitalize">{value.replaceAll("-", " ")}</SelectItem>)}</SelectContent></Select></div></div></CardAction></CardHeader><CardContent className="space-y-4">
      {status.jobs.length ? <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[720px] text-sm"><thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-3 py-2.5"><SortButton label="Job" column="name" active={jobSort === "name"} direction={jobDirection} onSort={changeJobSort}/></th><th className="px-3 py-2.5"><SortButton label="State" column="state" active={jobSort === "state"} direction={jobDirection} onSort={changeJobSort}/></th><th className="px-3 py-2.5 text-right"><SortButton label="Attempts" column="attempts" active={jobSort === "attempts"} direction={jobDirection} onSort={changeJobSort}/></th><th className="px-3 py-2.5 text-right"><SortButton label="Created" column="createdAt" active={jobSort === "createdAt"} direction={jobDirection} onSort={changeJobSort}/></th></tr></thead><tbody className="divide-y">{status.jobs.map((job) => <tr key={job.id} className="transition-colors hover:bg-muted/30"><td className="max-w-md px-3 py-3"><p className="truncate font-medium capitalize">{job.name.replaceAll("-", " ")}</p><p className="truncate font-mono text-[11px] text-muted-foreground">{job.failedReason || job.id}</p></td><td className="px-3 py-3"><Badge variant={badgeVariant(job.state)} className="capitalize">{job.state}</Badge></td><td className="px-3 py-3 text-right tabular-nums">{job.attemptsMade}</td><td className="whitespace-nowrap px-3 py-3 text-right text-xs text-muted-foreground">{relativeTime(job.createdAt)}</td></tr>)}</tbody></table></div> : <p className="py-8 text-center text-sm text-muted-foreground">No queue jobs match these filters.</p>}
      <TablePagination pagination={status.jobsPagination} pageSize={jobPageSize} onPage={setJobPage} onPageSize={(size) => { setJobPageSize(size); setJobPage(1); }}/>
    </CardContent></Card>

    <Dialog open={detailOpen} onOpenChange={setDetailOpen}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl"><DialogHeader><DialogTitle>Import run details</DialogTitle><DialogDescription>{detail?.run?.runId ?? "Loading run…"}</DialogDescription></DialogHeader>{detail ? <div className="space-y-5"><div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{Object.entries(detail.run?.counters ?? {}).slice(0,10).map(([key,value]) => <div key={key} className="rounded-lg bg-muted/50 p-3"><p className="text-[11px] capitalize text-muted-foreground">{key}</p><p className="text-lg font-semibold">{Number(value).toLocaleString()}</p></div>)}</div><div><h3 className="mb-2 font-semibold">Fetched records</h3><div className="max-h-96 overflow-auto rounded-lg border"><div className="divide-y">{detail.items.map((item) => <div key={item.jobKey} className="grid gap-2 p-3 text-sm sm:grid-cols-[minmax(0,1fr)_100px_100px_80px]"><div className="min-w-0"><p className="truncate font-medium">{item.title || item.jobKey}</p><p className="truncate text-xs text-muted-foreground">{item.stage}{item.tmdbId ? ` · TMDB ${item.tmdbId}` : ""}{item.error ? ` · ${item.error}` : ""}</p></div><Badge variant={badgeVariant(item.status)} className="w-fit capitalize">{item.status}</Badge><span className="text-xs text-muted-foreground">{item.apiRequests} requests</span><span className="text-xs text-muted-foreground">{item.durationMs ? `${(item.durationMs/1000).toFixed(1)}s` : "—"}</span></div>)}</div></div></div><p className="text-xs text-muted-foreground">{detail.requests.length} recent API request records retained for this run.</p></div> : <div className="flex items-center justify-center py-20"><LoaderCircle className="size-5 animate-spin"/></div>}</DialogContent></Dialog>
  </div>;
}
