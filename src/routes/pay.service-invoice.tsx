import { createFileRoute } from "@tanstack/react-router";
import { PublicInvoice } from "./pay.invoice";

export const Route = createFileRoute("/pay/service-invoice")({
  head: () => ({
    meta: [
      { title: "Your service invoice" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: PublicInvoice,
});
