import {OnsiteDutiesPanel} from "./onsite-duties";
import {onsiteGroups,onsiteDefinitions,onsiteOverrides,pendingOnsite,type OnsiteDuties,type OnsiteProgress} from "@/lib/onsite-duties";
import {ProfileAgreements} from "@/components/lf/profile-agreements";
import {OnboardingDocuments} from "./onboarding-documents";
import {OnboardingReviewDialog} from "./configurable-onboarding";
import {useOnboardingInbox,onboardingInboxChanged} from "@/lib/use-onboarding-inbox";
import {EmployeeOnboardingPanel} from "./employee-onboarding";
import {assignmentLink,copyAssignmentLink} from "@/lib/assignment-links";
import {attachAttendanceClock, futureAttendanceMs, FutureAttendanceNotice} from "./future-attendance";
import {WorkdayGps} from "./workday-gps";
import {AttendanceOverlapDetails,OverlapGuidance} from "./attendance-overlaps";
import {AttendanceDelegation} from "./attendance-delegation";
import {ServiceLocationPicker,type ServicePoint} from "./service-location-picker";
import {TravelFlagCard,type TravelFlag} from "./travel-flag";
import {TravelReview,type TravelReviewRecord} from "./travel-review";
import {TrackCrew} from "./track-crew";
import {IncidentHistory,type IncidentReport} from "./incident-history";
import {AvailabilityEditor,useCrewAvailability,availabilityLabel,isUnavailable} from "./crew-availability";
import {CrewAvailabilityCalendar} from "./crew-availability-calendar";
import {ProfileAvatar} from "@/components/lf/profile-avatar";
import {CrewDefaults} from "./crew-defaults";
import {CrewStandingPanel, CrewProfileKpi, useCrewStanding, metricLabels} from "./crew-standing";
import {FieldReport} from "./field-report";
import {PropertyDuties,dutyNames,type Duties} from "./property-duties";
import { useEffect, useId, useRef, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { AssignmentChat } from "./assignment-chat";
import { AssignmentMap, type AssignmentMapSelection } from "./assignment-map";
import { can } from "@/lib/access";
import { TaskDetailsDock } from "./task-details-dock";
import { ServiceInvoiceReview } from "./service-invoice-review";
import { api } from "@/lib/api";
import { useMe } from "@/lib/store";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { toast } from "sonner";
import {
  Link2,
  CalendarDays,
  Bell,
  Clock,
  LogIn,
  LogOut,
  Pause,
  Square,
  Users,
  Plus,
  RefreshCw,
  MapPin,
  Play,
  Folder,
  ShieldCheck,
  Eye,
  GripVertical,
  Search,
  ChevronLeft,
  ChevronRight,
  BriefcaseBusiness,
  LayoutGrid,
  List,
  CheckCircle2,
  PanelRight,
  Download,
  TrendingUp,
  Mail,
} from "lucide-react";
import "@/styles/taskboard-prototype.css";
import "./working.css";
type WorkItem = {
  id: string;
  kind: "unit" | "grounds" | "other";
  unit: string;
  description: string;
  priceCents?: number;
};
type WorkItemDraft = Omit<WorkItem, "priceCents"> & { price: string };
const workItemLabels = { unit: "Apartment / unit", grounds: "Grounds", other: "Other" };
const workItemPrice = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

type ServiceLocation = { clientId: string; community: string; address: string; city: string; state: string; county: string; zip: string };
const onsiteMilestones = [
  ["arrival", "Arrival"], ["start", "Start"], ["end", "End"], ["departure", "Departure"],
] as const;
type OnsiteMilestone = typeof onsiteMilestones[number][0];
type OnsiteTimes = Partial<Record<OnsiteMilestone, string>>;

type Job = {
  duties?: Duties;
  onsiteDuties?: OnsiteDuties;
  onsiteDutyProgress?: OnsiteProgress;
  crewNames?:Record<string,string>;
  chatGrants?:Record<string,string[]>;
  onsiteTimes?: Record<string, OnsiteTimes>;
  editWindowHours?: number;
  editUntil?: string | null;
  id: string;
  caseId: string | null;
  managerId?: string;
  attendanceManagerId?: string;
  location?: ServiceLocation;
  servicePoint?:ServicePoint|null;
  serviceInvoiceId?: string;
  title: string;
  date: string;
  time: string;
  minutes: number;
  status: string;
  followCase: boolean;
  crew: string[];
  leadId: string;
  instructions: string;
  checklist: { text: string; done: boolean }[];
  version: number;
  eta?: string;
  etaBy?: string;
  reviewState?: string;
  reviewFeedback?: string;
  workItems?: WorkItem[];
};
type CrewProfileTab = "Agreements" | "Overview" | "Assignments" | "Onboarding" | "Documents" | "Performance" | "Base pay" | "Vehicle" | "Incidents";

type Data = {
  workdayGpsEnabled?: boolean;
  jobs: Job[];
  cases: any[];
  customers?: { id: string; name: string }[];
  people: any[];
  times: any[];
  updates: any[];
  files: any[];
  groups: any[];
  incidents: any[];
  managers: any[];
  assignableOffice?: { id: string; name: string; role: string; avatarVersion?: string | null }[];
  onboardingQuestions: string[];
  limits: any;
};
type ServiceTimeReference = {id:string;title:string|null;start:string;end:string|null;status:string;breaks?:{start:string;end:string}[]};
function ServiceTimeReferences({services}:{services:ServiceTimeReference[]}) {
  return <div className="mt-2 space-y-2 rounded-lg border bg-muted/30 p-3">
    <p>Reference only. Payroll uses the approved day clock.</p>
    {!services.length && <p>No service timers recorded for this day.</p>}
    {services.map(s=><div key={s.id}><strong className="text-foreground">{s.title || "Service"}</strong>
      <div>{new Date(s.start).toLocaleString()} – {s.end ? new Date(s.end).toLocaleString() : "Running"}</div>
      <div>{s.end ? Math.max(0,(Date.parse(s.end)-Date.parse(s.start)-(s.breaks||[]).reduce((n,b)=>n+Math.max(0,Date.parse(b.end)-Date.parse(b.start)),0))/3600000).toFixed(2)+" h" : "In progress"} · {s.status}</div>
    </div>)}
  </div>;
}
function canReviewTime(data: Data, user: { id: string; role: string; permissions?: Record<string,boolean> } | null | undefined, entry: Data["times"][number]) {
  if (user && ["owner","manager","staff"].includes(user.role) && user.permissions?.["attendance.approve_all"]) return true;
  return user?.role === "manager" && !!entry.attendance_approver && entry.attendance_approver === user.id;
}



const statuses = ["Scheduled", "In Progress", "Completed", "Rescheduled", "Cancelled"];
const label = (d: FormData, k: string) => String(d.get(k) || "");
const localDate = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const hours = (t: any, now: number) =>
  Math.max(
    0,
    ((t.ended_at ? Date.parse(t.ended_at) : now) -
      Date.parse(t.started_at) -
      (t.breaks || []).reduce(
        (s: number, b: any) => s + Date.parse(b.end) - Date.parse(b.start),
        0,
      ) -
      (t.break_started_at
        ? (t.ended_at ? Date.parse(t.ended_at) : now) - Date.parse(t.break_started_at)
        : 0)) /
      3600000,
  );
function assignmentTime(time: string, use24HourTime: boolean) {
  const parts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!parts || use24HourTime) return time;
  const hour = Number(parts[1]);
  return `${hour % 12 || 12}:${parts[2]} ${hour < 12 ? "AM" : "PM"}`;
}

function assignmentLocation(record?: { state?: string; county?: string }) {
  return [record?.state?.trim().toUpperCase(), record?.county?.trim()].filter(Boolean).join(" · ");
}

function formatClockHours(workedHours: number) {
  const seconds = Math.floor(workedHours * 3600);
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map(unit => String(unit).padStart(2, "0")).join(":");
}

export function TaskBoard() {
  const user=useMe();
  if(user && ["owner","manager","staff"].includes(user.role) && can(user,"attendance.approve_all") && (user.role==="staff" || !can(user,"cases.details"))) return <AttendanceDelegation/>;
  return <StandardTaskBoard/>;
}
function StandardTaskBoard() {
  const [batch] = useState(() => new URLSearchParams(window.location.search).get("batch") || "");
  const me = useMe();
  const office = me?.role === "owner" || me?.role === "manager";
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(() => new URLSearchParams(window.location.search).get("tab")==="crew"?"crew":"board"),
    [timeView, setTimeView] = useState<{ mode: "day" | "case"; pending: boolean; assignmentId?: string }>({ mode: "day", pending: false }),
    [view, setView] = useState("week"),
    [assignmentMap, setAssignmentMap] = useState<AssignmentMapSelection | null>(null),
    [selectedDay, setSelectedDay] = useState(() => localDate(new Date())),
    [use24HourTime, setUse24HourTime] = useState(false),
    [breakMinutes,setBreakMinutes]=useState(15),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All"),
    [crewFilter, setCrewFilter] = useState(""),
    [week, setWeek] = useState(() => {
      const d = new Date();
      d.setDate(d.getDate() - d.getDay());
      return localDate(d);
    }),
    [detailMode, setDetailMode] = useState("pinned"),
    [profileMode, setProfileMode] = useState<"slide" | "pinned">("slide"),
    [detailTab, setDetailTab] = useState("Overview"),
    [jobId, setJob] = useState(() => new URLSearchParams(window.location.search).get("assignment") || ""),
    [personId, setPersonId] = useState(""),
    [profileTab, setProfileTab] = useState<CrewProfileTab>("Overview"),
    [dialog, setDialog] = useState(""),
    [invoiceReviewId, setInvoiceReviewId] = useState(""),
    [caseToLink, setCaseToLink] = useState<AssignmentCase | null>(null),
    [now, setNow] = useState(Date.now()),
    [audit, setAudit] = useState<any[]>([]),
    [selectedDutyJobs, setSelectedDutyJobs] = useState<string[]>([]),
    [dutyDrafts, setDutyDrafts] = useState<Record<string,Record<string,string>>>({}),
    [preview, setPreview] = useState<{
      url: string;
      mime: string;
      name: string;
      id: string;
    } | null>(null);
  const [onboardingCount,setOnboardingCount]=useState(0);
  useEffect(()=>{
    if(!office||!["employee.approve","onboarding.approve","onboarding.review"].some(k=>can(me,k)))return;
    let active=true;
    const refresh=()=>void api<{total:number}>("/onboarding/office-counts").then(r=>{if(active)setOnboardingCount(r.total);}).catch(()=>{});
    refresh();const timer=window.setInterval(refresh,15000);
    window.addEventListener("focus",refresh);window.addEventListener(onboardingInboxChanged,refresh);
    return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);window.removeEventListener(onboardingInboxChanged,refresh);};
  },[me?.id,office]);
  const openChatFor = useRef("");
  const [unreadChat, setUnreadChat] = useState<Record<string, number>>({});
  const [unreadOpen, setUnreadOpen] = useState(false);
  const [unreadError, setUnreadError] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setDetailTab(openChatFor.current && openChatFor.current === jobId ? "Chat" :
      params.get("assignment") === jobId && params.get("tab") === "Travel" ? "Travel" : "Overview");
    openChatFor.current = "";
  }, [jobId]);
  const chatUserId = me?.id;
  useEffect(() => {
    if (!chatUserId) return;
    let active = true;
    let inFlight = false;
    let queued = false;
    async function refresh() {
      if (!active) return;
      if (inFlight) {
        queued = true;
        return;
      }
      inFlight = true;
      try {
        const counts = await api<Record<string, number>>("/taskboard/chat/unread");
        if (active) {
          setUnreadChat(counts);
          setUnreadError(false);
        }
      } catch {
        if (active) setUnreadError(true);
      } finally {
        inFlight = false;
        if (active && queued) {
          queued = false;
          void refresh();
        }
      }
    }
    const stream = typeof EventSource === "undefined" ? null : new EventSource("/api/taskboard/chat/events");
    function onChat() {
      void refresh();
      window.dispatchEvent(new Event("legalflow-assignment-chat"));
    }
    function refreshWhenVisible() {
      if (document.visibilityState === "visible") void refresh();
    }
    stream?.addEventListener("chat", onChat);
    window.addEventListener("focus", onChat);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const fallback = window.setInterval(refreshWhenVisible, 5000);
    void refresh();
    return () => {
      active = false;
      stream?.close();
      window.removeEventListener("focus", onChat);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.clearInterval(fallback);
    };
  }, [chatUserId]);
  const [uploadStatus, setUploadStatus] = useState("");
  const [galleryResult, setGalleryResult] = useState<{
    target: string; files: any[]; nextOffset: number | null; total: number;
  } | null>(null);
  const galleryRequest = useRef(0);
  function setPerson(id: string, tab: CrewProfileTab = "Overview") {
    setProfileTab(tab);
    setPersonId(id);
  }
  const galleryTarget = personId
    ? "profileId=" + encodeURIComponent(personId)
    : data?.jobs.some((j) => j.id === jobId)
      ? "assignmentId=" + encodeURIComponent(jobId)
      : "";
  const activeGallery = galleryResult?.target === galleryTarget ? galleryResult : null;
  const gallery = activeGallery?.files ?? [];
  const galleryNext = activeGallery?.nextOffset ?? null;
  const galleryTotal = activeGallery?.total ?? 0;
  async function galleryPage(offset = 0) {
    const request = ++galleryRequest.current;
    try {
      const result = await api<{ files: any[]; total: number; nextOffset: number | null }>(
        "/taskboard/files?" + galleryTarget + "&offset=" + offset,
      );
      if (request !== galleryRequest.current) return;
      setGalleryResult(previous => ({
        ...result,
        target: galleryTarget,
        files: offset && previous?.target === galleryTarget ? [...previous.files, ...result.files] : result.files,
      }));
    } catch (e) {
      if (request === galleryRequest.current) toast.error((e as Error).message);
    }
  }
  useEffect(() => {
    if (galleryTarget) void galleryPage();
    return () => { galleryRequest.current++; };
  }, [galleryTarget, data?.files[0]?.id]);
  const load = async () => {
    try {
      const requested = new URLSearchParams(window.location.search).get("assignment");
      const params = new URLSearchParams();
      if (requested) params.set("assignment", requested);
      if (batch) params.set("batch", batch);
      const next = await api<Data>("/taskboard/state?" + params);
      setData({...next,times:next.times.map(t=>attachAttendanceClock(t))});
      setError("");
    } catch (e) {
      setData(current=>current?{...current,workdayGpsEnabled:false}:current);
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    let active = true;
    let inFlight = false;
    let queued = false;
    async function refreshBoard() {
      if (!active) return;
      if (inFlight) { queued = true; return; }
      inFlight = true;
      try { await load(); }
      finally {
        inFlight = false;
        if (active && queued) { queued = false; void refreshBoard(); }
      }
    }
    function refreshVisible() {
      if (document.visibilityState === "visible") void refreshBoard();
    }
    void refreshBoard();
    const timer = window.setInterval(refreshVisible, 5000);
    window.addEventListener("focus", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    const stream = typeof EventSource === "undefined" ? null : new EventSource("/api/taskboard/chat/events");
    stream?.addEventListener("chat", refreshVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
      stream?.close();
    };
  }, [batch]);
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  async function mutate(path: string, body: any, method = "POST") {
    setBusy(true);
    try {
      await api("/taskboard" + path, { method, body });
      await load();
      toast.success("Saved");
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function savePropertyDutyBatch() {
    if (!data || !selectedDutyJobs.length || busy) return;
    const assignments=selectedDutyJobs.flatMap(assignmentId=>{
      const job=data.jobs.find(item=>item.id===assignmentId);if(!job)return[];
      const duties=dutyNames.flatMap(kind=>{
        const member=dutyDrafts[assignmentId]?.[kind];if(member===undefined || member===(job.duties?.[kind]?.member||""))return[];
        return[{kind,member:member||null,expected:job.duties?.[kind]?.member??null}];
      });
      return duties.length?[{assignmentId,duties}]:[];
    });
    if(!assignments.length){toast.message("Choose a different crew member for at least one selected property.");return;}
    setBusy(true);
    try{await api("/taskboard/assignments/duties/bulk",{method:"POST",body:{assignments}});await load();setSelectedDutyJobs([]);setDutyDrafts({});toast.success(`Duties saved for ${assignments.length} properties.`);}
    catch(e){toast.error((e as Error).message);}
    finally{setBusy(false);}
  }
  async function form(e: React.FormEvent<HTMLFormElement>, fn: (d: FormData) => Promise<boolean>) {
    e.preventDefault();
    if (await fn(new FormData(e.currentTarget))) setDialog("");
  }
  const c = (j: Job) => j.caseId ? data?.cases.find(c => c.id === j.caseId) : j.location ? { ...j.location, managerId: j.managerId } : undefined,
    p = (id: string) => data?.people.find((p) => p.id === id),
    day = data?.times.find((t) => t.user_id === me?.id && !t.assignment_id && !t.ended_at),
    active = data?.times.find((t) => t.user_id === me?.id && t.assignment_id && !t.ended_at),
    selected = data?.jobs.find((j) => j.id === jobId),
    person = data?.people.find((p) => p.id === personId);
  const canManage = (j: Job) =>
    me?.role === "owner" || (me?.role === "manager" && c(j)?.managerId === me.id);
  const assignmentLocked = (j: Job) =>
    j.status === "Completed" && !!j.editUntil && new Date(j.editUntil).getTime() <= now;
  const canProfile = (p: any) => me?.role === "owner" || p.manager_id === me?.id ||
    (me?.role === "manager" && data?.jobs.some(j => j.crew.includes(p.id) && j.attendanceManagerId === me.id));
  const clock = (action: string, assignmentId?: string, confirm = false) =>
    mutate("/clock", { action, assignmentId, confirm,...(action==="break"?{breakMinutes}:{}) });
  async function openFile(f: any) {
    setBusy(true);
    try {
      const r = await fetch("/api/taskboard/files/" + encodeURIComponent(f.id), {
        credentials: "same-origin",
      });
      if (!r.ok)
        throw new Error("This file could not be opened. Refresh and check your assignment access.");
      const blob = await r.blob();
      let name=f.name;
      const encodedName=r.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
      if(encodedName)try{name=decodeURIComponent(encodedName);}catch{/* use the known name */}
      setPreview({ id: f.id, url: URL.createObjectURL(blob), mime: blob.type || f.mime, name });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function upload(
    files: FileList | null,
    target: { onsiteDutyKind?:string; servicePhase?:"before"|"after"; dutyKind?:string; lockCount?:string; assignmentId?: string; profileId?: string; workItemId?: string; phase?: "before" | "after" },
  ) {
    if (!files) return;
    const picked=Array.from(files);
    setBusy(true);
    let count = 0;
    try {
      for (const f of picked) {
        setUploadStatus(`Uploading ${count + 1} of ${picked.length}: ${f.name}`);
        const body = new FormData();
        body.append("file", f);
        Object.entries(target).forEach(([k, v]) => body.append(k, v!));
        await api("/taskboard/files", { method: "POST", body });
        count++;
      }
      setUploadStatus(`${count} of ${picked.length} files uploaded.`);
      toast.success(`${count} files uploaded`);
    } catch (e) {
      setUploadStatus(`${count} uploaded. ${(e as Error).message}`);
      toast.error(`${count} uploaded. ${(e as Error).message}`);
    } finally {
      await load();
      setBusy(false);
    }
  }
  if (!data)
    return (
      <div className="p-8">
        {error || "Loading Task Board…"}
        <Button onClick={load}>Retry</Button>
      </div>
    );
  const weekEnd = new Date(week + "T12:00");
  weekEnd.setDate(weekEnd.getDate() + 6);
  const lastDate = localDate(weekEnd);
  const weekJobs = data.jobs.filter((j) => j.date >= week && j.date <= lastDate);
  const compactDate = (date: string) =>
    new Date(date + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const changeWeek = (days: number) => {
    const d = new Date(week + "T12:00");
    d.setDate(d.getDate() + days);
    setWeek(localDate(d));
  };
  const badgeClass = (status: string) => status.toLowerCase().replaceAll(" ", "-");
  const initial = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  const dailyCount = (test: (j: Job) => boolean) =>
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date(week + "T12:00");
      d.setDate(d.getDate() + i);
      return weekJobs.filter((j) => j.date === localDate(d) && test(j)).length;
    });
  const dayJobs = view === "day" ? data.jobs.filter(j => j.date === selectedDay) : [];
  const rows = (view === "day" ? dayJobs : weekJobs).filter(
    (j) =>
      (filter === "All" || j.status === filter) &&
      (!crewFilter || j.crew.includes(crewFilter)) &&
      `${j.title} ${c(j)?.number} ${c(j)?.tenant} ${c(j)?.address} ${assignmentLocation(c(j))} ${j.crew.map((id) => p(id)?.name || "").join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const dayGroups = new Map<string, Job[]>();
  if (view === "day") {
    for (const job of rows) {
      const location = assignmentLocation(c(job)) || "Location unspecified";
      const group = dayGroups.get(location) ?? [];
      group.push(job);
      dayGroups.set(location, group);
    }
    for (const group of dayGroups.values()) group.sort((a, b) => a.time.localeCompare(b.time));
  }

  function selectDay(date: string) {
    const start = new Date(date + "T12:00");
    start.setDate(start.getDate() - start.getDay());
    setWeek(localDate(start));
    setSelectedDay(date);
    setView("day");
  }

  function moveSchedule(direction: number) {
    if (view !== "day") {
      changeWeek(direction * 7);
      return;
    }
    const next = new Date(selectedDay + "T12:00");
    next.setDate(next.getDate() + direction);
    selectDay(localDate(next));
  }

  const saveJob = (j: Job, patch: Partial<Job>) =>
    mutate("/assignments/" + j.id, { ...j, ...patch }, "PUT");
  function openAssignmentMap(date: string, focusedId?: string) {
    const items = data!.jobs.filter(job => job.date === date).flatMap(job => {
      const record = c(job);
      const street = record?.address?.trim();
      if (!street) return [];
      return [{
        id: job.id,
        title: job.title,
        address: [street, record.city, record.state, record.zip].filter(Boolean).join(", "),
        state: record.state?.trim().toUpperCase() || "",
        county: record.county,
        time: assignmentTime(job.time, use24HourTime),
      }];
    });
    setAssignmentMap({ date, items, focusedId });
  }

  const unreadJobs = data.jobs.filter(job => unreadChat[job.id] > 0);
  const unreadTotal = unreadJobs.reduce((total, job) => total + unreadChat[job.id], 0);
  function openAssignmentChat(id: string) {
    setUnreadOpen(false);
    if (jobId === id) setDetailTab("Chat");
    else {
      openChatFor.current = id;
      setJob(id);
    }
  }

  function openProfileAssignment(id: string, chat = false) {
    setPerson("");
    if (chat) openAssignmentChat(id);
    else {
      setJob(id);
      setDetailTab("Overview");
    }
  }

  const assignmentCard = (j: Job, fromProfile: boolean) => (
    <article
      key={j.id}
      className={`tb-job ${jobId === j.id ? "tb-selected-assignment" : ""} ${j.status === "In Progress" ? "in-progress" : ""} ${active?.assignment_id === j.id ? "tb-current-work" : ""}`}
      draggable={!fromProfile && canManage(j) && !assignmentLocked(j)}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", j.id)}
    >
      <button className="tb-job-main" aria-pressed={jobId === j.id} onClick={() => fromProfile ? openProfileAssignment(j.id) : setJob(j.id)}>
        <div className="tb-job-top">
          <span>
            <Clock size={13} />
            {new Date(j.date + "T12:00").toLocaleDateString("en-US", { month: "numeric", day: "numeric" })} · {assignmentTime(j.time, use24HourTime)}
          </span>
          {!fromProfile && canManage(j) && !assignmentLocked(j) && <GripVertical size={14} />}
        </div>
        {active?.assignment_id === j.id && (
          <span className="tb-working-label">
            {active.break_started_at ? "On break · current case" : "Working now"}
          </span>
        )}
        <div className="tb-job-ref">{c(j)?.number}</div>
        <h3>{j.title}</h3>
        <b className="tb-tenant">{c(j)?.tenant}</b>
        {assignmentLocation(c(j)) && (
          <span className="mb-2 inline-flex rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
            {assignmentLocation(c(j))}
          </span>
        )}
        <div className="tb-card-status">
          <span className={"tb-badge " + badgeClass(j.status)}>{j.status}</span>
          {j.reviewState === "Pending review" && <span className="tb-badge bg-amber-100 text-amber-900">Awaiting review</span>}
          {!j.followCase && <span className="tb-override">Override</span>}
        </div>
        {data.jobs.some(
          (a) =>
            a.id !== j.id &&
            a.date === j.date &&
            !["Completed", "Cancelled"].includes(a.status) &&
            !["Completed", "Cancelled"].includes(j.status) &&
            a.crew.some((id) => j.crew.includes(id)) &&
            Math.abs(
              Number(a.time.slice(0, 2)) * 60 +
                Number(a.time.slice(3)) -
                (Number(j.time.slice(0, 2)) * 60 + Number(j.time.slice(3))),
            ) < Math.max(a.minutes, j.minutes),
        ) && (
          <small className="tb-flag">Crew schedules may overlap - review the planned time.</small>
        )}
        {j.reviewState && <small>{j.reviewState}</small>}
      </button>
      {c(j)?.address?.trim() && (
        <button type="button" className="flex w-full items-start gap-1.5 px-3 pb-2 text-left text-xs text-primary hover:underline"
          onClick={() => openAssignmentMap(j.date, j.id)}>
          <MapPin size={13} className="shrink-0" aria-hidden="true" />
          <span>{c(j)?.address}</span>
        </button>
      )}
      <footer>
        <button
          className="tb-card-crew"
          onClick={() => fromProfile ? openProfileAssignment(j.id) : office && p(j.leadId) ? setPerson(j.leadId) : setJob(j.id)}
          aria-label={"View crew for " + c(j)?.number}
        >
          <span className="tb-avatar-stack">
            {j.crew.slice(0, 3).map((id, i) => (
              <span className={"tb-avatar small tb-crew-colour-" + i} key={id}>
                {initial(p(id)?.name || "Crew member")}
              </span>
            ))}
          </span>
          <span>
            {(p(j.leadId)?.name || p(j.crew[0])?.name)?.split(" ")[0] ||
              (j.crew.length ? "Crew assigned" : "No crew assigned")}
            {j.crew.length > 1 && <small>+{j.crew.length - 1} crew</small>}
          </span>
        </button>
        {!!unreadChat[j.id] && (
          <button type="button" className="ml-auto inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary"
            aria-label={unreadChat[j.id] + " unread messages for " + j.title}
            onClick={() => fromProfile ? openProfileAssignment(j.id, true) : openAssignmentChat(j.id)}>
            <Bell size={14} aria-hidden="true" /> <span>{unreadChat[j.id]}</span>
          </button>
        )}
        <button
          className="tb-card-open"
          aria-label={"Open " + c(j)?.number}
          onClick={() => fromProfile ? openProfileAssignment(j.id) : setJob(j.id)}
        >
          <Eye size={15} />
        </button>
      </footer>
    </article>
  );
  const card = (j: Job) => assignmentCard(j, false);

  const files = (items: any[]) => (
    <>
      {uploadStatus && <p role="status">{uploadStatus}</p>}
      <p>
        {items.length} of {galleryTotal} files
      </p>
      <div className="tb-evidence-grid">
        {items.map((f) => (
          <button key={f.id} className="tb-panel" onClick={() => openFile(f)}>
            <Folder size={20} />
            <b>{f.name}</b>
            <small>{Math.ceil(f.bytes / 1024)} KB · {f.uploader_name || "Unknown uploader"} · Open preview</small>
          </button>
        ))}
      </div>
      {galleryNext !== null && (
        <Button variant="outline" disabled={busy} onClick={() => galleryPage(galleryNext)}>
          Load more files
        </Button>
      )}
    </>
  );
  const pendingServices = office ? data.jobs.filter(j => j.reviewState === "Pending review") : [];
  const pendingTime = office ? data.times.filter(t =>
    t.ended_at && t.status === "Pending" && canReviewTime(data, me, t)) : [];
  const pendingCases = pendingTime.filter(t => t.assignment_id).length;
  const pendingDays = pendingTime.length - pendingCases;
  const selectedTimes = selected ? data.times.filter(t => t.assignment_id === selected.id) : [];
  const pendingSelectedTimes = selectedTimes.filter(t => t.ended_at && t.status === "Pending" &&
    canReviewTime(data, me, t)).length;
  function openTime(mode: "day" | "case", pending = false, assignmentId?: string) {
    setJob("");
    setTimeView({ mode, pending, assignmentId });
    setPage("time");
  }
  const approveTime = (id: string) => mutate("/time/" + id + "/review", {});
  const assignmentUpdates = selected ? data.updates.filter(update => update.assignment_id === selected.id) : [];
  const assignmentDetails = selected && (
    <div className="tb-assignment-details tb-working-modal">
      <header className="tb-detail-heading">
        {page === "board" && <button className="tb-panel-view-switch" onClick={() => setDetailMode(detailMode === "slide" ? "pinned" : "slide")}><PanelRight size={14}/>{detailMode === "slide" ? "Keep beside board" : "Open as slide-out"}</button>}
        <div className="tb-heading-top"><div className="tb-kicker">ASSIGNMENT · {c(selected)?.number || "Standalone"}</div><span className={"tb-badge " + badgeClass(selected.status)}>{selected.status}</span></div>
        <h2>{selected.title}</h2>
        <p>{[c(selected)?.tenant, c(selected)?.community, c(selected)?.ref].filter(Boolean).join(" · ")}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={async()=>{
            try{await copyAssignmentLink(selected.id);toast.success("Assignment link copied");}
            catch{toast.error("Clipboard unavailable. Select and copy the link below.");}
          }}><Link2 size={15}/> Copy assignment link</Button>
          <details className="text-xs"><summary className="cursor-pointer text-muted-foreground">Show link</summary>
            <input aria-label="Assignment link" readOnly value={assignmentLink(selected.id)} onFocus={e=>e.currentTarget.select()} className="w-full rounded border p-2"/>
          </details>
        </div>
        <div className="tb-detail-meta"><span><CalendarDays size={15}/>{compactDate(selected.date)} · {assignmentTime(selected.time, use24HourTime)}</span>{office && selected.caseId && <a href={"/cases/" + encodeURIComponent(selected.caseId)}><Folder size={14}/>Open case file</a>}</div>
        {office && <div className="mt-3 flex flex-wrap items-center gap-2"><TrackCrew assignment={selected.id}/><span className="text-xs text-muted-foreground">View active drive GPS</span></div>}
      </header>
      <nav className="tb-detail-tabs" aria-label="Assignment sections">
        {["Overview", "Crew", ...(selected.onsiteDutyProgress?["Onsite duties"]:[]), "Activity", "Evidence", "Work hours", ...(office ? ["Travel"] : []), "Chat"].map(t => <button key={t} className={detailTab === t ? "active" : ""} aria-pressed={detailTab === t} onClick={() => setDetailTab(t)}>{t}{t === "Evidence" && <small>{galleryTotal}</small>}{t==="Onsite duties"&&selected.onsiteDutyProgress&&<small>{selected.onsiteDutyProgress.completed}/{selected.onsiteDutyProgress.total}</small>}{t === "Chat" && !!unreadChat[selected.id] && <small>{unreadChat[selected.id]}</small>}</button>)}
      </nav>
      <div className={"tb-detail-body" + (detailTab === "Overview" ? " tb-overview-layout" : "")}>
      {detailTab === "Travel" && office && <AssignmentTravel assignment={selected.id} highlighted={new URLSearchParams(window.location.search).get("eta") || ""}/>}
      {detailTab === "Overview" && <>
        <div className="tb-overview-workspace">
          <div className="tb-overview-primary">
            <div className="tb-overview-title"><span>WORKSPACE</span><h3>Service progress</h3></div>
              <form
                key={selected.id + ":" + selected.version}
                onSubmit={(e) =>
                  form(e, (d) =>
                    mutate("/assignments/" + selected.id + "/update", {
                      text: label(d, "note") || "Checklist and ETA updated.",
                      ...(label(d, "eta") ? { eta: label(d, "eta") } : {}),
                      checklist: selected.checklist.map((x, i) => ({
                        ...x,
                        done: d.has("check" + i),
                      })),
                    }),
                  )
                }
              >
                <div className="tb-checklist-heading"><div><h3>Service checklist & ETA</h3><p>Track progress and share an update.</p></div><span className="tb-progress-count">{selected.checklist.filter(item => item.done).length}/{selected.checklist.length} completed</span></div>
                {selected.checklist.map((x, i) => (
                  <label className="tb-check" key={i}>
                    <input type="checkbox" name={"check" + i} defaultChecked={x.done} />
                    {x.text}
                  </label>
                ))}
                <label>
                  Estimated arrival
                  <input name="eta" type="time" defaultValue={selected.eta} />
                </label>
                <label>
                  Case update
                  <textarea
                    name="note"
                    maxLength={5000}
                    placeholder="Share progress with the office"
                  />
                </label>
                <Button disabled={busy}>Save case update</Button>
              </form>
          </div>
          <aside className="tb-overview-context" aria-label="Service information">
            <div className="tb-overview-title"><span>REFERENCE</span><h3>Service details</h3></div>
        <section className="tb-detail-summary" aria-label="Service summary">
          <div className="tb-detail-location"><span className="tb-detail-icon"><MapPin size={20}/></span><div><small>SERVICE LOCATION</small><h3>{c(selected)?.address?.trim() ? (
            <button type="button" className="text-left text-primary hover:underline"
              onClick={() => openAssignmentMap(selected.date, selected.id)}>{c(selected)?.address}</button>
          ) : "No address recorded"}</h3><p>{[c(selected)?.community,c(selected)?.city,c(selected)?.state].filter(Boolean).join(" · ")}</p></div></div>
          <div className="tb-detail-grid">
            <span><small>Scheduled service</small><b>{compactDate(selected.date)} · {assignmentTime(selected.time, use24HourTime)}</b></span>
            <span><small>Expected duration</small><b>{selected.minutes} minutes</b></span>
            <span><small>Responsible manager</small><b>{data.managers.find(m => m.id === c(selected)?.managerId)?.name || "Not available"}</b></span>
            <span><small>Priority</small><b>{c(selected)?.priority || "Not recorded"}</b></span>
            <span><small>Scheduling source</small><b>{selected.followCase ? "Follows case service date" : "Assignment-only date override"}</b></span>
            <span><small>Crew lead</small><b>{p(selected.leadId)?.name || "No lead selected"}</b></span>
          </div>
        </section>
        <section className="tb-panel tb-detail-section"><div className="tb-section-heading"><span className="tb-detail-icon"><List size={18}/></span><div><h3>Service instructions</h3><p>Guidance for the assigned crew</p></div></div><p className="tb-instruction-text">{selected.instructions || "No additional instructions recorded."}</p></section>
        {!selected.caseId && (
          <section className="tb-panel flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3>Standalone service</h3>
              <p className="text-sm text-muted-foreground">This service is not attached to a case file.</p>
            </div>
            {office && canManage(selected) && can(me, "cases.edit") && selected.location?.clientId && !selected.serviceInvoiceId && selected.status !== "Cancelled" && (
              <Button type="button" variant="outline" disabled={busy} onClick={() => {
                setCaseToLink(null);
                setDialog("link-case");
              }}>
                <Folder size={15} aria-hidden="true" /> Link to a case file
              </Button>
            )}
          </section>
        )}
        {office && (selected.serviceInvoiceId || (canManage(selected) && can(me, "invoices.create") && can(me, "cases.edit") && selected.status === "Completed")) && (
          <section className="tb-panel">
            <h3>Service invoice</h3>
            {selected.serviceInvoiceId ? (
              <Button asChild variant="outline"><a href={"/api/taskboard/service-invoices/" + encodeURIComponent(selected.serviceInvoiceId) + "/pdf"} target="_blank" rel="noopener noreferrer">Open invoice PDF</a></Button>
            ) : (
              <Button disabled={busy} onClick={() => setInvoiceReviewId(selected.id)}>Review service invoice</Button>
            )}
          </section>
        )}
        {!!selected.workItems?.length && (
          <section className="tb-panel">
            <h3>Work items</h3>
            <ul className="divide-y">
              {selected.workItems.map(item => (
                <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                  <span className="min-w-0">
                    <small className="block text-muted-foreground">{item.kind === "unit" ? "Unit " + item.unit : workItemLabels[item.kind]}</small>
                    <span className="break-words">{item.description}</span>
                  </span>
                  {office && item.priceCents !== undefined && <span className="font-medium tabular-nums">{workItemPrice.format(item.priceCents / 100)}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
          </aside>
        </div>
      </>}
      {detailTab==="Onsite duties" && me && selected.onsiteDuties && selected.onsiteDutyProgress && <OnsiteDutiesPanel
        key={selected.id} duties={selected.onsiteDuties} progress={selected.onsiteDutyProgress} crew={selected.crew} user={me.id} lead={selected.leadId}
        manage={office&&canManage(selected)&&can(me,"taskboard.edit")} closed={["Completed","Cancelled"].includes(selected.status)} busy={busy}
        name={id=>p(id)?.name||selected.crewNames?.[id]||id}
        assign={(kind,member)=>void mutate("/assignments/"+encodeURIComponent(selected.id)+"/onsite-duties/"+kind+"/assign",{member,version:selected.version})}
        complete={kind=>void mutate("/assignments/"+encodeURIComponent(selected.id)+"/onsite-duties/"+kind+"/complete",{})}
        upload={(kind,files)=>void upload(files,{assignmentId:selected.id,onsiteDutyKind:kind})}
        view={id=>void openFile(gallery.find(f=>f.id===id)||{id,name:"Onsite evidence",mime:"application/octet-stream"})}/>}
      {detailTab==="Crew" && me && <PropertyDuties key={selected.id} job={selected} user={me.id}
        manage={office && canManage(selected) && can(me,"taskboard.edit")} closed={assignmentLocked(selected)||selected.status==="Cancelled"} busy={busy}
        name={id=>p(id)?.name || selected.crewNames?.[id] || id} assign={(kind,member,expected)=>void mutate("/assignments/"+encodeURIComponent(selected.id)+"/duty",{kind,member,expected})}
        release={office ? (kind,file,enable)=>void mutate("/assignments/"+encodeURIComponent(selected.id)+"/release",{kind,file,enable}) : undefined}
        view={id=>void openFile({id,name:"Property task photo",mime:"image/jpeg"})}
        submit={kind=>void mutate("/assignments/"+selected.id+"/duty/"+kind+"/submit",{})}
        upload={(kind,files,count)=>void upload(files,{assignmentId:selected.id,dutyKind:kind,...(count!==undefined?{lockCount:count}:{})})}/>}
      {detailTab === "Crew" && (
        <section className="tb-panel">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
            <h3 className="!mb-0">Assigned crew</h3>
            {canManage(selected) && (
              <Button type="button" variant="outline" size="sm" disabled={busy || assignmentLocked(selected)}
                onClick={() => setDialog("edit")}>
                <Users size={15} aria-hidden="true" /> Manage assigned crew
              </Button>
            )}
          </div>
          {!selected.crew.length ? <p className="pt-3 text-muted-foreground">No crew assigned.</p> : (
            <ul className="divide-y">
              {selected.crew.map(id => (
                <li key={id} className="flex items-center gap-3 py-3">
                  <span className="tb-avatar small" aria-hidden="true">{initial(p(id)?.name || "Crew")}</span>
                  <span className="min-w-0 text-sm">
                    <b className="block">{p(id)?.name || selected.crewNames?.[id] || data.assignableOffice?.find(p => p.id === id)?.name || "Assigned person"}</b>
                    {office && selected.leadId && id!==selected.leadId && <label><input type="checkbox" disabled={busy} checked={(selected.chatGrants?.[selected.leadId]??[]).includes(id)} onChange={e=>void mutate("/assignments/"+selected.id+"/chat-access",{member:id,enable:e.target.checked})}/>Give lead access to conversation</label>}
                    <small className="block text-muted-foreground">{id === selected.leadId ? "Crew lead" : "Crew member"}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {detailTab === "Chat" && me && (
        <AssignmentChat key={selected.id} assignmentId={selected.id} userId={me.id}
          canSend={me.role !== "manager" || can(me, "cases.edit")} sidePanel />
      )}
      {detailTab === "Activity" && (
        <section className="grid gap-5" aria-label="Assignment updates">
          {me && (me.role !== "manager" || can(me, "cases.edit")) && (
            <form className="tb-panel space-y-3" key={selected.id} onSubmit={async (event) => {
              event.preventDefault();
              const updateForm = event.currentTarget;
              const fields = new FormData(updateForm);
              const text = label(fields, "text").trim();
              if (!text) {
                toast.error("Enter an update before posting.");
                return;
              }
              if (await mutate("/assignments/" + encodeURIComponent(selected.id) + "/update", {
                text,
                kind: label(fields, "kind"),
              })) updateForm.reset();
            }}>
              <h3>Keep the office informed</h3>
              <label>
                Update type
                <select name="kind" defaultValue={office ? "office note" : "progress update"} disabled={busy}>
                  <option value="office note">Office note</option>
                  <option value="progress update">Progress update</option>
                  <option value="completion note">Completion note</option>
                </select>
              </label>
              <label>
                Update
                <textarea name="text" rows={3} maxLength={5000} required disabled={busy} />
              </label>
              <Button type="submit" disabled={busy}>Post update to case</Button>
            </form>
          )}
          <div>
            <h3>Updates</h3>
            <div className="grid gap-3">
              {assignmentUpdates.map(update => (
                <article className="tb-panel space-y-2" key={update.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b>{update.name}</b>
                    <time dateTime={update.at}>{new Date(update.at).toLocaleString()}</time>
                  </div>
                  <span className="tb-badge capitalize">{update.kind || "crew update"}</span>
                  <p className="whitespace-pre-wrap break-words">{update.text}</p>
                  {office && c(selected)?.number && <small>Shared with {c(selected)?.number}</small>}
                </article>
              ))}
              {!assignmentUpdates.length && <p className="tb-info">No activity recorded yet.</p>}
            </div>
          </div>
        </section>
      )}
      {detailTab === "Evidence" && <section className="space-y-4">
              <h3>Evidence</h3>
              {me?.role==="crew" && selected.leadId===me.id && <div className="tb-panel space-y-3">
                <h4>Required lead service photos</h4>
                {(["before","after"] as const).map(phase=><label key={phase}>
                  {phase==="before"?"Before work":"After work"} · {gallery.some(f=>f.service_phase===phase&&f.uploaded_by===me.id)?"Uploaded":"Required"}
                  <input type="file" accept="image/*" disabled={busy} onChange={e=>{
                    const input=e.currentTarget;
                    void upload(input.files,{assignmentId:selected.id,servicePhase:phase}).finally(()=>{input.value="";});
                  }}/>
                </label>)}
              </div>}
              {selected.workItems?.map(item => (
                <article key={item.id} className="tb-panel space-y-3">
                  <h4 className="font-medium">{item.kind === "unit" ? "Unit " + item.unit : workItemLabels[item.kind]} · {item.description}</h4>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(["before", "after"] as const).map(phase => {
                      const photos = gallery.filter(file => file.work_item_id === item.id && file.photo_phase === phase);
                      return (
                        <div key={phase} className="min-w-0 rounded-lg border p-3">
                          {(me?.role!=="crew" || selected.leadId===me.id) && <label>{phase === "before" ? "Before photos" : "After photos"}
                            <input type="file" accept="image/*" multiple disabled={busy}
                              onChange={e => {
                                const input = e.currentTarget;
                                void upload(input.files, { assignmentId: selected.id, workItemId: item.id, phase })
                                  .finally(() => { input.value = ""; });
                              }} />
                          </label>}
                          <div className="mt-3 flex flex-wrap gap-2">
                            {photos.map(photo => <button key={photo.id} type="button" title={photo.name}
                              aria-label={"View " + photo.name} onClick={() => void openFile(photo)}
                              className="h-20 w-20 overflow-hidden rounded-lg border bg-muted focus-visible:ring-2 focus-visible:ring-primary">
                              <img loading="lazy" alt={photo.name} className="h-full w-full object-cover"
                                src={"/api/taskboard/files/" + encodeURIComponent(photo.id)} />
                            </button>)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              ))}
              {me?.role!=="crew" && <label>
                Upload photos, documents, audio or video (up to 25 MB each)
                <input
                  disabled={busy}
                  type="file"
                  multiple
                  onChange={(e) => upload(e.target.files, { assignmentId: selected.id })}
                />
                <input
                  aria-label="Take a case photo"
                  disabled={busy}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => upload(e.target.files, { assignmentId: selected.id })}
                />
              </label>}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div><h4 className="font-semibold">Evidence gallery</h4><p className="text-sm text-muted-foreground">Grouped by duty and uploader.</p></div>
                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{galleryTotal} files</span>
                </div>
                {(() => {
                  const labels: Record<string,string> = {"SET-1":"Setout · Set 1","SET-2":"Setout · Set 2","TRA":"Trashout","VAL":"Valuables","LOC":"Lock changes"};
                  const groups = new Map<string,{label:string;uploader:string;files:any[]}>();
                  for (const file of gallery) {
                    const duty = Object.entries(selected.duties ?? {}).find(([, value]) => value?.files?.includes(file.id))?.[0];
                    const item = selected.workItems?.find(item => item.id === file.work_item_id);
                    const label = file.onsite_duty_kind ? "Onsite · "+(onsiteDefinitions.find(d=>d.kind===file.onsite_duty_kind)?.label||file.onsite_duty_kind) : duty ? labels[duty] || duty
                      : file.service_phase ? "Service · " + (file.service_phase === "before" ? "Before work" : "After work")
                      : item ? [item.kind === "unit" ? "Unit " + item.unit : workItemLabels[item.kind], file.photo_phase].filter(Boolean).join(" · ")
                      : "General evidence";
                    const key = label + ":" + (file.uploaded_by || "unknown");
                    const group = groups.get(key) ?? {label,uploader:file.uploader_name || p(file.uploaded_by)?.name || "Unknown uploader",files:[] as any[]};
                    group.files.push(file); groups.set(key,group);
                  }
                  return [...groups.entries()].map(([key,group]) => (
                    <article key={key} className="overflow-hidden rounded-xl border bg-card">
                      <header className="flex items-center justify-between gap-3 border-b bg-muted/40 px-4 py-3">
                        <div className="min-w-0"><h5 className="font-semibold">{group.label}</h5>
                          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Users size={15}/> Uploaded by {group.uploader}</p></div>
                        <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs">{group.files.length} files</span>
                      </header>
                      <div className="flex flex-wrap gap-2 p-3">
                        {group.files.map(file => <button key={file.id} type="button" onClick={() => void openFile(file)}
                          title={file.name} aria-label={"View " + file.name}
                          className="flex h-20 w-20 flex-col items-center justify-center overflow-hidden rounded-lg border bg-muted text-primary focus-visible:ring-2 focus-visible:ring-primary">
                          {file.mime?.startsWith("image/") ?
                            <img loading="lazy" alt={file.name} className="h-full w-full object-cover"
                              src={"/api/taskboard/files/" + encodeURIComponent(file.id)} /> :
                            <><Folder size={20}/><span className="max-w-full truncate px-1 text-xs">{file.name}</span></>}
                        </button>)}
                      </div>
                    </article>
                  ));
                })()}
                {!gallery.length && <p className="text-sm text-muted-foreground">No evidence files loaded yet.</p>}
                {galleryNext !== null && <Button variant="outline" disabled={busy} onClick={() => galleryPage(galleryNext)}>Load more files</Button>}
              </div>
</section>}
      {detailTab === "Work hours" && <>
        {me?.role === "crew" && selected.crew.includes(me.id) && (
          <OnsiteMilestones
            times={selected.onsiteTimes?.[me.id]}
            canRecord={action => selected.status !== "Cancelled" &&
              (selected.status !== "Completed" || (action === "departure" && !assignmentLocked(selected)))}
            disabled={busy}
            onRecord={action => {
              const path="/assignments/"+encodeURIComponent(selected.id)+"/onsite-time";
              if(["arrival","departure"].includes(action) && navigator.geolocation){
                navigator.geolocation.getCurrentPosition(pos=>void mutate(path,{action,position:{lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy}}),()=>void mutate(path,{action}),{timeout:8000,maximumAge:15000});
              }else void mutate(path,{action});
            }}
          />
        )}
        {office && (
          <section className="space-y-3" aria-label="Crew onsite attendance">
            <div>
              <h3 className="font-semibold">Crew onsite attendance</h3>
              <p className="text-sm text-muted-foreground">Arrival, start, end and departure for this service.</p>
            </div>
            {[...new Set([...selected.crew, ...Object.keys(selected.onsiteTimes ?? {})])].map(member => (
              <OnsiteMilestones key={member} times={selected.onsiteTimes?.[member]}
                name={p(member)?.name || selected.crewNames?.[member] || data.assignableOffice?.find(person => person.id === member)?.name || "Crew member"} />
            ))}
            {!selected.crew.length && !Object.keys(selected.onsiteTimes ?? {}).length &&
              <p className="text-sm text-muted-foreground">No crew assigned to this service.</p>}
          </section>
        )}
        {me?.role === "crew" && selected.crew.includes(me.id) && (
          <section className="tb-panel space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3>Your case work</h3>
                <strong className="text-3xl font-semibold tabular-nums">
                  {data.times.filter(t => t.assignment_id === selected.id && t.user_id === me.id)
                    .reduce((sum, t) => sum + hours(t, now), 0).toFixed(2)} h
                </strong>
              </div>
              <span className="tb-badge">
                {active?.assignment_id === selected.id
                  ? day?.break_started_at ? "On break" : "Timer running"
                  : "Timer stopped"}
              </span>
            </div>
            {active?.assignment_id === selected.id ? (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2">
                <Button disabled={busy} variant="outline" onClick={() => clock(day?.break_started_at ? "resume" : "break")}>
                  {day?.break_started_at ? "Resume work" : "Start break"}
                </Button>
                <Button disabled={busy} onClick={() => clock("case-finish")}>Finish case work</Button>
              </div>
            ) : active ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-muted-foreground">Finish the active case before starting this one.</p>
                <Button variant="outline" size="sm" onClick={() => setJob(active.assignment_id)}>Open active case</Button>
              </div>
            ) : !["Completed", "Cancelled"].includes(selected.status) && (
              <Button disabled={busy || !!day?.break_started_at} onClick={() => clock("case-start", selected.id)}>
                <Play size={15} /> {day ? "Start case work" : "Clock in & start case"}
              </Button>
            )}
            {!active && day?.break_started_at && <p className="text-muted-foreground">Resume your working day to start case work.</p>}
            <p className="border-t pt-3 text-muted-foreground">
              Case work counts toward your working day. Finishing a case keeps your day clock running.
            </p>
          </section>
        )}
        <section className="tb-panel space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3>Assignment time entries</h3>
            {pendingSelectedTimes > 0 && <span className="tb-badge">{pendingSelectedTimes} pending approval</span>}
          </div>
          {selectedTimes.map(t => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
              <div className="min-w-0 text-sm">
                <b>{p(t.user_id)?.name || "Crew member"}</b>
                <small className="block text-muted-foreground">{new Date(t.started_at).toLocaleString()} · {hours(t, now).toFixed(2)} h</small>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="tb-badge">{t.status}</span>
                {t.status === "Draft" && t.user_id===me?.id && <Button size="sm" disabled={busy} onClick={()=>mutate("/time/"+t.id+"/submit",{})}>Submit attendance</Button>}
                {t.ended_at && t.status === "Pending" && canReviewTime(data, me, t) &&
                  !futureAttendanceMs(t, now) && !(t.attendance_overlaps?.length) && <Button size="sm" disabled={busy} onClick={() => approveTime(t.id)}>Approve hours</Button>}
              </div>
            </div>
          ))}
          {!selectedTimes.length && <p className="text-sm text-muted-foreground">No service timer entries recorded yet. Onsite milestones are shown above.</p>}
          {pendingSelectedTimes > 0 && (
            <div className="border-t pt-4">
              <Button className="w-full whitespace-normal h-auto min-h-10" variant="outline"
                onClick={() => openTime("case", true, selected.id)}>
                Review time &amp; attendance
              </Button>
            </div>
          )}
        </section>
      </>}
      {(selected.reviewState || me?.role === "crew" || (canManage(selected) && detailTab !== "Crew")) && (
      <section className="tb-panel space-y-3">
        {pendingOnsite(selected.onsiteDutyProgress)&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/50 p-3 text-sm"><span>Complete all onsite duties before submitting or accepting work.</span><Button type="button" size="sm" variant="outline" onClick={()=>setDetailTab("Onsite duties")}>View duties</Button></div>}
        <h3>{canManage(selected) && detailTab !== "Crew" ? "Assignment actions" : "Work review"}</h3>
              {selected.reviewState && (
                <p className="tb-info">
                  Review: {selected.reviewState} {selected.reviewFeedback}
                </p>
              )}
              {me?.role === "crew" && selected.leadId === me.id && (
                <Button
                  disabled={
                    busy ||
                    selected.reviewState === "Pending review" || pendingOnsite(selected.onsiteDutyProgress) ||
                    ["Completed", "Cancelled"].includes(selected.status)
                  }
                  onClick={() =>
                    mutate("/assignments/" + selected.id + "/update", {
                      text: "Work completed. Please review the checklist and evidence.",
                      submit: true,
                    })
                  }
                >
                  Submit work for manager review
                </Button>
              )}
              {canManage(selected) && (
                <>
                  {detailTab !== "Crew" && (
                    assignmentLocked(selected) ? (
                      <div className="grid gap-2">
                        <p className="text-sm text-muted-foreground">The assignment edit window has closed.</p>
                        {(me?.role === "owner" || can(me, "cases.edit")) && <Button type="button" variant="outline" disabled={busy}
                          onClick={() => void mutate("/assignments/" + encodeURIComponent(selected.id) + "/reopen-editing", {})}>
                          Reopen editing
                        </Button>}
                      </div>
                    ) : <Button variant="outline" onClick={() => setDialog("edit")}>
                      Edit date, status & crew
                    </Button>
                  )}
                  {selected.reviewState === "Pending review" && (
                    <form
                      onSubmit={(e) =>
                        form(e, (d) =>
                          mutate("/assignments/" + selected.id + "/review", {
                            accept: label(d, "decision") === "accept",
                            feedback: label(d, "feedback"),
                            reasonCode: label(d, "reasonCode") || "quality",
                          }),
                        )
                      }
                    >
                      <h3>Review submitted work</h3>
                      <select name="decision" required defaultValue={pendingOnsite(selected.onsiteDutyProgress)?"":"accept"} key={String(pendingOnsite(selected.onsiteDutyProgress))}>
                        {pendingOnsite(selected.onsiteDutyProgress)&&<option value="" disabled>Choose decision</option>}
                        <option value="accept" disabled={pendingOnsite(selected.onsiteDutyProgress)}>Accept completed work</option>
                        <option value="changes">Request changes</option>
                      </select>
                      <label>Review reason<select name="reasonCode"><option value="quality">General quality / changes</option><option value="missingPhotos">Missing photos</option></select></label>
                      <textarea
                        name="feedback"
                        placeholder="Feedback (required when requesting changes)"
                      />
                      <Button disabled={busy}>Save manager decision</Button>
                    </form>
                  )}
                </>
              )}
</section>)}
      </div>
    </div>
  );
  const profileDetails = person && (() => {
    const supervisor = office && canProfile(person);
    const self = person.id === me?.id;
    const canManageAccount = supervisor && can(me, "crew.edit");
    const canEdit = (self || (supervisor && (can(me, "cases.edit") || canManageAccount))) &&
      (me?.role !== "manager" || can(me, "cases.edit") || canManageAccount);
    const tabs: CrewProfileTab[] = ["Overview", "Assignments", "Documents", "Agreements", "Incidents"];
    const allowedTabs = tabs.filter(tab =>
      tab === "Agreements" ? self || can(me,"document_studio.manage") :
      (tab === "Base pay" || tab === "Vehicle") ? supervisor && ["owner", "manager"].includes(me?.role || "") :
      tab === "Performance" || tab === "Incidents" ? supervisor :
        tab === "Documents" || tab === "Onboarding" ? supervisor || self : true);
    const tab = allowedTabs.includes(profileTab) ? profileTab : "Overview";
    const jobs = data.jobs.filter(job => job.crew.includes(person.id));
    const groups = data.groups.filter(group => group.members.includes(person.id));
    const arrangement = person.data.arrangement;
    const lead = ["Own crew lead", "Office crew lead"].includes(arrangement) ||
      jobs.some(job => job.leadId === person.id) || groups.some(group => group.lead_id === person.id);
    const manager = data.managers.find(member => member.id === person.manager_id);
    const answered = data.onboardingQuestions.filter(question => person.data.onboarding?.[question]?.trim()).length;
    const adjustment = Number(person.data.performance) || 0;
    const insight = supervisor ? crewInsights(data, person.id, localDate(new Date(now)), adjustment) : null;
    const saveProfile = (body: Record<string, unknown>) => mutate("/crew/" + person.id, body, "PATCH");
    const info = [
      ["Email address", person.email], ["Phone number", person.phone],
      ["Service areas", person.data.area], ["Crew arrangement", arrangement],
    ];
    return (
      <div className="tb-assignment-details tb-working-modal">
        <div className="sticky top-0 z-10 bg-card">
        <header className="flex items-center gap-4 px-6 pb-5 pt-7 pr-12">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary" aria-hidden="true">{initial(person.name)}</span>
          <div className="min-w-0">
            {profileMode === "slide"
                  ? <SheetTitle className="break-words text-2xl font-semibold">{person.name}</SheetTitle>
                  : <h2 className="break-words text-2xl font-semibold">{person.name}</h2>}
            <p className="mt-1 text-sm text-muted-foreground">{[lead ? "Crew lead" : "Crew member", ...groups.map(group => group.name)].join(" · ")}</p>
          </div>
        </header>
        <button type="button" className="tb-panel-view-switch ml-6"
                  onClick={() => setProfileMode(mode => mode === "slide" ? "pinned" : "slide")}>
                  <PanelRight size={14} aria-hidden="true" />
                  {profileMode === "slide" ? "Keep beside board" : "Open as slide-out"}
                </button>
                <nav className="tb-detail-tabs" aria-label="Crew profile sections">
          {allowedTabs.map(item => (
            <button key={item} type="button" className={tab === item ? "active" : ""}
              aria-pressed={tab === item} onClick={e => {
                setProfileTab(item);
                e.currentTarget.closest(".tb-assignment-sheet, .tb-shell-detail")?.scrollTo({ top: 0 });
              }}>{item}</button>
          ))}
        </nav>
        </div>
        <div className="tb-detail-body" key={person.id + ":" + tab}>
          {tab === "Overview" && <>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              {info.map(([label, value]) => <div key={label} className="min-w-0">
                <dt className="mb-1 text-xs text-muted-foreground">{label}</dt>
                <dd className="break-words text-sm font-medium">{value || "—"}</dd>
              </div>)}
            </dl>
            <OnboardingDocuments member={person.id} status={person.onboarding_status} registration={person.registration_status}
              onStart={canManageAccount&&person.status==="Active"?async()=>{
                await api("/taskboard/crew/"+encodeURIComponent(person.id)+"/start-onboarding",{method:"POST",body:{}});
                await load();
              }:undefined}/>
            {supervisor&&<div className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted/30 p-4">
              <Link to="/crew-performance/$member" params={{member:person.id}} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Open full performance page ↗</Link>
              <p className="text-sm text-muted-foreground">Update base pay, vehicle details and performance settings on the full performance page.</p>
            </div>}
            <p className="tb-info">Attendance approvers are selected on each service.</p>
            <dl className="flex flex-wrap justify-between gap-4 border-y py-4">
              <div><dt className="text-xs text-muted-foreground">Assignments</dt><dd className="text-lg font-semibold">{jobs.length}</dd></div>
              {(supervisor || self) && <div><dt className="text-xs text-muted-foreground">Onboarding</dt><dd className="text-lg font-semibold">{data.onboardingQuestions.length ? Math.round(answered / data.onboardingQuestions.length * 100) + "%" : "—"}</dd></div>}
            </dl>
            {canEdit && (
              <section className="tb-panel">
                <h3>Profile information</h3>
                <form onSubmit={e => form(e, d => saveProfile({
                  phone: label(d, "phone"),
                  area: label(d, "area"),
                  ...(canManageAccount ? { name: label(d, "name"), status: label(d, "status"), arrangement: label(d, "arrangement") } : {}),
                }))}>
                  {canManageAccount && <>
                    <label>Full name<input name="name" required maxLength={200} defaultValue={person.name} /></label>
                    <label>Account status<select name="status" defaultValue={person.status}><option>Active</option><option>Inactive</option></select></label>
                    <label>Crew arrangement<select name="arrangement" defaultValue={arrangement}><option>Individual</option><option>Own crew lead</option><option>Office crew lead</option></select></label>
                  </>}
                  <label>Contact number<input name="phone" type="tel" maxLength={60} defaultValue={person.phone} /></label>
                  <label>Service areas<input name="area" maxLength={500} defaultValue={person.data.area} /></label>
                  <Button className="justify-self-start" disabled={busy}>Save changes</Button>
                </form>
                {canManageAccount && <form className="mt-5 border-t pt-5" onSubmit={e => form(e, d => saveProfile({
                  email: label(d, "email"),
                  username: label(d, "username"),
                  ...(label(d, "password") ? { password: label(d, "password") } : {}),
                }))}>
                  <h3>Login credentials</h3>
                  <p className="mb-3 text-sm text-muted-foreground">Change the crew member’s sign-in email, username, or password. Leave password empty to keep the current one.</p>
                  <label>Email address<input name="email" type="email" required maxLength={254} defaultValue={person.email} /></label>
                  <label>Username<input name="username" required minLength={3} maxLength={64} pattern="[A-Za-z0-9._-]+" defaultValue={person.username} /></label>
                  <label>New password<input name="password" type="password" minLength={10} maxLength={128} autoComplete="new-password" /></label>
                  <Button className="justify-self-start" disabled={busy}>Update login credentials</Button>
                </form>}
                {supervisor && can(me, "crew.delete") && person.status === "Active" && <div className="mt-5 border-t pt-5">
                  <Button type="button" variant="outline" disabled={busy} onClick={async () => {
                    if (!window.confirm(`Deactivate ${person.name}'s crew account? They will lose sign-in access, and historical assignments will be retained.`)) return;
                    await mutate("/crew/" + person.id, undefined, "DELETE");
                    setPerson("");
                  }}>Deactivate crew account</Button>
                </div>}
              </section>
            )}
            {supervisor && <CrewProfileKpi key={person.id} member={person.id}/>}
          </>}
          {tab === "Assignments" && (
            <section className="tb-working grid gap-3 [&>.tb-job]:m-0" aria-label="Crew member assignments">
              {!jobs.length && <p className="tb-info">No assignments found for this crew member.</p>}
              {[...jobs].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
                .map(job => assignmentCard(job, true))}
            </section>
          )}
          {tab === "Onboarding" && (
            <section className="tb-panel">
              <h3>Onboarding questionnaire</h3>
              <p className="text-muted-foreground">{answered} of {data.onboardingQuestions.length} questions answered.</p>
              <form onSubmit={e => form(e, d => canEdit ? saveProfile({
                onboarding: Object.fromEntries(data.onboardingQuestions.map((q, i) => [q, label(d, "q" + i)])),
              }) : Promise.resolve(false))}>
                {data.onboardingQuestions.map((q, i) => (
                  <label key={q}>{i + 1}. {q}
                    <textarea name={"q" + i} readOnly={!canEdit} maxLength={3000} defaultValue={person.data.onboarding?.[q]} />
                  </label>
                ))}
                {canEdit && <Button className="justify-self-start" disabled={busy}>Save onboarding</Button>}
              </form>
            </section>
          )}
          {tab==="Agreements"&&<ProfileAgreements key={person.id} member={person.id}/>}
          {tab === "Documents" && (
            <section className="space-y-4">
              <OnboardingDocuments member={person.id} status={person.onboarding_status} registration={person.registration_status}
              onStart={canManageAccount&&person.status==="Active"?async()=>{
                await api("/taskboard/crew/"+encodeURIComponent(person.id)+"/start-onboarding",{method:"POST",body:{}});
                await load();
              }:undefined}/>
              <h3>Private onboarding documents</h3>
              {canEdit && <label className="tb-panel border-dashed">
                <span className="font-medium">Attach crew documents</span>
                <input disabled={busy} type="file" multiple onChange={e => {
                  const input = e.currentTarget;
                  void upload(input.files, { profileId: person.id }).finally(() => { input.value = ""; });
                }} />
              </label>}
              {gallery.length ? files(gallery) : <p className="tb-info">No documents attached.</p>}
            </section>
          )}
          {tab === "Performance" && (
            <section className="space-y-4">
              <Link to="/crew-performance/$member" params={{member:person.id}} className="inline-flex rounded-lg border px-4 py-2 text-sm font-medium text-primary hover:bg-muted">Open full performance page ↗</Link>
              <CrewStandingPanel member={person.id}/>

            </section>
          )}

          {tab === "Incidents" && (
            <section className="space-y-4">
              <h3>Private incident reports</h3>
              {canEdit && <form className="tb-panel" onSubmit={async e => {
                e.preventDefault();
                const element = e.currentTarget;
                const fields = new FormData(element);
                const text = label(fields, "incident").trim();
                if (text.length < 3) {
                  toast.error("Enter at least three characters for the incident details.");
                  return;
                }
                if (await mutate("/incidents", { crewId: person.id, text: label(fields, "category") + ": " + text })) element.reset();
              }}>
                <label>Incident category
                  <select name="category"><option>Service quality</option><option>Attendance</option><option>Safety</option><option>Conduct</option><option>Other</option></select>
                </label>
                <label>Incident details<textarea name="incident" rows={4} required minLength={3} maxLength={9900} /></label>
                <Button className="justify-self-start" disabled={busy}>Record incident</Button>
              </form>}
              {data.incidents.filter(i => i.crew_id === person.id).map(i => (
                <article className="tb-panel" key={i.id}>
                  <p className="whitespace-pre-wrap break-words">{i.text}</p>
                  <small>{new Date(i.at).toLocaleString()}</small>
                </article>
              ))}
              {!data.incidents.some(i => i.crew_id === person.id) && <p className="tb-info">No incidents recorded.</p>}
            </section>
          )}
        </div>
      </div>
    );
  })();
  const profilePinned = !!person && profileMode === "pinned";
  const assignmentPinned = !person && !!selected && detailMode === "pinned" && page === "board";
  return (
    <div className={"tb-module tb-working tb-workspace-columns " + (profilePinned || assignmentPinned ? "tb-workspace-detail-open" : "")}>
      <div className="tb-workspace-main">
      <header className="tb-heading">
        <div>
          <div className="tb-kicker">{page === "crew" && office ? "FIELD OPERATIONS / CREW DIRECTORY" : "RELMM / FIELD OPERATIONS"}</div>
          <h1>{page === "availability-calendar" ? "Availability calendar" : page === "groups" ? "Crew groups" : page === "insights" ? "Crew insights" : page === "time" ? "Time & Attendance" : page === "clock" && me?.role === "crew" ? "Clock summary" : page === "crew" ? (office ? "Crew directory" : "My profile") : me?.role === "crew" ? "My work" : "Task Board"}</h1>
          <p>{page === "groups" ? "Manage reusable teams for service assignments." : page === "insights" ? "Review recorded field activity and supervisor adjustments." : page === "time" ? "Track shifts, review case hours, and reconcile daily totals." : page === "clock" && me?.role === "crew" ? "Review your work, drive, break, and shift hours." : page === "crew" && office ? "Browse crew members, groups, and onboarding progress." : "Case services, crew updates and reviewed working hours."}</p>
        </div>
        <div className="tb-flex">{office && can(me,"taskboard.create") && page==='board'&&<Button onClick={()=>setDialog('assignment')}><Plus size={16}/>Add service</Button>}
        <Button variant="outline" onClick={() => setUnreadOpen(open => !open)}
          aria-expanded={unreadOpen} aria-label={unreadError ? "Assignment messages: unread count unavailable" : unreadTotal + " unread assignment messages"}>
          <Bell size={16} aria-hidden="true" />
          {unreadTotal > 0 ? <span className="rounded-full bg-primary px-1.5 text-primary-foreground">{unreadTotal}</span> : "Assignment messages"}
        </Button>
        {office && page === "crew" && can(me, "crew.create") ? <Button onClick={() => setDialog("crew")}><Plus size={16} />Add crew member</Button> : <Button variant="outline" disabled={busy} onClick={load}>
          <RefreshCw size={16} />
          Refresh
        </Button>}</div>
      </header>
      {unreadOpen && (
        <section className="mb-4 rounded-2xl border bg-card p-4" aria-label="Unread assignment messages">
          <h2 className="mb-3 font-semibold">Unread assignment messages</h2>
          {unreadError ? <p role="status" className="text-sm text-destructive">Unable to refresh unread counts. Retrying automatically.</p>
            : !unreadJobs.length && <p className="text-sm text-muted-foreground">You’re all caught up.</p>}
          <ul className="max-h-64 divide-y overflow-y-auto">
            {unreadJobs.map(job => (
              <li key={job.id}>
                <button type="button" className="flex w-full items-center justify-between gap-3 px-2 py-3 text-left text-sm hover:bg-muted"
                  onClick={() => openAssignmentChat(job.id)}>
                  <span>{job.title}<small className="ml-2 text-muted-foreground">{compactDate(job.date)} {c(job)?.number}</small></span>
                  <span className="rounded-full bg-primary/10 px-2 py-1 text-primary">{unreadChat[job.id]} unread</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && (
        <div role="alert" className="tb-info">
          {error}
        </div>
      )}
      {!(page === "clock" && me?.role === "crew") && <nav className="tb-subnav">
        {[
          ["board", office ? "Task Board" : "My assignments"],
          ["crew", office ? "Crew directory" : "My profile"],
          ...(office?[["availability-calendar","Availability calendar"]]:[]),
          ...(me?.role==="crew"?[["availability","My availability"]]:[]),
          ["time", "Time & Attendance"],["inbox","Group Chat"],["clock","Clock"],
          ...(office?[["duties","Property assignments"]]:[]),
          ...(office
            ? [
                ["groups", "Crew groups"],
                ["review", "Work reviews"],
                ["insights", "Crew insights"],
              ]
            : []),
        ].map(([id, t]) => (
          <button key={id} className={page === id ? "active" : ""} onClick={() => id === "time" ? openTime("day") : setPage(id)}>
            {t}
            {id === "crew" && onboardingCount > 0 && <small aria-label={onboardingCount+" pending onboarding reviews"} className="ml-1 rounded-full bg-red-600 px-1.5 text-white">{onboardingCount}</small>}
            {id === "time" && pendingTime.length > 0 && <small className="ml-1 rounded-full bg-amber-100 px-1.5 text-amber-900">{pendingTime.length}</small>}
            {id === "review" && pendingServices.length > 0 && <small className="ml-1 rounded-full bg-amber-100 px-1.5 text-amber-900">{pendingServices.length}</small>}
          </button>
        ))}
      </nav>}
      {me?.role === "crew" && page !== "clock" && (
        <section className="mb-5 overflow-hidden rounded-2xl border bg-card" aria-label="Shift time clock">
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 p-4 sm:p-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <Clock size={21} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">Shift time clock</h2>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium ${day?.break_started_at
                    ? "bg-amber-500/15 text-amber-800 dark:text-amber-200"
                    : day ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                    : "bg-muted text-muted-foreground"}`} role="status">
                    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                    {day?.break_started_at ? "On break" : day ? "Clocked in" : "Clocked out"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {day ? `Started at ${new Date(day.started_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`
                    : "Clock in to start tracking your shift."}
                </p>
              </div>
            </div>
            {day && (
              <div className="min-w-32">
                <span className="block text-xs font-medium text-muted-foreground">Net shift time</span>
                <span className="text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">
                  {formatClockHours(hours(day, now))}
                </span>
              </div>
            )}
            <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
              {!day ? (
                <Button className="min-h-11 w-full rounded-xl px-5 sm:w-auto" disabled={busy} onClick={() => clock("day-start")}>
                  <LogIn size={17} /> Clock in
                </Button>
              ) : (
                <>
                  {!day.break_started_at && <label>Break duration<select value={breakMinutes} onChange={e=>setBreakMinutes(Number(e.target.value))}>{[15,30,45,60].map(m=><option key={m} value={m}>{m} min</option>)}</select></label>}
                  <Button className="min-h-11 flex-1 rounded-xl sm:flex-none" variant={day.break_started_at ? "default" : "outline"}
                    disabled={busy} onClick={() => clock(day.break_started_at ? "resume" : "break")}>
                    {day.break_started_at ? <Play size={16} /> : <Pause size={16} />}
                    {day.break_started_at ? "Resume work" : "Start break"}
                  </Button>
                  {active && (
                    <Button className="min-h-11 flex-1 rounded-xl sm:flex-none" variant="outline"
                      disabled={busy} onClick={() => clock("case-finish")}>
                      <Square size={15} /> Finish case work
                    </Button>
                  )}
                  <Button className="min-h-11 flex-1 rounded-xl sm:flex-none" variant={day.break_started_at ? "outline" : "default"}
                    disabled={busy} onClick={() => (active ? setDialog("clockout") : clock("day-finish"))}>
                    <LogOut size={17} /> Clock out
                  </Button>
                </>
              )}
            </div>
          </div>
          {active && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t bg-muted/30 px-4 py-3 text-sm sm:px-5">
              <BriefcaseBusiness size={16} className="text-primary" aria-hidden="true" />
              <span className="font-medium">{data.jobs.find(j => j.id === active.assignment_id)?.title || "Active assignment"}</span>
              <span className="tabular-nums text-muted-foreground">{formatClockHours(hours(active, now))} case time</span>
              <span className="text-xs text-muted-foreground">Included in shift time</span>
            </div>
          )}
        </section>
      )}
      {office && (page === "board" || page === "time" || page === "review") &&
        (pendingServices.length + pendingTime.length > 0) && (
          <section className="mb-5 rounded-2xl border bg-card p-4 sm:p-5" aria-label="Pending approvals">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <Clock size={17} className="text-amber-700 dark:text-amber-300" /> Pending approvals
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {[
                { label: "Case hours", count: pendingCases, action: () => openTime("case", true) },
                { label: "Day attendance", count: pendingDays, action: () => openTime("day", true) },
                { label: "Submitted services", count: pendingServices.length, action: () => { setJob(""); setPage("review"); } },
              ].filter(item => item.count > 0).map(({ label, count, action }) => (
                <button type="button" key={label} onClick={action}
                  className="flex min-h-12 items-center gap-3 rounded-xl border bg-background px-3 py-2 text-left text-sm font-medium hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
                  <span className="rounded-md bg-amber-500/15 px-2 py-1 tabular-nums text-amber-800 dark:text-amber-200">{count}</span>
                  <span className="flex-1">{label}</span>
                  <ChevronRight size={16} className="shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
            {pendingDays > 0 && <p className="mt-3 text-sm text-muted-foreground">Approve overlapping case hours before approving a working day.</p>}
          </section>
      )}
      {page === "availability" && me?.role === "crew" && <AvailabilityEditor/>}
      {page === "availability-calendar" && office && <CrewAvailabilityCalendar/>}
      {page === "clock" && me?.role === "crew" && <CrewClockSummary userId={me.id} onBack={() => setPage("board")} />}
      {page === "clock" && office && me && <FieldReport people={Array.from(new Map([...data.people.filter(person=>canProfile(person)),...data.managers].map(person=>[person.id,person])).values())} edit={me.role==="owner" || can(me,"cases.edit")}/>}
      {page==="inbox" && me && <AssignmentChat userId={me.id} canSend={me.role!=="manager" || can(me,"cases.edit")}/>}
      {page==="duties" && <section className="tb-panel space-y-4" aria-label="Multi-property duty assignment">
        <header className="flex flex-wrap items-end justify-between gap-3"><div><h2>Assign duties across properties</h2><p className="text-sm text-muted-foreground">Select several services, then choose a different crew member for each duty at each property. SET-1 and SET-2 must go to different people.</p></div>
          <Button disabled={busy||!selectedDutyJobs.length} onClick={()=>void savePropertyDutyBatch()}>Save selected properties ({selectedDutyJobs.length})</Button></header>
        <label>Find property, service, crew, or date<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search properties and assignments"/></label>
        <div className="overflow-x-auto rounded-xl border"><table className="min-w-[1080px] w-full text-sm"><thead><tr className="border-b bg-muted/40 text-left"><th className="p-3">Select</th><th className="p-3">Property / service</th>{dutyNames.map(kind=><th className="p-3" key={kind}>{kind}</th>)}</tr></thead><tbody>
          {data.jobs.filter(j=>(office||j.leadId===me?.id) && [j.title,c(j)?.address,j.date,j.crew.map(id=>p(id)?.name||j.crewNames?.[id]||id).join(" ")].join(" ").toLowerCase().includes(query.toLowerCase())).map(j=>{
            const locked=busy||assignmentLocked(j)||j.status==="Cancelled";
            const picked=selectedDutyJobs.includes(j.id);
            return <tr key={j.id} className="border-b last:border-0"><td className="p-3"><input aria-label={`Select ${c(j)?.address||j.title}`} type="checkbox" checked={picked} disabled={locked} onChange={e=>setSelectedDutyJobs(ids=>e.target.checked?[...ids,j.id]:ids.filter(id=>id!==j.id))}/></td>
              <td className="p-3"><strong>{c(j)?.address||j.title}</strong><div className="text-xs text-muted-foreground">{j.title} · {j.date} {j.time} · {j.status}</div></td>
              {dutyNames.map(kind=><td className="p-2" key={kind}><select aria-label={`${kind} crew at ${c(j)?.address||j.title}`} value={dutyDrafts[j.id]?.[kind]??j.duties?.[kind]?.member??""} disabled={!picked||locked} className="h-10 min-w-36 rounded-lg border bg-background px-2" onChange={e=>setDutyDrafts(current=>({...current,[j.id]:{...current[j.id],[kind]:e.target.value}}))}>
                <option value="">Unassigned</option>{j.crew.map(id=><option key={id} value={id}>{p(id)?.name||j.crewNames?.[id]||id}{j.duties?.[kind]?.submitted&&id===j.duties[kind]?.member?" · submitted": ""}</option>)}
              </select></td>)}
            </tr>;
          })}
          {!data.jobs.some(j=>(office||j.leadId===me?.id) && [j.title,c(j)?.address,j.date].join(" ").toLowerCase().includes(query.toLowerCase()))&&<tr><td colSpan={7} className="p-5 text-center text-muted-foreground">No property assignments match this search.</td></tr>}
        </tbody></table></div>
        <p className="text-xs text-muted-foreground">Changes are saved together. A completed assignment remains editable until its configured deadline; an owner can reopen it after the deadline.</p>
      </section>}
      {page === "board" && batch && (
        <section className="grid gap-4" aria-label="Created service assignments">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>Created service assignments</h2>
            <Button variant="outline" asChild><a href="/task-board">Show full Task Board</a></Button>
          </div>
          <div className="tb-working-cards">{data.jobs.filter(job => batch.split(",").includes(job.id)).map(card)}</div>
        </section>
      )}
      {page === "board" && !batch && (
        <>
          {me?.role === "manager" && data.jobs.some(job => job.crew.includes(me.id)) && (
            <section className="tb-panel space-y-3">
              <h3>My assigned services</h3>
              <p className="text-sm text-muted-foreground">Services assigned directly to your office account.</p>
              <div className="tb-working-cards">{data.jobs.filter(job => job.crew.includes(me.id) && job.status !== "Cancelled").map(card)}</div>
            </section>
          )}
          <div className="tb-detail-mode"><PanelRight size={16}/><span>Task details</span><Select value={detailMode} onValueChange={setDetailMode}><SelectTrigger aria-label="Task details layout" className="tb-modern-select"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="slide">Slide-out panel</SelectItem><SelectItem value="pinned">Panel beside board</SelectItem></SelectContent></Select></div>
          {me?.role === "crew" ? (
            <CrewWorkSummary data={data} week={week} now={now} userId={me.id} person={me}
              activeId={active?.assignment_id} onOpen={setJob} onClockSummary={() => setPage("clock")} />
          ) : <div className="tb-metrics">
            {[
              {
                label: "Services this week",
                value: weekJobs.length,
                hint: "From linked case files",
                Icon: BriefcaseBusiness,
                bars: dailyCount(() => true),
              },
              {
                label: "Crew scheduled",
                value: new Set(weekJobs.flatMap((j) => j.crew)).size,
                hint: "Flexible teams, shared work",
                Icon: Users,
                bars: dailyCount((j) => j.crew.length > 0),
              },
              {
                label: "In progress",
                value: weekJobs.filter((j) => j.status === "In Progress").length,
                hint: "Keeping the office informed",
                Icon: Play,
                bars: dailyCount((j) => j.status === "In Progress"),
              },
              {
                label: "Completed",
                value: weekJobs.filter((j) => j.status === "Completed").length,
                hint: "Service records in one place",
                Icon: CheckCircle2,
                bars: dailyCount((j) => j.status === "Completed"),
              },
            ].map(({ label, value, hint, Icon, bars }) => (
              <section className="tb-metric" key={label}>
                <div>
                  <span>{label}</span>
                  <Icon size={19} />
                </div>
                <strong>{value}</strong>
                <small>{hint}</small>
                <div className="tb-spark" aria-hidden="true">
                  {bars.map((v, i) => (
                    <i
                      key={i}
                      style={{
                        height: (v ? Math.max(5, (v / Math.max(1, ...bars)) * 40) : 3) + "px",
                        opacity: 0.2 + i / 10,
                      }}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>}
          <div className="tb-board-detail-layout">
          <div className="tb-board-primary">
          <div className="tb-board-tools tb-reference-toolbar">
            <div className="tb-flex">
              <button
                className="tb-icon-button"
                aria-label={view === "day" ? "Previous day" : "Previous week"}
                onClick={() => moveSchedule(-1)}
              >
                <ChevronLeft size={18} />
              </button>
              <h2>
                {view === "day"
                  ? new Date(selectedDay + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric", year: "numeric" })
                  : <>{compactDate(week)} – {compactDate(lastDate)} <small>{weekEnd.getFullYear()}</small></>}
              </h2>
              <button
                className="tb-icon-button"
                aria-label={view === "day" ? "Next day" : "Next week"}
                onClick={() => moveSchedule(1)}
              >
                <ChevronRight size={18} />
              </button>
              <button
                className="tb-text-button"
                onClick={() => {
                  const d = new Date();
                  if (view === "day") {
                    selectDay(localDate(d));
                  } else {
                    d.setDate(d.getDate() - d.getDay());
                    setWeek(localDate(d));
                  }
                }}
              >
                {view === "day" ? "Today" : "This week"}
              </button>
              <input
                className="tb-reference-date"
                type="date"
                aria-label={view === "day" ? "Assignment date" : "Week starting"}
                value={view === "day" ? selectedDay : week}
                onChange={(e) => {
                  if (!e.target.value) return;
                  if (view === "day") selectDay(e.target.value);
                  else setWeek(e.target.value);
                }}
              />
            </div>
            <div className="tb-view-switcher">
              <span className="tb-control-eyebrow">Schedule view</span>
              <div className="tb-segment" role="group" aria-label="Schedule view">
              {[
                { id: "day", label: "Day", Icon: CalendarDays },
                { id: "week", label: "Week", Icon: CalendarDays },
                { id: "kanban", label: "Status board", Icon: LayoutGrid },
                { id: "list", label: "List", Icon: List },
              ].map(({ id, label, Icon }) => (
                <button
                  type="button"
                  key={id}
                  className={view === id ? "active" : ""}
                  aria-pressed={view === id}
                  title={`Show assignments as ${label.toLowerCase()}`}
                  onClick={() => {
                    if (id !== "day") {
                      setView(id);
                      return;
                    }
                    const today = localDate(new Date());
                    selectDay(selectedDay >= week && selectedDay <= lastDate
                      ? selectedDay : today >= week && today <= lastDate ? today : week);
                  }}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ))}
              </div>
            </div>
          </div>
          <div className="tb-filterbar">
            <div className="tb-search">
              <Search size={17} />
              <input
                aria-label="Search assignments"
                placeholder="Search case, tenant, address or crew…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <label className="tb-filter-control">
              <span>Status</span>
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger aria-label="Filter assignments by status" className="tb-modern-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All statuses</SelectItem>
                  {statuses.map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
            <label className="tb-filter-control">
              <span>Crew member</span>
              <Select value={crewFilter || "all"} onValueChange={(value) => setCrewFilter(value === "all" ? "" : value)}>
                <SelectTrigger aria-label="Filter assignments by crew member" className="tb-modern-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All crew members</SelectItem>
                  {data.people.map((person) => <SelectItem key={person.id} value={person.id}>{person.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
            <label className="tb-filter-control tb-time-filter">
              <span>Time format</span>
              <Select value={use24HourTime ? "24" : "12"} onValueChange={(value) => setUse24HourTime(value === "24")}>
                <SelectTrigger aria-label="Assignment time format" className="tb-modern-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="12">12-hour</SelectItem>
                  <SelectItem value="24">24-hour</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <span className="tb-result"><strong>{rows.length}</strong><span>{rows.length === 1 ? "assignment" : "assignments"}</span></span>
          </div>
          {view === "week" && (
            <>
              <div className="tb-board-scroll">
                <div className="tb-week">
                  {Array.from({ length: 7 }, (_, i) => {
                    const d = new Date(week + "T12:00");
                    d.setDate(d.getDate() + i);
                    const date = localDate(d);
                    return (
                      <section
                        className="tb-day"
                        key={date}
                        onDragOver={(e) => office && e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const j = data.jobs.find(
                            (j) => j.id === e.dataTransfer.getData("text/plain"),
                          );
                          if (j && canManage(j) && !assignmentLocked(j)) void saveJob(j, { date, followCase: false });
                        }}
                      >
                        <header className="relative">
                          <button type="button" className="absolute inset-0 w-full rounded-md hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-primary"
                            aria-label={`Open Day view for ${d.toLocaleDateString()}`} onClick={() => selectDay(date)} />
                          <span>{d.toLocaleDateString(undefined, { weekday: "short" })}</span>
                          <b>{d.getDate()}</b>
                          <small>{rows.filter((j) => j.date === date).length} services</small>
                        </header>
                        <div className="tb-day-cards">
                          {rows.filter((j) => j.date === date).map(card)}
                          {!rows.some((j) => j.date === date) && (
                            <p className="tb-day-empty">No services planned</p>
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </div>
            </>
          )}
          {view === "day" && (
            <div className="grid gap-4" aria-label="Daily assignments">
              {dayJobs.some(job => c(job)?.address?.trim()) && (
                <div className="flex justify-end">
                  <Button type="button" variant="outline" onClick={() => openAssignmentMap(selectedDay)}>
                    <MapPin size={16} /> View day map
                  </Button>
                </div>
              )}
              {!rows.length && <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
                {dayJobs.length ? "No assignments match these filters." : "No assignments planned for this day."}
              </p>}
              {[...dayGroups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([location, jobs]) => (
                <section key={location} className="rounded-xl border bg-card p-4">
                  <header className="mb-3 flex flex-wrap items-center gap-2">
                    <MapPin size={16} className="text-primary" aria-hidden="true" />
                    <h3 className="font-semibold">{location}</h3>
                    <span className="text-xs text-muted-foreground">{jobs.length} {jobs.length === 1 ? "assignment" : "assignments"}</span>
                  </header>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] items-start gap-3">
                    {jobs.map(card)}
                  </div>
                </section>
              ))}
            </div>
          )}
          {view === "kanban" && (
            <div className="tb-status-board">
              {statuses.map((status) => (
                <section
                  className="tb-status-column"
                  key={status}
                  onDragOver={(e) => office && e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const j = data.jobs.find((j) => j.id === e.dataTransfer.getData("text/plain"));
                    if (j && canManage(j) && !assignmentLocked(j)) void saveJob(j, { status });
                  }}
                >
                  <header>
                    <span className={"tb-badge " + badgeClass(status)}>{status}</span>
                    <b>{rows.filter((j) => j.status === status).length}</b>
                  </header>
                  {rows.filter((j) => j.status === status).map(card)}
                  {!rows.some((j) => j.status === status) && (
                    <div className="tb-day-empty">No assignments</div>
                  )}
                </section>
              ))}
            </div>
          )}
          {view === "list" && <div className="tb-working-cards">{rows.map(card)}</div>}
          <small>
            Showing up to {data.limits.jobs} assignments. Refresh to see changes made by other
            users.
          </small>
        </div>

        </div>
        </>
      )}
      {page === "review" && (
        <section>
          <h2>Manager review queue</h2>
          <p>Open a submission to inspect its notes, checklist and evidence before accepting.</p>
          <div className="tb-working-cards">
            {pendingServices.map(card)}
          </div>
          {!pendingServices.length && (
            <p>No submissions awaiting review.</p>
          )}
        </section>
      )}
      {page === "crew" && office && <EmployeeOnboardingPanel me={me}/>}
      {page === "crew" && office && ["onboarding.review","onboarding.approve","onboarding.templates"].some(k=>can(me,k)) && <Link to="/manage-onboarding" className="mb-3 inline-flex w-fit rounded-lg border bg-card px-4 py-2 text-sm font-medium">Manage Onboarding · New crew requirements</Link>}
      {page === "crew" && !office && <Link to="/manage-onboarding" className="mb-3 inline-flex w-fit rounded-lg border bg-card px-4 py-2 text-sm font-medium">Onboarding</Link>}
      {page === "crew" && office && <CrewDefaults me={me}/>}
      {page === "crew" && (
        <CrewDirectory data={data} office={office} me={me} onRefresh={load} today={localDate(new Date(now))} onOpen={setPerson} />
      )}
      {office && page === "groups" && (
        <section className="grid gap-5" aria-label="Crew groups">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-card p-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <Users size={20} aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-semibold">Reusable crews</h2>
                <p className="mt-1 text-sm text-muted-foreground">Apply a crew group to a service, then adjust its members or lead for that assignment.</p>
              </div>
            </div>
            {(me?.role === "owner" || can(me, "cases.edit")) && (
              <Button type="button" className="shrink-0" onClick={() => setDialog("group")}>
                <Plus size={16} aria-hidden="true" /> Create group
              </Button>
            )}
          </div>
          {!data.groups.length && <p className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">No crew groups yet.</p>}
          <div className="grid gap-5 lg:grid-cols-2">
            {data.groups.map(group => {
              const lead = p(group.lead_id);
              const members: string[] = group.members;
              const roster = members.includes(group.lead_id)
                ? [group.lead_id, ...members.filter(id => id !== group.lead_id)] : members;
              return (
                <article key={group.id} className="min-w-0 rounded-2xl border bg-card p-5 sm:p-6">
                  <header>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="min-w-0 break-words text-lg font-semibold">{group.name}</h2>
                      <span className="rounded-md bg-muted px-2 py-1 text-xs tabular-nums text-muted-foreground">
                        {members.length} {members.length === 1 ? "member" : "members"}
                      </span>
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground">Lead · {lead?.name || "Unavailable"}</p>
                  </header>
                  <ul className="mt-4 divide-y border-t">
                    {roster.map((id, index) => {
                      const name = p(id)?.name || "Crew member unavailable";
                      return (
                        <li key={id} className="flex items-center gap-3 py-3">
                          <span className={"tb-avatar shrink-0 tb-crew-colour-" + (index % 3)} aria-hidden="true">{initial(name)}</span>
                          <div className="min-w-0">
                            <p className="break-words text-sm font-medium">{name}</p>
                            <p className="text-xs text-muted-foreground">{id === group.lead_id ? "Crew lead" : "Crew member"}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {lead && <Button type="button" variant="outline" className="mt-4"
                    onClick={() => setPerson(lead.id, "Assignments")}>View lead’s assignments</Button>}
                </article>
              );
            })}
          </div>
        </section>
      )}
      {office && page === "insights" && (
        <CrewInsights data={data} people={data.people.filter(canProfile)} today={localDate(new Date(now))}
          onReview={id => setPerson(id, "Performance")} />
      )}
      {page === "time" && (
        <TimeReport
          data={data}
          now={now}
          me={me}
          key={JSON.stringify(timeView)}
          initialView={timeView}
          busy={busy}
          onSubmitTime={id=>mutate("/time/"+id+"/submit",{})}
          onOpenService={id=>{setPage("board");setJob(id);}}
          onApprove={approveTime}
          onCorrect={(id) => {
            setJob(id);
            setDialog("correction");
          }}
          onAudit={async (id) => {
            try {
              setAudit(await api("/taskboard/audit/" + id));
              setDialog("audit");
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        />
      )}
      </div>
      <TaskDetailsDock
        open={profilePinned || assignmentPinned}
        label={profilePinned ? "Crew member profile" : "Task details panel"}
        onClose={() => profilePinned ? setPerson("") : setJob("")}
      >
        {profilePinned ? profileDetails : assignmentDetails}
      </TaskDetailsDock>
      <Sheet open={!person && !!selected && (detailMode === "slide" || page !== "board")} onOpenChange={v => !v && setJob("")}>
        <SheetContent className="tb-assignment-sheet" aria-describedby="assignment-description">
          <SheetTitle className="sr-only">{selected?.title}</SheetTitle>
          <SheetDescription id="assignment-description" className="sr-only">Assignment details, crew, activity, evidence and working hours.</SheetDescription>
          {assignmentDetails}
        </SheetContent>
      </Sheet>
      <Sheet open={!!person && profileMode === "slide"} onOpenChange={open => { if (!open) setPerson(""); }}>
        <SheetContent className="tb-assignment-sheet h-dvh overscroll-contain [&>button]:z-20" aria-describedby="crew-profile-description">
          <SheetDescription id="crew-profile-description" className="sr-only">
            Crew member profile, assignments and onboarding records.
          </SheetDescription>
          {profileMode === "slide" && profileDetails}
        </SheetContent>
      </Sheet>
      <Dialog open={!!dialog} onOpenChange={(v) => !v && setDialog("")}>
        <DialogContent className="tb-dialog sm:max-w-[800px] tb-working-modal">
          <DialogTitle>
            {(
              {
                crew: "Add crew account",
                assignment: "Add service assignment",
                edit: "Edit assignment",
                group: "Create crew group",
                clockout: "Finish your working day?",
                correction: "Correct time record",
                audit: "Review history",
                "link-case": "Link service to a case file",
              } as any
            )[dialog] || "Task Board"}
          </DialogTitle>
          <DialogDescription>
            Changes are saved to relmm. Check the details before continuing.
          </DialogDescription>
          {dialog === "clockout" && (
            <>
              <p>
                A case timer is running. This will finish that case timer and submit both the case
                and day hours for review.
              </p>
              <Button
                disabled={busy}
                onClick={async () => {
                  if (await clock("day-finish", undefined, true)) setDialog("");
                }}
              >
                Finish case and clock out
              </Button>
            </>
          )}
          {dialog === "crew" && (
            <form
              onSubmit={(e) => form(e, (d) => mutate("/crew", Object.fromEntries(d.entries())))}
            >
              {[
                ["name", "Full name", "text"],
                ["email", "Email", "email"],
                ["phone", "Phone", "tel"],
                ["username", "Username", "text"],
                ["password", "Password (at least 10 characters)", "password"],
                ["area", "Service areas", "text"],
              ].map(([n, l, t]) => (
                <label key={n}>
                  {l}
                  <input
                    name={n}
                    type={t}
                    required
                    minLength={n === "password" ? 10 : undefined}
                    autoComplete={n === "password" ? "new-password" : "off"}
                  />
                </label>
              ))}
              <label>
                Crew arrangement
                <select name="arrangement">
                  <option>Individual</option>
                  <option>Own crew lead</option>
                  <option>Office crew lead</option>
                </select>
              </label>
              <p className="tb-muted">
                A real crew login will be created. Share credentials securely.
              </p>
              <Button disabled={busy}>Create crew account</Button>
            </form>
          )}
          {(dialog === "assignment" || dialog === "edit") && (
            <AssignmentForm
              key={dialog + jobId}
              data={data}
              job={dialog === "edit" ? selected : undefined}
              busy={busy}
              onSave={async (body) => {
                const editing = dialog === "edit";
                const saved = await mutate(
                  editing ? "/assignments/" + selected!.id : "/assignments",
                  body,
                  editing ? "PUT" : "POST",
                );
                if (saved) setDialog("");
                return saved;
              }}
            />
          )}
          {dialog === "link-case" && selected && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Attach this service to the case for its customer. The service’s schedule, crew, evidence, and completion status will remain as they are.
              </p>
              <AssignmentCasePicker clientId={selected.location?.clientId} selected={caseToLink} onSelect={setCaseToLink} />
              {caseToLink && (
                <p className="rounded-lg border bg-muted/30 p-3 text-sm">
                  Service <strong>{selected.title}</strong> will be linked to <strong>{caseToLink.number}</strong>.
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={busy} onClick={() => setDialog("")}>Cancel</Button>
                <Button type="button" disabled={busy || !caseToLink} onClick={async () => {
                  if (!caseToLink) return;
                  if (await mutate("/assignments/" + encodeURIComponent(selected.id) + "/link-case", { caseId: caseToLink.id })) {
                    setDialog("");
                    setCaseToLink(null);
                  }
                }}>{busy ? "Linking…" : "Link case file"}</Button>
              </div>
            </div>
          )}
          {dialog === "group" && (
            <form
              onSubmit={(e) =>
                form(e, (d) =>
                  mutate("/groups", {
                    name: label(d, "name"),
                    members: d.getAll("member"),
                    leadId: label(d, "leadId"),
                  }),
                )
              }
            >
              <label>
                Group name
                <input name="name" required />
              </label>
              {data.people
                .filter((p) => canProfile(p))
                .map((p) => (
                  <label className="tb-check" key={p.id}>
                    <input name="member" value={p.id} type="checkbox" />
                    {p.name}
                  </label>
                ))}
              <label>
                Crew lead
                <select name="leadId">
                  {data.people
                    .filter((p) => canProfile(p))
                    .map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
              <Button disabled={busy}>Save crew group</Button>
            </form>
          )}
          {dialog === "audit" && (
            <>
              {audit.map((a) => (
                <section key={a.id} className="tb-panel">
                  <b>{a.action}</b>
                  <p>
                    {a.name} · {new Date(a.at).toLocaleString()}
                  </p>
                  <pre>
                    {JSON.stringify({ before: a.before_data, after: a.after_data }, null, 2)}
                  </pre>
                </section>
              ))}
            </>
          )}
          {dialog === "correction" &&
            (() => {
              const t = data.times.find((t) => t.id === jobId);
              return (
                t && t.status !== "Approved" && (
                  <form
                    onSubmit={(e) =>
                      form(e, (d) => {
                        let breaks;
                        try {
                          breaks = JSON.parse(label(d, "breaks"));
                        } catch {
                          toast.error("Breaks must be a valid JSON array of start/end timestamps.");
                          return Promise.resolve(false);
                        }
                        return mutate(
                          "/time/" + t.id,
                          {
                            start: new Date(label(d, "start")).toISOString(),
                            end: new Date(label(d, "end")).toISOString(),
                            breaks,
                            reason: label(d, "reason"),
                          },
                          "PATCH",
                        );
                      })
                    }
                  >
                    <OverlapGuidance start={t.started_at} end={t.ended_at} records={t.attendance_overlaps || []}
                      onUse={(start,end,form)=>{ 
                        for(const [name,value] of [["start",start],["end",end]]) {
                          const input=form.elements.namedItem(name) as HTMLInputElement|null;
                          if(input){input.value=value;input.dispatchEvent(new Event("input",{bubbles:true}));}
                        }
                      }} />
                    <label>
                      Start
                      <input
                        name="start"
                        required
                        type="datetime-local" step="1"
                        defaultValue={new Date(
                          Date.parse(t.started_at) -
                            new Date(t.started_at).getTimezoneOffset() * 60000,
                        )
                          .toISOString()
                          .slice(0, 19)}
                      />
                    </label>
                    <label>
                      Finish
                      <input
                        name="end"
                        required
                        type="datetime-local" step="1"
                        defaultValue={new Date(
                          Date.parse(t.ended_at) - new Date(t.ended_at).getTimezoneOffset() * 60000,
                        )
                          .toISOString()
                          .slice(0, 19)}
                      />
                    </label>
                    <BreakEditor initial={t.breaks} />
                    <label>
                      Correction reason
                      <textarea name="reason" required minLength={3} />
                    </label>
                    <Button disabled={busy}>Save correction for review</Button>
                  </form>
                )
              );
            })()}
        </DialogContent>
      </Dialog>
      <ServiceInvoiceReview
        assignmentId={invoiceReviewId}
        open={!!invoiceReviewId}
        onOpenChange={open => !open && setInvoiceReviewId("")}
        onCreated={load}
      />
      {assignmentMap && <AssignmentMap selection={assignmentMap} onClose={() => setAssignmentMap(null)} />}
      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="tb-dialog sm:max-w-[900px]">
          <DialogTitle>{preview?.name}</DialogTitle>
          <DialogDescription>
            Assignment and profile files are private to authorised users.
          </DialogDescription>
          {preview &&
            (preview.mime.startsWith("image/") ? (
              <img className="tb-file-preview" src={preview.url} />
            ) : preview.mime.startsWith("audio/") ? (
              <audio controls src={preview.url} />
            ) : preview.mime.startsWith("video/") ? (
              <video controls className="tb-file-preview" src={preview.url} />
            ) : (
              <p>Download this file to open it in your document application.</p>
            ))}
          {preview && (
            <>
              <a href={preview.url} download={preview.name}>
                Download file
              </a>
              {preview.mime.startsWith("image/") && gallery.some(f=>f.id===preview.id) && (
                <div className="tb-flex">
                  {[-1, 1].map((step) => (
                    <Button
                      key={step}
                      variant="outline"
                      onClick={() => {
                        const images = gallery.filter(
                          (f) =>
                            f.mime.startsWith("image/") &&
                            f.assignment_id ===
                              gallery.find((f) => f.id === preview.id)?.assignment_id &&
                            f.profile_id === gallery.find((f) => f.id === preview.id)?.profile_id,
                        );
                        const i = images.findIndex((f) => f.id === preview.id);
                        void openFile(images[(i + step + images.length) % images.length]);
                      }}
                    >
                      {step === -1 ? "Previous" : "Next"}
                    </Button>
                  ))}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
function CrewDirectory({ data, office, today, onOpen, me, onRefresh }: {
  data: Data;
  office: boolean;
  today: string;
  onOpen: (id: string) => void;
  me: ReturnType<typeof useMe>;
  onRefresh: ()=>Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [reviewMember, setReviewMember] = useState<{id:string;name:string}>();
  const [pendingOnly,setPendingOnly]=useState(false);
  const inbox=useOnboardingInbox(office?me:null);
  const byMember=new Map(inbox.members.map(e=>[e.member,e]));
  const visiblePending=data.people.filter(p=>byMember.get(p.id)?.submission_status==="Submitted").length;
  const query = search.trim().toLowerCase();
  const members = data.people.filter(person=>!office||!person.onboarding_status||person.onboarding_status==="Completed"||person.onboarding_managed).map(person => {
    const groups = data.groups
      .filter(group => group.lead_id === person.id || group.members.includes(person.id))
      .map(group => group.name);
    return { person, groups };
  }).filter(({ person, groups }) =>
    [person.name, ...groups].some(value => value.toLowerCase().includes(query))&&(!pendingOnly||byMember.get(person.id)?.submission_status==="Submitted")
  ).sort((a,b)=>Number(byMember.get(b.person.id)?.submission_status==="Submitted")-Number(byMember.get(a.person.id)?.submission_status==="Submitted"));
  const avatarColors = [
    "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
    "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
    "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  ];

  return (
    <section className="grid gap-4" aria-label={office ? "Crew directory" : "My profile"}>
      {office && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="tb-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Search crew name or group" placeholder="Search crew name or group"
              value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          <span className="text-sm tabular-nums" role="status">
            {members.length} {members.length === 1 ? "member" : "members"}
          </span>
          {inbox.members.length>0&&<Button size="sm" variant={pendingOnly?"default":"outline"} onClick={()=>setPendingOnly(v=>!v)}>{pendingOnly?"Show all crew":"Onboarding submissions"} <span className="rounded-full bg-amber-500/20 px-2 text-xs">{visiblePending}</span></Button>}
          {inbox.error&&<p className="text-xs text-destructive" role="alert">Could not refresh onboarding status. <button onClick={()=>void inbox.refresh()} className="underline">Retry</button></p>}
        </div>
      )}
      {!members.length && (
        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          {pendingOnly?"No onboarding submissions awaiting review.":query ? "No crew members match your search." : "No crew profiles are available."}
        </p>
      )}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {members.map(({ person, groups }) => {
          const jobs = data.jobs.filter(job => job.crew.includes(person.id));
          const arrangement = person.data.arrangement;
          const lead = arrangement === "Own crew lead" || arrangement === "Office crew lead" ||
            jobs.some(job => job.leadId === person.id) || data.groups.some(group => group.lead_id === person.id);
          const initials = person.name.trim().split(/\s+/).slice(0, 2).map((part: string) => part.charAt(0)).join("").toUpperCase();
          const color = avatarColors[person.id.charCodeAt(person.id.length - 1) % avatarColors.length];
          const { score } = crewInsights(data, person.id, today, Number(person.data.performance) || 0);
          const answered = data.onboardingQuestions.filter(question => person.data.onboarding?.[question]?.trim()).length;
          const enrollment=byMember.get(person.id);
          const onboarding = enrollment ? (enrollment.total?Math.round(100*enrollment.approved/enrollment.total):0) : data.onboardingQuestions.length
            ? Math.round(100 * answered / data.onboardingQuestions.length)
            : null;
          const status=enrollment?.submission_status;
          const label=status==="Submitted"?"Onboarding submitted":status==="Changes requested"?"Onboarding correction requested":status==="Approved"?"Onboarding approved":"Onboarding in progress";
          return (
            <article key={person.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card transition-colors hover:border-primary/60 focus-within:border-primary">
              <div className="min-h-16 bg-primary/[0.08] px-5 pt-3 pb-7 text-xs font-medium text-primary">
                {groups.join(", ") || "No crew group"}
              </div>
              <div className="flex flex-1 flex-col gap-4 px-5 pb-2">
                <div className="-mt-4 flex items-end justify-between gap-3">
                  <ProfileAvatar id={person.id} name={person.name} version={person.avatarVersion} className="size-12 border-2 border-card"/>
                  {person.status && <span className="tb-badge mb-1">{person.status}</span>}
                </div>
                <div className="grid gap-1.5">
                  <h2 className="break-words text-lg font-semibold">{person.name}</h2>
                  {enrollment&&<button type="button" aria-label={label+" for "+person.name} onClick={()=>setReviewMember({id:person.id,name:person.name})} className={"w-fit rounded-full px-3 py-1.5 text-xs font-semibold text-left hover:underline "+(status==="Submitted"?"bg-amber-500/20 text-amber-800 dark:text-amber-300":status==="Approved"?"bg-emerald-500/15 text-emerald-700 dark:text-emerald-300":status==="Changes requested"?"bg-red-500/10 text-destructive":"bg-muted text-muted-foreground")}>{label}{status==="Submitted"?" · Review →":""}</button>}
                  <p className="text-sm text-muted-foreground">
                    {lead ? "Crew lead" : "Crew member"}{arrangement === "Own crew lead" && " · Brings own crew"}
                  </p>
                  {person.email && <a href={`mailto:${person.email}`} className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground hover:underline">
                    <Mail className="shrink-0" size={14} aria-hidden="true" /><span className="break-all">{person.email}</span>
                  </a>}
                </div>
                <dl className="mt-auto grid grid-cols-3 gap-2 border-t pt-4 text-xs text-muted-foreground">
                  <div className="flex flex-col"><dt className="order-2">Assignments</dt><dd className="text-lg font-semibold text-foreground">{jobs.length}</dd></div>
                  <div className="flex flex-col text-center"><dt className="order-2">Activity score</dt><dd className="text-lg font-semibold text-foreground">{score === null ? "—" : `${score}%`}</dd></div>
                  <div className="flex flex-col text-right"><dt className="order-2">Onboarding{enrollment?" approved":""}</dt><dd className="text-lg font-semibold text-foreground">{onboarding === null ? "—" : `${onboarding}%`}</dd></div>
                </dl>
                <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${onboarding ?? 0}%` }} />
                </div>
                {office&&can(me,"crew.edit")&&<CrewAccountControls person={person} onRefresh={onRefresh}/>}
                <button type="button" onClick={() => onOpen(person.id)} aria-label={`View crew profile for ${person.name}`}
                  className="mb-1 flex items-center justify-between gap-2 rounded-md py-2 text-left text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary">
                  View crew profile <Eye size={16} aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {reviewMember&&<OnboardingReviewDialog key={reviewMember.id} member={reviewMember.id} name={reviewMember.name} me={me} onClose={()=>setReviewMember(undefined)} onReviewed={()=>{void inbox.refresh();void onRefresh();}}/>}
    </section>
  );
}

function CrewAccountControls({person,onRefresh}:{person:any;onRefresh:()=>Promise<void>}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function change(patch:Record<string,unknown>){
  setBusy(true);setError("");
  try{await api("/taskboard/crew/"+encodeURIComponent(person.id),{method:"PATCH",body:patch});await onRefresh();}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 const paused=person.data?.availabilityPaused===true;
 return <div className="grid gap-3 rounded-xl border bg-muted/30 p-3">
  <div className="flex items-center justify-between gap-3">
   <div><p className="text-sm font-semibold">Account active</p><p className="text-xs text-muted-foreground">Inactive accounts cannot sign in.</p></div>
   <Switch aria-label={"Account active for "+person.name} checked={person.status==="Active"} disabled={busy} onCheckedChange={v=>void change({status:v?"Active":"Inactive"})}/>
  </div>
  <div className="flex items-center justify-between gap-3">
   <div><p className="text-sm font-semibold">Available for work</p><p className="text-xs text-muted-foreground">{paused?"Unavailable until the office turns this on.":"Daily availability still applies."}</p></div>
   <Switch aria-label={"Available for work for "+person.name} checked={!paused} disabled={busy} onCheckedChange={v=>void change({availabilityPaused:!v})}/>
  </div>
  {error&&<p role="alert" className="text-xs text-destructive">{error}</p>}
 </div>;
}

function crewInsights(data: Data, userId: string, today: string, adjustment: number) {
  const jobs = data.jobs.filter(job =>
    job.crew.includes(userId) && job.date <= today && job.status !== "Cancelled");
  const updates = new Set(data.updates.filter(update => update.user_id === userId)
    .map(update => update.assignment_id));
  const communications=jobs.filter(job=>(job.eta&&job.etaBy===userId)||updates.has(job.id)).length;
  const reviewed=jobs.filter(job=>job.reviewState==="Accepted"||job.reviewState==="Changes requested");
  const accepted=reviewed.filter(job=>job.reviewState==="Accepted").length;
  const submissions=jobs.flatMap(job=>Object.values(job.duties??{}).filter(duty=>duty.member===userId&&duty.submitted&&job.onsiteTimes?.[userId]?.end).map(duty=>Math.max(0,Date.parse(duty.submitted!)-Date.parse(job.onsiteTimes![userId].end!))));
  const submissionScore=submissions.length?submissions.reduce((sum,delay)=>sum+Math.max(0,100-delay/14400000*100),0)/submissions.length:null;
  const lateDutyEdits=jobs.flatMap(job=>Object.values(job.duties??{}).filter(duty=>duty.member===userId&&duty.lastEditedAt&&job.editUntil).map(duty=>{
    const windowHours=job.editWindowHours||4,completion=Date.parse(job.editUntil!)-windowHours*3600000;
    return Math.max(0,100*(1-Math.max(0,Date.parse(duty.lastEditedAt!)-completion)/(windowHours*3600000)));
  }));
  const lateEditScore=lateDutyEdits.length?lateDutyEdits.reduce((sum,score)=>sum+score,0)/lateDutyEdits.length:null;
  const mobileStamps=jobs.flatMap(job=>["arrival","start","end","departure"].map(action=>job.onsiteTimes?.[userId]?.[action as OnsiteMilestone]));
  const timed=jobs.flatMap(job=>{
    const start=job.onsiteTimes?.[userId]?.start,end=job.onsiteTimes?.[userId]?.end;
    if(!start||!end||Date.parse(end)<=Date.parse(start)||!job.minutes)return[];
    return[Math.min(100,job.minutes*60000/(Date.parse(end)-Date.parse(start))*100)];
  });
  const metrics = [
    { label: "Communication updates", count: communications, total: jobs.length },
    ...(reviewed.length?[{label:"Work quality approval",count:accepted,total:reviewed.length}]:[]),
    ...(timed.length?[{label:"Time efficiency",count:timed.reduce((a,b)=>a+b,0)/timed.length,total:100}]:[]),
    ...(submissionScore!==null?[{label:"Submission turnaround",count:submissionScore,total:100}]:[]),
    ...(lateEditScore!==null?[{label:"On-time duty edits",count:lateEditScore,total:100}]:[]),
    ...(mobileStamps.length?[{label:"Mobile milestone tracking",count:mobileStamps.filter(Boolean).length,total:mobileStamps.length}]:[]),
  ];
  const measured = metrics.filter(metric => metric.total > 0);
  const score = measured.length
    ? Math.round(Math.max(0, Math.min(100,
      measured.reduce((sum, metric) => sum + metric.count / metric.total, 0) / measured.length * 100 + adjustment)))
    : null;
  return { metrics, score };
}

function CrewScore({ score, metrics }: ReturnType<typeof crewInsights>) {
  return (
    <>
    <div className="mx-auto my-3 grid size-40 place-items-center rounded-full p-3"
      style={{ background: `conic-gradient(var(--primary) ${score ?? 0}%, var(--muted) 0)` }}>
      <div className="grid size-full content-center rounded-full bg-card text-center">
        <strong className="text-3xl font-semibold tabular-nums">{score === null ? "—" : score + "%"}</strong>
        <span className="mt-1 text-xs text-muted-foreground">{score === null ? "No recorded data" : "Standing KPI"}</span>
      </div>
    </div>
    <dl className="divide-y border-b">
      {metrics.map(metric => (
        <div key={metric.label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <dt>{metric.label}</dt>
          <dd className="font-medium tabular-nums" title={metric.total ? `${metric.count} of ${metric.total} records` : "No applicable records"}>
            {metric.total ? Math.round(metric.count / metric.total * 100) + "%" : "—"}
          </dd>
        </div>
      ))}
    </dl>
    </>
  );
}

function CrewInsights({ data, people, today, onReview }: {
  data: Data;
  people: Data["people"];
  today: string;
  onReview: (id: string) => void;
}) {
  return (
    <section className="grid gap-5" aria-label="Crew insights">
      <div className="flex items-start gap-3 rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
        <TrendingUp size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <p>The standing KPI uses the last 30 days of available metrics. Management adjustments and daily recovery are applied to the base score.</p>
          <p className="mt-1 text-xs">Scores below 65% prevent new assignments. This score does not calculate pay. Submission turnaround scores down to zero over four hours; duty edits score against the assignment’s edit window. Photo review uses office approval until the client supplies a detailed image-quality rubric.</p>
        </div>
      </div>
      {!people.length && <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">No crew profiles are available to review.</p>}
      <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {[...people].sort((a, b) => a.name.localeCompare(b.name)).map(person => {
          return <StandingCard key={person.id} person={person} data={data} onReview={onReview}/>;
        })}
      </div>
    </section>
  );
}

function StandingCard({person,data,onReview}:{person:Data["people"][number];data:Data;onReview:(id:string)=>void}){
 const {data:standing,error}=useCrewStanding(person.id);
 const lead=data.jobs.some(job=>job.leadId===person.id)||data.groups.some(group=>group.lead_id===person.id);
 const initials=person.name.trim().split(/\s+/).slice(0,2).map((p:string)=>p[0]).join("").toUpperCase();
 const metrics=standing?Object.entries(metricLabels).flatMap(([key,label])=>{
  const value=standing.metrics?.[key];
  return typeof value==="number"?[{label,count:value,total:100}]:[];
 }):[];
 return <article className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm">
  <header className="flex items-center gap-3">
   <ProfileAvatar id={person.id} name={person.name} version={person.avatarVersion}/>
   <div className="min-w-0"><h2 className="break-words font-semibold">{person.name}</h2><p className="text-xs text-muted-foreground">{lead?"Crew lead":"Crew member"}{standing?.rank?" · "+standing.rank:""}</p></div>
  </header>
  {error?<p role="alert" className="text-sm text-destructive">{error}</p>:!standing?<p className="py-10 text-sm text-muted-foreground">Loading KPI…</p>:<>
   <CrewScore score={standing.score} metrics={metrics}/>
   <p className="text-center text-sm font-medium" style={{color:standing.color}}>{standing.status}</p>
   <p className="text-xs text-muted-foreground">Base KPI {standing.baseScore??"—"} · Standing adjustment {standing.adjustment} points</p>
  </>}
  <footer className="mt-auto border-t pt-4"><Button type="button" variant="outline" size="sm" onClick={()=>onReview(person.id)}>Review performance</Button></footer>
 </article>;
}

function hoursInWindow(entry: Data["times"][number], from: number, to: number, now: number) {
  const start = Math.max(from, Date.parse(entry.started_at));
  const end = Math.min(to, entry.ended_at ? Date.parse(entry.ended_at) : now);
  if (!(start < end)) return 0;
  const overlap = (a: number, b: number) => Math.max(0, Math.min(end, b) - Math.max(start, a));
  const breaks = (entry.breaks || []).reduce(
    (sum: number, pause: { start: string; end: string }) =>
      sum + overlap(Date.parse(pause.start), Date.parse(pause.end)), 0,
  ) + (entry.break_started_at ? overlap(Date.parse(entry.break_started_at), now) : 0);
  return Math.max(0, end - start - breaks) / 3600000;
}

function CrewWorkSummary({ data, week, now, userId, person, activeId, onOpen, onClockSummary }: {
  data: Data;
  week: string;
  now: number;
  userId: string;
  person: { name?: string };
  activeId?: string;
  onOpen: (id: string) => void;
  onClockSummary: () => void;
}) {
  const shifts = data.times.filter(t => t.user_id === userId && !t.assignment_id);
  const assignments = data.jobs.filter(j => j.crew.includes(userId) && j.status !== "Cancelled");
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(week + "T00:00");
    date.setDate(date.getDate() + i);
    const next = new Date(date);
    next.setDate(next.getDate() + 1);
    return { date: localDate(date), label: date.toLocaleDateString(undefined, { weekday: "short" }),
      hours: shifts.reduce((total, shift) => total + hoursInWindow(shift, +date, +next, now), 0) };
  });
  const scheduled = assignments.filter(j => j.date >= week && j.date <= days[6].date);
  const completed = scheduled.filter(j => j.status === "Completed").length;
  const pending = scheduled.filter(j => j.status !== "Completed" && j.reviewState === "Pending review").length;
  const maximum = Math.max(1, ...days.map(d => d.hours));
  const active = assignments.find(j => j.id === activeId);
  const today = localDate(new Date(now));
  const todayJobs = assignments.filter(j => j.date === today).sort((a, b) => a.time.localeCompare(b.time));
  const next = active ?? assignments.filter(j => j.date >= today && j.status !== "Completed" &&
    j.reviewState !== "Pending review")
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))[0];
  const todayShift = shifts.find(t => localDate(new Date(t.started_at)) === today && !t.ended_at);
  const todayHours = shifts.reduce((sum, entry) => sum + hoursInWindow(entry,
    new Date(today + "T00:00:00").getTime(), new Date(today + "T23:59:59").getTime(), now), 0);
  const addressFor = (job: Job) => job.caseId
    ? data.cases.find((caseFile: any) => caseFile.id === job.caseId)?.address
    : job.location?.address;
  const statusStyle = (status: string) => status === "Completed" ? "bg-emerald-500/10 text-emerald-700" : status === "In Progress" ? "bg-blue-500/10 text-blue-700" : "bg-muted text-muted-foreground";
  return (
    <section className="mb-6 grid gap-5" aria-label="My work dashboard">
      <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 p-6 text-white shadow-sm sm:p-8">
        <div aria-hidden="true" className="absolute -right-12 -top-20 -z-10 size-64 rounded-full border-[36px] border-white/5" />
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-teal-200">{new Date(today + "T12:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Good {new Date(now).getHours() < 12 ? "morning" : new Date(now).getHours() < 18 ? "afternoon" : "evening"}{person.name ? `, ${person.name.split(" ")[0]}` : ""}</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">Your field schedule, shift status and work summary are ready here.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="min-w-40 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 backdrop-blur">
              <div className="flex items-center gap-2 text-sm text-slate-200"><span className={`size-2 rounded-full ${todayShift?.break_started_at ? "bg-amber-300" : todayShift ? "bg-emerald-300" : "bg-slate-400"}`} />{todayShift?.break_started_at ? "On break" : todayShift ? "Shift in progress" : "Clocked out"}</div>
              <strong className="mt-1 block text-xl tabular-nums">{todayHours.toFixed(1)} <small className="text-sm font-medium text-slate-300">hours today</small></strong>
            </div>
            <Button className="min-h-12 rounded-xl bg-white px-5 text-slate-900 hover:bg-slate-100" onClick={onClockSummary}><Clock size={17} /> Clock summary <ChevronRight size={16} /></Button>
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Today's assignments", value: todayJobs.length, note: todayJobs.length ? "Scheduled for today" : "No visits scheduled today", icon: CalendarDays },
          { label: "Completed this week", value: `${completed} / ${scheduled.length}`, note: "Assignments completed", icon: CheckCircle2 },
          { label: "Hours this week", value: `${days.reduce((sum, date) => sum + date.hours, 0).toFixed(1)} h`, note: "Recorded shift hours", icon: Clock },
          { label: "Awaiting review", value: pending, note: "Submitted work", icon: ShieldCheck },
        ].map(({ label: title, value, note, icon: Icon }) => <article key={title} className="rounded-2xl border bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3"><span className="text-sm text-muted-foreground">{title}</span><span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary"><Icon size={17} /></span></div>
          <strong className="mt-3 block text-2xl font-semibold tabular-nums">{value}</strong><p className="mt-1 text-xs text-muted-foreground">{note}</p>
        </article>)}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,.85fr)]">
        <section className="rounded-2xl border bg-card p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Today's assignments</h2><p className="mt-1 text-sm text-muted-foreground">Open a service to see its instructions and submit updates.</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{todayJobs.length} {todayJobs.length === 1 ? "service" : "services"}</span></div>
          {todayJobs.length ? <ul className="mt-4 divide-y">{todayJobs.map(job => <li key={job.id}>
            <button type="button" className="flex w-full flex-wrap items-center gap-3 py-4 text-left hover:bg-muted/40 sm:px-2" onClick={() => onOpen(job.id)}>
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness size={19} /></span>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{job.title}</span><span className="mt-1 flex flex-wrap items-center gap-1 text-sm text-muted-foreground"><Clock size={13} />{job.time}{addressFor(job) && <><span>·</span><MapPin size={13} />{addressFor(job)}</>}</span></span>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle(job.status)}`}>{job.status}</span><ChevronRight size={17} className="text-muted-foreground" />
            </button>
          </li>)}</ul> : <div className="mt-4 rounded-xl border border-dashed bg-muted/20 p-6 text-center"><CalendarDays size={22} className="mx-auto text-muted-foreground"/><p className="mt-2 font-medium">Nothing scheduled for today</p><p className="mt-1 text-sm text-muted-foreground">Your upcoming services will appear here.</p></div>}
          {next && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary/5 p-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-primary">{active ? "In progress" : "Coming up"}</p><p className="mt-1 font-medium">{next.title}</p><p className="text-sm text-muted-foreground">{new Date(next.date + "T12:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · {next.time}</p></div><Button variant="outline" onClick={() => onOpen(next.id)}>Open service <ChevronRight size={15} /></Button></div>}
        </section>

        <div className="grid gap-5">
          <figure className="rounded-2xl border bg-card p-5 shadow-sm">
            <figcaption className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-semibold">Hours by day</span><span className="font-semibold tabular-nums">{days.reduce((sum, date) => sum + date.hours, 0).toFixed(1)} h this week</span></figcaption>
            <div className="mt-5 grid h-24 grid-cols-7 gap-2 border-b" aria-hidden="true">{days.map(d => <div key={d.date} className="flex items-end justify-center"><span className="w-full max-w-8 rounded-t-md bg-primary" style={{ height: d.hours ? Math.max(4, d.hours / maximum * 100) + "%" : 0 }} /></div>)}</div>
            <ul className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">{days.map(d => <li key={d.date}>{d.label}<span className="block tabular-nums">{d.hours.toFixed(1)} h</span></li>)}</ul>
          </figure>
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Weekly progress</h2><p className="mt-1 text-sm text-muted-foreground">Week of {new Date(week + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</p></div><span className="grid size-10 place-items-center rounded-xl bg-emerald-500/10 text-emerald-700"><TrendingUp size={18}/></span></div>
            <div className="mt-4 flex items-end justify-between gap-3"><strong className="text-3xl tabular-nums">{completed}<span className="text-lg font-normal text-muted-foreground"> / {scheduled.length}</span></strong><span className="text-sm text-muted-foreground">completed</span></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${scheduled.length ? Math.min(100, completed / scheduled.length * 100) : 0}%` }} /></div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div className="rounded-xl bg-muted/40 p-3"><dt className="text-muted-foreground">Waiting for review</dt><dd className="mt-1 font-semibold tabular-nums">{pending}</dd></div><div className="rounded-xl bg-muted/40 p-3"><dt className="text-muted-foreground">Remaining</dt><dd className="mt-1 font-semibold tabular-nums">{Math.max(0, scheduled.length - completed - pending)}</dd></div></dl>
          </section>
        </div>
      </div>
    </section>
  );
}

type CrewClockReport = {
  locationOnly?: boolean;
  hours: Record<string, number>;
  assignmentTotal: number;
  submissionCount: number;
  meanSubmissionMinutes: number | null;
  miles: number;
  efficiency: number | null;
  kpi?: { score: number | null; efficiency: number | null; quality: number | null; communications: number | null; mobile: number | null; submission: number | null; lateEdits: number | null; weighting: string };
  pay: number | null;
  reimbursement: number | null;
  fuel: number | null;
  sites: number;
  rates: null | { vehicle: string; hourly: number; mpg: number; mileage: number; gallon: number; paid_break: boolean; paid_drive: boolean };
};

function CrewClockSummary({ userId, onBack }: { userId: string; onBack: () => void }) {
  const [period, setPeriod] = useState<"day" | "week" | "month">("day");
  const [day, setDay] = useState(() => localDate(new Date()));
  const [report, setReport] = useState<CrewClockReport>();
  const [previous, setPrevious] = useState<CrewClockReport>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    const start = new Date(day + "T00:00:00");
    if (period === "week") start.setDate(start.getDate() - start.getDay());
    if (period === "month") start.setDate(1);
    const shift = (source: Date, amount: number) => {
      const result = new Date(source);
      if (period === "month") result.setMonth(result.getMonth() + amount);
      else result.setDate(result.getDate() + amount * (period === "week" ? 7 : 1));
      return result;
    };
    const end = shift(start, 1);
    const prior = shift(start, -1);
    const url = (from: Date, to: Date) => "/taskboard/field-clock/" + encodeURIComponent(userId) + "?" + new URLSearchParams({ start: from.toISOString(), end: to.toISOString() });
    setLoading(true); setError(""); setReport(undefined); setPrevious(undefined);
    void Promise.all([api<CrewClockReport>(url(start, end)), api<CrewClockReport>(url(prior, start))]).then(([current, priorReport]) => {
      if (live) { setReport(current); setPrevious(priorReport); }
    }).catch(reason => { if (live) setError((reason as Error).message || "Clock details could not be loaded."); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [day, period, userId, reload]);
  const move = (amount: number) => {
    const date = new Date(day + "T12:00:00");
    if (period === "month") date.setMonth(date.getMonth() + amount);
    else date.setDate(date.getDate() + amount * (period === "week" ? 7 : 1));
    setDay(localDate(date));
  };
  const hours = report?.hours ?? {};
  const types = [{ key: "work", label: "Work", color: "#0f766e" }, { key: "drive", label: "Drive", color: "#3b82f6" }, { key: "break", label: "Break", color: "#f59e0b" }, { key: "unknown", label: "Unaccounted", color: "#94a3b8" }];
  const total = types.reduce((sum, item) => sum + (Number(hours[item.key]) || 0), 0);
  let angle = 0;
  const stops = types.map(item => { const from = angle; angle += total ? (Number(hours[item.key]) || 0) / total * 360 : 0; return `${item.color} ${from}deg ${angle}deg`; });
  const money = (value: number | null | undefined) => value == null ? "—" : "$" + Number(value).toFixed(2);
  const spanLabel = period === "day" ? new Date(day + "T12:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : period === "week" ? `Week of ${new Date(day + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : new Date(day + "T12:00").toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return <section className="mx-auto grid w-full max-w-6xl gap-5 pb-8" aria-label="Crew clock summary">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-3"><Button type="button" variant="outline" className="rounded-xl" onClick={onBack}><ArrowLeftIcon />Back to My Work</Button><div className="hidden h-9 w-px bg-border sm:block"/><div><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Clock summary</p><h2 className="font-semibold">Your time and activity</h2></div></div>
      <div className="inline-flex rounded-xl border bg-muted/40 p-1" aria-label="Summary period">{(["day", "week", "month"] as const).map(item => <button type="button" key={item} aria-pressed={period === item} onClick={() => setPeriod(item)} className={`rounded-lg px-3 py-2 text-sm font-medium capitalize ${period === item ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{item}</button>)}</div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3">
      <div className="flex items-center gap-3"><Button type="button" variant="outline" size="icon" aria-label="Previous period" onClick={() => move(-1)}><ChevronLeft size={17}/></Button><strong>{spanLabel}</strong><Button type="button" variant="outline" size="icon" aria-label="Next period" onClick={() => move(1)}><ChevronRight size={17}/></Button></div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">Choose date<input type="date" value={day} onChange={event => event.target.value && setDay(event.target.value)} className="h-10 rounded-lg border bg-background px-3 text-foreground" /></label>
    </div>
    {loading && <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">Loading your clock summary…</div>}
    {error && <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}<Button type="button" variant="outline" className="ml-3" onClick={() => setReload(value => value + 1)}>Retry</Button></div>}
    {report && (report.locationOnly ? <div className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">Clock summary details are not available for this account. Please contact your manager if you think you should have access.</div> : <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Recorded hours", value: `${total.toFixed(1)} h`, note: "Work, drive, break and unaccounted" },
          { label: "Assignments", value: report.assignmentTotal, note: `${report.submissionCount} duty submissions` },
          { label: "Distance", value: `${report.miles.toFixed(1)} mi`, note: `${report.sites} properties visited` },
          { label: "Efficiency", value: report.efficiency == null ? "—" : `${report.efficiency}%`, note: `Previous ${previous?.efficiency == null ? "—" : `${previous.efficiency}%`}` },
        ].map(item => <article key={item.label} className="rounded-2xl border bg-card p-4 shadow-sm"><p className="text-sm text-muted-foreground">{item.label}</p><strong className="mt-2 block text-2xl font-semibold tabular-nums">{item.value}</strong><p className="mt-1 text-xs text-muted-foreground">{item.note}</p></article>)}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,1fr)]">
        <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6"><div><h3 className="text-lg font-semibold">Where your time went</h3><p className="mt-1 text-sm text-muted-foreground">Recorded hours for the selected period</p></div>
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row"><div className="relative grid size-48 shrink-0 place-items-center rounded-full" role="img" aria-label={`Total tracked time ${total.toFixed(1)} hours`} style={{ background: total ? `conic-gradient(${stops.join(",")})` : "var(--muted)" }}><div className="grid size-36 place-content-center rounded-full bg-card text-center"><strong className="text-3xl tabular-nums">{total.toFixed(1)}h</strong><span className="text-xs text-muted-foreground">total tracked</span></div></div>
            <dl className="grid w-full grid-cols-2 gap-3">{types.map(item => <div key={item.key} className="rounded-xl border bg-background p-3"><dt className="flex items-center gap-2 text-sm text-muted-foreground"><span className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</dt><dd className="mt-2 text-lg font-semibold tabular-nums">{(Number(hours[item.key]) || 0).toFixed(1)} h</dd></div>)}</dl>
          </div>
        </section>
        <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6"><div><h3 className="text-lg font-semibold">Pay and travel estimate</h3><p className="mt-1 text-sm text-muted-foreground">Based on your saved work and vehicle settings</p></div>
          <dl className="mt-5 divide-y">{[["Estimated pay", money(report.pay)], ["Mileage reimbursement", money(report.reimbursement)], ["Estimated fuel cost", money(report.fuel)], ["Vehicle", report.rates?.vehicle || "Not configured"], ["Time to submit after work", report.meanSubmissionMinutes == null ? "—" : `${Math.round(report.meanSubmissionMinutes)} min average`]].map(([label, value]) => <div key={label} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}</dl>
        </section>
      </div>
      {report.kpi && <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-semibold">Performance snapshot</h3><p className="mt-1 text-sm text-muted-foreground">Provisional activity indicators for this period</p></div><div className="grid size-20 place-content-center rounded-full border-[6px] border-primary/20 text-center"><strong className="text-xl tabular-nums">{report.kpi.score == null ? "—" : `${report.kpi.score}%`}</strong></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[["Efficiency",report.kpi.efficiency],["Photo review",report.kpi.quality],["Communication",report.kpi.communications],["Mobile milestones",report.kpi.mobile],["Submission",report.kpi.submission],["On-time edits",report.kpi.lateEdits]].map(([label,value])=><div key={String(label)} className="flex items-center justify-between rounded-xl bg-muted/40 px-4 py-3 text-sm"><span>{label}</span><strong className="tabular-nums">{value == null ? "—" : `${value}%`}</strong></div>)}</div><p className="mt-4 text-xs text-muted-foreground">Available measures are weighted equally. This provisional score is for office review only and does not affect pay.</p><details className="mt-4 rounded-xl border bg-muted/20 p-4"><summary className="cursor-pointer text-sm font-semibold">How is this score calculated?</summary><div className="mt-3 space-y-3 text-sm text-muted-foreground"><p><strong className="text-foreground">Overall score:</strong> the average of the measures that have data for the selected period. Each available measure has equal weight. Measures shown as “—” are not counted. The result is rounded to a whole percent.</p><ul className="list-disc space-y-2 pl-5"><li><strong className="text-foreground">Efficiency:</strong> planned work and drive time divided by recorded actual time, multiplied by 100. It is capped at 100%; both planned and actual time must be recorded.</li><li><strong className="text-foreground">Photo review:</strong> accepted assignments divided by all assignments reviewed by the office. This is an approval measure; a detailed photo-quality rubric has not been configured.</li><li><strong className="text-foreground">Communication:</strong> the percentage of messages sent to the crew member that receive a crew reply within 15 minutes.</li><li><strong className="text-foreground">Submission:</strong> average time from the recorded end of site work to submission. The score starts at 100 and decreases to 0 over four hours; longer delays score 0.</li><li><strong className="text-foreground">On-time edits:</strong> crew duty edits are scored against the assignment’s configured edit window. Edits made before the configured edit window receive full points; the score decreases linearly to 0 at the lock deadline. Office edits are excluded.</li><li><strong className="text-foreground">Mobile activity:</strong> the percentage of recorded arrival, start, end, and departure milestones across assignments in this period.</li></ul><p>This score is provisional, for office review only, and does not affect pay.</p></div></details></section>}
    </>)}
  </section>;
}

function ArrowLeftIcon() { return <ChevronLeft size={16} aria-hidden="true" />; }

type AssignmentCase = {
  managerId?: string;
  id: string;
  number: string;
  clientId?: string | null;
  tenant?: string | null;
  address?: string | null;
  ref?: string | null;
  date?: string | null;
  time?: string | null;
};

function AssignmentCasePicker({ selected, onSelect, clientId }: {
  selected: AssignmentCase | null;
  onSelect: (selected: AssignmentCase | null) => void;
  clientId?: string;
}) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const search = query.trim();
  const [result, setResult] = useState<{
    query: string;
    cases: AssignmentCase[];
    hasMore: boolean;
    error?: string;
  } | null>(null);
  useEffect(() => {
    if (!search || selected) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const response = await api<{ cases: AssignmentCase[]; hasMore: boolean }>(
          "/taskboard/case-search?" + new URLSearchParams({ q: search, ...(clientId ? { clientId } : {}) }),
        );
        if (active) setResult({ query: search, ...response });
      } catch (error) {
        if (active) setResult({
          query: search,
          cases: [],
          hasMore: false,
          error: error instanceof Error ? error.message : "Could not search cases.",
        });
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, selected, clientId]);

  if (selected) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
        <span className="text-sm">Linked case: {[selected.number, selected.tenant, selected.address].filter(Boolean).join(" · ")}</span>
        <Button type="button" variant="outline" size="sm" onClick={() => {
          setQuery("");
          setResult(null);
          onSelect(null);
        }}>Change case</Button>
      </div>
    );
  }

  const current = result?.query === search ? result : null;
  return (
    <div className="grid gap-2">
      <label htmlFor={inputId}>Linked case</label>
      <input id={inputId} type="search" placeholder="Search case number, tenant, address, or reference"
        value={query} maxLength={120} autoComplete="off"
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
      {search && <small role="status">
        {current?.error || (current
          ? current.hasMore ? "Showing 25 matches. Narrow your search for more specific results."
            : current.cases.length ? `${current.cases.length} matching cases` : "No matching cases."
          : "Searching cases…")}
      </small>}
      {!!current?.cases.length && (
        <ul className="max-h-56 overflow-y-auto rounded-md border" aria-label="Matching cases">
          {current.cases.map((item) => (
            <li key={item.id} className="border-b last:border-b-0">
              <button type="button" className="grid w-full gap-1 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted"
                onClick={() => onSelect(item)}>
                <span className="font-medium">{[item.number, item.tenant].filter(Boolean).join(" · ")}</span>
                {(item.address || item.ref) && <span className="text-muted-foreground">
                  {[item.address, item.ref].filter(Boolean).join(" · ")}
                </span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OnsiteMilestones({
  times = {}, name, canRecord, disabled, onRecord,
}: {
  times?: OnsiteTimes;
  name?: string;
  canRecord?: (action: OnsiteMilestone) => boolean;
  disabled?: boolean;
  onRecord?: (action: OnsiteMilestone) => void;
}) {
  return (
    <section className="tb-panel space-y-3">
      <h3>{name ? name + " · Onsite times" : "Your onsite times"}</h3>
      <div className="grid grid-cols-2 gap-2">
        {onsiteMilestones.map(([action, label], index) => {
          const value = times[action];
          const ready = index === 0 || !!times[onsiteMilestones[index - 1][0]];
          return (
            <div key={action} className="rounded-lg border p-3">
              <strong>{label}</strong>
              {value ? <time className="block text-sm tabular-nums" dateTime={value}>
                {new Date(value).toLocaleString()}
              </time> : onRecord ? <Button type="button" className="mt-2 w-full" variant="outline"
                disabled={disabled || !ready || !canRecord?.(action)} onClick={() => onRecord(action)}>
                Record {label.toLowerCase()}
              </Button> : <p className="text-sm text-muted-foreground">Pending</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function AssignmentPeoplePicker({ people, selected, disabled, onChange, day }: {
  people: { id: string; name: string; avatarVersion?: string | null; data?: { area?: string; arrangement?: string } }[];
  selected: string[];
  day: string;
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) {
  const {rows:availability,error:availabilityError,ready}=useCrewAvailability(day,true);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(30);
  const all = people.map(p => ({ ...p, detail: [p.data?.arrangement, p.data?.area].filter(Boolean).join(" · ") }));
  const term = search.trim().toLowerCase();
  const visible = all.filter(p => [p.name, p.detail].some(v => v?.toLowerCase().includes(term)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const toggle = (id: string) => {
    if(!selected.includes(id)&&(!ready||isUnavailable(availability[id])))return;
    onChange(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]);
  };
  return <fieldset className="min-w-0 space-y-3 rounded-xl border p-4">
    <legend className="px-1 font-semibold">Assigned crew members</legend>
    <p className="text-sm text-muted-foreground">Crew marked unavailable or restricted by the office cannot be selected for this date.</p>
    <input aria-label="Search assigned people" placeholder="Search name, role or area…"
      value={search} onChange={e => { setSearch(e.target.value); setLimit(30); }} />
    <div className="rounded-lg border bg-muted/20 p-3">
      <p className="text-sm font-semibold">Selected · {selected.length}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {selected.map(id => {
          const p = all.find(x => x.id === id);
          return <button type="button" key={id} disabled={disabled} onClick={() => toggle(id)}
            aria-label={`Remove ${p?.name || "assigned person"}`}
            className="inline-flex items-center gap-2 rounded-full border bg-card px-2 py-1 text-xs">
            <ProfileAvatar id={id} name={p?.name || "Assigned person"} version={p?.avatarVersion} className="size-6 text-[10px]" />
            {p?.name || "Assigned person"} <span aria-hidden>×</span>
          </button>;
        })}
        {!selected.length && <span className="text-xs text-muted-foreground">No people selected yet.</span>}
      </div>
    </div>
    <p className="text-xs text-muted-foreground">Availability for {day} · {visible.length} people found</p>
    {availabilityError&&<p role="alert" className="text-sm text-destructive">{availabilityError}</p>}
    {selected.some(id=>isUnavailable(availability[id]))&&<p role="alert" className="text-sm text-destructive">A selected crew member is unavailable on this date. Remove them or change the service date.</p>}
    <div className="tb-people-table" aria-label="Available people">
      {visible.slice(0, limit).map(p => <div key={p.id} className="tb-people-row">
        <ProfileAvatar id={p.id} name={p.name} version={p.avatarVersion} className="size-8 text-xs" />
        <span className="tb-people-name"><strong>{p.name}</strong>
          <small>{p.detail || "Crew member"} · {availabilityLabel(availability[p.id])}</small></span>
        <button type="button" role="switch" aria-checked={selected.includes(p.id)}
          aria-label={`Assign ${p.name}`} disabled={disabled||!ready||(!selected.includes(p.id)&&isUnavailable(availability[p.id]))}
          className="tb-people-toggle" onClick={() => toggle(p.id)}><span /></button>
      </div>)}
      {!visible.length && <p className="p-4 text-sm text-muted-foreground">No matching people.</p>}
    </div>
    {visible.length > limit && <Button type="button" variant="outline" size="sm" onClick={() => setLimit(n => n + 30)}>Show more</Button>}
  </fieldset>;
}
function AssignmentForm({
  data,
  job,
  busy,
  onSave,
}: {
  data: Data;
  job?: Job;
  busy: boolean;
  onSave: (v: any) => Promise<boolean>;
}) {
  const [members, setMembers] = useState(job?.crew || []),
    [lead, setLead] = useState(job?.leadId || ""),
    [error, setError] = useState("");
  const [onsiteMembers,setOnsiteMembers]=useState<Record<string,string>>(()=>Object.fromEntries(Object.entries(job?.onsiteDuties||{}).filter(([,d])=>d&&!d.completedAt&&!d.auto&&d.member).map(([kind,d])=>[kind,d!.member!]))) ;
  const [dutyMembers,setDutyMembers]=useState<Record<string,string>>(()=>Object.fromEntries(dutyNames.map(kind=>[kind,job?.duties?.[kind]?.member||""])));
  const [selectedCase, setSelectedCase] = useState<AssignmentCase | null>(null);
  const followId = useId();
  const [servicePoint,setServicePoint]=useState<ServicePoint|null>(job?.servicePoint||null);
  const [locationAddress,setLocationAddress]=useState(()=>job?.location?[job.location.address,job.location.city,job.location.state,job.location.zip].filter(Boolean).join(", "):"");
  const [standalone, setStandalone] = useState(!!job && !job.caseId);
  const linkedCase: AssignmentCase | null = job?.caseId
    ? data.cases.find((c) => c.id === job.caseId) ?? {
        id: job.caseId,
        number: job.caseId,
        date: job.followCase ? job.date : undefined,
        time: job.followCase ? job.time : undefined,
      }
    : selectedCase;
  const [loadedCase, setLoadedCase] = useState<AssignmentCase | null>(null);
  const needsCaseLookup = !!job?.caseId && !data.cases.some((c) => c.id === job.caseId);
  const editCaseId = job?.caseId;
  useEffect(() => {
    if (!needsCaseLookup || !editCaseId) return;
    let active = true;
    api<{ cases: AssignmentCase[] }>(
      "/taskboard/case-search?" + new URLSearchParams({ caseId: editCaseId }),
    ).then(({ cases }) => {
      if (active) setLoadedCase(cases[0] ?? null);
    }).catch(() => {
      if (active) setError("Could not load the linked case’s current schedule.");
    });
    return () => { active = false; };
  }, [needsCaseLookup, editCaseId]);
  const currentCase = needsCaseLookup ? loadedCase : linkedCase;
  const [followCase, setFollowCase] = useState(job?.followCase ?? false);
  const [date, setDate] = useState(job?.date || localDate(new Date()));
  const [time, setTime] = useState(job?.time || "09:00");
  const [attendanceOverride, setAttendanceOverride] = useState(job?.attendanceManagerId || "");
  const [managerPickerOpen, setManagerPickerOpen] = useState(false);
  const signedIn = useMe();
  const defaultApprover = standalone ? job?.managerId || signedIn?.id || "" : currentCase?.managerId || "";
  const followsLinkedCase = !standalone && followCase;
  const scheduledDate = followsLinkedCase ? currentCase?.date || "" : date;
  const scheduledTime = followsLinkedCase ? currentCase?.time || "09:00" : time;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        const d = new FormData(e.currentTarget);
        if (!standalone && !linkedCase) {
          setError("Select a linked case before saving.");
          return;
        }
        if (followsLinkedCase && !scheduledDate) {
          setError("Set a service date on the linked case or turn off Follow the case service date.");
          return;
        }
        let finalPoint=servicePoint;
        if(!finalPoint){
          const address=standalone?locationAddress:currentCase?.address||"";
          if(!address){setError("Enter a service address before saving.");return;}
          try{finalPoint=await api<ServicePoint>("/taskboard/service-location/geocode",{method:"POST",body:{address}});setServicePoint(finalPoint);}
          catch(e){setError("Could not locate the service address. "+(e as Error).message);return;}
        }
        await onSave({
          servicePoint:finalPoint,
          dutyMembers: Object.fromEntries(dutyNames.map(kind=>[kind,dutyMembers[kind]||null])),
          onsiteDutyMembers: onsiteOverrides(onsiteMembers,members),
          attendanceManagerId: attendanceOverride || defaultApprover || undefined,
          caseId: standalone ? null : linkedCase!.id,
          ...(standalone ? { location: {
            clientId: job?.location?.clientId || label(d, "locationClient"),
            community: label(d, "locationCommunity"), address: label(d, "locationAddress"),
            city: label(d, "locationCity"), state: label(d, "locationState"),
            county: label(d, "locationCounty"), zip: label(d, "locationZip"),
          } } : {}),
          title: label(d, "title"),
          date: scheduledDate,
          time: scheduledTime,
          minutes: Number(d.get("minutes")),
          editWindowHours: Number(d.get("editWindowHours")),
          status: label(d, "status"),
          followCase: followsLinkedCase,
          instructions: label(d, "instructions"),
          crew: members,
          leadId: lead,
          checklist: label(d, "checklist")
            .split("\n")
            .map((text) => text.trim())
            .filter(Boolean)
            .map((text) => ({
              text,
              done: job?.checklist.find((c) => c.text === text)?.done || false,
            })),
          ...(job ? { version: job.version } : {}),
        });
      }}
    >
      {!job && (
        <label>Assignment type
          <select value={standalone ? "standalone" : "linked"} onChange={e => setStandalone(e.target.value === "standalone")}>
            <option value="linked">Link to a case file</option>
            <option value="standalone">Create a standalone service</option>
          </select>
        </label>
      )}
      {standalone ? (
        <fieldset className="grid min-w-0 gap-3 rounded-xl border p-4 sm:grid-cols-2"
          onChange={e=>{const f=new FormData(e.currentTarget.form||undefined);setLocationAddress(["locationAddress","locationCity","locationState","locationZip"].map(k=>String(f.get(k)||"")).filter(Boolean).join(", "));setServicePoint(null);}}>
          <legend className="px-1 font-semibold">Customer and service location</legend>
          <label>Bill-to customer
            <select name="locationClient" disabled={!!job} required defaultValue={job?.location?.clientId || ""}>
              <option value="">Select a customer</option>
              {data.customers?.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
            </select>
          </label>
          <label>Community<input name="locationCommunity" required maxLength={200} defaultValue={job?.location?.community} /></label>
          <label>Street address<input name="locationAddress" required maxLength={200} defaultValue={job?.location?.address} /></label>
          <label>City<input name="locationCity" required maxLength={200} defaultValue={job?.location?.city} /></label>
          <label>State abbreviation<input name="locationState" required pattern="[A-Za-z]{2}" maxLength={2} defaultValue={job?.location?.state} /></label>
          <label>County<input name="locationCounty" maxLength={100} defaultValue={job?.location?.county} /></label>
          <label>ZIP code<input name="locationZip" maxLength={15} defaultValue={job?.location?.zip} /></label>
        </fieldset>
      ) : job ? (
        <label>
          Linked case
          <input value={[currentCase?.number ?? linkedCase?.number, currentCase?.tenant].filter(Boolean).join(" · ")} readOnly />
        </label>
      ) : <AssignmentCasePicker selected={selectedCase} onSelect={c=>{setSelectedCase(c);setServicePoint(null);}} />}
      <ServiceLocationPicker
        address={standalone?locationAddress:[currentCase?.address].filter(Boolean).join(", ")}
        point={servicePoint} onChange={setServicePoint}/>
      <div className="space-y-2">
        <label id={followId + "-approver-label"}>Service attendance manager</label>
        {(() => {
          const selectedId = attendanceOverride || defaultApprover;
          const manager = data.managers.find(m => m.id === selectedId);
          return <div className="relative">
            <button type="button" aria-labelledby={followId + "-approver-label"}
              aria-expanded={managerPickerOpen} disabled={busy}
              className="flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left"
              onClick={() => setManagerPickerOpen(open => !open)}>
              {manager && <ProfileAvatar id={manager.id} name={manager.name} version={manager.avatarVersion} className="size-9" />}
              <span className="flex-1 text-sm font-medium">{manager?.name || (selectedId ? "Responsible manager" : "Select a case or manager")}</span>
              <ChevronRight className={`size-4 ${managerPickerOpen ? "rotate-90" : ""}`} />
            </button>
            {managerPickerOpen && <div className="mt-1 max-h-56 overflow-y-auto rounded-xl border bg-card p-1" role="group" aria-label="Attendance managers">
              {defaultApprover && <button type="button" className="block w-full rounded-lg p-2 text-left text-xs text-muted-foreground"
                onClick={() => { setAttendanceOverride(""); setManagerPickerOpen(false); }}>Use case / service manager (default)</button>}
              {data.managers.filter(m => m.role === "manager" || m.id === defaultApprover).map(m =>
                <button type="button" key={m.id} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-muted"
                  aria-pressed={selectedId === m.id} onClick={() => { setAttendanceOverride(m.id); setManagerPickerOpen(false); }}>
                  <ProfileAvatar id={m.id} name={m.name} version={m.avatarVersion} className="size-8" />
                  <span className="flex-1 text-sm">{m.name}</span>
                  {selectedId === m.id && <CheckCircle2 className="size-4 text-primary" />}
                </button>)}
            </div>}
          </div>;
        })()}
        <small>Defaults to the case manager. Choose another manager if needed to review and approve attendance for this service.</small>
      </div>
      <label>
        Service title
        <input name="title" defaultValue={job?.title} required maxLength={200} />
      </label>
      {!standalone && <>
      <div className="flex items-center gap-3">
        <Switch id={followId} type="button" checked={followCase} onCheckedChange={setFollowCase} />
        <label htmlFor={followId}>Follow the case service date</label>
      </div>
      <small>{followCase
        ? "Date and time follow the linked case. Turn off the switch to choose a different schedule."
        : "Choose a date and time for this assignment."}</small>
      {followCase && currentCase && !scheduledDate &&
        <small role="status">This case has no service date. Turn off the switch to schedule this assignment.</small>}
      </>}
      <label>
        Date
        <input name="date" type="date" required={!followsLinkedCase} disabled={followsLinkedCase} className="disabled:cursor-not-allowed disabled:opacity-60" value={scheduledDate} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label>
        Time
        <input name="time" type="time" required={!followsLinkedCase} disabled={followsLinkedCase} className="disabled:cursor-not-allowed disabled:opacity-60" value={scheduledTime} onChange={(e) => setTime(e.target.value)} />
      </label>
      <label>
        Edit window after completion
        <select name="editWindowHours" defaultValue={job?.editWindowHours ?? 4}>
          {[2, 4, 6, 8, 10, 12].map(hours => <option key={hours} value={hours}>{hours} hours</option>)}
        </select>
        <small>The default is 4 hours. Longer edit windows can lower the crew KPI when work is changed or submitted late.</small>
      </label>
      <label>
        Planned minutes
        <input type="number" name="minutes" min={1} max={1440} defaultValue={job?.minutes || 60} />
      </label>
      <label>
        Status
        <select name="status" defaultValue={job?.status || "Scheduled"}>
          {statuses.map((s) => (
            <option key={s} disabled={s==="Completed"&&(!job||job.status!=="Completed"&&(!job.onsiteDutyProgress||pendingOnsite(job.onsiteDutyProgress)))}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Instructions
        <textarea name="instructions" defaultValue={job?.instructions} />
      </label>
      <label>
        Apply a reusable crew group
        <select
          defaultValue=""
          onChange={(e) => {
            const g = data.groups.find((g) => g.id === e.target.value);
            if (g) {
              setMembers(g.members);
              setLead(g.lead_id);
            }
          }}
        >
          <option value="">Select group</option>
          {data.groups.map((g) => (
            <option value={g.id} key={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Service checklist (one item per line)
        <textarea
          name="checklist"
          defaultValue={(job?.checklist.length
            ? job.checklist.map((c) => c.text)
            : ["Confirm arrival with office", "Upload service evidence", "Submit completion notes"]
          ).join("\n")}
        />
      </label>
      <AssignmentPeoplePicker
        day={scheduledDate}
        people={[
          ...data.people.filter(p => p.status === "Active"),
          ...(data.assignableOffice ?? []).filter(p => job?.crew.includes(p.id) && !data.people.some(c => c.id === p.id))
            .map(p => ({ ...p, data: { arrangement: "Existing office assignment" } })),
        ]}
        selected={members}
        disabled={busy}
        onChange={ids => {
          setMembers(ids);
          setDutyMembers(current=>Object.fromEntries(Object.entries(current).map(([kind,member])=>[kind,ids.includes(member)?member:""])));
          if (lead && !ids.includes(lead)) setLead("");
        }}
      />
      <label>
        Assignment lead
        <select value={lead} onChange={(e) => setLead(e.target.value)}>
          <option value="">Select lead</option>
          {members.map((id) => (
            <option key={id} value={id}>
              {data.people.find((p) => p.id === id)?.name || data.assignableOffice?.find(p => p.id === id)?.name || job?.crewNames?.[id] || id}
            </option>
          ))}
        </select>
      </label>
      {(!job||job.onsiteDuties||!["Completed","Cancelled"].includes(job.status))&&<fieldset className="space-y-3 rounded-xl border p-4"><legend className="px-2 font-semibold">Onsite duties (required)</legend>
        <p className="text-sm text-muted-foreground">All seven duties follow the crew lead automatically. Select another assigned member for individual duties if needed.</p>
        {onsiteGroups.map(group=><div key={group.label} className="space-y-2"><h4 className="font-medium">{group.label}</h4>{group.duties.map(def=>{
          const done=job?.onsiteDuties?.[def.kind]?.completedAt;
          return done?<p key={def.kind} className="text-sm text-emerald-600">{def.label} — completed</p>:<label key={def.kind}>{def.label}<select disabled={!!job&&["Completed","Cancelled"].includes(job.status)} value={members.includes(onsiteMembers[def.kind])?onsiteMembers[def.kind]:""} onChange={e=>setOnsiteMembers(current=>({...current,[def.kind]:e.target.value}))}>
            <option value="">Automatic — crew lead</option>{members.map(id=><option key={id} value={id}>{data.people.find(p=>p.id===id)?.name||job?.crewNames?.[id]||id}</option>)}
          </select></label>;
        })}</div>)}
      </fieldset>}
      <fieldset className="space-y-3 rounded-xl border p-4"><legend className="px-2 font-semibold">Property responsibilities</legend>
        <p className="text-sm text-muted-foreground">Assign photo duties to the crew working at this property. Unneeded duties can remain unassigned.</p>
        {dutyNames.map(kind=><label key={kind}>{kind}<select value={dutyMembers[kind]||""} onChange={e=>setDutyMembers(current=>({...current,[kind]:e.target.value}))}>
          <option value="">Unassigned</option>{members.map(id=><option key={id} value={id}>{data.people.find(p=>p.id===id)?.name||job?.crewNames?.[id]||id}</option>)}
        </select></label>)}
      </fieldset>
      <Button disabled={busy}>Save assignment</Button>
      {error && <p role="status">{error}</p>}
    </form>
  );
}
function TimeReport({
  data,
  now,
  me,
  initialView,
  busy,
  onApprove,
  onCorrect,
  onAudit,
  onOpenService,
  onSubmitTime,
}: {
  data: Data;
  now: number;
  me: any;
  initialView: { mode: "day" | "case"; pending: boolean; assignmentId?: string };
  busy: boolean;
  onSubmitTime: (id: string) => Promise<boolean>;
  onOpenService: (id: string) => void;
  onApprove: (id: string) => Promise<boolean>;
  onCorrect: (id: string) => void;
  onAudit: (id: string) => void;
}) {
  const [requestedMode, setMode] = useState<string>(initialView.mode),
    [assignmentId, setAssignmentId] = useState(initialView.assignmentId),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [member, setMember] = useState(""),
    [review, setReview] = useState(initialView.pending ? "Pending" : "All");
  const workdayGpsEnabled=data.workdayGpsEnabled===true && ["owner","manager"].includes(me?.role);
  const mode=requestedMode === "gps" && !workdayGpsEnabled ? "day" : requestedMode;
  useEffect(()=>{if(!workdayGpsEnabled&&requestedMode==="gps")setMode("day");},[workdayGpsEnabled,requestedMode]);
  const entries = data.times.filter(
    (t) =>
      (mode === "day" ? !t.assignment_id : mode === "case" ? !!t.assignment_id : true) &&
      (!from || localDate(new Date(t.ended_at || now)) >= from) &&
      (!to || localDate(new Date(t.started_at)) <= to) &&
      (!member || t.user_id === member) &&
      (!assignmentId || t.assignment_id === assignmentId) &&
      (review === "All" || t.status === review) &&
      (!initialView.pending || review !== "Pending" || canReviewTime(data, me, t)),
  );
  const reconciliation = () => {
    const map = new Map<string, any>();
    for (const t of entries) {
      const start = Date.parse(t.started_at),
        end = t.ended_at ? Date.parse(t.ended_at) : now;
      let cur = start;
      while (cur < end) {
        const n = new Date(cur);
        n.setHours(24, 0, 0, 0);
        const stop = Math.min(end, n.getTime());
        const breaks =
          (t.breaks || []).reduce(
            (s: number, b: any) =>
              s +
              Math.max(0, Math.min(stop, Date.parse(b.end)) - Math.max(cur, Date.parse(b.start))),
            0,
          ) +
          (t.break_started_at
            ? Math.max(0, stop - Math.max(cur, Date.parse(t.break_started_at)))
            : 0);
        const segmentDate = localDate(new Date(cur));
        if ((from && segmentDate < from) || (to && segmentDate > to)) {
          cur = stop;
          continue;
        }
        const k = t.user_id + "|" + segmentDate;
        const v = map.get(k) || {
          user: t.user_id,
          date: localDate(new Date(cur)),
          day: 0,
          case: 0,
        };
        v[t.assignment_id ? "case" : "day"] += Math.max(0, (stop - cur - breaks) / 3600000);
        map.set(k, v);
        cur = stop;
      }
    }
    return [...map.values()];
  };
  const dailyRows = mode === "reconciliation" ? reconciliation() : [];
  const count = mode === "reconciliation" ? dailyRows.length : entries.length;
  const title = mode === "day" ? "Day attendance" : mode === "case" ? "Case hours" : "Daily reconciliation";
  const filtered = Boolean(from || to || member || assignmentId || review !== "All");
  function clearFilters() {
    setFrom("");
    setTo("");
    setMember("");
    setAssignmentId(undefined);
    setReview("All");
  }
  return (
    <section className="overflow-hidden rounded-2xl border bg-card" aria-label="Attendance records">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:px-5">
        <nav className="flex flex-wrap gap-1 rounded-xl bg-muted p-1" aria-label="Attendance views">
          {[
            { value: "day", label: "Day attendance" },
            { value: "case", label: "Case hours" },
            { value: "reconciliation", label: "Daily reconciliation" },
            ...(workdayGpsEnabled ? [{value:"gps",label:"Workday GPS"}] : []),
          ].map(({ value, label }) => (
            <button type="button" key={value} aria-pressed={mode === value}
              onClick={() => { setAssignmentId(undefined); setMode(value); }}
              className={`rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary ${mode === value
                ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:bg-card/60 hover:text-foreground"}`}>
              {label}
            </button>
          ))}
        </nav>
        {mode !== "gps" && <Button
          variant="outline"
          disabled={!count}
          onClick={() => {
            const rows =
              mode === "reconciliation"
                ? [
                    ["Date", "Member", "Day hours", "Case hours", "Unallocated"],
                    ...dailyRows.map((r) => [
                      r.date,
                      data.people.find((p) => p.id === r.user)?.name,
                      r.day.toFixed(2),
                      r.case.toFixed(2),
                      Math.max(0, r.day - r.case).toFixed(2),
                    ]),
                  ]
                : [
                    ["Member", "Case", "Service", "Start", "Finish", "Hours", "Status"],
                    ...entries.map((t) => [
                      data.people.find((p) => p.id === t.user_id)?.name,
                      t.attendance_case_number || "",
                      t.attendance_service_title || "",
                      t.started_at,
                      t.ended_at || "",
                      hours(t, now).toFixed(2),
                      t.status,
                    ]),
                  ];
            const safe = (v: any) => {
              let s = String(v ?? "");
              if (/^[=+@-]/.test(s)) s = "'" + s;
              return '"' + s.replaceAll('"', '""') + '"';
            };
            const url = URL.createObjectURL(
              new Blob([rows.map((row) => row.map(safe).join(",")).join("\n")], {
                type: "text/csv",
              }),
            );
            const a = document.createElement("a");
            a.href = url;
            a.download = "relmm-time.csv";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Download size={16} /> Export CSV
        </Button>}
      </header>
      {mode === "gps" ? <WorkdayGps/> : <>
      <div className="grid items-end gap-3 border-b bg-muted/20 p-4 sm:grid-cols-2 sm:px-5 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
        <label className="min-w-0 font-medium">From date
          <input className="w-full" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="min-w-0 font-medium">To date
          <input className="w-full" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="min-w-0 font-medium">Crew member
          <select className="w-full" value={member} onChange={(e) => setMember(e.target.value)}>
            <option value="">All members</option>
            {data.people.map(person => <option value={person.id} key={person.id}>{person.name}</option>)}
          </select>
        </label>
        <label className="min-w-0 font-medium">Review status
          <select className="w-full" value={review} onChange={(e) => setReview(e.target.value)}>
            <option value="All">All statuses</option>
            <option>Running</option>
            <option>Draft</option>
            <option>Pending</option>
            <option>Approved</option>
          </select>
        </label>
        {filtered && <Button variant="ghost" className="justify-self-start" onClick={clearFilters}>Clear filters</Button>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          <span className="rounded-md bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">{count} {count === 1 ? "record" : "records"}</span>
        </div>
        {assignmentId && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span>{data.jobs.find(job => job.id === assignmentId)?.title || "Selected assignment"}</span>
            <Button size="sm" variant="outline" onClick={() => setAssignmentId(undefined)}>Show all assignments</Button>
          </div>
        )}
      </div>
      {!count ? (
        <div className="px-5 py-12 text-center">
          <Clock size={24} className="mx-auto mb-3 text-muted-foreground" />
          <p className="font-medium">{filtered ? "No matching records" : "No time entries yet"}</p>
          {filtered && <Button variant="outline" size="sm" className="mt-3" onClick={clearFilters}>Clear filters</Button>}
        </div>
      ) : <div className="overflow-x-auto" role="region" aria-label={title + " table"} tabIndex={0}>
        <table className="w-full min-w-[42rem] text-left text-sm [&_td]:px-4 [&_td]:py-3.5 [&_th]:whitespace-nowrap [&_th]:px-4 [&_th]:py-3 sm:[&_td]:px-5 sm:[&_th]:px-5">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            {mode === "reconciliation" ? (
              <tr>
                <th>Date / member</th>
                <th>Day hours</th>
                <th>Case hours</th>
                <th>Unallocated</th>
              </tr>
            ) : (
              <tr>
                <th>Member / case</th>
                <th>Start / finish</th>
                <th>Net hours</th>
                <th>Review</th>
                <th>Actions</th>
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-border">
            {mode === "reconciliation"
              ? dailyRows.map((r) => (
                  <tr key={r.user + r.date}>
                    <td>
                      {r.date} · {data.people.find((p) => p.id === r.user)?.name}
                    </td>
                    <td>{r.day.toFixed(2)}</td>
                    <td>{r.case.toFixed(2)}</td>
                    <td>
                      {Math.max(0, r.day - r.case).toFixed(2)}
                      {r.case > r.day && (
                        <small>Case hours exceed the day. Ask the office to review.</small>
                      )}
                    </td>
                  </tr>
                ))
              : entries.map((t) => (
                  <tr key={t.id}>
                    <td>
                      {(() => {
                        const person = data.people.find(p => p.id === t.user_id);
                        return <div className="flex items-center gap-3">
                          <ProfileAvatar id={t.user_id} name={person?.name || "Crew member"} version={person?.avatarVersion}
                            className="size-10 ring-2 ring-border" />
                          <div className="min-w-0">
                            <div className="font-semibold">{person?.name || "Crew member"}</div>
                            <small className="block text-xs text-muted-foreground">
                              {t.assignment_id ? t.attendance_service_title || data.jobs.find(j => j.id === t.assignment_id)?.title || "Service" : "Working day"}
                            </small>
                            {!t.assignment_id && t.status !== "Approved" && <AttendanceOverlapDetails records={t.attendance_overlaps || []}
                              onCorrect={id=>{if(data.times.some(row=>row.id===id))onCorrect(id);else toast.error("Record is outside this view. Refresh or contact the attendance manager.");}} />}
                            {!t.assignment_id && t.status === "Pending" && (
                              <details className="mt-2 text-xs text-muted-foreground">
                                <summary className="cursor-pointer font-medium text-primary">Review service time references</summary>
                                <ServiceTimeReferences services={t.attendance_services || []} />
                              </details>
                            )}
                            {t.assignment_id && <div className="mt-1 flex flex-wrap gap-2 text-xs">
                              <button type="button" className="text-primary underline" onClick={()=>onOpenService(t.assignment_id)}>Open service</button>
                              {t.attendance_case_id && <Link className="text-primary underline" to="/cases/$id" params={{id:t.attendance_case_id}}>Case {t.attendance_case_number || "file"}</Link>}
                            </div>}
                          </div>
                        </div>;
                      })()}
                    </td>
                    <td>
                      <div className="space-y-1 whitespace-nowrap text-xs tabular-nums">
                        <div><span className="mr-2 text-muted-foreground">In</span>{new Date(t.started_at).toLocaleString()}</div>
                        <div><span className="mr-2 text-muted-foreground">Out</span>{t.ended_at ? new Date(t.ended_at).toLocaleString() : "Running"}</div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap"><span className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1.5 font-semibold tabular-nums text-primary"><Clock size={14} />{hours(t, now).toFixed(2)} h</span></td>
                    <td>
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ${t.status === "Pending"
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-200"
                        : t.status === "Approved" ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                        : "bg-primary/10 text-primary"}`}>{t.status}</span>
                    </td>
                    <td>
                      {t.status==="Draft" && t.user_id===me?.id && <Button size="sm" disabled={busy} onClick={()=>onSubmitTime(t.id)}>Submit</Button>}
                      {!t.assignment_id && canReviewTime(data, me, t) && (
                        <div className="tb-flex">
                          {t.status === "Pending" && <FutureAttendanceNotice record={t} now={now}/>}
                          {t.ended_at && (
                            <>
                              {t.status === "Pending" && !futureAttendanceMs(t, now) && !(t.attendance_overlaps?.length) && <Button
                                size="sm"
                                disabled={busy}
                                onClick={() => onApprove(t.id)}
                              >
                                Approve
                              </Button>}
                              {t.status !== "Approved" && <Button size="sm" variant="outline" disabled={busy} onClick={() => onCorrect(t.id)}>
                                Correct
                              </Button>}
                            </>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => onAudit(t.id)}>History</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>}
      </>}
    </section>
  );
}

function BreakEditor({ initial }: { initial: { start: string; end: string }[] }) {
  const local = (value: string) =>
    new Date(Date.parse(value) - new Date(value).getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  const [breaks, setBreaks] = useState(
    initial.map((b) => ({ start: local(b.start), end: local(b.end) })),
  );
  return (
    <section>
      <h3>Break periods</h3>
      <input
        type="hidden"
        name="breaks"
        value={JSON.stringify(
          breaks
            .filter((b) => b.start && b.end)
            .map((b) => ({
              start: new Date(b.start).toISOString(),
              end: new Date(b.end).toISOString(),
            })),
        )}
      />
      {breaks.map((b, i) => (
        <div className="tb-flex" key={i}>
          <label>
            Break start
            <input
              required
              type="datetime-local"
              value={b.start}
              onChange={(e) =>
                setBreaks((rows) =>
                  rows.map((r, n) => (n === i ? { ...r, start: e.target.value } : r)),
                )
              }
            />
          </label>
          <label>
            Break finish
            <input
              required
              type="datetime-local"
              value={b.end}
              onChange={(e) =>
                setBreaks((rows) =>
                  rows.map((r, n) => (n === i ? { ...r, end: e.target.value } : r)),
                )
              }
            />
          </label>
          <Button
            type="button"
            variant="outline"
            onClick={() => setBreaks((rows) => rows.filter((_, n) => n !== i))}
          >
            Remove break
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        onClick={() => setBreaks((rows) => [...rows, { start: "", end: "" }])}
      >
        Add break period
      </Button>
    </section>
  );
}

type TravelEntry = TravelReviewRecord & {id:string;member:string;member_name:string;sent_at:string;expected_at:string;arrived_at:string|null;planned_seconds:number;incident:string|null;incident_at?:string|null;reports?:IncidentReport[];result:{suggestedPoints?:number}|null};
function AssignmentTravel({assignment,highlighted}:{assignment:string;highlighted:string}){
 const [rows,setRows]=useState<TravelEntry[]>([]),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const [flags,setFlags]=useState<TravelFlag[]>([]);
 const refreshFlags=()=>api<TravelFlag[]>("/taskboard/assignment-travel-alerts/"+encodeURIComponent(assignment)).then(setFlags).catch(e=>setError(e.message));
 useEffect(()=>{setFlags([]);void refreshFlags();},[assignment]);
 useEffect(()=>{let live=true;setLoading(true);setError("");
 const refresh=()=>api<TravelEntry[]>("/taskboard/assignment-travel/"+encodeURIComponent(assignment))
 .then(v=>{if(live){setRows(v);setLoading(false);}})
 .catch(e=>{if(live){setError(e.message);setLoading(false);}});
 void refresh();const timer=setInterval(()=>void refresh(),15000);
 return()=>{live=false;clearInterval(timer);};
 },[assignment]);
 return <section className="grid gap-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Live ETA history</h3><TrackCrew assignment={assignment}/></div>
 <p className="text-sm text-muted-foreground">Travel estimates sent by crew for this service. Arrival and incident details appear here when recorded.</p>
 {loading&&<p>Loading travel records…</p>}{error&&<p role="alert">{error}</p>}
 {flags.map(f=><TravelFlagCard key={f.id} flag={f} onReviewed={()=>void refreshFlags()}/>)}
 {!loading&&!error&&!rows.length&&!flags.length&&<p>No ETAs sent for this service yet.</p>}
 {Array.from(new Set(rows.map(r=>r.member))).map(member=><section key={member} className="grid gap-3 rounded-2xl border bg-card p-3"><div className="flex items-center justify-between gap-2"><strong>{rows.find(r=>r.member===member)?.member_name}</strong><Link to="/crew-performance/$member" params={{member}} className="text-xs font-medium text-primary hover:underline">Performance ↗</Link></div>{rows.filter(r=>r.member===member).map(r=><article key={r.id} className={"grid gap-2 rounded-xl border p-4 "+(r.result?.suggestedPoints&&!r.reviewed_at?"border-red-300":r.id===highlighted?"border-primary bg-primary/5":"")}>
 <span>Sent · {new Date(r.sent_at).toLocaleString()}</span>
 <span>Expected arrival · {new Date(r.expected_at).toLocaleString()}</span>
 <span>Estimated travel · {Math.ceil(r.planned_seconds/60)} min</span>
 <span>Actual arrival · {r.arrived_at?new Date(r.arrived_at).toLocaleString():"Pending"}</span>
 {r.arrived_at&&<span>Actual travel · {Math.max(0,Math.ceil((+new Date(r.arrived_at)-+new Date(r.sent_at))/60000))} min</span>}
 <IncidentHistory reports={r.reports} legacy={r.incident} legacyAt={r.incident_at} member={r.member_name}/>
 <TravelReview row={r} member={r.member} onReviewed={(reason)=>{setRows(v=>v.map(x=>x.id===r.id?{...x,reviewed_at:new Date().toISOString(),review_reason:reason}:x));void api<TravelEntry[]>("/taskboard/assignment-travel/"+encodeURIComponent(assignment)).then(setRows).catch(e=>toast.error(e.message));}}/>
 </article>)}</section>)}
 </section>;
}
