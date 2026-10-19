"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, Eye, LoaderCircle, Mail, RefreshCw, Send, TriangleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type EmailEvent = { type: string; status: string; occurredAt: string; detail?: string };
type EmailMessage = {
  emailId: string;
  providerMessageId?: string;
  type: string;
  recipient: string;
  subject: string;
  status: string;
  source: string;
  region: string;
  error?: string;
  createdAt: string;
  sentAt?: string;
  deliveredAt?: string;
  events: EmailEvent[];
};
type EmailDashboard = {
  configuration: { configured: boolean; from: string; fromName: string; region: string; eventTracking: boolean };
  messages: EmailMessage[];
  totals: Record<string, number>;
  daily: { day: string; sent: number; delivered: number; failed: number }[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

const EMPTY: EmailDashboard = {
  configuration: { configured: false, from: "", fromName: "", region: "", eventTracking: false },
  messages: [], totals: {}, daily: [],
  pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
};

function badgeVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "delivered") return "default";
  if (["failed", "bounced", "complained", "rejected"].includes(status)) return "destructive";
  if (["sent", "sending", "delayed"].includes(status)) return "secondary";
  return "outline";
}

function Metric({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Mail }) {
  return <Card size="sm"><CardHeader><CardDescription>{label}</CardDescription><CardTitle className="flex items-center justify-between text-2xl"><span>{value.toLocaleString()}</span><Icon className="size-5 text-primary" /></CardTitle></CardHeader></Card>;
}

export function EmailActivity() {
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [days, setDays] = useState("30");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const [selected, setSelected] = useState<EmailMessage | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), pageSize: "20", days, status, type });
    const response = await fetch(`/api/admin/email?${params}`);
    if (response.ok) setData(await response.json());
    setLoading(false);
  }, [days, page, status, type]);

  useEffect(() => { const timer = setTimeout(() => void load(), 0); return () => clearTimeout(timer); }, [load]);

  const problemCount = ["failed", "bounced", "complained", "rejected"].reduce((sum, key) => sum + Number(data.totals[key] ?? 0), 0);
  const sentCount = Object.values(data.totals).reduce((sum, value) => sum + Number(value), 0);

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
      <div><h2 className="font-heading text-xl font-semibold">Email activity</h2><p className="text-sm text-muted-foreground">Transactional SES sends and provider delivery events. Message bodies and security tokens are never stored.</p></div>
      <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} />Refresh</Button>
    </div>

    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Mail className="size-5" />Amazon SES</CardTitle><CardDescription>{data.configuration.configured ? `${data.configuration.fromName} <${data.configuration.from}> · ${data.configuration.region}` : "Not configured. Add EMAIL_FROM, EMAIL_FROM_NAME and SES_REGION."}</CardDescription></CardHeader><CardContent className="flex flex-wrap gap-2"><Badge variant={data.configuration.configured ? "default" : "destructive"}>{data.configuration.configured ? "Sending configured" : "Sending unavailable"}</Badge><Badge variant={data.configuration.eventTracking ? "default" : "outline"}>{data.configuration.eventTracking ? "Delivery events configured" : "Set SES_CONFIGURATION_SET for delivery events"}</Badge></CardContent></Card>

    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Metric label="Messages" value={sentCount} icon={Mail} />
      <Metric label="Accepted by SES" value={Number(data.totals.sent ?? 0)} icon={Send} />
      <Metric label="Delivered" value={Number(data.totals.delivered ?? 0)} icon={CheckCircle2} />
      <Metric label="Problems" value={problemCount} icon={TriangleAlert} />
    </div>

    <Card><CardHeader><CardTitle>Daily email log</CardTitle><CardDescription>Messages created each day and their current delivery outcome.</CardDescription></CardHeader><CardContent><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th className="pb-2">Day</th><th className="pb-2 text-right">Messages</th><th className="pb-2 text-right">Delivered</th><th className="pb-2 text-right">Problems</th></tr></thead><tbody className="divide-y">{data.daily.length ? data.daily.slice(-14).reverse().map((row) => <tr key={row.day}><td className="py-2.5 font-medium">{row.day}</td><td className="py-2.5 text-right tabular-nums">{row.sent}</td><td className="py-2.5 text-right tabular-nums">{row.delivered}</td><td className="py-2.5 text-right tabular-nums">{row.failed}</td></tr>) : <tr><td colSpan={4} className="py-8 text-center text-muted-foreground">No email activity in this period.</td></tr>}</tbody></table></div></CardContent></Card>

    <div className="flex flex-wrap gap-3">
      <Select value={days} onValueChange={(value) => { setDays(value); setPage(1); }}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="7">Last 7 days</SelectItem><SelectItem value="30">Last 30 days</SelectItem><SelectItem value="90">Last 90 days</SelectItem><SelectItem value="180">Last 180 days</SelectItem></SelectContent></Select>
      <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{["sending", "sent", "delivered", "delayed", "failed", "bounced", "complained", "rejected"].map((value) => <SelectItem key={value} value={value} className="capitalize">{value}</SelectItem>)}</SelectContent></Select>
      <Select value={type} onValueChange={(value) => { setType(value); setPage(1); }}><SelectTrigger className="w-52"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All email types</SelectItem>{["email-verification", "welcome", "password-reset", "security-notice", "admin-otp", "admin-notice"].map((value) => <SelectItem key={value} value={value}>{value.replaceAll("-", " ")}</SelectItem>)}</SelectContent></Select>
    </div>

    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[880px] text-sm"><thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-4 py-3">Recipient / subject</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Created</th><th className="px-4 py-3 text-right">Details</th></tr></thead>
      <tbody className="divide-y">{loading && !data.messages.length ? <tr><td colSpan={5} className="py-16 text-center text-muted-foreground"><LoaderCircle className="mr-2 inline size-4 animate-spin" />Loading email activity…</td></tr> : data.messages.length ? data.messages.map((message) => <tr key={message.emailId} className="hover:bg-muted/30"><td className="max-w-96 px-4 py-3"><p className="truncate font-medium">{message.recipient}</p><p className="truncate text-xs text-muted-foreground">{message.subject}</p></td><td className="px-4 py-3 capitalize">{message.type.replaceAll("-", " ")}</td><td className="px-4 py-3"><Badge variant={badgeVariant(message.status)} className="capitalize">{message.status}</Badge></td><td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(message.createdAt))}</td><td className="px-4 py-3 text-right"><Button variant="ghost" size="sm" onClick={() => setSelected(message)}><Eye className="size-4" />View</Button></td></tr>) : <tr><td colSpan={5} className="py-16 text-center text-muted-foreground">No email records match these filters.</td></tr>}</tbody></table>
    </div>

    <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{data.pagination.total.toLocaleString()} messages · Page {data.pagination.page} of {data.pagination.totalPages}</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={loading || page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft className="size-4" />Previous</Button><Button variant="outline" size="sm" disabled={loading || page >= data.pagination.totalPages} onClick={() => setPage((current) => current + 1)}>Next<ChevronRight className="size-4" /></Button></div></div>

    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Email event details</DialogTitle><DialogDescription>{selected?.emailId}</DialogDescription></DialogHeader>{selected ? <div className="space-y-5 text-sm"><div className="grid gap-3 sm:grid-cols-2"><div><p className="text-xs text-muted-foreground">Recipient</p><p className="font-medium">{selected.recipient}</p></div><div><p className="text-xs text-muted-foreground">Provider message ID</p><p className="break-all font-mono text-xs">{selected.providerMessageId ?? "Not accepted by SES"}</p></div><div><p className="text-xs text-muted-foreground">Subject</p><p>{selected.subject}</p></div><div><p className="text-xs text-muted-foreground">Source</p><p>{selected.source}</p></div></div>{selected.error ? <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive">{selected.error}</p> : null}<div><h3 className="mb-2 font-semibold">Event timeline</h3><div className="divide-y rounded-lg border">{selected.events.map((event, index) => <div key={`${event.type}-${event.occurredAt}-${index}`} className="flex gap-3 p-3"><Badge variant={badgeVariant(event.status)} className="h-fit capitalize">{event.status}</Badge><div className="min-w-0"><p className="font-medium">{event.type}</p><p className="text-xs text-muted-foreground">{new Date(event.occurredAt).toLocaleString()}{event.detail ? ` · ${event.detail}` : ""}</p></div></div>)}</div></div></div> : null}</DialogContent></Dialog>
  </div>;
}
