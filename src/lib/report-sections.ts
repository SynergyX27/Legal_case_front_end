export const reportSections = [
  ["overview", "Executive overview"],
  ["cases", "Case status"],
  ["services", "Service performance"],
  ["crew", "Crew KPI"],
  ["violations", "Crew violations"],
  ["attendance", "Attendance"],
  ["gps", "GPS & travel"],
  ["productivity", "Crew productivity"],
  ["financial", "Financial"],
  ["profitability", "Group profitability"],
  ["customers", "Customer summary"],
  ["geography", "Geographic distribution"],
] as const;
export type ReportSection = typeof reportSections[number][0];
export function reportSection(value: unknown): ReportSection {
  return reportSections.find(([id]) => id === value)?.[0] ?? "overview";
}
