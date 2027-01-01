import "./signature-font.css";
import { StudioDialogContent } from "./studio-dialog-content";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export function PdfSignatureDialog({ open, onClose, onApply }: {
  open: boolean; onClose: () => void; onApply: (image: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [mode, setMode] = useState<"type" | "draw" | "upload">("type");
  const [name, setName] = useState("");
  const [style,setStyle]=useState("classic");
  const [painting,setPainting]=useState(false);
  const uploadGeneration=useRef(0);
  const [error,setError]=useState("");
  const fonts:Record<string,string>={classic:"54px \"RELMM Signature\", cursive",modern:"italic 54px Arial, sans-serif",bold:"bold italic 54px Times New Roman, serif",elegant:"italic 54px Georgia, serif",formal:"italic 54px Times New Roman, serif"};
  const [ink, setInk] = useState(false);
  function clear() {
    const c = canvas.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    drawing.current = false;
    setInk(false);
  }
  useEffect(() => {
    if (!open) { ++uploadGeneration.current;setName(""); setMode("type"); setInk(false);setPainting(false);setError(""); return; }
    const c = canvas.current, ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    let cancelled=false;
    setPainting(false);
    if (mode === "type" && name.trim()) {
      const paint=()=>{if(cancelled)return;ctx.clearRect(0,0,c.width,c.height);
      ctx.fillStyle = "#172b45";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = fonts[style];
      const width = ctx.measureText(name).width;
      if (width > c.width - 36) ctx.font = fonts[style].replace("54px",Math.floor(54*(c.width-36)/width)+"px");
      ctx.fillText(name, c.width / 2, c.height / 2);
      };paint();if(style==="classic"&&document.fonts?.load){setPainting(true);void document.fonts.load(fonts[style],name).then(()=>{if(!cancelled){paint();setPainting(false);}}).catch(()=>{if(!cancelled){setPainting(false);setError("Signature font could not be loaded. Choose another font.");}});}
    }
    return()=>{cancelled=true;};
  }, [open, mode, name, style]);
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - b.left) * e.currentTarget.width / b.width, y: (e.clientY - b.top) * e.currentTarget.height / b.height };
  }
  return <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
    <StudioDialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>Add visible signature</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">Type, draw or upload your signature. This adds a visible mark to the PDF.</p>
      <div className="grid grid-cols-3 gap-2">
        <Button variant={mode === "type" ? "default" : "outline"} aria-pressed={mode==="type"} onClick={() => { if(mode==="type")return;++uploadGeneration.current;clear();setError(""); setMode("type"); }}>Type</Button>
        <Button variant={mode === "draw" ? "default" : "outline"} aria-pressed={mode==="draw"} onClick={() => { if(mode==="draw")return;++uploadGeneration.current;clear();setError(""); setMode("draw"); }}>Draw</Button>
        <Button variant={mode==="upload"?"default":"outline"} aria-pressed={mode==="upload"} onClick={()=>{if(mode==="upload")return;++uploadGeneration.current;clear();setError("");setMode("upload");}}>Upload</Button>
      </div>
      {mode === "type" && <><Input aria-label="Signature name" placeholder="Enter your name" value={name} maxLength={80} onChange={e => {setError("");setName(e.target.value);}}/><label className="text-sm">Signature font<select aria-label="Signature font" className="block w-full rounded-md border bg-background p-2" value={style} onChange={e=>{setError("");setStyle(e.target.value);}}><option value="classic">Classic</option><option value="modern">Modern</option><option value="bold">Bold script</option><option value="elegant">Elegant serif</option><option value="formal">Formal italic</option></select></label></>}
      {mode==="upload"&&<Input type="file" aria-label="Upload signature image" accept="image/png,image/jpeg" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;const generation=++uploadGeneration.current;clear();setError("");if(!["image/png","image/jpeg"].includes(file.type)||file.size>5*1024*1024){setError("Choose a PNG or JPEG under 5 MB.");return;}try{const bitmap=await createImageBitmap(file);const c=canvas.current;if(!c||generation!==uploadGeneration.current){bitmap.close();return;}const scale=Math.min(c.width/bitmap.width,c.height/bitmap.height,1);c.getContext("2d")?.drawImage(bitmap,(c.width-bitmap.width*scale)/2,(c.height-bitmap.height*scale)/2,bitmap.width*scale,bitmap.height*scale);bitmap.close();setInk(true);}catch{if(generation===uploadGeneration.current)setError("Unable to read the image.");}}}/>}
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      <canvas ref={canvas} width={640} height={260} aria-label="Signature preview or drawing area"
        className="w-full rounded-xl border" style={{ backgroundColor:"#ffffff",touchAction: mode === "draw" ? "none" : "auto" }}
        onPointerDown={e => {
          if (mode !== "draw" || (e.pointerType==="mouse"&&e.button!==0)) return;
          const ctx = e.currentTarget.getContext("2d"); if (!ctx) return;
          const p = point(e); e.currentTarget.setPointerCapture?.(e.pointerId);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + .1, p.y + .1);
          ctx.strokeStyle = "#172b45"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke();
          drawing.current = true; setInk(true);
        }}
        onPointerMove={e => {
          if (!drawing.current) return;
          const ctx = e.currentTarget.getContext("2d"); if (!ctx) return;
          const p = point(e); ctx.lineTo(p.x, p.y); ctx.stroke();
        }}
        onPointerUp={() => { drawing.current = false; }} onPointerCancel={() => { drawing.current = false; }} onLostPointerCapture={()=>{drawing.current=false;}}/>
      {mode === "draw" && <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Draw using your mouse, finger or stylus.</p><Button variant="outline" onClick={clear}>Clear drawing</Button></div>}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={mode === "type" ? !name.trim()||painting||!!error : !ink} onClick={() => {
          const c = canvas.current, ctx = c?.getContext("2d");
          if (!c || !ctx) return;
          const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
          let left = c.width, top = c.height, right = 0, bottom = 0;
          for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
            if (pixels[(y * c.width + x) * 4 + 3] > 0) {
              left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
            }
          }
          if (right < left || bottom < top) {setError("Add a visible signature before applying.");return;}
          const cropped = document.createElement("canvas");
          cropped.width = right - left + 9; cropped.height = bottom - top + 9;
          cropped.getContext("2d")?.drawImage(c, left, top, right - left + 1, bottom - top + 1, 4, 4, right - left + 1, bottom - top + 1);
          onApply(cropped.toDataURL("image/png"));
        }}>Apply signature</Button>
      </DialogFooter>
    </StudioDialogContent>
  </Dialog>;
}
