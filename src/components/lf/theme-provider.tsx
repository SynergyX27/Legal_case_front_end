import "@/styles/classic-theme.css";
import "@/styles/grey-theme.css";
import "@/styles/sidebar-appearance.css";
import "@/styles/relmm-theme.css";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
export type ThemeMode = "light" | "dark";
export type AppearanceColors = {
  background: string;
  text?: string;
  cardStart: string;
  cardEnd: string;
  accent: string;
  gradients: boolean;
  customSidebar: boolean;
  sidebarStart: string;
  sidebarEnd: string;
};
export const defaultAppearanceColors: AppearanceColors = {
  background: "#090911",
  cardStart: "#171522",
  cardEnd: "#11111c",
  accent: "#a84df5",
  gradients: true,
  customSidebar: false,
  sidebarStart: "#5b4bae",
  sidebarEnd: "#17617a",
};
import { useStore } from "@/lib/store";
import { paletteId, themeColors, type PaletteId } from "@/lib/themes";
import { sidebarStyleId, sidebarStyleTokens, type SidebarStyleId } from "@/lib/sidebar-themes";
const ThemeContext = createContext<{
  theme: ThemeMode;
  palette: PaletteId;
  sidebarStyle: SidebarStyleId;
  customColors: AppearanceColors | null;
  ready: boolean;
  setTheme: (v: ThemeMode) => void;
  setPalette: (v: PaletteId) => void;
  setSidebarStyle: (v: SidebarStyleId) => void;
  setAppearance: (palette: PaletteId, sidebarStyle: SidebarStyleId, customColors?: AppearanceColors | null) => void;
}>({ theme: "light", palette: "grey", sidebarStyle: "default", customColors: null, ready: false, setTheme: () => {}, setPalette: () => {}, setSidebarStyle: () => {}, setAppearance: () => {} });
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
function safeColors(value: unknown): AppearanceColors | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<AppearanceColors>;
  const valid = (color: unknown): color is string => typeof color === "string" && /^#[\da-f]{6}$/i.test(color);
  if (!valid(candidate.background) || !valid(candidate.cardStart) || !valid(candidate.cardEnd) || !valid(candidate.accent)) return null;
  return {
    text: valid(candidate.text) ? candidate.text : undefined,
    background: candidate.background,
    cardStart: candidate.cardStart,
    cardEnd: candidate.cardEnd,
    accent: candidate.accent,
    gradients: candidate.gradients === true,
    customSidebar: candidate.customSidebar === true,
    sidebarStart: valid(candidate.sidebarStart) ? candidate.sidebarStart : defaultAppearanceColors.sidebarStart,
    sidebarEnd: valid(candidate.sidebarEnd) ? candidate.sidebarEnd : defaultAppearanceColors.sidebarEnd,
  };
}
function readableText(hex: string) {
  const [r = 0, g = 0, b = 0] = hex.slice(1).match(/.{2}/g)?.map((part) => parseInt(part, 16) / 255) ?? [];
  const linear = (channel: number) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  const luminance = linear(r) * 0.2126 + linear(g) * 0.7152 + linear(b) * 0.0722;
  return luminance > 0.42 ? "#171321" : "#faf8ff";
}
function apply(theme: ThemeMode, id: PaletteId, sideStyle: SidebarStyleId, customColors: AppearanceColors | null) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  root.dataset["palette"] = id;
  root.dataset["sidebarStyle"] = sideStyle;
  root.dataset["customAppearance"] = customColors ? "true" : "false";
  root.dataset["customSidebar"] = customColors?.customSidebar ? "true" : "false";
  root.dataset["cardStyle"] = customColors?.gradients ? "gradient" : "solid";
  tokenNames.forEach((k) => root.style.removeProperty(`--${k}`));
  root.style.removeProperty("--sidebar-background-image");
  root.style.removeProperty("--custom-app-background");
  root.style.removeProperty("--custom-card-gradient");
  root.style.removeProperty("--custom-sidebar-gradient");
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
  if (customColors) {
    root.style.setProperty("--background", customColors.background);
    root.style.setProperty("--foreground", customColors.text || readableText(customColors.background));
    root.style.setProperty("--card", customColors.cardStart);
    root.style.setProperty("--card-foreground", customColors.text || readableText(customColors.cardStart));
    root.style.setProperty("--popover", customColors.cardStart);
    root.style.setProperty("--popover-foreground", customColors.text || readableText(customColors.cardStart));
    root.style.setProperty("--primary", customColors.accent);
    root.style.setProperty("--primary-foreground", readableText(customColors.accent));
    root.style.setProperty("--ring", customColors.accent);
    root.style.setProperty("--chart-1", customColors.accent);
    root.style.setProperty("--sidebar-primary", customColors.accent);
    root.style.setProperty("--sidebar-primary-foreground", readableText(customColors.accent));
    root.style.setProperty("--custom-app-background", `linear-gradient(135deg, ${customColors.background} 0%, color-mix(in srgb, ${customColors.accent} 13%, ${customColors.background}) 55%, ${customColors.background} 100%)`);
    root.style.setProperty("--custom-card-gradient", `linear-gradient(145deg, ${customColors.cardStart}, ${customColors.cardEnd})`);
    if (customColors.customSidebar) {
      root.style.setProperty("--sidebar", customColors.sidebarStart);
      root.style.setProperty("--sidebar-background-image", `linear-gradient(165deg, ${customColors.sidebarStart}, ${customColors.sidebarEnd})`);
      root.style.setProperty("--custom-sidebar-gradient", `linear-gradient(165deg, ${customColors.sidebarStart}, ${customColors.sidebarEnd})`);
      root.style.setProperty("--sidebar-foreground", "#f8f7ff");
      root.style.setProperty("--sidebar-muted-foreground", "#ded9f2");
      root.style.setProperty("--sidebar-accent", "rgba(255,255,255,.15)");
      root.style.setProperty("--sidebar-accent-foreground", "#ffffff");
      root.style.setProperty("--sidebar-border", "rgba(255,255,255,.16)");
      root.style.setProperty("--sidebar-primary-foreground", "#30214d");
    }
  }
  const customSidebar = sidebarStyleTokens(sideStyle);
  if (customSidebar && !customColors?.customSidebar) {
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
    [customColors, setCustomColors] = useState<AppearanceColors | null>(null),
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
      const colors = safeColors(data.customColors);
      setMode(next);
      setPaletteState(id);
      setSidebarStyleState(sideStyle);
      setCustomColors(colors);
      apply(next, id, sideStyle, colors);
      setReady(true);
    };
    update();
    const storage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) update();
    };
    window.addEventListener("storage", storage);
    return () => window.removeEventListener("storage", storage);
  }, [key]);
  const save = (mode: ThemeMode, id: PaletteId, sideStyle: SidebarStyleId, colors: AppearanceColors | null = customColors) => {
    setMode(mode);
    setPaletteState(id);
    setSidebarStyleState(sideStyle);
    setCustomColors(colors);
    apply(mode, id, sideStyle, colors);
    try {
      localStorage.setItem(key, JSON.stringify({ mode, palette: id, sidebarStyle: sideStyle, customColors: colors }));
    } catch {}
  };
  return (
    <ThemeContext.Provider
      value={{
        theme,
        palette,
        sidebarStyle,
        customColors,
        ready,
        setTheme: (v) => save(v, palette, sidebarStyle),
        setPalette: (v) => save(theme, paletteId(v), sidebarStyle),
        setSidebarStyle: (v) => save(theme, palette, sidebarStyleId(v)),
        setAppearance: (nextPalette, nextSidebarStyle, nextColors) =>
          save(theme, paletteId(nextPalette), sidebarStyleId(nextSidebarStyle), nextColors === undefined ? customColors : safeColors(nextColors)),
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
