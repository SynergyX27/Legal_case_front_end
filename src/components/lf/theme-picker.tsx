import { useState } from "react";
import { palettes, themeColors, type PaletteId } from "@/lib/themes";
import { sidebarStyles, sidebarStyleTokens, type SidebarStyleId } from "@/lib/sidebar-themes";
import { defaultAppearanceColors, useTheme, type AppearanceColors } from "./theme-provider";
type AppearanceColorField = Exclude<keyof AppearanceColors, "gradients" | "customSidebar">;
export function ThemePicker() {
  const { palette, theme, sidebarStyle, customColors, setAppearance } = useTheme();
  const [draft, setDraft] = useState<PaletteId | null>(null),
    [sidebarDraft, setSidebarDraft] = useState<SidebarStyleId | null>(null),
    [colorsDraft, setColorsDraft] = useState<AppearanceColors | null>(null),
    [notice, setNotice] = useState("");
  const selected = draft ?? palette;
  const selectedSidebar = sidebarDraft ?? sidebarStyle;
  const shownColors = colorsDraft ?? customColors ?? (selected === "relmm" && theme === "dark" ? defaultAppearanceColors : null);
  const colorFields: Array<[AppearanceColorField, string]> = [
    ["background", "Page background"],
    ["text", "System text"],
    ["cardStart", "Card color"],
    ["cardEnd", "Card gradient end"],
    ["accent", "Accent color"],
  ];
  const setColor = (key: keyof AppearanceColors, value: string | boolean) => {
    const base = shownColors ?? {
      background: themeColors(selected, theme === "dark").bg,
      cardStart: themeColors(selected, theme === "dark").card,
      cardEnd: themeColors(selected, theme === "dark").card,
      accent: themeColors(selected, theme === "dark").primary,
      gradients: false,
      customSidebar: false,
      sidebarStart: defaultAppearanceColors.sidebarStart,
      sidebarEnd: defaultAppearanceColors.sidebarEnd,
    };
    const next: AppearanceColors = { ...base };
    if (key === "gradients" || key === "customSidebar") next[key] = value as boolean;
    else next[key] = value as string;
    setColorsDraft(next);
    setNotice("");
  };
  return (
    <div className="p-5 space-y-4">
      <p className="text-sm text-muted-foreground">
        Preview a color theme, then apply it. Your choice is saved for your account on this browser.
        Light/dark mode stays separate.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="group" aria-label="Color themes">
        {palettes.map((p) => {
          const c = themeColors(p.id, theme === "dark");
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={selected === p.id}
              onClick={() => {
                setDraft(p.id);
                setColorsDraft(null);
                setNotice("");
              }}
              className="rounded-xl border p-3 text-left"
              style={{
                borderColor: selected === p.id ? c.primary : undefined,
                boxShadow: selected === p.id ? `0 0 0 1px ${c.primary}` : undefined,
              }}
            >
              <div className="flex gap-2 mb-2">
                {[c.primary, c.secondary, c.highlight].map((color) => (
                  <span
                    key={color}
                    style={{ background: color, width: 22, height: 22, borderRadius: 7 }}
                  />
                ))}
              </div>
              <strong className="text-sm">
                {p.name}
                {palette === p.id ? " ✓" : ""}
              </strong>
              <p className="text-xs text-muted-foreground">{p.description}</p>
            </button>
          );
        })}
      </div>
      <section className="border-t pt-4" aria-labelledby="sidebar-style-title">
        <h3 id="sidebar-style-title" className="text-sm font-semibold">Sidebar appearance</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose a coordinated sidebar color. Workspace content and light/dark mode stay unchanged.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Sidebar color styles">
          {sidebarStyles.map((style) => {
            const active = selectedSidebar === style.id;
            return (
              <button
                key={style.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSidebarDraft(style.id);
                  setNotice("");
                }}
                className="sidebar-style-choice rounded-xl border p-2 text-left"
                data-selected={active}
              >
                <span className="sidebar-style-preview" style={{ background: style.preview }} aria-hidden="true">
                  <i /><i /><i />
                </span>
                <strong className="mt-2 block text-xs">{style.name}{sidebarStyle === style.id ? " ✓" : ""}</strong>
                <span className="mt-1 block text-[10px] leading-relaxed text-muted-foreground">{style.description}</span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="border-t pt-4" aria-labelledby="workspace-colors-title">
        <h3 id="workspace-colors-title" className="text-sm font-semibold">Workspace colors</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Adjust the page backdrop, card surfaces, and accent. These appearance preferences are saved only for your account.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {colorFields.map(([key, label]) => {
            const base = shownColors ?? {
              background: themeColors(selected, theme === "dark").bg,
              cardStart: themeColors(selected, theme === "dark").card,
              cardEnd: themeColors(selected, theme === "dark").card,
              accent: themeColors(selected, theme === "dark").primary,
              gradients: false,
              customSidebar: false,
              sidebarStart: defaultAppearanceColors.sidebarStart,
              sidebarEnd: defaultAppearanceColors.sidebarEnd,
            };
            return (
              <label key={key} className="grid gap-1.5 text-xs font-medium text-foreground">
                {label}
                <span className="flex items-center gap-2 rounded-lg border bg-card px-2 py-1.5">
                  <input
                    type="color"
                    aria-label={label}
                    value={base[key] || themeColors(selected, theme === "dark").text}
                    onChange={(event) => setColor(key, event.target.value)}
                    className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[10px] text-muted-foreground">{(base[key] || themeColors(selected, theme === "dark").text).toUpperCase()}</span>
                </span>
              </label>
            );
          })}
        </div>
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={(shownColors ?? { gradients: false }).gradients}
            onChange={(event) => setColor("gradients", event.target.checked)}
            className="accent-[var(--primary)]"
          />
          Use subtle gradients on the workspace and cards
        </label>
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={(shownColors ?? defaultAppearanceColors).customSidebar}
            onChange={(event) => setColor("customSidebar", event.target.checked)}
            className="accent-[var(--primary)]"
          />
          Use a custom sidebar gradient
        </label>
        {(shownColors ?? defaultAppearanceColors).customSidebar && (
          <div className="mt-3 grid max-w-xl grid-cols-2 gap-3">
            {([ ["sidebarStart", "Sidebar gradient start"], ["sidebarEnd", "Sidebar gradient end"] ] as Array<["sidebarStart" | "sidebarEnd", string]>).map(([key, label]) => {
              const colors = shownColors ?? defaultAppearanceColors;
              return (
                <label key={key} className="grid gap-1.5 text-xs font-medium text-foreground">
                  {label}
                  <span className="flex items-center gap-2 rounded-lg border bg-card px-2 py-1.5">
                    <input type="color" aria-label={label} value={colors[key]} onChange={(event) => setColor(key, event.target.value)} className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0" />
                    <span className="font-mono text-[10px] text-muted-foreground">{colors[key].toUpperCase()}</span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </section>
      <ThemeSample id={selected} dark={theme === "dark"} sidebarStyle={selectedSidebar} customColors={shownColors} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold"
          onClick={() => {
            setAppearance(selected, selectedSidebar, colorsDraft ?? (draft && draft !== palette ? null : customColors));
            setDraft(null);
            setSidebarDraft(null);
            setColorsDraft(null);
            setNotice("Theme applied.");
          }}
        >
          Apply theme
        </button>
        <button
          type="button"
          className="rounded-full border px-4 py-2 text-sm font-semibold"
          onClick={() => {
            setDraft(null);
            setSidebarDraft(null);
            setColorsDraft(null);
            setNotice("");
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          className="rounded-full border px-4 py-2 text-sm font-semibold"
          onClick={() => {
            setAppearance("grey", "default", null);
            setDraft(null);
            setSidebarDraft(null);
            setColorsDraft(null);
            setNotice("Default theme restored.");
          }}
        >
          Restore default
        </button>
      </div>
      <p role="status" className="text-sm">
        {notice}
      </p>
    </div>
  );
}
function ThemeSample({ id, dark, sidebarStyle, customColors }: { id: PaletteId; dark: boolean; sidebarStyle: SidebarStyleId; customColors: AppearanceColors | null }) {
  const base = themeColors(id, dark);
  const c = customColors
    ? { ...base, bg: customColors.background, text: customColors.text || base.text, card: customColors.cardStart, primary: customColors.accent, button: customColors.accent }
    : base;
  const side = sidebarStyleTokens(sidebarStyle);
  const cardAccents = [c.button, c.secondary, c.highlight];
  return (
    <div
      aria-label="Theme sample preview"
      style={{
        background: c.bg,
        color: c.text,
        border: `1px solid ${c.border}`,
        borderRadius: 16,
        overflow: "hidden",
        fontSize: 12,
      }}
    >
      <div style={{ background: customColors?.gradients ? `linear-gradient(145deg, ${customColors.cardStart}, ${customColors.cardEnd})` : c.card, padding: 12, borderBottom: `1px solid ${c.border}` }}>
        <b>relmm · Sample preview</b>
      </div>
      <div style={{ display: "flex", minHeight: 190 }}>
        <div style={{ background: customColors?.customSidebar ? `linear-gradient(165deg, ${customColors.sidebarStart}, ${customColors.sidebarEnd})` : side?.backgroundImage ?? c.card, padding: 12, width: "28%", color: customColors?.customSidebar ? "#f8f7ff" : side?.foreground ?? c.muted }}>
          <div style={{ color: customColors?.customSidebar ? "#ffffff" : side?.accentForeground ?? c.primary, background: customColors?.customSidebar ? "rgba(255,255,255,.15)" : side?.accent ?? c.soft, padding: 7, borderRadius: 6 }}>
            Overview
          </div>
          <p>Case files</p>
          <p>File Manager</p>
        </div>
        <div style={{ padding: 14, flex: 1 }}>
          <b>Your workspace</b>
          <div style={{ display: "flex", gap: 8, margin: "12px 0" }}>
            {[c.primary, c.secondary, c.highlight].map((color, i) => (
              <div
                key={color}
                style={{
                  background: customColors?.gradients ? `linear-gradient(145deg, ${customColors.cardStart}, ${customColors.cardEnd})` : id === "grey" ? c.card : cardAccents[i],
                  border: `1px solid ${c.border}`,
                  borderTop: `3px solid ${color}`,
                  borderRadius: 7,
                  padding: 9,
                  flex: 1,
                  color:
                    id === "grey"
                      ? c.text
                      : dark
                        ? c.bg
                        : i === 1
                          ? "#3c2413"
                          : "#ffffff",
                }}
              >
                <b>{[24, 8, 12][i]}</b>
                <div style={{ opacity: 0.8 }}>Sample</div>
              </div>
            ))}
          </div>
          <div style={{ background: c.card, padding: 10, borderRadius: 7 }}>
            CASE-001 <span style={{ color: c.secondary }}> · Active</span>
          </div>
          <div
            style={{
              background: c.button,
              color: "white",
              padding: 8,
              borderRadius: 7,
              marginTop: 10,
              display: "inline-block",
            }}
          >
            View case
          </div>
        </div>
      </div>
    </div>
  );
}
