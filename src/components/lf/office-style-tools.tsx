import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Underline } from "lucide-react";
import { studioFonts, type StudioFont } from "@/lib/studio-rich-text";
import type { OfficeTextStyle } from "@/lib/studio-office-style";

export function OfficeStyleTools({ style, onChange, sizeLabel = "Font size" }: {
  style: OfficeTextStyle; onChange: (patch: Partial<OfficeTextStyle>) => void; sizeLabel?: string;
}) {
  return <div className="office-style-tools">
    <label className="studio-field">Font
      <select className="author-select" value={style.font} onChange={e => onChange({ font: e.target.value as StudioFont })}>
        {studioFonts.map(f => <option key={f}>{f}</option>)}
      </select>
    </label>
    <label className="studio-field">{sizeLabel}
      <input className="office-number" type="number" min={6} max={96} value={style.size}
        onChange={e => onChange({ size: Math.max(6, Math.min(96, Number(e.target.value) || 6)) })}/>
    </label>
    <label className="author-color">Font color<input type="color" value={style.color} onChange={e => onChange({ color: e.target.value })}/></label>
    <div className="office-style-buttons">
      {([["bold", Bold, "Bold"], ["italic", Italic, "Italic"], ["underline", Underline, "Underline"]] as const).map(([key, Icon, label]) =>
        <button key={key} title={label} aria-label={label} aria-pressed={style[key]} onClick={() => onChange({ [key]: !style[key] })}><Icon size={16}/></button>)}
      {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([align, Icon]) =>
        <button key={align} title={"Align " + align} aria-label={"Align " + align} aria-pressed={style.align === align}
          onClick={() => onChange({ align })}><Icon size={16}/></button>)}
    </div>
  </div>;
}
