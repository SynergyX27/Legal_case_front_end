import "@/styles/classic-theme.css";
import "@/styles/grey-theme.css";
import "@/styles/sidebar-appearance.css";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
export type ThemeMode = "light" | "dark";
import { useStore } from "@/lib/store";
import { paletteId, themeColors, type PaletteId } from "@/lib/themes";
import { sidebarStyleId, sidebarStyleTokens, type SidebarStyleId } from "@/lib/sidebar-themes";
const ThemeContext = createContext<{
  theme: ThemeMode;
  palette: PaletteId;
  sidebarStyle: SidebarStyleId;
  ready: boolean;
  setTheme: (v: ThemeMode) => void;
  setPalette: (v: PaletteId) => void;
  setSidebarStyle: (v: SidebarStyleId) => void;
  setAppearance: (palette: PaletteId, sidebarStyle: SidebarStyleId) => void;
}>({ theme: "light", palette: "grey", sidebarStyle: "default", ready: false, setTheme: () => {}, setPalette: () => {}, setSidebarStyle: () => {}, setAppearance: () => {} });
const tokenNames = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "border",
  "input",
  "ring",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
  "sidebar-primary-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
  "sidebar-border",
  "sidebar-ring",
  "sidebar-muted-foreground",
  "chart-1",
  "chart-2",
  "chart-3",
];
function apply(theme: ThemeMode, id: PaletteId, sideStyle: SidebarStyleId) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  root.dataset["palette"] = id;
  root.dataset["sidebarStyle"] = sideStyle;
  tokenNames.forEach((k) => root.style.removeProperty(`--${k}`));
  root.style.removeProperty("--sidebar-background-image");
  if (id !== "classic") {
    const c = themeColors(id, theme === "dark");
    const tokens = {
      background: c.bg,
      foreground: c.text,
      card: c.card,
      "card-foreground": c.text,
      popover: c.card,
      "popover-foreground": c.text,
      primary: c.primary,
      "primary-foreground": theme === "dark" ? c.bg : "#ffffff",
      secondary: c.soft,
      "secondary-foreground": c.primary,
      muted: c.soft,
      "muted-foreground": c.muted,
      accent: c.soft,
      "accent-foreground": c.primary,
      border: c.border,
      input: c.border,
      ring: c.primary,
      sidebar: c.card,
      "sidebar-foreground": c.muted,
      "sidebar-primary": c.primary,
      "sidebar-primary-foreground": c.bg,
      "sidebar-accent": c.soft,
      "sidebar-accent-foreground": c.primary,
      "sidebar-border": c.border,
      "sidebar-ring": c.primary,
      "chart-1": c.primary,
      "chart-2": c.secondary,
      "chart-3": c.highlight,
    };
    Object.entries(tokens).forEach(([k, v]) => root.style.setProperty(`--${k}`, v));
  }
  const customSidebar = sidebarStyleTokens(sideStyle);
  if (customSidebar) {
    const tokens = {
      sidebar: customSidebar.sidebar,
      "sidebar-foreground": customSidebar.foreground,
      "sidebar-primary": customSidebar.primary,
      "sidebar-primary-foreground": customSidebar.primaryForeground,
      "sidebar-accent": customSidebar.accent,
      "sidebar-accent-foreground": customSidebar.accentForeground,
      "sidebar-border": customSidebar.border,
      "sidebar-ring": customSidebar.primary,
      "sidebar-muted-foreground": customSidebar.muted,
    };
    Object.entries(tokens).forEach(([k, v]) => root.style.setProperty(`--${k}`, v));
    root.style.setProperty("--sidebar-background-image", customSidebar.backgroundImage);
  }
}
export function ThemeProvider({ children }: { children: ReactNode }) {
  const user = useStore((s) => s.sessionUserId),
    key = `legalflow-appearance:${user ?? "guest"}`;
  const [theme, setMode] = useState<ThemeMode>("light"),
    [palette, setPaletteState] = useState<PaletteId>("grey"),
    [sidebarStyle, setSidebarStyleState] = useState<SidebarStyleId>("default"),
    [ready, setReady] = useState(false);
  useEffect(() => {
    const update = () => {
      let data: any = {};
      try {
        data = JSON.parse(localStorage.getItem(key) ?? "{}");
      } catch {}
      let legacy: string | null = null;
      try {
        legacy = localStorage.getItem("legalflow-theme");
      } catch {}
      const mode = data.mode ?? legacy;
      const next: ThemeMode =
        mode === "dark" ||
        (mode !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches)
          ? "dark"
          : "light";
      const id = paletteId(data.palette);
      const sideStyle = sidebarStyleId(data.sidebarStyle);
      setMode(next);
      setPaletteState(id);
      setSidebarStyleState(sideStyle);
      apply(next, id, sideStyle);
      setReady(true);
    };
    update();
    const storage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) update();
    };
    window.addEventListener("storage", storage);
    return () => window.removeEventListener("storage", storage);
  }, [key]);
  const save = (mode: ThemeMode, id: PaletteId, sideStyle: SidebarStyleId) => {
    setMode(mode);
    setPaletteState(id);
    setSidebarStyleState(sideStyle);
    apply(mode, id, sideStyle);
    try {
      localStorage.setItem(key, JSON.stringify({ mode, palette: id, sidebarStyle: sideStyle }));
    } catch {}
  };
  return (
    <ThemeContext.Provider
      value={{
        theme,
        palette,
        sidebarStyle,
        ready,
        setTheme: (v) => save(v, palette, sidebarStyle),
        setPalette: (v) => save(theme, paletteId(v), sidebarStyle),
        setSidebarStyle: (v) => save(theme, palette, sidebarStyleId(v)),
        setAppearance: (nextPalette, nextSidebarStyle) =>
          save(theme, paletteId(nextPalette), sidebarStyleId(nextSidebarStyle)),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
export const useTheme = () => useContext(ThemeContext);
export function ThemeToggle() {
  const { theme, ready, setTheme } = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="theme-toggle"
      disabled={!ready}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      aria-pressed={theme === "dark"}
      onClick={() => setTheme(next)}
    >
      {theme === "dark" ? <Sun className="size-[17px]" /> : <Moon className="size-[17px]" />}
    </button>
  );
}
