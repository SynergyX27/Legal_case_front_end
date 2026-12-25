import type { StudioFont } from "./studio-rich-text";

export type OfficeTextStyle = {
  font: StudioFont; size: number; color: string; bold: boolean; italic: boolean; underline: boolean;
  align: "left" | "center" | "right";
};
export type CellStyle = Partial<OfficeTextStyle> & { fill?: string; format?: string; border?: boolean };
export type SheetStyles = Record<string, CellStyle>;
export type SlideElement = {
  id: string; kind: "text" | "rectangle" | "ellipse"; text: string;
  x: number; y: number; w: number; h: number; fill: string; style: OfficeTextStyle;
};
export const textStyle = (patch: Partial<OfficeTextStyle> = {}): OfficeTextStyle => ({
  font: "Arial", size: 16, color: "#243B4C", bold: false, italic: false, underline: false, align: "left", ...patch,
});
export function cellStyle(styles: SheetStyles, row: number, col: number): CellStyle {
  return { ...textStyle({ size: 11, color: row === 0 ? "#FFFFFF" : "#243B4C", bold: row === 0 }),
    fill: row === 0 ? "#145C66" : "#FFFFFF", format: "General", border: false, ...styles[row + ":" + col] };
}
export function officeCss(s: Partial<OfficeTextStyle>) {
  return { fontFamily: s.font, fontSize: s.size ? s.size + "pt" : undefined, color: s.color,
    fontWeight: s.bold ? 700 : 400, fontStyle: s.italic ? "italic" : "normal",
    textDecoration: s.underline ? "underline" : undefined, textAlign: s.align };
}
export const argb = (hex: string) => "FF" + hex.replace("#", "").toUpperCase();
export function formatCellDisplay(value: string, format = "General"): string {
  if (!value.trim() || value.startsWith("#") || !Number.isFinite(Number(value))) return value;
  const n = Number(value);
  if (format === "0") return n.toFixed(0);
  if (format === "0.00") return n.toFixed(2);
  if (format === "$#,##0.00") return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
  if (format === "0.00%") return (n * 100).toFixed(2) + "%";
  return value;
}
