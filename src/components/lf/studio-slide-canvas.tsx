import { useRef, type PointerEvent } from "react";
import { Grip } from "lucide-react";
import { slideBodyStyle, slideTitleStyle, type Slide } from "@/lib/document-studio";
import { officeCss, type OfficeTextStyle, type SlideElement } from "@/lib/studio-office-style";

const W = 13.333, H = 7.5;
function textCss(style: OfficeTextStyle) {
  return { ...officeCss(style), fontSize: (style.size / 72 / W * 100) + "cqw" };
}
export function StudioSlideCanvas({ slide, selected, onSelect, onChange }: {
  slide: Slide; selected: string; onSelect: (id: string) => void; onChange: (patch: Partial<Slide>) => void;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; startX: number; startY: number } | null>(null);
  function start(e: PointerEvent<HTMLButtonElement>, el: SlideElement) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation(); onSelect(el.id);
    drag.current = { id: el.id, x: e.clientX, y: e.clientY, startX: el.x, startY: el.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    if (!drag.current || !canvas.current) return;
    const d = drag.current, b = canvas.current.getBoundingClientRect();
    onChange({ elements: (slide.elements ?? []).map(el => el.id === d.id ? { ...el,
      x: Math.max(0, Math.min(W - el.w, d.startX + (e.clientX - d.x) / b.width * W)),
      y: Math.max(0, Math.min(H - el.h, d.startY + (e.clientY - d.y) / b.height * H)),
    } : el) });
  }
  const box = (x: number, y: number, w: number, h: number) => ({
    left: x / W * 100 + "%", top: y / H * 100 + "%", width: w / W * 100 + "%", height: h / H * 100 + "%",
  });
  return <div className="studio-slide-page" ref={canvas} style={{ background: slide.background ?? "#F2F7F7" }}>
    <textarea aria-label="Slide title" className={selected === "title" ? "selected" : ""} style={{ ...box(.7, .6, 11.9, 1.1), ...textCss(slide.titleStyle ?? slideTitleStyle()) }}
      value={slide.title} onFocus={() => onSelect("title")} onChange={e => onChange({ title: e.target.value })}/>
    <textarea aria-label="Slide body" className={selected === "body" ? "selected" : ""} style={{ ...box(.7, 2, 11.9, 4.5), ...textCss(slide.bodyStyle ?? slideBodyStyle()) }}
      value={slide.body} onFocus={() => onSelect("body")} onChange={e => onChange({ body: e.target.value })}/>
    {(slide.elements ?? []).map(el => <div key={el.id} className={"studio-slide-element " + (selected === el.id ? "selected" : "")}
      style={{ ...box(el.x, el.y, el.w, el.h), background: el.kind !== "text" ? el.fill : undefined,
        borderRadius: el.kind === "ellipse" ? "50%" : undefined, borderColor: el.kind !== "text" ? el.style.color : undefined }}
      onClick={() => onSelect(el.id)}>
      {el.kind === "text" && <textarea aria-label="Slide text box" style={textCss(el.style)} value={el.text}
        onFocus={() => onSelect(el.id)} onChange={e => onChange({ elements: (slide.elements ?? []).map(x => x.id === el.id ? { ...x, text: e.target.value } : x) })}/>}
      <button className="studio-slide-grip" title="Drag object" onPointerDown={e => start(e, el)} onPointerMove={move}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}><Grip size={14}/></button>
    </div>)}
  </div>;
}
