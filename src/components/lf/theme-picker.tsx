import { useState } from "react";
import { palettes, themeColors, type PaletteId } from "@/lib/themes";
import { sidebarStyles, sidebarStyleTokens, type SidebarStyleId } from "@/lib/sidebar-themes";
import { useTheme } from "./theme-provider";
export function ThemePicker() {
  const { palette, theme, sidebarStyle, setAppearance } = useTheme();
  const [draft, setDraft] = useState<PaletteId | null>(null),
    [sidebarDraft, setSidebarDraft] = useState<SidebarStyleId | null>(null),
    [notice, setNotice] = useState("");
  const selected = draft ?? palette;
  const selectedSidebar = sidebarDraft ?? sidebarStyle;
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
      <ThemeSample id={selected} dark={theme === "dark"} sidebarStyle={selectedSidebar} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold"
          onClick={() => {
            setAppearance(selected, selectedSidebar);
            setDraft(null);
            setSidebarDraft(null);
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
            setNotice("");
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          className="rounded-full border px-4 py-2 text-sm font-semibold"
          onClick={() => {
            setAppearance("grey", "default");
            setDraft(null);
            setSidebarDraft(null);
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
function ThemeSample({ id, dark, sidebarStyle }: { id: PaletteId; dark: boolean; sidebarStyle: SidebarStyleId }) {
  const c = themeColors(id, dark);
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
      <div style={{ background: c.card, padding: 12, borderBottom: `1px solid ${c.border}` }}>
        <b>LegalFlow · Sample preview</b>
      </div>
      <div style={{ display: "flex", minHeight: 190 }}>
        <div style={{ background: side?.backgroundImage ?? c.card, padding: 12, width: "28%", color: side?.foreground ?? c.muted }}>
          <div style={{ color: side?.accentForeground ?? c.primary, background: side?.accent ?? c.soft, padding: 7, borderRadius: 6 }}>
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
                  background: id === "grey" ? c.card : cardAccents[i],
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
