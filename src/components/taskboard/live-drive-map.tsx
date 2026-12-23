import { useEffect, useRef, useState } from "react";
import {
  googleMapsMapId,
  hasGoogleMapsBrowserKey,
  loadGoogleMapsRuntime,
} from "@/components/taskboard/assignment-map";

export type DriveMapPoint = { at: string; lat: number; lng: number };

type MapsRuntime = Awaited<ReturnType<typeof loadGoogleMapsRuntime>>;
type MapInstance = InstanceType<MapsRuntime["Map"]>;
type PolylineInstance = InstanceType<MapsRuntime["Polyline"]>;
type MarkerInstance = InstanceType<MapsRuntime["marker"]["AdvancedMarkerElement"]>;

export function LiveDriveMap({
  points,
  live,
  driveTitle,
  workday = false,
}: {
  points: DriveMapPoint[];
  live: boolean;
  driveTitle: string;
  workday?: boolean;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const runtime = useRef<{
    maps: MapsRuntime;
    map: MapInstance;
    paths?: PolylineInstance[];
    start?: MarkerInstance;
    latest?: MarkerInstance;
    fitted: boolean;
  } | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!hasGoogleMapsBrowserKey || !canvas.current) return;
    let active = true;
    void loadGoogleMapsRuntime()
      .then((maps) => {
        if (!active || !canvas.current) return;
        const map = new maps.Map(canvas.current, {
          center: { lat: 32.8, lng: -83.6 },
          zoom: 5,
          mapId: googleMapsMapId,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          gestureHandling: "cooperative",
        });
        runtime.current = { maps, map, fitted: false };
        setReady(true);
      })
      .catch((reason: Error) => {
        if (active) setError(reason.message);
      });
    return () => {
      active = false;
      runtime.current = null;
    };
  }, []);

  useEffect(() => {
    const current = runtime.current;
    if (!ready || !current || !points.length) return;
    const coordinates = points.map(({ lat, lng }) => ({ lat, lng }));
    const first = coordinates[0];
    const latest = coordinates[coordinates.length - 1];

    const segments: typeof coordinates[] = [[]];
    points.forEach((point, index) => {
      if (workday && index > 0 && Date.parse(point.at) - Date.parse(points[index - 1].at) > 15 * 60000) segments.push([]);
      segments[segments.length - 1].push({ lat: point.lat, lng: point.lng });
    });
    current.paths ||= [];
    segments.forEach((segment, index) => {
      if (current.paths![index]) current.paths![index].setPath(segment);
      else current.paths!.push(new current.maps.Polyline({
        map: current.map, path: segment, geodesic: true, strokeColor: "#286e94",
        strokeOpacity: 0.9, strokeWeight: 5, clickable: false,
      }));
    });
    current.paths.splice(segments.length).forEach(path => path.setMap(null));

    if (!current.start) {
      current.start = new current.maps.marker.AdvancedMarkerElement({
        map: current.map,
        position: first,
        title: workday ? "Sharing started" : "Drive started",
      });
      const startPin = document.createElement("span");
      startPin.className = "block size-4 rounded-full border-[3px] border-white bg-emerald-600 shadow-md";
      current.start.append(startPin);
    }
    if (!current.latest) {
      current.latest = new current.maps.marker.AdvancedMarkerElement({
        map: current.map,
        position: latest,
        title: live ? "Live crew position" : "Last recorded position",
      });
      const latestPin = document.createElement("span");
      latestPin.className = "block size-5 rounded-full border-[3px] border-white bg-blue-700 shadow-[0_0_0_5px_rgba(37,99,235,0.2)]";
      current.latest.append(latestPin);
    } else {
      current.latest.position = latest;
      current.latest.title = live ? "Live crew position" : "Last recorded position";
    }

    if (!current.fitted) {
      if (coordinates.length > 1) {
        const bounds = new current.maps.LatLngBounds();
        coordinates.forEach((point) => bounds.extend(point));
        current.map.fitBounds(bounds, 48);
      } else {
        current.map.setCenter(latest);
        current.map.setZoom(15);
      }
      current.fitted = true;
    } else if (live) {
      // Keep the active marker in view without repeatedly zooming the map.
      current.map.setCenter(latest);
    }
  }, [points, ready, live, workday]);

  return (
    <div className="overflow-hidden rounded-xl border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <p className="text-sm font-semibold">{live ? "Live crew location" : workday ? "Recorded workday route" : "Recorded drive route"}</p>
          <p className="text-xs text-muted-foreground">
            {live
              ? "Latest GPS position updates while the crew app is sharing location."
              : "This line connects GPS positions recorded during the drive."}
          </p>
        </div>
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${live ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-muted text-muted-foreground"}`}>
          <span className={`size-2 rounded-full ${live ? "animate-pulse bg-emerald-600" : "bg-slate-400"}`} />
          {live ? "Tracking active" : "History"}
        </span>
      </div>

      {!hasGoogleMapsBrowserKey ? (
        <div className="grid min-h-64 place-items-center p-6 text-center text-sm text-muted-foreground">
          <div>
            <strong className="block text-foreground">Google Maps is not configured</strong>
            <span>Add the frontend Google Maps browser key to enable the live map.</span>
          </div>
        </div>
      ) : error ? (
        <div role="status" className="grid min-h-64 place-items-center p-6 text-center text-sm text-muted-foreground">
          <div><strong className="block text-foreground">Map could not load</strong>{error}</div>
        </div>
      ) : (
        <div
          ref={canvas}
          role="application"
          aria-label={`${live ? "Live location and recorded route" : "Recorded route"} for ${driveTitle}`}
          className="min-h-64 w-full bg-muted sm:min-h-80"
        />
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-2 border-t px-4 py-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2"><span className="size-3 rounded-full bg-emerald-600" />{workday ? "Sharing start" : "Drive start"}</span>
        <span className="inline-flex items-center gap-2"><span className="size-3 rounded-full bg-blue-700" />{live ? "Current position" : "Last position"}</span>
        <span className="inline-flex items-center gap-2"><span className="h-1 w-5 rounded bg-primary" />Recorded GPS trail</span>
        <span className="basis-full text-muted-foreground/80">
          {workday ? "Gaps longer than 15 minutes are left disconnected. " : ""}The trail shows recorded locations, not turn-by-turn driving directions. Updates depend on the crew device’s GPS and network connection.
        </span>
      </div>
    </div>
  );
}
