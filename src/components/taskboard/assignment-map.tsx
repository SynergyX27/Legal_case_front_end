import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Point = { lat: number; lng: number };
type MapView = { fitBounds(bounds: Bounds, padding: number): void; setCenter(point: Point): void; setZoom(zoom: number): void };
type Bounds = { extend(point: Point): void };
type Marker = EventTarget & { map: MapView | null; position: Point | null; title: string; zIndex: number; append(node: HTMLElement): void };
type Maps = {
  Map: new (element: HTMLElement, options: object) => MapView;
  LatLngBounds: new () => Bounds;
  Polyline: new (options: object) => { setMap(map: MapView | null): void; setPath(path: Point[]): void };
  Geocoder: new () => { geocode(request: { address: string; region: string }): Promise<{
    results: { partial_match?: boolean; geometry: { location: { toJSON(): Point } } }[];
  }> };
  marker: { AdvancedMarkerElement: new (options: object) => Marker };
};

type MapsWindow = Window & { google?: { maps?: Maps }; legalFlowMapsReady?: () => void };
// Use static property access so Vite substitutes these build-time variables.
const mapsKey = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY?.trim();
const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID?.trim() || "DEMO_MAP_ID";
let loadingMaps: Promise<Maps> | undefined;

function getMaps() {
  const target = window as MapsWindow;
  if (target.google?.maps?.marker?.AdvancedMarkerElement && target.google.maps.Geocoder) {
    return Promise.resolve(target.google.maps);
  }
  if (!mapsKey) return Promise.reject(new Error("The dashboard map needs a Google Maps browser key."));
  if (!loadingMaps) {
    loadingMaps = new Promise<Maps>((resolve, reject) => {
      const script = document.createElement("script");
      const finish = (maps?: Maps) => {
        window.clearTimeout(timeout);
        delete target.legalFlowMapsReady;
        script.onerror = null;
        if (maps?.marker?.AdvancedMarkerElement && maps.Geocoder) resolve(maps);
        else {
          script.remove();
          loadingMaps = undefined;
          reject(new Error("Google Maps could not load. Check the browser key and Maps configuration."));
        }
      };
      const timeout = window.setTimeout(() => finish(), 15000);
      target.legalFlowMapsReady = () => finish(target.google?.maps);
      script.async = true;
      script.onerror = () => finish();
      script.src = "https://maps.googleapis.com/maps/api/js?" + new URLSearchParams({
        key: mapsKey, loading: "async", callback: "legalFlowMapsReady",
        libraries: "marker,geocoding", v: "weekly",
      });
      document.head.append(script);
    });
  }
  return loadingMaps;
}

// Reuse the same configured Maps JavaScript runtime for the live crew route.
export const hasGoogleMapsBrowserKey = Boolean(mapsKey);
export const googleMapsMapId = mapId;
export const loadGoogleMapsRuntime = getMaps;

export type AssignmentMapItem = { id: string; title: string; address: string; state: string; county?: string; time: string };
export type AssignmentMapSelection = { date: string; items: AssignmentMapItem[]; focusedId?: string };

export function AssignmentMap({ selection, onClose }: { selection: AssignmentMapSelection; onClose: () => void }) {
  const { items, date, focusedId } = selection;
  const [state, setState] = useState("");
  const [focused, setFocused] = useState(focusedId);
  const [points, setPoints] = useState<Record<string, Point>>({});
  const [mapReady, setMapReady] = useState(false);
  const [loading, setLoading] = useState(!!mapsKey);
  const [error, setError] = useState(mapsKey ? "" : "The dashboard map needs a Google Maps browser key.");
  const canvas = useRef<HTMLDivElement>(null);
  const runtime = useRef<{ maps: Maps; map: MapView } | null>(null);
  const states = [...new Set(items.map(item => item.state).filter(Boolean))].sort();
  const visible = state ? items.filter(item => item.state === state) : items;

  useEffect(() => {
    if (!mapsKey || !items.length) return;
    let active = true;
    async function load() {
      try {
        const maps = await getMaps();
        if (!active || !canvas.current) return;
        const map = new maps.Map(canvas.current, {
          center: { lat: 33.2, lng: -85 }, zoom: 6, mapId,
          mapTypeControl: false, streetViewControl: false, gestureHandling: "cooperative",
        });
        runtime.current = { maps, map };
        setMapReady(true);
        const geocoder = new maps.Geocoder();
        const addresses = [...new Set(items.map(item => item.address))];
        const locations: Record<string, Point> = {};
        let failed = 0;
        // Bound concurrent requests and send only the street address to Google.
        for (let index = 0; index < addresses.length && active; index += 5) {
          await Promise.all(addresses.slice(index, index + 5).map(async address => {
            try {
              const result = (await geocoder.geocode({ address, region: "us" })).results[0];
              if (result && !result.partial_match) locations[address] = result.geometry.location.toJSON();
              else failed++;
            } catch {
              failed++;
            }
          }));
        }
        if (!active) return;
        setPoints(locations);
        if (failed) setError(Object.keys(locations).length
          ? "Some addresses could not be pinned. You can still open them in Google Maps."
          : "No addresses could be pinned. Check the addresses and Google Maps geocoding configuration.");
      } catch (error) {
        if (active) setError((error as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; runtime.current = null; };
  }, [items]);

  useEffect(() => {
    const current = runtime.current;
    if (!mapReady || !current) return;
    const { maps, map } = current;
    const bounds = new maps.LatLngBounds();
    const markers: Marker[] = [];
    let onlyPoint: Point | undefined;
    for (const item of items) {
      const point = points[item.address];
      if (!point || (state && item.state !== state)) continue;
      const marker = new maps.marker.AdvancedMarkerElement({
        map, position: point, title: item.title, gmpClickable: true, zIndex: item.id === focused ? 10 : 1,
      });
      const pin = document.createElement("span");
      pin.className = item.id === focused
        ? "block size-5 rounded-full border-2 border-white bg-blue-700 shadow-md"
        : "block size-3.5 rounded-full border-2 border-white bg-slate-600 shadow";
      marker.append(pin);
      marker.addEventListener("gmp-click", () => setFocused(item.id));
      bounds.extend(point);
      onlyPoint = point;
      markers.push(marker);
    }
    if (markers.length > 1) map.fitBounds(bounds, 48);
    else if (onlyPoint) {
      map.setCenter(onlyPoint);
      map.setZoom(15);
    }
    return () => { for (const marker of markers) marker.map = null; };
  }, [items, state, focused, points, mapReady]);

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-5xl gap-4 overflow-y-auto sm:max-w-5xl">
        <div className="pr-6">
          <DialogTitle>Assignment map</DialogTitle>
          <DialogDescription>{new Date(date + "T12:00").toLocaleDateString(undefined, {
            weekday: "long", month: "short", day: "numeric",
          })}</DialogDescription>
        </div>
        <label className="flex flex-wrap items-center gap-2 text-sm">State
          <select className="rounded-md border bg-background px-3 py-2" value={state} onChange={event => {
            setState(event.target.value);
            setFocused(undefined);
          }}>
            <option value="">All states</option>
            {states.map(item => <option key={item}>{item}</option>)}
          </select>
        </label>
        {!items.length ? <p className="py-6 text-sm text-muted-foreground">No assignment addresses are recorded for this day.</p> : (
          <>
            {loading && <p role="status" className="text-sm text-muted-foreground">Loading assignment locations…</p>}
            {error && <p role="status" className="text-sm text-muted-foreground">{error}</p>}
            <div className={mapsKey ? "grid min-w-0 gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "min-w-0"}>
              {mapsKey && <div ref={canvas} aria-label="Google Maps assignment pins" className="min-h-64 rounded-xl bg-muted md:min-h-96" />}
              <ul className="max-h-96 space-y-2 overflow-y-auto" aria-label="Assignment locations">
                {visible.map(item => (
                  <li key={item.id} className={`rounded-lg border p-3 text-sm ${focused === item.id ? "border-primary bg-primary/5" : ""}`}>
                    <div className="font-medium">{item.title}</div>
                    <div className="text-xs text-muted-foreground">{[item.time, item.state, item.county].filter(Boolean).join(" · ")}</div>
                    <div className="mt-1 break-words">{item.address}</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {points[item.address] && <Button type="button" size="sm" variant="outline"
                        onClick={() => { setFocused(item.id); runtime.current?.map.setCenter(points[item.address]); }}>
                        <MapPin size={14} /> Highlight pin
                      </Button>}
                      <Button asChild size="sm" variant="ghost">
                        <a href={"https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query: item.address })}
                          target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
