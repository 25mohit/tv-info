"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Activity, ArrowDown, ArrowUp, ArrowUpDown, BarChart3, ChevronLeft, ChevronRight, Database, Eye, Film, Heart, LayoutTemplate, LoaderCircle, Mail, Pencil, Plus, RefreshCw, Search, Trash2, Tv, UserRound, Users } from "lucide-react";

import { CatalogControls } from "@/components/admin/catalog-controls";
import { CollectionsManager } from "@/components/admin/collections-manager";
import { EmailActivity } from "@/components/admin/email-activity";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuthState } from "@/components/auth/auth-state-provider";

type EntityType = "series" | "person" | "movie";
type CatalogSort = "record" | "views" | "likes";
type Entity = Record<string, unknown> & { id: string; publicId: string; slug: string; analytics?: { views: number; likes: number } };
type Stats = {
  totals: { series: number; people: number; movies: number; users: number; watchlist: number; views: number; likes: number };
  daily: { day: string; series: number; people: number; movies: number; likes: number }[];
  topContent: { name: string; type: EntityType; views: number; likes: number }[];
  platforms: { name: string; catalog: number; views: number }[];
};

const EMPTY_STATS: Stats = { totals: { series: 0, people: 0, movies: 0, users: 0, watchlist: 0, views: 0, likes: 0 }, daily: [], topContent: [], platforms: [] };
const ENTITY_LABELS: Record<EntityType, string> = { series: "Series", person: "People", movie: "Movies" };
const ADMIN_TABS = [
  { value: "dashboard", label: "Dashboard", icon: <BarChart3 /> },
  { value: "catalog", label: "Catalog", icon: <Database /> },
  { value: "homepage", label: "Homepage", icon: <LayoutTemplate /> },
  { value: "operations", label: "Automation activity", icon: <Activity /> },
  { value: "email", label: "Email", icon: <Mail /> },
];
const CATALOG_TABS = [
  { value: "series", label: "Series", icon: <Tv /> },
  { value: "movie", label: "Movies", icon: <Film /> },
  { value: "person", label: "People", icon: <UserRound /> },
];

function CatalogSortIcon({ column, sort, direction }: { column: CatalogSort; sort: CatalogSort; direction: "asc" | "desc" }) {
  if (sort !== column) return <ArrowUpDown className="size-3.5 opacity-50" />;
  return direction === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />;
}

function AnimatedTabsList({
  value,
  variant,
  items,
}: {
  value: string;
  variant: "line" | "pill";
  items: { value: string; label: string; icon: React.ReactNode }[];
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, visible: false });

  useLayoutEffect(() => {
    const index = items.findIndex((item) => item.value === value);
    const active = triggerRefs.current[index];
    const update = () => setIndicator(active ? { left: active.offsetLeft, width: active.offsetWidth, visible: true } : { left: 0, width: 0, visible: false });
    update();
    const observer = new ResizeObserver(update);
    if (listRef.current) observer.observe(listRef.current);
    return () => observer.disconnect();
  }, [items, value]);

  return (
    <TabsList
      ref={listRef}
      variant={variant === "line" ? "line" : "default"}
      className={variant === "pill" ? "relative h-12 gap-1 rounded-xl p-1" : "relative gap-2"}
    >
      <span
        aria-hidden
        className={variant === "pill"
          ? "pointer-events-none absolute inset-y-1 left-0 z-0 rounded-lg bg-background shadow-sm ring-1 ring-border transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          : "pointer-events-none absolute bottom-[-5px] left-0 z-0 h-0.5 rounded-full bg-foreground transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"}
        style={{ width: indicator.width, opacity: indicator.visible ? 1 : 0, transform: `translateX(${indicator.left}px)` }}
      />
      {items.map((item, index) => (
        <TabsTrigger
          key={item.value}
          value={item.value}
          ref={(element) => { triggerRefs.current[index] = element; }}
          className={`${variant === "pill" ? "h-10 px-4" : "px-4 py-2"} relative z-10 border-transparent bg-transparent ring-0 after:hidden data-active:border-transparent data-active:bg-transparent data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-transparent active:scale-[0.96] transition-[color,transform,opacity] duration-200 motion-reduce:transition-none [&_svg]:transition-transform [&_svg]:duration-300 data-active:[&_svg]:scale-110`}
        >
          {item.icon}{item.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

function LineChart({ data }: { data: Stats["daily"] }) {
  type ChartFilter = "all" | "series" | "people" | "movies";
  const [filter, setFilter] = useState<ChartFilter>("all");
  const width = 960, height = 300, left = 44, top = 20, bottom = 34, right = 16;
  const innerWidth = width - left - right, innerHeight = height - top - bottom;
  const lines = [{ key: "series" as const, label: "Series", color: "var(--chart-1)" }, { key: "people" as const, label: "People", color: "var(--chart-2)" }, { key: "movies" as const, label: "Movies", color: "var(--chart-3)" }];
  const visibleLines = filter === "all" ? lines : lines.filter((line) => line.key === filter);
  const max = Math.max(1, ...data.flatMap((point) => visibleLines.map((line) => point[line.key])));
  const ticks = max <= 4
    ? Array.from({ length: max + 1 }, (_, index) => index)
    : [...new Set([0, .25, .5, .75, 1].map((ratio) => Math.round(max * ratio)))];
  const x = (index: number) => left + (data.length <= 1 ? 0 : index / (data.length - 1)) * innerWidth;
  const y = (value: number) => top + innerHeight - (value / max) * innerHeight;
  const path = (key: "series" | "people" | "movies") => data.map((point, index) => `${index ? "L" : "M"}${x(index).toFixed(1)},${y(point[key]).toFixed(1)}`).join(" ");
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="Filter chart by content type">
        <button type="button" onClick={() => setFilter("all")} aria-pressed={filter === "all"} className={`rounded-md border px-2.5 py-1.5 transition-all duration-200 active:scale-95 ${filter === "all" ? "border-primary/40 bg-primary/10 text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"}`}>All</button>
        {lines.map((line) => <button key={line.key} type="button" onClick={() => setFilter(line.key)} aria-pressed={filter === line.key} className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 transition-all duration-200 active:scale-95 ${filter === line.key ? "border-border bg-muted text-foreground shadow-sm" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"}`}><span className={`size-2.5 rounded-full transition-opacity ${filter === "all" || filter === line.key ? "opacity-100" : "opacity-40"}`} style={{ background: line.color }} />{line.label}</button>)}
      </div>
      <div className="overflow-x-auto"><svg viewBox={`0 0 ${width} ${height}`} className="min-w-[680px]" role="img" aria-label={`Daily ${filter === "all" ? "content" : filter} page views`}>
        {ticks.map((tick) => <g key={tick}><line x1={left} x2={width-right} y1={y(tick)} y2={y(tick)} stroke="var(--border)" strokeDasharray="4 5" /><text x={left-8} y={y(tick)+4} textAnchor="end" fill="var(--muted-foreground)" fontSize="11">{tick}</text></g>)}
        {visibleLines.map((line) => <path key={`${filter}-${line.key}`} d={path(line.key)} fill="none" stroke={line.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="animate-in fade-in duration-300 motion-reduce:animate-none" />)}
        {data.length ? <><text x={left} y={height-8} fill="var(--muted-foreground)" fontSize="11">{data[0].day.slice(5)}</text><text x={width-right} y={height-8} textAnchor="end" fill="var(--muted-foreground)" fontSize="11">{data[data.length-1].day.slice(5)}</text></> : null}
      </svg></div>
    </div>
  );
}

function MetricCard({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Eye }) {
  return <Card size="sm"><CardHeader><CardDescription>{label}</CardDescription><CardTitle className="flex items-center justify-between text-2xl"><span>{value.toLocaleString()}</span><Icon className="size-5 text-primary" /></CardTitle></CardHeader></Card>;
}

function AnalyticsDashboard() {
  const [stats, setStats] = useState(EMPTY_STATS);
  const [days, setDays] = useState("30");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const response = await fetch(`/api/admin/stats?days=${days}`);
    if (response.ok) setStats(await response.json());
    setLoading(false);
  }, [days]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);
  const metrics = [
    ["Page views", stats.totals.views, Eye], ["Likes", stats.totals.likes, Heart], ["Series", stats.totals.series, Tv], ["Movies", stats.totals.movies, Film], ["People", stats.totals.people, UserRound], ["Users", stats.totals.users, Users],
  ] as const;
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-heading text-xl font-semibold">Analytics overview</h2><p className="text-sm text-muted-foreground">Daily unique page views and authenticated likes.</p></div><div className="flex items-center gap-2"><Select value={days} onValueChange={setDays}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="7">Last 7 days</SelectItem><SelectItem value="30">Last 30 days</SelectItem><SelectItem value="90">Last 90 days</SelectItem></SelectContent></Select><Button variant="outline" size="icon" onClick={() => void load()}><RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /><span className="sr-only">Refresh stats</span></Button></div></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{metrics.map(([label,value,icon]) => <MetricCard key={label} label={label} value={value} icon={icon} />)}</div>
    <Card><CardHeader><CardTitle>Content views</CardTitle><CardDescription>Series, people, and movie detail-page traffic over time.</CardDescription></CardHeader><CardContent>{loading && !stats.daily.length ? <div className="h-72 animate-pulse rounded-lg bg-muted" /> : <LineChart data={stats.daily} />}</CardContent></Card>
    <div className="grid gap-6 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Top content</CardTitle><CardDescription>Most engaged catalog records across all time.</CardDescription></CardHeader><CardContent className="space-y-1">{stats.topContent.length ? stats.topContent.map((item,index) => <div key={`${item.type}-${item.name}`} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50"><span className="w-5 text-xs text-muted-foreground">{index+1}</span><Badge variant="outline" className="capitalize">{item.type}</Badge><span className="min-w-0 flex-1 truncate font-medium">{item.name}</span><span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Eye className="size-3" />{item.views}</span><span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Heart className="size-3" />{item.likes}</span></div>) : <p className="py-10 text-center text-sm text-muted-foreground">Traffic will appear after visitors open detail pages.</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Platforms & studios</CardTitle><CardDescription>Catalog coverage and page views grouped by network or studio.</CardDescription></CardHeader><CardContent className="space-y-2">{stats.platforms.length ? stats.platforms.map((platform) => { const maxViews = Math.max(1,...stats.platforms.map((row) => row.views)); return <div key={platform.name} className="space-y-1.5"><div className="flex justify-between gap-4 text-sm"><span className="truncate font-medium">{platform.name}</span><span className="text-xs text-muted-foreground">{platform.catalog} titles · {platform.views} views</span></div><div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width:`${Math.max(3,platform.views/maxViews*100)}%`}} /></div></div>}) : <p className="py-10 text-center text-sm text-muted-foreground">Add networks or studios to catalog records to see this breakdown.</p>}</CardContent></Card>
    </div>
  </div>;
}

const fieldClass = "space-y-2";
function EntityForm({ type, initial, onSaved, onClose }: { type: EntityType; initial?: Entity; onSaved: () => void; onClose: () => void }) {
  const isEdit = Boolean(initial);
  const [form, setForm] = useState<Record<string,string>>(() => {
    const source = initial ?? {};
    return Object.fromEntries(Object.entries(source).map(([key,value]) => [key, Array.isArray(value) ? value.join(", ") : value == null || typeof value === "object" ? "" : String(value)]));
  });
  const [pending,setPending] = useState(false); const [error,setError] = useState<string|null>(null);
  const set = (key:string,value:string) => setForm((current) => ({...current,[key]:value}));
  const slugify = (value:string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const nameKey = type === "person" ? "name" : "title";
  const numeric = new Set(["rating","runtimeMinutes","seasonCount","episodeCount","tmdbId"]);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setPending(true); setError(null);
    const data: Record<string,unknown> = {...form};
    const slugLists = new Set(["genres", "industryTags"]);
    const codeLists = new Set(["originCountries", "productionCountries"]);
    const listFields = ["genres", "industryTags", "originCountries", "productionCountries", "productionCompanies", "spokenLanguages"];
    for (const key of listFields) {
      data[key] = (form[key] ?? "").split(",").map((value) => value.trim()).filter(Boolean).map((value) => slugLists.has(key) ? slugify(value) : codeLists.has(key) ? value.toUpperCase() : value);
    }
    for (const key of numeric) data[key] = form[key] ? Number(form[key]) : undefined;
    if (type === "person") for (const key of listFields) delete data[key];
    delete data.id; delete data.publicId; delete data.analytics; delete data.createdAt; delete data.updatedAt;
    const response = await fetch("/api/admin/entities", { method: isEdit ? "PATCH" : "POST", headers: {"content-type":"application/json"}, body: JSON.stringify({entityType:type,id:initial?.id,data}) });
    const payload = await response.json();
    if (!response.ok) setError(payload.error ?? "Could not save this record."); else { onSaved(); onClose(); }
    setPending(false);
  }
  const commonName = <div className={fieldClass}><Label htmlFor="entity-name">{type === "person" ? "Name" : "Title"}</Label><Input id="entity-name" value={form[nameKey] ?? ""} required onChange={(event) => { const value=event.target.value; set(nameKey,value); if (!isEdit && !form.slug) set("slug",slugify(value)); }} /></div>;
  return <form onSubmit={(event) => void save(event)} className="space-y-5">
    <div className="grid gap-4 sm:grid-cols-2">{commonName}<div className={fieldClass}><Label htmlFor="entity-slug">URL slug</Label><Input id="entity-slug" value={form.slug ?? ""} required onChange={(event) => set("slug",slugify(event.target.value))} /></div></div>
    {type !== "person" ? <div className={fieldClass}><Label htmlFor="overview">Overview</Label><Textarea id="overview" value={form.overview ?? ""} required rows={4} onChange={(event) => set("overview",event.target.value)} /></div> : <div className={fieldClass}><Label htmlFor="bio">Biography</Label><Textarea id="bio" value={form.bio ?? ""} rows={4} onChange={(event) => set("bio",event.target.value)} /></div>}
    {type === "series" ? <><div className="grid gap-4 sm:grid-cols-3"><TextField label="Network" name="network" form={form} set={set}/><TextField label="First air date" name="firstAirDate" type="date" form={form} set={set}/><SelectField label="Status" name="status" value={form.status ?? "airing"} set={set} options={["airing","ended","upcoming"]}/></div><div className="grid gap-4 sm:grid-cols-4"><TextField label="Seasons" name="seasonCount" type="number" required form={form} set={set}/><TextField label="Episodes" name="episodeCount" type="number" required form={form} set={set}/><TextField label="Runtime (minutes)" name="runtimeMinutes" type="number" form={form} set={set}/><TextField label="TMDB ID" name="tmdbId" type="number" form={form} set={set}/></div></> : null}
    {type === "movie" ? <div className="grid gap-4 sm:grid-cols-4"><TextField label="Studio / platform" name="studio" form={form} set={set}/><TextField label="Release date" name="releaseDate" type="date" form={form} set={set}/><TextField label="Runtime (minutes)" name="runtimeMinutes" type="number" form={form} set={set}/><SelectField label="Status" name="status" value={form.status ?? "released"} set={set} options={["released","upcoming"]}/></div> : null}
    {type === "person" ? <div className="grid gap-4 sm:grid-cols-4"><TextField label="Birth date" name="birthDate" type="date" form={form} set={set}/><TextField label="Death date" name="deathDate" type="date" form={form} set={set}/><TextField label="Country" name="country" form={form} set={set}/><TextField label="Gender" name="gender" form={form} set={set}/></div> : <><div className="grid gap-4 sm:grid-cols-4"><TextField label="Genres (comma separated)" name="genres" form={form} set={set}/><TextField label="Rating (0–10)" name="rating" type="number" form={form} set={set}/><TextField label="Language" name="language" form={form} set={set}/><TextField label="TMDB ID" name="tmdbId" type="number" form={form} set={set}/></div></>}
    {type !== "person" ? <><div className="grid gap-4 sm:grid-cols-3"><TextField label="Origin countries (US, IN)" name="originCountries" form={form} set={set}/><TextField label="Production countries" name="productionCountries" form={form} set={set}/><TextField label="Spoken languages" name="spokenLanguages" form={form} set={set}/></div><div className="grid gap-4 sm:grid-cols-2"><TextField label="Production companies" name="productionCompanies" form={form} set={set}/><TextField label="Industry tags (hollywood, k-drama)" name="industryTags" form={form} set={set}/></div></> : null}
    <div className="grid gap-4 sm:grid-cols-2"><TextField label={type === "person" ? "Photo URL" : "Poster URL"} name={type === "person" ? "photoUrl" : "posterUrl"} type="url" form={form} set={set}/>{type !== "person" ? <TextField label="Backdrop URL" name="backdropUrl" type="url" form={form} set={set}/> : <TextField label="TMDB ID" name="tmdbId" type="number" form={form} set={set}/>}</div>
    {error ? <p className="text-sm text-destructive">{error}</p> : null}
    <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>{pending ? <LoaderCircle className="size-4 animate-spin" /> : null}{isEdit ? "Save changes" : `Add ${ENTITY_LABELS[type].toLowerCase()}`}</Button></DialogFooter>
  </form>;
}

function TextField({label,name,form,set,type="text",required=false}:{label:string;name:string;form:Record<string,string>;set:(key:string,value:string)=>void;type?:string;required?:boolean}) { return <div className={fieldClass}><Label htmlFor={`field-${name}`}>{label}</Label><Input id={`field-${name}`} type={type} step={name==="rating" ? "0.1" : undefined} required={required} value={form[name] ?? ""} onChange={(event) => set(name,event.target.value)} /></div>; }
function SelectField({label,name,value,set,options}:{label:string;name:string;value:string;set:(key:string,value:string)=>void;options:string[]}) { return <div className={fieldClass}><Label>{label}</Label><Select value={value} onValueChange={(next) => set(name,next)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{options.map((option) => <SelectItem key={option} value={option}><span className="capitalize">{option}</span></SelectItem>)}</SelectContent></Select></div>; }

function CatalogManager() {
  const [type,setType] = useState<EntityType>("series"); const [items,setItems] = useState<Entity[]>([]); const [query,setQuery] = useState(""); const [page,setPage] = useState(1); const [pageSize,setPageSize] = useState(20); const [sort,setSort] = useState<CatalogSort>("record"); const [direction,setDirection] = useState<"asc"|"desc">("asc"); const [pagination,setPagination] = useState({page:1,pageSize:20,total:0,totalPages:1}); const [loading,setLoading] = useState(true); const [dialog,setDialog] = useState<{open:boolean;item?:Entity}>({open:false});
  const load = useCallback(async () => { setLoading(true); const response=await fetch(`/api/admin/entities?type=${type}&q=${encodeURIComponent(query)}&page=${page}&pageSize=${pageSize}&sort=${sort}&direction=${direction}`); if(response.ok) { const payload=await response.json(); setItems(payload.items); setPagination(payload.pagination); if (payload.pagination.page !== page) setPage(payload.pagination.page); } setLoading(false); },[direction,page,pageSize,query,sort,type]);
  useEffect(() => { const timer=setTimeout(() => void load(),200); return () => clearTimeout(timer); },[load]);
  async function remove(item:Entity) { const label=String(item.title ?? item.name); if(!window.confirm(`Delete “${label}”? Related data and analytics will also be removed.`)) return; const response=await fetch("/api/admin/entities",{method:"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({entityType:type,id:item.id})}); if(response.ok) void load(); }
  const entityHref = (item:Entity) => type === "series" ? `/series/${item.slug}/${item.publicId}` : type === "person" ? `/person/${item.slug}/${item.publicId}` : `/movie/${item.slug}/${item.publicId}`;
  const changeSort = (next:CatalogSort) => { if (sort === next) setDirection((current) => current === "asc" ? "desc" : "asc"); else { setSort(next); setDirection(next === "record" ? "asc" : "desc"); } setPage(1); };
  return <div className="space-y-5">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center"><div><h2 className="font-heading text-xl font-semibold">Catalog management</h2><p className="text-sm text-muted-foreground">Create, edit, preview, and remove catalog records.</p></div><Button onClick={() => setDialog({open:true})}><Plus className="size-4" />Add {type === "person" ? "person" : type}</Button></div>
    <Tabs value={type} onValueChange={(value) => { setType(value as EntityType); setPage(1); }}><AnimatedTabsList value={type} variant="pill" items={CATALOG_TABS} /></Tabs>
    <div className="relative max-w-md"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={`Search ${ENTITY_LABELS[type].toLowerCase()}…`} className="pl-9" /></div>
    <div className="overflow-hidden rounded-xl border"><div className="grid grid-cols-[minmax(0,1fr)_100px_100px_100px] gap-3 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground max-sm:grid-cols-[1fr_auto]"><button type="button" onClick={() => changeSort("record")} className="flex w-fit items-center gap-1.5 transition-colors hover:text-foreground">Record<CatalogSortIcon column="record" sort={sort} direction={direction} /></button><button type="button" onClick={() => changeSort("views")} className="flex items-center gap-1.5 transition-colors hover:text-foreground max-sm:hidden">Views<CatalogSortIcon column="views" sort={sort} direction={direction} /></button><button type="button" onClick={() => changeSort("likes")} className="flex items-center gap-1.5 transition-colors hover:text-foreground max-sm:hidden">Likes<CatalogSortIcon column="likes" sort={sort} direction={direction} /></button><span className="text-right">Actions</span></div>{loading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading catalog…</div> : items.length ? items.map((item) => <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_100px_100px_100px] items-center gap-3 border-b px-4 py-3 last:border-0 max-sm:grid-cols-[1fr_auto]"><div className="min-w-0"><Link href={entityHref(item)} className="truncate font-medium hover:text-primary hover:underline" target="_blank">{String(item.title ?? item.name)}</Link><p className="truncate font-mono text-[11px] text-muted-foreground">{item.publicId}</p></div><span className="inline-flex items-center gap-1 text-sm text-muted-foreground max-sm:hidden"><Eye className="size-3.5" />{item.analytics?.views ?? 0}</span><span className="inline-flex items-center gap-1 text-sm text-muted-foreground max-sm:hidden"><Heart className="size-3.5" />{item.analytics?.likes ?? 0}</span><div className="flex justify-end gap-1"><Button variant="ghost" size="icon-sm" onClick={() => setDialog({open:true,item})}><Pencil className="size-4" /><span className="sr-only">Edit</span></Button><Button variant="ghost" size="icon-sm" onClick={() => void remove(item)}><Trash2 className="size-4 text-destructive" /><span className="sr-only">Delete</span></Button></div></div>) : <p className="py-16 text-center text-sm text-muted-foreground">No {ENTITY_LABELS[type].toLowerCase()} found.</p>}</div>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">{pagination.total.toLocaleString()} records · Page {pagination.page} of {pagination.totalPages}</p><div className="flex items-center gap-2"><Select value={String(pageSize)} onValueChange={(value) => { setPageSize(Number(value)); setPage(1); }}><SelectTrigger className="w-28" aria-label="Records per page"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="10">10 / page</SelectItem><SelectItem value="20">20 / page</SelectItem><SelectItem value="50">50 / page</SelectItem><SelectItem value="100">100 / page</SelectItem></SelectContent></Select><Button variant="outline" size="sm" disabled={loading || pagination.page <= 1} onClick={() => setPage((current) => Math.max(1,current-1))}><ChevronLeft className="size-4" />Previous</Button><Button variant="outline" size="sm" disabled={loading || pagination.page >= pagination.totalPages} onClick={() => setPage((current) => current+1)}>Next<ChevronRight className="size-4" /></Button></div></div>
    <Dialog open={dialog.open} onOpenChange={(open) => setDialog((current) => ({...current,open}))}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{dialog.item ? "Edit" : "Add"} {type === "person" ? "person" : type}</DialogTitle><DialogDescription>Public IDs are generated automatically and remain stable when names or slugs change.</DialogDescription></DialogHeader>{dialog.open ? <EntityForm type={type} initial={dialog.item} onSaved={() => void load()} onClose={() => setDialog({open:false})} /> : null}</DialogContent></Dialog>
  </div>;
}

function AdminDashboardContent() {
  const [section, setSection] = useState("dashboard");
  const contentClass = "data-active:animate-in data-active:fade-in-0 data-active:slide-in-from-bottom-1 data-active:duration-300 motion-reduce:data-active:animate-none";
  return <Tabs value={section} onValueChange={setSection} className="space-y-6"><AnimatedTabsList value={section} variant="line" items={ADMIN_TABS} /><TabsContent value="dashboard" className={contentClass}><AnalyticsDashboard /></TabsContent><TabsContent value="catalog" className={contentClass}><CatalogManager /></TabsContent><TabsContent value="homepage" className={contentClass}><CollectionsManager /></TabsContent><TabsContent value="operations" className={contentClass}><div className="w-full min-w-0"><CatalogControls /></div></TabsContent><TabsContent value="email" className={contentClass}><EmailActivity /></TabsContent></Tabs>;
}

export function AdminDashboard({ expectedUserId }: { expectedUserId: string }) {
  const { data: session, isPending } = useAuthState();
  // The server has already authorized this exact user in app/admin/page.tsx.
  // Matching the session id here also rejects logout and account switching.
  const isAuthorizedSession = session?.user.id === expectedUserId;

  useEffect(() => {
    if (isPending || isAuthorizedSession) return;
    window.location.replace(session ? "/" : "/login?callbackUrl=/admin");
  }, [isAuthorizedSession, isPending, session]);

  if (isPending) {
    return <div className="h-64 animate-pulse rounded-xl bg-muted" aria-label="Checking administrator session" />;
  }
  if (!isAuthorizedSession) return null;
  return <AdminDashboardContent />;
}
