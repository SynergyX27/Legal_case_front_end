import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { DialogPortal, DialogOverlay } from "@/components/ui/dialog";
import type { ComponentPropsWithoutRef } from "react";
import "./studio-dialog-content.css";

// Studio and PDF workspaces occupy their own full-screen layers.
export function StudioDialogContent({children,className,...props}:ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return <DialogPortal>
    <DialogOverlay className="studio-dialog-overlay"/>
    <DialogPrimitive.Content className={["studio-dialog-content",className].filter(Boolean).join(" ")}
      aria-describedby={undefined} {...props}>
      {children}
      <DialogPrimitive.Close className="studio-dialog-close" aria-label="Close dialog"><X size={17}/></DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>;
}
