export type ConnectThreadKind = "status" | "board" | "site" | "walkie";
export type CategoryThread = { kind: ConnectThreadKind; board_name?: string | null; unread?: number };
export type CategoryBoard = { id: string; name: string; archived_at?: string | null };
export type ConnectCategory = { key: string; name: string; kind: ConnectThreadKind; unread: number; count: number; ambiguous: boolean; archived?: boolean };

export const boardKey = (name: string) => "board:" + name;
const normalized = (name: string) => name.trim().toLowerCase();
export const duplicateBoardName = (name: string, boards: readonly CategoryBoard[], exceptId?: string) =>
  boards.some(b => b.id !== exceptId && normalized(b.name) === normalized(name));

export function categoryKey(thread: CategoryThread): string | null {
  return thread.kind === "board" ? (thread.board_name ? boardKey(thread.board_name) : null) : "kind:" + thread.kind;
}

const labels: Record<Exclude<ConnectThreadKind, "board">, string> = {
  status: "Status Notification", site: "Site Group Chat", walkie: "Walkie Talkie",
};

export function connectCategories(threads: readonly CategoryThread[], boards: readonly CategoryBoard[] = []): ConnectCategory[] {
  const result = new Map<string, ConnectCategory>();
  for (const b of boards) {
    result.set(boardKey(b.name), { key: boardKey(b.name), name: b.name, kind: "board", unread: 0, count: 0,
      ambiguous: duplicateBoardName(b.name, boards, b.id), archived: !!b.archived_at });
  }
  for (const t of threads) {
    const key = categoryKey(t);
    if (!key) continue;
    const existing = result.get(key);
    if (existing) {
      existing.count++;
      existing.unread += t.unread || 0;
    } else {
      const name = t.kind === "board" ? t.board_name! : labels[t.kind];
      result.set(key, { key, name, kind: t.kind, unread: t.unread || 0, count: 1, ambiguous: false });
    }
  }
  return [...result.values()].sort((a,b) => Number(a.kind !== "board") - Number(b.kind !== "board") || a.name.localeCompare(b.name));
}

export function threadsInCategory<T extends CategoryThread>(threads: readonly T[], category?: ConnectCategory): T[] {
  return category && !category.ambiguous ? threads.filter(t => categoryKey(t) === category.key) : [];
}
