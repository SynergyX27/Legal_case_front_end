import "@/styles/calendar.css";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarPlus,
  CalendarDays,
  BriefcaseBusiness,
  UsersRound,
  List,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/lf/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMe, useStore, useVisibleCases, uid } from "@/lib/store";
import { useUI } from "@/lib/ui-store";
import { calendarItems, localIso, monthGrid } from "@/lib/client-calendar";
import type { CalendarEvent } from "@/lib/domain";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({
    meta: [
      { title: "Calendar – LegalFlow" },
      {
        name: "description",
        content: "Plan legal service dates, team events and daily schedules in LegalFlow.",
      },
      { property: "og:title", content: "Calendar – LegalFlow" },
      { property: "og:description", content: "Service dates and team events in LegalFlow." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

function Page() {
  const s = useStore();
  const me = useMe();
  const cases = useVisibleCases();
  const openCase = useUI((u) => u.openCase);
  const todayDate = new Date();
  const today = localIso(todayDate);
  const [month, setMonth] = useState(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
  const [selected, setSelected] = useState(today);
  const [draft, setDraft] = useState<CalendarEvent | null>(null);
  const visibleStaff = new Set(cases.flatMap((c) => [c.staffId, c.managerId]));
  const events = s.events.filter(
    (e) => me?.role === "owner" || e.staffId === me?.id || visibleStaff.has(e.staffId),
  );
  const items = useMemo(() => calendarItems(cases, events), [cases, s.events, me?.id, me?.role]);
  const [view, setView] = useState<"month" | "agenda">("month");
  const [filter, setFilter] = useState<"all" | "service" | "event">("all");
  const [dayLimit, setDayLimit] = useState(20);
  useEffect(() => setDayLimit(20), [selected, filter]);
  const prefix = localIso(month).slice(0, 7);
  const monthItems = items.filter((i) => i.date.startsWith(prefix));
  const byDate = useMemo(() => {
    const dates = new Map<string, typeof items>();
    for (const item of items) {
      if (filter !== "all" && item.kind !== filter) continue;
      const group = dates.get(item.date) || [];
      group.push(item);
      dates.set(item.date, group);
    }
    return dates;
  }, [items, filter]);
  const dayItems = byDate.get(selected) || [];
  const agendaDays = [...byDate.entries()].filter(([date]) => date.startsWith(prefix));
  const selectedDate = new Date(selected + "T00:00:00");
  const days = monthGrid(month.getFullYear(), month.getMonth());
  const newEvent = (date = selected) =>
    setDraft({
      id: uid("ev"),
      title: "",
      date,
      time: "09:00",
      staffId: me?.id ?? "",
      location: "",
      notes: "",
    });
  const moveMonth = (n: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + n, 1);
    setMonth(next);
    setSelected(localIso(next));
  };
  const save = async () => {
    if (!draft?.title.trim() || !draft.date || !draft.time)
      return toast.error("Title, date and time are required");
    if (!(await s.upsertEvent({ ...draft, title: draft.title.trim() }))) return;
    setSelected(draft.date);
    const savedDate = new Date(draft.date + "T00:00:00");
    setMonth(new Date(savedDate.getFullYear(), savedDate.getMonth(), 1));
    setDraft(null);
    toast.success("Calendar event saved");
  };
  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Service dates and team events in one schedule"
        actions={
          <Button onClick={() => newEvent()}>
            <CalendarPlus />
            Add event
          </Button>
        }
      />
      <div className="lf-calendar">
        <div className="cal-summary" aria-label="Month schedule summary">
          <div className="cal-summary-item">
            <CalendarDays className="size-5 text-primary" />
            <strong>{monthItems.length}</strong>
            <span>Scheduled this month</span>
          </div>
          <div className="cal-summary-item">
            <BriefcaseBusiness className="size-5 text-info" />
            <strong>{monthItems.filter((i) => i.kind === "service").length}</strong>
            <span>Case services</span>
          </div>
          <div className="cal-summary-item">
            <UsersRound className="size-5 text-warning" />
            <strong>{monthItems.filter((i) => i.kind === "event").length}</strong>
            <span>Team events</span>
          </div>
        </div>
        <div className="cal-layout">
          <section className="cal-board" aria-label="Calendar schedule">
            <div className="cal-toolbar">
              <div>
                <h2>{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
                <p>Select a day to see its full schedule</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="cal-view-toggle" aria-label="Calendar view">
                  <button
                    type="button"
                    aria-pressed={view === "month"}
                    onClick={() => setView("month")}
                  >
                    <CalendarDays className="mr-1.5 inline size-3.5" />
                    Month
                  </button>
                  <button
                    type="button"
                    aria-pressed={view === "agenda"}
                    onClick={() => setView("agenda")}
                  >
                    <List className="mr-1.5 inline size-3.5" />
                    Agenda
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setMonth(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
                      setSelected(today);
                    }}
                  >
                    Today
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Previous month"
                    onClick={() => moveMonth(-1)}
                  >
                    <ChevronLeft />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Next month"
                    onClick={() => moveMonth(1)}
                  >
                    <ChevronRight />
                  </Button>
                </div>
              </div>
            </div>
            <div className="cal-filters" aria-label="Schedule filters">
              <button
                type="button"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
              >
                All items
              </button>
              <button
                type="button"
                aria-pressed={filter === "service"}
                onClick={() => setFilter("service")}
              >
                <span className="cal-dot" />
                Case services
              </button>
              <button
                type="button"
                aria-pressed={filter === "event"}
                onClick={() => setFilter("event")}
              >
                <span className="cal-dot is-event" />
                Team events
              </button>
            </div>
            {view === "month" ? (
              <>
                <div className="cal-weekdays">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                    <span key={day}>{day}</span>
                  ))}
                </div>
                <div className="cal-grid">
                  {days.map((d) => {
                    const date = localIso(d),
                      list = byDate.get(date) || [];
                    return (
                      <button
                        type="button"
                        key={date}
                        aria-label={`${d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}, ${list.length} items`}
                        aria-pressed={selected === date}
                        onClick={() => setSelected(date)}
                        onDoubleClick={() => newEvent(date)}
                        className={cn("cal-day", d.getMonth() !== month.getMonth() && "is-outside")}
                      >
                        <div className="flex items-center justify-between">
                          <span className={cn("cal-date-number", date === today && "is-today")}>
                            {d.getDate()}
                          </span>
                          {list.length > 0 && <span className="cal-day-count">{list.length}</span>}
                        </div>
                        <div className="mt-2 hidden space-y-1 sm:block">
                          {list.slice(0, 2).map((item) => (
                            <span
                              key={item.id}
                              title={`${item.time} ${item.title}`}
                              className={cn("cal-chip", item.kind === "event" && "is-event")}
                            >
                              {item.time} {item.title}
                            </span>
                          ))}
                          {list.length > 2 && (
                            <span className="block pl-1 text-[10px] font-medium text-muted-foreground">
                              +{list.length - 2} more
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex gap-1 sm:hidden">
                          {list.some((i) => i.kind === "service") && <span className="cal-dot" />}
                          {list.some((i) => i.kind === "event") && (
                            <span className="cal-dot is-event" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="cal-agenda">
                {agendaDays.map(([date, list]) => {
                  const d = new Date(date + "T00:00:00");
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-pressed={date === selected}
                      onClick={() => setSelected(date)}
                      className="cal-agenda-day"
                    >
                      <span className="flex w-11 shrink-0 flex-col items-center rounded-lg bg-muted py-2">
                        <span className="text-[10px] uppercase text-muted-foreground">
                          {d.toLocaleDateString("en-US", { weekday: "short" })}
                        </span>
                        <strong className="text-xl">{d.getDate()}</strong>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{list[0].title}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {list.length} scheduled · {list[0].time || "Time not set"}
                          {list.length > 1 ? " onward" : ""}
                        </span>
                      </span>
                      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  );
                })}
                {!agendaDays.length && (
                  <div className="cal-empty">
                    <CalendarDays className="size-8 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                      No matching items scheduled this month.
                    </p>
                  </div>
                )}
              </div>
            )}
            <div className="border-t px-5 py-3 text-xs text-muted-foreground">
              Dates and times follow your local calendar. Select a day for details.
            </div>
          </section>
          <aside className="cal-schedule" aria-label="Daily schedule">
            <div className="cal-schedule-head">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Daily schedule
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Add event on selected date"
                  onClick={() => newEvent()}
                >
                  <CalendarPlus />
                </Button>
              </div>
              <div className="flex items-center gap-4">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-2xl font-semibold text-primary-foreground">
                  {selectedDate.getDate()}
                </span>
                <div>
                  <h2 className="text-lg font-semibold">
                    {selectedDate.toLocaleDateString("en-US", { weekday: "long" })}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {selectedDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                {dayItems.length}{" "}
                {filter === "all"
                  ? "items"
                  : filter === "service"
                    ? "case services"
                    : "team events"}{" "}
                scheduled
              </p>
            </div>
            {dayItems.length > 0 ? (
              <div className="cal-schedule-list">
                {dayItems.slice(0, dayLimit).map((item) => (
                  <article
                    key={item.id}
                    className={cn("cal-appointment", item.kind === "event" && "is-event")}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {item.kind === "service" ? "Case service" : "Team event"}
                        </span>
                        <span className="flex items-center gap-1 text-xs font-medium">
                          <Clock className="size-3" />
                          {item.time || "—"}
                        </span>
                      </div>
                      <h3 className="mt-2 break-words text-sm font-semibold">{item.title}</h3>
                      <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                        <MapPin className="mt-0.5 size-3 shrink-0" />
                        <span>{item.detail}</span>
                      </p>
                      <div className="mt-3 flex justify-end">
                        {item.kind === "service" ? (
                          <Button variant="outline" size="sm" onClick={() => openCase(item.caseId)}>
                            Open case
                            <ArrowUpRight className="size-3" />
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit ${item.title}`}
                              onClick={() => item.event && setDraft({ ...item.event })}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${item.title}`}
                              onClick={async () => {
                                if (await s.deleteEvent(item.id))
                                  toast.success("Calendar event deleted");
                              }}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
                {dayItems.length > dayLimit && (
                  <Button variant="outline" onClick={() => setDayLimit((n) => n + 20)}>
                    Show more ({dayItems.length - dayLimit} remaining)
                  </Button>
                )}
              </div>
            ) : (
              <div className="cal-empty">
                <span className="rounded-2xl bg-muted p-4">
                  <CalendarDays className="size-7 text-muted-foreground" />
                </span>
                <h3 className="text-sm font-semibold">No items for this day</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Choose another date or add a team event.
                </p>
                <Button size="sm" variant="outline" onClick={() => newEvent()}>
                  Add an event
                </Button>
              </div>
            )}
          </aside>
        </div>
      </div>
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {s.events.some((e) => e.id === draft?.id) ? "Edit event" : "Add calendar event"}
            </DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="event-title">Title</Label>
                <Input
                  id="event-title"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="event-date">Date</Label>
                <Input
                  id="event-date"
                  type="date"
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="event-time">Time</Label>
                <Input
                  id="event-time"
                  type="time"
                  value={draft.time}
                  onChange={(e) => setDraft({ ...draft, time: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Team member</Label>
                <Select
                  value={draft.staffId}
                  onValueChange={(v) => setDraft({ ...draft, staffId: v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {s.users
                      .filter((u) => u.status === "Active")
                      .map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="event-location">Location</Label>
                <Input
                  id="event-location"
                  value={draft.location}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="event-notes">Notes</Label>
                <Textarea
                  id="event-notes"
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button onClick={save}>Save event</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
