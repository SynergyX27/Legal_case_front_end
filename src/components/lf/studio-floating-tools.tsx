import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Grip, Maximize2, Minimize2, PanelRightClose, PanelRightOpen } from "lucide-react";
import "./studio-floating-tools.css";

type Position = { x: number; y: number; w: number; h: number };
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));
function constrain(p: Position): Position {
  const w = clamp(p.w, Math.min(240, window.innerWidth - 16), window.innerWidth - 16);
  const h = clamp(p.h, Math.min(180, window.innerHeight - 16), window.innerHeight - 16);
  return { w, h, x: clamp(p.x, 8, window.innerWidth - w - 8), y: clamp(p.y, 8, window.innerHeight - h - 8) };
}
export function StudioFloatingTools({ title, icon, children, className = "" }: {
  title: string; icon: ReactNode; children: ReactNode; className?: string;
}) {
  const panel = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; y: number; start: Position; resize: boolean } | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const resize = () => setPosition(p => p ? constrain(p) : p);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  function start(e: PointerEvent<HTMLElement>, resize: boolean) {
    if (e.button !== 0 || !panel.current) return;
    e.preventDefault();
    const b = panel.current.getBoundingClientRect();
    const initial = position ?? constrain({ x: b.left, y: b.top, w: b.width, h: Math.min(b.height, 560, window.innerHeight - 24) });
    drag.current = { x: e.clientX, y: e.clientY, start: initial, resize };
    setPosition(initial);
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    setPosition(constrain(d.resize ? { ...d.start, w: d.start.w + dx, h: d.start.h + dy }
      : { ...d.start, x: d.start.x + dx, y: d.start.y + dy }));
  }
  function end() { drag.current = null; }
  function toggleFloat() {
    if (position) { setPosition(null); return; }
    const b = panel.current?.getBoundingClientRect();
    setPosition(constrain({ x: b?.left ?? window.innerWidth - 320, y: b?.top ?? 24, w: b?.width ?? 300, h: Math.min(620, window.innerHeight - 24) }));
  }
  return <aside ref={panel} aria-label={title} className={`studio-tools studio-floating-tools ${className} ${position ? "is-floating" : ""} ${collapsed ? "is-collapsed" : ""}`}
    style={position ? { left: position.x, top: position.y, width: position.w, height: collapsed ? 49 : position.h } : undefined}>
    <div className="studio-floating-header">
      <button type="button" className="studio-floating-grip" title="Drag to move tools. Use arrow keys to move when floating."
        onPointerDown={e => start(e, false)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
        onKeyDown={e => {
          const delta: Record<string, [number, number]> = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
          if (position && delta[e.key]) { e.preventDefault(); const [x, y] = delta[e.key]; setPosition(constrain({ ...position, x: position.x + x, y: position.y + y })); }
        }}><Grip size={16}/>{icon}<span>{title}</span></button>
      <button type="button" title={position ? "Dock tools" : "Float tools"} aria-label={position ? "Dock tools" : "Float tools"} onClick={toggleFloat}>
        {position ? <PanelRightClose size={16}/> : <PanelRightOpen size={16}/>}</button>
      <button type="button" title={collapsed ? "Expand tools" : "Collapse tools"} aria-label={collapsed ? "Expand tools" : "Collapse tools"} onClick={() => setCollapsed(v => !v)}>
        {collapsed ? <Maximize2 size={15}/> : <Minimize2 size={15}/>}</button>
    </div>
    {!collapsed && <div className="studio-floating-body">{children}</div>}
    {position && !collapsed && <div className="studio-floating-resize" role="separator" tabIndex={0} aria-label="Resize tools"
      onPointerDown={e => start(e, true)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onKeyDown={e => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        setPosition(constrain({ ...position, w: position.w + (e.key === "ArrowRight" ? 10 : e.key === "ArrowLeft" ? -10 : 0),
          h: position.h + (e.key === "ArrowDown" ? 10 : e.key === "ArrowUp" ? -10 : 0) }));
      }}/>}
  </aside>;
}
