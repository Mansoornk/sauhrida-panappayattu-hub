import { useState } from "react";
import { Download, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { canViewSignedLedger } from "@/lib/menu-rules";
import { deskLabel, DEFAULT_VENUE } from "@/lib/payatt-rules";
import { downloadBlob } from "@/lib/file-download";
import { useMemberMap, useSnapshot } from "@/lib/use-payatt";
import type { PayattEvent } from "@/lib/queries";

type Contribution = { member_id: string; amount: number; status: string; published: boolean; payment_method: string | null };

/** One recipient's signed ledger only; hidden until both sign-off and Admin approval exist. */
export function DeskLedgerPdfButtons({ event, rows }: { event: PayattEvent; rows: Contribution[] }) {
  const { members, months } = useSnapshot();
  const memberMap = useMemberMap();
  const [busy, setBusy] = useState<"view" | "download" | null>(null);
  if (!canViewSignedLedger(event) || !event.recipient_member_id) return null;
  const recipientName = memberMap.get(event.recipient_member_id)?.name;
  if (!recipientName) return null;

  async function makePdf() {
    const pdf = await import("@/lib/payatt-pdf");
    const month = months.find((m) => m.month === event.month);
    return pdf.generateDeskLedgerPdf({
      event,
      recipientName: recipientName!,
      payattDate: month?.payatt_date ?? event.month,
      venue: month?.venue ?? DEFAULT_VENUE,
      members,
      contributions: rows.filter((r) => r.member_id !== event.recipient_member_id),
    }).then((blob) => ({ blob, filename: pdf.deskLedgerFilename(event.month, recipientName!) }));
  }

  async function download() {
    setBusy("download");
    try {
      const { blob, filename } = await makePdf();
      downloadBlob(blob, filename);
      toast.success(`${deskLabel(event.event_no).en} PDF downloaded`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not generate the PDF");
    } finally {
      setBusy(null);
    }
  }

  async function view() {
    const tab = window.open("", "_blank");
    setBusy("view");
    try {
      const { blob } = await makePdf();
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      toast.error(e instanceof Error ? e.message : "Could not open the PDF");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={view}>
        {busy === "view" ? <Loader2 className="animate-spin" /> : <ExternalLink />} View signed PDF
      </Button>
      <Button type="button" size="sm" variant="gold" disabled={!!busy} onClick={download}>
        {busy === "download" ? <Loader2 className="animate-spin" /> : <Download />} Download {deskLabel(event.event_no).en} PDF
      </Button>
    </div>
  );
}
