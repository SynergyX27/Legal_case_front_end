export const sidebarStyles = [
  { id: "default", name: "Follow app theme", description: "Use your selected color theme", preview: "#f5f6f8" },
  { id: "violet", name: "Violet gradient", description: "A polished purple sidebar like the reference", preview: "linear-gradient(145deg, #6655c7, #51439f)" },
  { id: "midnight", name: "Midnight slate", description: "Deep slate with clear, calm contrast", preview: "linear-gradient(145deg, #243247, #172235)" },
  { id: "ocean", name: "Ocean blue", description: "Blue tones with a bright cyan accent", preview: "linear-gradient(145deg, #17617a, #103b58)" },
  { id: "forest", name: "Forest green", description: "Rich green with a soft mint accent", preview: "linear-gradient(145deg, #256653, #164537)" },
  { id: "plum", name: "Soft plum", description: "A warmer purple with rose accents", preview: "linear-gradient(145deg, #70456f, #4c345d)" },
] as const;

export type SidebarStyleId = (typeof sidebarStyles)[number]["id"];

export function sidebarStyleId(value: unknown): SidebarStyleId {
  return sidebarStyles.some((style) => style.id === value)
    ? (value as SidebarStyleId)
    : "default";
}

export function sidebarStyleTokens(id: SidebarStyleId) {
  switch (id) {
    case "violet":
      return { sidebar: "#5b4bae", foreground: "#f8f7ff", muted: "#d7d1f7", primary: "#ffffff", primaryForeground: "#4b3c98", accent: "rgba(255,255,255,.15)", accentForeground: "#ffffff", border: "rgba(255,255,255,.16)", backgroundImage: "linear-gradient(165deg, #6655c7 0%, #5b4bae 52%, #51439f 100%)" };
    case "midnight":
      return { sidebar: "#1b2739", foreground: "#edf3fb", muted: "#aebbd0", primary: "#9cc7ff", primaryForeground: "#142239", accent: "rgba(156,199,255,.16)", accentForeground: "#f5f9ff", border: "rgba(220,233,255,.13)", backgroundImage: "linear-gradient(165deg, #243247 0%, #1b2739 60%, #172235 100%)" };
    case "ocean":
      return { sidebar: "#124761", foreground: "#edfaff", muted: "#b6d5df", primary: "#9ce8f3", primaryForeground: "#103b58", accent: "rgba(156,232,243,.16)", accentForeground: "#ffffff", border: "rgba(220,249,255,.15)", backgroundImage: "linear-gradient(165deg, #17617a 0%, #124761 55%, #103b58 100%)" };
    case "forest":
      return { sidebar: "#1b503f", foreground: "#eefbf5", muted: "#b7d9c9", primary: "#a9f0cf", primaryForeground: "#164537", accent: "rgba(169,240,207,.16)", accentForeground: "#ffffff", border: "rgba(224,255,240,.14)", backgroundImage: "linear-gradient(165deg, #256653 0%, #1b503f 55%, #164537 100%)" };
    case "plum":
      return { sidebar: "#573d5c", foreground: "#fff5ff", muted: "#dec8df", primary: "#ffd0e1", primaryForeground: "#4c345d", accent: "rgba(255,208,225,.16)", accentForeground: "#ffffff", border: "rgba(255,240,255,.15)", backgroundImage: "linear-gradient(165deg, #70456f 0%, #573d5c 55%, #4c345d 100%)" };
    default:
      return null;
  }
}
