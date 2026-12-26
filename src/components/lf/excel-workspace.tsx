import { useMemo, useRef, useState, type Dispatch, type SetStateAction, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, ChevronDown, FileDown, PenLine, Filter,
  Plus, Grid2X2, Check, X, Sigma, FileSpreadsheet, Save, PaintBucket, Type } from "lucide-react";
import { cellValue, columnName } from "@/lib/document-studio";
import { cellStyle, formatCellDisplay, officeCss, type CellStyle, type SheetStyles } from "@/lib/studio-office-style";
import { studioFonts, type StudioFont } from "@/lib/studio-rich-text";
import "./excel-workspace.css";

type Setter<T> = Dispatch<SetStateAction<T>>;
type Cell = { row:number; col:number };
export function ExcelWorkspace({rows,setRows,styles,setStyles,widths,setWidths,cell,setCell,name,setName,busy,onPdf,onSignature,onDownload,onSave}:{
  rows:string[][]; setRows:Setter<string[][]>; styles:SheetStyles; setStyles:Setter<SheetStyles>;
  widths:Record<number,number>; setWidths:Setter<Record<number,number>>; cell:Cell; setCell:Setter<Cell>;
  name:string; setName:(s:string)=>void; busy:boolean; onPdf:(rows:string[][])=>void; onSignature:(rows:string[][])=>void;
  onDownload:()=>void; onSave:()=>void;
}) {
  const [tab,setTab]=useState<"Home"|"Insert"|"Data"|"View">("Home");
  const [filtersOn,setFiltersOn]=useState(true), [grid,setGrid]=useState(true);
  const [filters,setFilters]=useState<Record<number,string>>({});
  const [filterCol,setFilterCol]=useState<number|null>(null);
  const [address,setAddress]=useState(columnName(cell.col)+(cell.row+1));
  const [editing,setEditing]=useState(false), [draft,setDraft]=useState("");
  const formula=useRef<HTMLInputElement>(null), gridRef=useRef<HTMLDivElement>(null);
  const [scope,setScope]=useState<"cell"|"row"|"column">("cell");
  const style=cellStyle(styles,cell.row,cell.col);
  const displayRows=useMemo(()=>{
    const n=Math.max(100,rows.length,cell.row+1);
    return Array.from({length:n},(_,i)=>i).filter(r=>r===0 || !filtersOn ||
      Object.entries(filters).every(([c,v])=>!v || cellValue(rows,r,Number(c))===v));
  },[rows,filters,filtersOn,cell.row]);
  const count=Math.max(26,rows[0]?.length??0);
  function ensure(old:string[][],r:number,c:number) {
    const cols=Math.max(old[0]?.length??0,c+1);
    const next=old.map(row=>Array.from({length:cols},(_,i)=>row[i]??""));
    while(next.length<=r) next.push(Array(cols).fill(""));
    return next;
  }
  function write(r:number,c:number,v:string) {
    setRows(old=>{const next=ensure(old,r,c);next[r][c]=v;return next;});
  }
  function select(r:number,c:number) {
    if(editing) write(cell.row,cell.col,draft);
    setEditing(false);setCell({row:r,col:c});setAddress(columnName(c)+(r+1));setFilterCol(null);
  }
  function edit(initial?:string) {
    setDraft(initial??rows[cell.row]?.[cell.col]??"");setEditing(true);
    requestAnimationFrame(()=>{formula.current?.focus();if(initial===undefined) formula.current?.select();});
  }
  function commit():string[][] {
    if(!editing) return rows;
    const next=ensure(rows,cell.row,cell.col); next[cell.row][cell.col]=draft;
    setRows(next);setEditing(false);return next;
  }
  function stylePatch(patch:CellStyle) {
    setStyles(old=>{const next={...old};
      const rr=scope==="row"?[cell.row]:Array.from({length:Math.max(rows.length,100)},(_,i)=>i);
      const cc=scope==="column"?[cell.col]:Array.from({length:count},(_,i)=>i);
      const rs=scope==="cell"?[cell.row]:rr, cs=scope==="cell"?[cell.col]:cc;
      for(const r of rs) for(const c of cs) {const key=r+":"+c;next[key]={...next[key],...patch};}
      return next;
    });
  }
  function gridKey(e:KeyboardEvent) {
    if(e.target!==gridRef.current) return;
    const delta:Record<string,[number,number]>={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1],Tab:[0,e.shiftKey?-1:1],Enter:[1,0]};
    if(delta[e.key]) {e.preventDefault();const [dr,dc]=delta[e.key];select(Math.max(0,Math.min(999,cell.row+dr)),Math.max(0,Math.min(count-1,cell.col+dc)));}
    else if(e.key==="Backspace" || e.key==="Delete"){e.preventDefault();write(cell.row,cell.col,"");}
    else if(e.key==="F2"){e.preventDefault();edit();}
    else if(e.key.length===1 && !e.ctrlKey && !e.metaKey && !e.altKey){e.preventDefault();edit(e.key);}
  }
  function goAddress() {
    const m=/^([A-Z]+)([1-9]\d*)$/i.exec(address.trim());
    if(!m) {setAddress(columnName(cell.col)+(cell.row+1));return;}
    const c=[...m[1].toUpperCase()].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1,r=Number(m[2])-1;
    if(c>=count || r>=1000) {setAddress(columnName(cell.col)+(cell.row+1));return;}
    select(r,c);document.getElementById("excel-cell-"+r+"-"+c)?.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  function resize(e:ReactPointerEvent<HTMLSpanElement>,c:number) {
    e.preventDefault();e.stopPropagation();
    const start=e.clientX, initial=(widths[c]??23)*8, target=e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const move=(ev:PointerEvent)=>setWidths(old=>({...old,[c]:Math.max(6,Math.min(80,(initial+ev.clientX-start)/8))}));
    const end=()=>{target.removeEventListener("pointermove",move);target.removeEventListener("pointerup",end);target.removeEventListener("pointercancel",end);};
    target.addEventListener("pointermove",move);target.addEventListener("pointerup",end);target.addEventListener("pointercancel",end);
  }
  return <section className="excel-workspace" aria-label="Excel editor">
    <header className="excel-title"><FileSpreadsheet size={21}/><strong>Excel</strong>
      <input aria-label="Workbook name" value={name} onChange={e=>setName(e.target.value)}/>
      <div className="excel-title-actions">
        <button onClick={onDownload} disabled={busy}><FileDown size={16}/> XLSX</button>
        <button onClick={onSave} disabled={busy}><Save size={16}/> Save to files</button>
        <button className="excel-save-pdf" onClick={()=>onPdf(commit())} disabled={busy}><FileDown size={18}/> Save as PDF</button>
        <button onClick={()=>onSignature(commit())} disabled={busy}><PenLine size={16}/> Signature field</button>
      </div>
    </header>
    <nav className="excel-tabs">{(["Home","Insert","Data","View"] as const).map(t=><button key={t} aria-current={t===tab?"page":undefined} onClick={()=>setTab(t)}>{t}</button>)}</nav>
    <div className="excel-ribbon">
      {tab==="Home" && <>
        <select aria-label="Font" value={style.font??"Arial"} onChange={e=>stylePatch({font:e.target.value as StudioFont})}>{studioFonts.map(f=><option key={f}>{f}</option>)}</select>
        <select aria-label="Font size" value={style.size??11} onChange={e=>stylePatch({size:Number(e.target.value)})}>{[8,9,10,11,12,14,16,18,20,24,28,32].map(n=><option key={n}>{n}</option>)}</select>
        {([["Bold",Bold,"bold"],["Italic",Italic,"italic"],["Underline",Underline,"underline"]] as const).map(([label,Icon,key])=><button title={label} aria-pressed={!!style[key]} key={key} onClick={()=>stylePatch({[key]:!style[key]})}><Icon size={17}/></button>)}
        <label title="Text color"><Type size={16}/><input type="color" value={style.color??"#243b4c"} onChange={e=>stylePatch({color:e.target.value})}/></label>
        <label title="Fill color"><PaintBucket size={16}/><input type="color" value={style.fill??"#ffffff"} onChange={e=>stylePatch({fill:e.target.value})}/></label>
        {([["Left",AlignLeft,"left"],["Center",AlignCenter,"center"],["Right",AlignRight,"right"]] as const).map(([label,Icon,align])=><button key={label} title={label} onClick={()=>stylePatch({align})}><Icon size={17}/></button>)}
        <select aria-label="Number format" value={style.format??"General"} onChange={e=>stylePatch({format:e.target.value})}>
          {["General","0","0.00","$#,##0.00","0.00%"].map(f=><option key={f}>{f}</option>)}
        </select>
        <select aria-label="Format range" value={scope} onChange={e=>setScope(e.target.value as typeof scope)}>
          <option value="cell">Cell</option><option value="row">Row</option><option value="column">Column</option>
        </select>
      </>}
      {tab==="Insert" && <><button onClick={()=>{setRows(old=>[...old,Array(old[0]?.length??1).fill("")]);}}><Plus size={16}/> Add row</button>
        <button disabled={(rows[0]?.length??0)>=26} onClick={()=>setRows(old=>old.map(r=>[...r,""]))}><Plus size={16}/> Add column</button>
        <button onClick={()=>onSignature(commit())}><PenLine size={16}/> Signature field in PDF</button></>}
      {tab==="Data" && <><button onClick={()=>setFiltersOn(v=>!v)}><Filter size={16}/> {filtersOn?"Hide filters":"Show filters"}</button>
        <button onClick={()=>setFilters({})}><X size={16}/> Clear filters</button>
        <button onClick={()=>{write(cell.row,cell.col,"=SUM(A1:A1)");edit("=SUM(A1:A1)");}}><Sigma size={16}/> Formula</button></>}
      {tab==="View" && <button aria-pressed={grid} onClick={()=>setGrid(v=>!v)}><Grid2X2 size={16}/> Grid lines</button>}
    </div>
    <div className="excel-formula">
      <input aria-label="Cell address" value={address} onChange={e=>setAddress(e.target.value)} onBlur={goAddress}
        onKeyDown={e=>{if(e.key==="Enter"){goAddress();gridRef.current?.focus();}}}/>
      <span>ƒx</span>
      <input ref={formula} aria-label="Formula bar" value={editing?draft:rows[cell.row]?.[cell.col]??""}
        onFocus={()=>{if(!editing){setDraft(rows[cell.row]?.[cell.col]??"");setEditing(true);}}}
        onChange={e=>{setDraft(e.target.value);setEditing(true);}}
        onBlur={commit} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();commit();gridRef.current?.focus();}
          if(e.key==="Escape"){setEditing(false);gridRef.current?.focus();}}}/>
      {editing && <button aria-label="Apply cell" onMouseDown={e=>e.preventDefault()} onClick={()=>{commit();gridRef.current?.focus();}}><Check size={16}/></button>}
    </div>
    <div className={"excel-grid-scroll "+(!grid?"no-grid":"")} ref={gridRef} tabIndex={0} onKeyDown={gridKey}>
      <table className="excel-grid"><colgroup><col style={{width:42}}/>{Array.from({length:count},(_,c)=><col key={c} style={{width:(widths[c]??23)*8}}/>)}</colgroup>
        <thead><tr><th className="excel-corner"/>{Array.from({length:count},(_,c)=><th key={c}>{columnName(c)}
          <span className="excel-resize" onPointerDown={e=>resize(e,c)}/></th>)}</tr></thead>
        <tbody>{displayRows.map(r=><tr key={r}><th className={cell.row===r?"selected-head":""}>{r+1}</th>
          {Array.from({length:count},(_,c)=>{
            const st=cellStyle(styles,r,c), chosen=cell.row===r && cell.col===c;
            return <td key={c} id={"excel-cell-"+r+"-"+c} className={chosen?"selected-cell":""}
              style={{...officeCss(st),background:st.fill,borderColor:st.border?"#8995a5":undefined}}
              onClick={()=>{select(r,c);gridRef.current?.focus();}} onDoubleClick={()=>{setCell({row:r,col:c});setAddress(columnName(c)+(r+1));setDraft(rows[r]?.[c]??"");setEditing(true);requestAnimationFrame(()=>formula.current?.focus());}}>
              <span>{formatCellDisplay(cellValue(rows,r,c),st.format)}</span>
              {r===0 && filtersOn && !!rows[0]?.[c] && <button className={"excel-filter "+(filters[c]?"filtered":"")} aria-label={"Filter "+columnName(c)}
                onClick={e=>{e.stopPropagation();setFilterCol(v=>v===c?null:c);}}><ChevronDown size={13}/></button>}
            </td>;
          })}</tr>)}</tbody></table>
    </div>
    {filterCol!==null && <div className="excel-filter-menu"><strong>Filter {columnName(filterCol)}</strong>
      <button onClick={()=>{setFilters(old=>({...old,[filterCol]:""}));setFilterCol(null);}}>All values</button>
      {[...new Set(rows.slice(1).map((_,i)=>cellValue(rows,i+1,filterCol)))].filter(Boolean).map(v=>
        <button key={v} onClick={()=>{setFilters(old=>({...old,[filterCol]:v}));setFilterCol(null);}}>{v}</button>)}
      <button onClick={()=>setFilterCol(null)}>Close</button></div>}
    <footer className="excel-footer"><span className="excel-sheet-tab">Sheet 1</span><span>{displayRows.length<100?"Filtered":"Ready"}</span></footer>
  </section>;
}
