import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { DriveMapPoint, LiveDriveMap } from "@/components/taskboard/live-drive-map";

type Report = {
  locationOnly?: boolean;
  siteMinutes: number;
  assignmentTotal: number;
  submissionCount: number;
  meanSubmissionMinutes: number | null;
  hours: Record<string, number>;
  miles: number;
  efficiency: number | null;
  kpi?: {
    score: number | null;
    efficiency: number | null;
    quality: number | null;
    communications: number | null;
    mobile: number | null;
    submission: number | null;
    lateEdits: number | null;
    weighting: string;
  };
  pay: number | null;
  reimbursement: number | null;
  fuel: number | null;
  sites: number;
  rates: null | {
    vehicle: string;
    hourly: number;
    mpg: number;
    mileage: number;
    gallon: number;
    paid_break: boolean;
    paid_drive: boolean;
  };
};
type Trip = {
  id: string;
  user_id: string;
  title: string;
  started_at: string;
  ended_at: string | null;
};
type Point = { at: string; lat: number; lng: number };
type Visit = { title: string; at: string };
type Person = { id: string; name: string };
type Group = { id: string; name: string };
type Costs = {
  estimated: number | null;
  margin: number | null;
  costs: { revenue: number; supplies: number; other: number } | null;
};

const cash = (value: number | null) =>
  value == null ? "Not set" : "$" + Number(value).toFixed(2);
const duration = (hours: number) => `${Number(hours || 0).toFixed(2)} h`;
const fieldInput =
  "mt-1 block min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const panel = "rounded-2xl border bg-card p-5 shadow-sm";

export function FieldReport({
  people,
  groups,
  edit,
}: {
  people: Person[];
  groups: Group[];
  edit: boolean;
}) {
  const [member, choose] = useState(people[0]?.id || "");
  const [group, setGroup] = useState("");
  const [period, setPeriod] = useState("day");
  const [viewers, setViewers] = useState<string[]>([]);
  const [viewerSearch, setViewerSearch] = useState("");
  const [savingAccess, setSavingAccess] = useState(false);
  const [choices, setChoices] = useState(people);
  const [day, setDay] = useState(() => {
    const today = new Date();
    return new Date(today.getTime() - today.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  });
  const [data, setData] = useState<Report>();
  const [last, setLast] = useState<Report>();
  const [costs, setCosts] = useState<Costs>();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [trip, selectTrip] = useState("");
  const [points, setPoints] = useState<Point[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [error, fail] = useState("");
  const [revision, refresh] = useState(0);

  useEffect(() => {
    if (edit) {
      setChoices(people);
      return;
    }
    let active = true;
    void api<{ members: Person[] }>("/taskboard/drive/accessible")
      .then((result) => {
        if (active) {
          setChoices([
            ...people,
            ...result.members.filter(
              (person) => !people.some((existing) => existing.id === person.id),
            ),
          ]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [people, edit]);

  useEffect(() => {
    if (!edit || !member) return;
    let active = true;
    void api<{ viewers: string[] }>(
      "/taskboard/field-clock/" + encodeURIComponent(member) + "/access",
    )
      .then((result) => {
        if (active) setViewers(result.viewers);
      })
      .catch(() => {
        if (active) setViewers([]);
      });
    return () => {
      active = false;
    };
  }, [member, edit]);

  useEffect(() => {
    let active = true;
    setData(undefined);
    setLast(undefined);
    setCosts(undefined);
    setTrips([]);
    selectTrip("");
    fail("");

    const start = new Date(day + "T00:00:00");
    if (!member || Number.isNaN(+start)) return;
    const shift = (date: Date, amount: number) => {
      const value = new Date(date);
      if (period === "month") value.setMonth(value.getMonth() + amount);
      else value.setDate(value.getDate() + amount * (period === "week" ? 7 : 1));
      return value;
    };
    if (period === "week") start.setDate(start.getDate() - start.getDay());
    if (period === "month") start.setDate(1);
    const endpoint = (from: Date, to: Date) =>
      "/taskboard/field-clock/" +
      encodeURIComponent(member) +
      "?" +
      new URLSearchParams({ start: from.toISOString(), end: to.toISOString() });

    void Promise.all([
      api<Report>(endpoint(start, shift(start, 1))),
      api<Report>(endpoint(shift(start, -1), start)),
      api<Trip[]>("/taskboard/drive"),
    ])
      .then(([current, previous, allTrips]) => {
        if (!active) return;
        setData(current);
        setLast(previous);
        const memberTrips = allTrips
          .filter((item) => item.user_id === member)
          .sort((a, b) => b.started_at.localeCompare(a.started_at));
        setTrips(memberTrips);
        // Put the currently active or most recent drive first for quick review.
        selectTrip(
          memberTrips.find((item) => !item.ended_at)?.id ||
            memberTrips[0]?.id ||
            "",
        );
      })
      .catch((reason) => {
        if (active) fail((reason as Error).message);
      });

    if (group && period === "day") {
      void api<Costs>(
        "/taskboard/field-costs/" +
          encodeURIComponent(group) +
          "?" +
          new URLSearchParams({
            day,
            start: start.toISOString(),
            end: shift(start, 1).toISOString(),
          }),
      )
        .then((result) => {
          if (active) setCosts(result);
        })
        .catch((reason) => {
          if (active) fail((reason as Error).message);
        });
    }
    return () => {
      active = false;
    };
  }, [day, period, member, group, revision]);

  useEffect(() => {
    let active = true;
    setPoints([]);
    setVisits([]);
    if (!trip) return () => { active = false; };
    const loadPoints = () =>
      void api<DriveMapPoint[]>("/taskboard/drive/" + encodeURIComponent(trip) + "/points")
        .then((result) => { if (active) setPoints(result); })
        .catch((reason) => { if (active) fail((reason as Error).message); });
    void api<Visit[]>("/taskboard/drive/" + encodeURIComponent(trip) + "/visits")
        .then((result) => {
          if (active) setVisits(result);
        })
        .catch((reason) => {
          if (active) fail((reason as Error).message);
        });
    loadPoints();
    const selected = trips.find((item) => item.id === trip);
    const timer = selected && !selected.ended_at
      ? window.setInterval(() => {
          loadPoints();
          void api<Trip[]>("/taskboard/drive")
            .then((result) => {
              if (!active) return;
              setTrips(result
                .filter((item) => item.user_id === member)
                .sort((a, b) => b.started_at.localeCompare(a.started_at)));
            })
            .catch(() => {});
        }, 10000)
      : undefined;
    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
    };
  }, [trip, member, trips.find((item) => item.id === trip)?.ended_at]);

  async function put(url: string, body: object) {
    try {
      await api(url, { method: "PUT", body });
      refresh((value) => value + 1);
    } catch (reason) {
      fail((reason as Error).message);
    }
  }

  async function saveGpsAccess() {
    setSavingAccess(true);
    try {
      const result = await api<{ viewers: string[] }>(
        "/taskboard/field-clock/" + encodeURIComponent(member) + "/access",
        { method: "PUT", body: { viewers } },
      );
      setViewers(result.viewers);
      refresh((value) => value + 1);
    } catch (reason) {
      fail((reason as Error).message);
    } finally {
      setSavingAccess(false);
    }
  }

  const hourEntries = Object.entries(data?.hours ?? {});
  const totalHours = hourEntries.reduce((sum, [, hours]) => sum + hours, 0);
  const segmentColors = ["#286e94", "#d39742", "#36856f", "#8c939a"];
  let angle = 0;
  const segments = hourEntries.map(([key, hours], index) => {
    const startAngle = angle;
    angle += totalHours ? (hours / totalHours) * 360 : 0;
    return `${segmentColors[index % segmentColors.length]} ${startAngle}deg ${angle}deg`;
  });
  const selectedTrip = trips.find((item) => item.id === trip);
  const additionalViewers = people
    .filter((person) => person.id !== member)
    .filter((person) => person.name.toLowerCase().includes(viewerSearch.trim().toLowerCase()));
  const categoryLabel = (key: string) => {
    const normalized = key.toLowerCase();
    if (normalized.includes("drive")) return "Drive time";
    if (normalized.includes("break")) return "Breaks";
    if (normalized.includes("work")) return "Work time";
    if (normalized.includes("unknown")) return "Unaccounted";
    return key.replace(/[-_]/g, " ");
  };

  return (
    <section className="space-y-5" aria-label="Crew time and GPS report">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Crew operations
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">
            Crew time &amp; route
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Review a crew member’s recorded hours and GPS drives. Choose a crew
            member, then select a drive to inspect its route.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => refresh((n) => n + 1)}>
          Refresh report
        </Button>
      </header>

      <section className={panel} aria-label="Report filters">
        <div className="mb-4">
          <h3 className="font-semibold">Choose what to review</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            The crew and period control the time summary. Recorded drives are
            listed for the selected crew member.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-medium">
            Crew member
            <select
              className={fieldInput}
              value={member}
              onChange={(event) => choose(event.target.value)}
              disabled={!choices.length}
            >
              {choices.length ? (
                choices.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))
              ) : (
                <option value="">No crew available</option>
              )}
            </select>
          </label>
          <label className="text-sm font-medium">
            Date
            <input
              className={fieldInput}
              type="date"
              value={day}
              onChange={(event) => setDay(event.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Summary period
            <select
              className={fieldInput}
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </label>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {!data && !error && (
        <div className={`${panel} text-sm text-muted-foreground`} aria-live="polite">
          Loading the crew report…
        </div>
      )}

      {data?.locationOnly && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
          This account can review GPS routes for this crew member. Time, pay,
          and performance details are restricted.
        </div>
      )}

      {data && !data.locationOnly && (
        <>
          <section className={panel} aria-label="Time breakdown">
            <div className="mb-4">
              <h3 className="font-semibold">Hours breakdown</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Drive, breaks, work, and unaccounted time for the selected period.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <div
                role="img"
                aria-label={`Hours breakdown totaling ${duration(totalHours)}`}
                className="grid size-28 shrink-0 place-items-center rounded-full"
                style={{
                  background: totalHours
                    ? `conic-gradient(${segments.join(",")})`
                    : "#d1d5db",
                }}
              >
                <div className="grid size-[4.6rem] place-items-center rounded-full bg-card text-center">
                  <span>
                    <strong className="block text-lg leading-tight">
                      {duration(totalHours)}
                    </strong>
                    <small className="text-muted-foreground">total</small>
                  </span>
                </div>
              </div>
              <div className="grid flex-1 gap-2 sm:grid-cols-2">
                {hourEntries.length ? (
                  hourEntries.map(([key, hours], index) => (
                    <div key={key} className="flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5">
                      <span
                        aria-hidden="true"
                        className="size-3 shrink-0 rounded-full"
                        style={{ backgroundColor: segmentColors[index % segmentColors.length] }}
                      />
                      <span className="flex-1 text-sm capitalize text-muted-foreground">
                        {categoryLabel(key)}
                      </span>
                      <strong className="text-sm tabular-nums">{duration(hours)}</strong>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No time has been recorded for this period yet.
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Field work totals">
            <Metric label="Assignments" value={data.assignmentTotal} />
            <Metric label="Sites visited" value={data.sites} />
            <Metric label="Recorded distance" value={`${data.miles.toFixed(1)} mi`} />
            <Metric label="Time onsite" value={`${Math.round(data.siteMinutes)} min`} />
            <Metric label="Photo submissions" value={data.submissionCount} />
            <Metric
              label="Average submission delay"
              value={data.meanSubmissionMinutes == null ? "—" : `${Math.round(data.meanSubmissionMinutes)} min`}
            />
            <Metric label="Efficiency" value={data.efficiency == null ? "—" : `${data.efficiency}%`} />
            <Metric label="Previous period efficiency" value={last?.efficiency == null ? "—" : `${last.efficiency}%`} />
          </section>

          {data.kpi && (
            <section className={panel} aria-label="Provisional crew KPI">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">Provisional performance score</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    For office review only. This score does not affect pay.
                  </p>
                </div>
                <div className="rounded-xl bg-primary/10 px-3 py-2 text-lg font-bold text-primary">
                  {data.kpi.score == null ? "Not scored" : `${data.kpi.score} / 100`}
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Available measures are weighted equally. This provisional score is for office review only and does not affect pay. Measures without enough data are marked not scored.
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["Efficiency", data.kpi.efficiency],
                  ["Photo review", data.kpi.quality],
                  ["Communication", data.kpi.communications],
                  ["Submission", data.kpi.submission],
                  ["On-time duty edits", data.kpi.lateEdits],
                  ["Mobile activity", data.kpi.mobile],
                ].map(([label, score]) => (
                  <div key={String(label)} className="flex justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2 text-sm">
                    <span className="text-muted-foreground">{label}</span>
                    <strong>{score == null ? "Not scored" : `${score}%`}</strong>
                  </div>
                ))}
              </div>
              <details className="mt-4 rounded-xl border bg-muted/20 p-4">
                <summary className="cursor-pointer text-sm font-semibold">
                  How is this score calculated?
                </summary>
                <div className="mt-3 space-y-3 text-sm text-muted-foreground">
                  <p>
                    <strong className="text-foreground">Overall score:</strong> the average of the measures with data for the selected crew member and period. Each available measure has equal weight; “Not scored” measures are left out. The result is rounded to a whole number.
                  </p>
                  <ul className="list-disc space-y-2 pl-5">
                    <li><strong className="text-foreground">Efficiency:</strong> planned onsite and drive time divided by recorded onsite and drive time, capped at 100%. It is not scored when planned or actual time is missing.</li>
                    <li><strong className="text-foreground">Photo review:</strong> accepted assignments divided by assignments reviewed by the office. This reflects review outcomes; there is no detailed photo-quality rubric yet.</li>
                    <li><strong className="text-foreground">Communication:</strong> the share of messages from the office that receive a crew reply within 15 minutes.</li>
                    <li><strong className="text-foreground">Submission:</strong> average time between the crew’s recorded end of site work and submission. The score decreases from 100 to 0 over 240 minutes.</li>
                    <li><strong className="text-foreground">On-time duty edits:</strong> edits are compared with the assignment’s edit window. The score starts to decrease when the window opens and reaches 0 at its lock deadline. Office edits are excluded.</li>
                    <li><strong className="text-foreground">Mobile activity:</strong> the share of recorded arrival, start, end, and departure milestones across assignments.</li>
                  </ul>
                  <p>This scoring is provisional and is for office review only. It does not affect pay.</p>
                </div>
              </details>
            </section>
          )}

          <section className={panel} aria-label="Pay and vehicle estimates">
            <div className="mb-4">
              <h3 className="font-semibold">Pay and travel estimates</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Estimates use the saved hourly rate and vehicle settings below.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Metric label="Hourly pay" value={cash(data.rates?.hourly ?? null)} compact />
              <Metric label="Estimated pay" value={cash(data.pay)} compact />
              <Metric label="Mileage reimbursement" value={cash(data.reimbursement)} compact />
              <Metric label="Fuel estimate" value={cash(data.fuel)} compact />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Estimates may be incomplete until the office enters the crew member’s pay and vehicle details.
            </p>
          </section>
        </>
      )}

      {groups.length > 0 && period === "day" && edit && (
        <section className={panel} aria-label="Group cost estimate">
          <div className="mb-4">
            <h3 className="font-semibold">Daily group costs</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Optional office figures for comparing estimated crew costs with revenue and supplies.
            </p>
          </div>
          <label className="block max-w-sm text-sm font-medium">
            Crew group
            <select className={fieldInput} value={group} onChange={(event) => setGroup(event.target.value)}>
              <option value="">Select a group</option>
              {groups.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {costs && group && (
            <>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Metric label="Estimated crew cost" value={cash(costs.estimated)} compact />
                <Metric label="Estimated margin" value={cash(costs.margin)} compact />
              </div>
              <form
                className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                key={group + day + revision}
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  void put("/taskboard/field-costs/" + group, {
                    day,
                    revenue: Number(form.get("revenue")),
                    supplies: Number(form.get("supplies")),
                    other: Number(form.get("other")),
                  });
                }}
              >
                {(["revenue", "supplies", "other"] as const).map((key) => (
                  <label key={key} className="text-sm font-medium capitalize">
                    {key} ($)
                    <input
                      className={fieldInput}
                      name={key}
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      defaultValue={costs.costs?.[key]}
                    />
                  </label>
                ))}
                <div className="self-end"><Button>Save daily costs</Button></div>
              </form>
            </>
          )}
        </section>
      )}

      <section className={panel} aria-label="Recorded GPS drives">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">GPS drive history</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Select a drive to view its recorded route, timestamps, and nearby site visits.
            </p>
          </div>
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">
            {trips.length} {trips.length === 1 ? "drive" : "drives"}
          </span>
        </div>
        {trips.length ? (
          <div className="mt-4 grid gap-2">
            {trips.map((item) => {
              const isSelected = trip === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  aria-pressed={isSelected}
                  onClick={() => selectTrip(item.id)}
                  className={`flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${isSelected ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "hover:bg-muted/40"}`}
                >
                  <span>
                    <strong className="block text-sm">{item.title || "Drive to assignment"}</strong>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Started {new Date(item.started_at).toLocaleString()}
                      {item.ended_at ? ` · Ended ${new Date(item.ended_at).toLocaleTimeString()}` : " · In progress"}
                    </span>
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.ended_at ? "bg-muted text-muted-foreground" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"}`}>
                    {item.ended_at ? "Recorded" : "Live drive"}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
            No GPS drives found for this crew member yet. When a crew member starts a drive from an assignment, it will appear here.
          </div>
        )}

        {selectedTrip && (
          <div className="mt-5 rounded-xl border bg-muted/20 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">Selected drive</p>
                <h4 className="mt-1 font-semibold">{selectedTrip.title || "Drive to assignment"}</h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  {new Date(selectedTrip.started_at).toLocaleString()}
                  {selectedTrip.ended_at ? ` · ${new Date(selectedTrip.ended_at).toLocaleTimeString()}` : " · Tracking in progress"}
                </p>
              </div>
              <span className="rounded-full bg-background px-3 py-1 text-xs font-medium">
                {points.length} GPS {points.length === 1 ? "point" : "points"}
              </span>
            </div>
            {points.length > 0 ? (
              <div className="mt-4">
                <LiveDriveMap
                  points={points}
                  live={!selectedTrip.ended_at}
                  driveTitle={selectedTrip.title || "Crew drive"}
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  Latest GPS update: {new Date(points[points.length - 1].at).toLocaleString()}
                </p>
              </div>
            ) : (
              <p className="mt-4 rounded-lg bg-background p-3 text-sm text-muted-foreground">
                {selectedTrip.ended_at
                  ? "This drive has no route points to display."
                  : "Waiting for the crew device to send its first GPS point. The map will appear as soon as location sharing starts."}
              </p>
            )}
            {visits.length > 0 && (
              <div className="mt-4">
                <h5 className="text-sm font-semibold">Nearby recorded sites</h5>
                <ul className="mt-2 space-y-2">
                  {visits.map((visit) => (
                    <li key={visit.at + visit.title} className="flex justify-between gap-3 rounded-lg bg-background px-3 py-2 text-sm">
                      <span>{visit.title}</span>
                      <time className="shrink-0 text-muted-foreground">{new Date(visit.at).toLocaleTimeString()}</time>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {edit && !selectedTrip.ended_at && (
              <div className="mt-4 border-t pt-4">
                <h5 className="text-sm font-semibold">Allow tracking after clock-out</h5>
                <p className="mt-1 text-xs text-muted-foreground">
                  Choose how long this crew member may continue sharing this active route.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[0, 15, 30, 60].map((minutes) => (
                    <Button
                      variant="outline"
                      key={minutes}
                      onClick={async () => {
                        try {
                          await api("/taskboard/drive/" + trip + "/override", {
                            method: "POST",
                            body: { minutes },
                          });
                          refresh((value) => value + 1);
                        } catch (reason) {
                          fail((reason as Error).message);
                        }
                      }}
                    >
                      {minutes ? `${minutes} min` : "Stop override"}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {edit && (
        <details className={panel}>
          <summary className="cursor-pointer list-none font-semibold marker:hidden">
            <span className="flex items-center justify-between gap-3">
              <span>GPS visibility access</span>
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                {viewers.length} additional {viewers.length === 1 ? "viewer" : "viewers"}
              </span>
            </span>
            <span className="mt-1 block text-sm font-normal text-muted-foreground">
              Manage who can review {choices.find((person) => person.id === member)?.name || "this crew member"}’s live and recorded routes.
            </span>
          </summary>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-xl bg-muted/40 p-4">
            <div>
              <p className="text-sm font-medium">Who already has access?</p>
              <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
                Owners and assigned managers retain access automatically. Select extra active team members below. This grants route visibility only.
              </p>
            </div>
            <span className="shrink-0 rounded-full border bg-background px-3 py-1.5 text-xs font-medium">{viewers.length} selected</span>
          </div>
          <label className="mt-4 block text-sm font-medium">
            Find a team member
            <input
              className={fieldInput}
              type="search"
              value={viewerSearch}
              onChange={(event) => setViewerSearch(event.target.value)}
              placeholder="Search by name"
            />
          </label>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {additionalViewers.map((person) => {
              const isSelected = viewers.includes(person.id);
              const initials = person.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
              return (
              <label key={person.id} className={`group flex min-h-[68px] cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${isSelected ? "border-primary bg-primary/5 ring-1 ring-primary/15" : "hover:bg-muted/40"}`}>
                <input
                  className="peer sr-only"
                  type="checkbox"
                  checked={viewers.includes(person.id)}
                  onChange={(event) =>
                    setViewers((current) => event.target.checked
                      ? [...current, person.id]
                      : current.filter((id) => id !== person.id))
                  }
                />
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">{initials || "?"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{person.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">Can view live and saved GPS routes</span>
                </span>
                <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-md border text-xs font-bold transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring ${isSelected ? "border-primary bg-primary text-primary-foreground" : "bg-background text-transparent group-hover:border-primary/50"}`}>✓</span>
              </label>
              );
            })}
            {!additionalViewers.length && (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground sm:col-span-2">
                {people.length <= 1 ? "No other team members are available to grant access." : "No team members match that search."}
              </p>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => void saveGpsAccess()} disabled={savingAccess}>
              {savingAccess ? "Saving access…" : "Save GPS access"}
            </Button>
            <span className="text-xs text-muted-foreground">Changes take effect after saving.</span>
          </div>
        </details>
      )}

      {edit && data && !data.locationOnly && (
        <details className={panel}>
          <summary className="cursor-pointer list-none font-semibold">
            Vehicle and pay settings
            <span className="mt-1 block text-sm font-normal text-muted-foreground">
              Used to calculate estimated pay, mileage reimbursement, and fuel cost.
            </span>
          </summary>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-2"
            key={revision + member}
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void put("/taskboard/field-clock/" + member + "/rates", {
                vehicle: form.get("vehicle"),
                hourly: Number(form.get("hourly")),
                mileage: Number(form.get("mileage")),
                mpg: Number(form.get("mpg")),
                gallon: Number(form.get("gallon")),
                paidDrive: form.has("drive"),
                paidBreak: form.has("break"),
              });
            }}
          >
            <label className="text-sm font-medium sm:col-span-2">
              Vehicle type, make, and model
              <input className={fieldInput} name="vehicle" required defaultValue={data.rates?.vehicle} />
            </label>
            {(["hourly", "mileage", "mpg", "gallon"] as const).map((key, index) => (
              <label key={key} className="text-sm font-medium">
                {["Hourly pay ($/hour)", "Mileage reimbursement ($/mile)", "Fuel efficiency (miles/gallon)", "Fuel price ($/gallon)"][index]}
                <input
                  className={fieldInput}
                  name={key}
                  type="number"
                  min={key === "mpg" ? 0.01 : 0}
                  step="0.01"
                  required
                  defaultValue={data.rates?.[key]}
                />
              </label>
            ))}
            <div className="flex flex-wrap gap-4 sm:col-span-2">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="drive" defaultChecked={data.rates?.paid_drive} />Pay drive time</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="break" defaultChecked={data.rates?.paid_break} />Pay break time</label>
            </div>
            <div className="sm:col-span-2"><Button>Save vehicle and pay settings</Button></div>
          </form>
        </details>
      )}
    </section>
  );
}

function Metric({
  label,
  value,
  compact = false,
}: {
  label: string;
  value: string | number;
  compact?: boolean;
}) {
  return (
    <article className="rounded-xl border bg-card px-4 py-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={`mt-1 font-semibold tabular-nums ${compact ? "text-lg" : "text-2xl"}`}>
        {value}
      </p>
    </article>
  );
}

