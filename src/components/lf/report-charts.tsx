import { useId } from "react";
import type { ReportSection } from "@/lib/report-sections";

type Row = (string | number)[];
const colors = ["#3974ac","#39a58b","#e2a542","#8866bf","#dc6975","#6592a0","#75839b"];
const numeric = (v: string | number) => typeof v === "number" && Number.isFinite(v) ? v : null;
type Slice = { label:string; value:number; color:string };

// Charts always use the same values as the report table.
export function ReportCharts({section,headers,rows}:{section:ReportSection;headers:string[];rows:Row[]}) {
  const id=useId();
  const index:Record<ReportSection,number> = {
    overview:1,cases:1,services:1,crew:1,violations:1,attendance:2,gps:1,
    productivity:1,financial:1,profitability:1,customers:1,geography:1
  };
  const col=index[section];
  // Only numeric measures can be plotted. Missing KPI or monetary values stay missing.
  const entries=rows.flatMap(r=>{const v=numeric(r[col]);return v===null?[]:[{label:String(r[0]),value:v}];})
    .filter(x=>x.value>=0).sort((a,b)=>b.value-a.value);
  const max=Math.max(0,...entries.map(x=>x.value));
  const total=entries.reduce((n,x)=>n+x.value,0);
  const top=entries.slice(0,5);
  if(entries.length>5)top.push({label:"Other",value:entries.slice(5).reduce((n,x)=>n+x.value,0)});
  const slices:Slice[]=top.map((x,i)=>({...x,color:colors[i%colors.length]}));
  let offset=0;
  const gradient=slices.map(s=>{const start=offset;offset+=total?s.value/total*100:0;return `${s.color} ${start}% ${offset}%`;}).join(", ");
  const countDistribution=["overview","cases","violations","financial","geography"].includes(section);
  const score=section==="crew";
  const percent=(n:number)=>Math.round(n/total*100);
  if(!entries.length||!max)return <section className="mb-5 rounded-2xl border bg-card p-5 text-sm text-muted-foreground">No numeric data available to chart for this period.</section>;
  return <div className="mb-5 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
    <section className="rounded-2xl border bg-card p-5 shadow-sm">
      <h2 className="font-semibold">{score?"Standing KPI by crew":headers[col]+" by "+(countDistribution?"category":"record")}</h2>
      <p className="mb-5 mt-1 text-xs text-muted-foreground">{score?"Current rolling standing score, out of 100.":"Highest values in the selected report."}</p>
      <div className="space-y-4" role="img" aria-label={`Bar chart of ${headers[col]}`}>
        {entries.slice(0,8).map((x,i)=><div key={i}>
          <div className="mb-1 flex justify-between gap-3 text-xs"><span className="truncate">{x.label}</span><strong className="tabular-nums">{x.value}{score?"%":""}</strong></div>
          <div className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{width:`${Math.min(100,x.value/(score?100:max)*100)}%`,background:score?(x.value>=90?"#3974ac":x.value>=80?"#39a58b":x.value>=74?"#e2a542":x.value>=65?"#dc6975":"#64748b"):colors[i%colors.length]}} /></div>
        </div>)}
      </div>
    </section>
    <section className="rounded-2xl border bg-card p-5 shadow-sm">
      <h2 className="font-semibold">{countDistribution?"Distribution":score?"KPI bands":"Share of "+headers[col].toLowerCase()}</h2>
      {score ? <ScoreBands values={entries.map(x=>x.value)} /> : <>
        <div className="mx-auto my-5 grid size-40 place-items-center rounded-full" style={{background:`conic-gradient(${gradient})`}} role="img" aria-label={`Distribution of ${headers[col]}, total ${total}`}>
          <div className="grid size-28 place-content-center rounded-full bg-card text-center"><strong className="text-2xl tabular-nums">{Math.round(total*10)/10}</strong><span className="text-xs text-muted-foreground">Total</span></div>
        </div>
        <div className="space-y-2">{slices.map(s=><div key={s.label} className="flex items-center gap-2 text-xs"><span className="size-2.5 shrink-0 rounded-full" style={{background:s.color}}/><span className="flex-1 truncate">{s.label}</span><strong>{percent(s.value)}%</strong></div>)}</div>
      </>}
    </section>
  </div>;
}
function ScoreBands({values}:{values:number[]}) {
  const bands=[{label:"90–100",min:90,color:"#3974ac"},{label:"80–89",min:80,color:"#39a58b"},{label:"74–79",min:74,color:"#e2a542"},{label:"65–73",min:65,color:"#dc6975"},{label:"Below 65",min:0,color:"#64748b"}];
  const counts=bands.map((b,i)=>({...b,count:values.filter(v=>v>=b.min&&(i===0||v<bands[i-1].min)).length}));
  let pos=0;const gradient=counts.map(b=>{const a=pos;pos+=b.count/values.length*100;return `${b.color} ${a}% ${pos}%`;}).join(", ");
  return <><div className="mx-auto my-5 grid size-40 place-items-center rounded-full" style={{background:`conic-gradient(${gradient})`}} role="img" aria-label="Crew distribution by KPI band"><div className="grid size-28 place-content-center rounded-full bg-card text-center"><strong className="text-2xl">{values.length}</strong><span className="text-xs text-muted-foreground">Crew scored</span></div></div>
    {counts.map(b=><div key={b.label} className="flex items-center gap-2 py-1 text-xs"><span className="size-2.5 rounded-full" style={{background:b.color}}/><span className="flex-1">{b.label}</span><strong>{b.count}</strong></div>)}</>;
}
