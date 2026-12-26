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
  const [mode, setMode] = useState<"type" | "draw">("type");
  const [name, setName] = useState("");
  const [ink, setInk] = useState(false);
  function clear() {
    const c = canvas.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    drawing.current = false;
    setInk(false);
  }
  useEffect(() => {
    if (!open) { setName(""); setMode("type"); setInk(false); return; }
    const c = canvas.current, ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (mode === "type" && name.trim()) {
      ctx.fillStyle = "#172b45";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "italic 54px Georgia, serif";
      const width = ctx.measureText(name).width;
      if (width > c.width - 36) ctx.font = "italic " + Math.floor(54 * (c.width - 36) / width) + "px Georgia, serif";
      ctx.fillText(name, c.width / 2, c.height / 2);
    }
  }, [open, mode, name]);
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - b.left) * e.currentTarget.width / b.width, y: (e.clientY - b.top) * e.currentTarget.height / b.height };
  }
  return <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
    <StudioDialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>Add visible signature</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">Type your name or draw your signature. This adds a visible mark to the PDF.</p>
      <div className="flex gap-2">
        <Button variant={mode === "type" ? "default" : "outline"} onClick={() => { clear(); setMode("type"); }}>Type</Button>
        <Button variant={mode === "draw" ? "default" : "outline"} onClick={() => { clear(); setMode("draw"); }}>Draw</Button>
      </div>
      {mode === "type" && <Input aria-label="Signature name" placeholder="Enter your name" value={name} maxLength={80} onChange={e => setName(e.target.value)}/>}
      <canvas ref={canvas} width={640} height={200} aria-label="Signature preview or drawing area"
        className="w-full rounded-xl border bg-white" style={{ touchAction: mode === "draw" ? "none" : "auto" }}
        onPointerDown={e => {
          if (mode !== "draw") return;
          const ctx = e.currentTarget.getContext("2d"); if (!ctx) return;
          const p = point(e); e.currentTarget.setPointerCapture(e.pointerId);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + .1, p.y + .1);
          ctx.strokeStyle = "#172b45"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke();
          drawing.current = true; setInk(true);
        }}
        onPointerMove={e => {
          if (!drawing.current) return;
          const ctx = e.currentTarget.getContext("2d"); if (!ctx) return;
          const p = point(e); ctx.lineTo(p.x, p.y); ctx.stroke();
        }}
        onPointerUp={() => { drawing.current = false; }} onPointerCancel={() => { drawing.current = false; }}/>
      {mode === "draw" && <Button variant="outline" onClick={clear}>Clear drawing</Button>}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={mode === "type" ? !name.trim() : !ink} onClick={() => {
          const c = canvas.current, ctx = c?.getContext("2d");
          if (!c || !ctx) return;
          const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
          let left = c.width, top = c.height, right = 0, bottom = 0;
          for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
            if (pixels[(y * c.width + x) * 4 + 3] > 0) {
              left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
            }
          }
          if (right < left || bottom < top) return;
          const cropped = document.createElement("canvas");
          cropped.width = right - left + 9; cropped.height = bottom - top + 9;
          cropped.getContext("2d")?.drawImage(c, left, top, right - left + 1, bottom - top + 1, 4, 4, right - left + 1, bottom - top + 1);
          onApply(cropped.toDataURL("image/png"));
        }}>Apply signature</Button>
      </DialogFooter>
    </StudioDialogContent>
  </Dialog>;
}
