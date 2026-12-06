import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import * as fontkit from "fontkit";
import fontUrl from "@/assets/fonts/NotoSansMalayalam-Regular.ttf?url";
import { canViewSignedLedger, type SignedLedgerRef } from "./menu-rules";
import {
  deskLabel,
  digitalVerificationReference,
  formatDate,
  formatINR,
  formatIstDateTime,
  formatMonth,
  SELECTION_LABELS,
  type SelectionType,
} from "./payatt-rules";

const WIDTH = 595.28;
const HEIGHT = 841.89;
const MARGIN = 38;
const CONTENT_WIDTH = WIDTH - MARGIN * 2;
const GREEN = rgb(0.02, 0.29, 0.22);
const GOLD = rgb(0.68, 0.49, 0.12);
const INK = rgb(0.12, 0.15, 0.14);
const MUTED = rgb(0.37, 0.4, 0.38);
const PALE = rgb(0.98, 0.96, 0.89);
const LINE = rgb(0.84, 0.82, 0.74);
type Context = { doc: PDFDocument; font: PDFFont; page: PDFPage; y: number; logo?: any };
async function context(): Promise<Context> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const response = await fetch(fontUrl);
  if (!response.ok) throw new Error("Could not load the Unicode PDF font");
  const font = await doc.embedFont(await response.arrayBuffer(), { subset: false });
  const latinFont = await doc.embedFont(StandardFonts.Helvetica);

  const origWidth = latinFont.widthOfTextAtSize.bind(latinFont);
  latinFont.widthOfTextAtSize = (t: string, size: number) =>
    origWidth(String(t).replace(/₹/g, "Rs. "), size);

  const origAddPage = doc.addPage.bind(doc);
  doc.addPage = ((size?: [number, number]) => {
    const newPage = origAddPage(size);
    const origDrawText = newPage.drawText.bind(newPage);
    newPage.drawText = ((text: string, options: any = {}) => {
      const clean = String(text).replace(/₹/g, "Rs. ");
      const parts = clean.split(/([\u0D00-\u0D7F]+)/g).filter(Boolean);
      if (parts.length <= 1) {
        const isMl = /[\u0D00-\u0D7F]/.test(clean);
        return origDrawText(clean, { ...options, font: isMl ? font : latinFont });
      }
      let cursorX = options.x ?? 0;
      const fontSize = options.size ?? 10;
      for (const part of parts) {
        const isMl = /[\u0D00-\u0D7F]/.test(part);
        const activeFont = isMl ? font : latinFont;
        origDrawText(part, { ...options, x: cursorX, font: activeFont });
        cursorX += activeFont.widthOfTextAtSize(part, fontSize);
      }
    }) as typeof newPage.drawText;
    return newPage;
  }) as typeof doc.addPage;

  let logo: any = undefined;
  try {
    const logoRes = await fetch("/icon-192.png");
    if (logoRes.ok) {
      logo = await doc.embedPng(await logoRes.arrayBuffer());
    }
  } catch {
    // Ignore if emblem fails to load
  }

  const page = doc.addPage([WIDTH, HEIGHT]);
  return { doc, font, page, y: HEIGHT - MARGIN, logo };
}
 function bytesBlob(bytes: Uint8Array): Blob {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: "application/pdf" });
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const output: string[] = [];
  for (const sourceLine of text.split(/\r?\n/)) {
    const words = sourceLine.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      output.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) output.push(line);
      line = "";
      let part = "";
      for (const char of word) {
        if (part && font.widthOfTextAtSize(part + char, size) > width) {
          output.push(part);
          part = char;
        } else part += char;
      }
      line = part;
    }
    if (line) output.push(line);
  }
  return output;
}

function ensure(c: Context, height: number, continuation?: string) {
  if (c.y - height >= MARGIN) return;
  c.page = c.doc.addPage([WIDTH, HEIGHT]);
  c.y = HEIGHT - MARGIN;
  if (continuation) {
    c.page.drawText(continuation, { x: MARGIN, y: c.y, size: 9, font: c.font, color: MUTED });
    c.y -= 24;
  }
}

function text(c: Context, value: string, opts: { size?: number; width?: number; x?: number; color?: typeof INK; leading?: number } = {}) {
  const size = opts.size ?? 10;
  const x = opts.x ?? MARGIN;
  const width = opts.width ?? CONTENT_WIDTH - (x - MARGIN);
  const leading = opts.leading ?? size + 4;
  for (const line of wrap(value, c.font, size, width)) {
    ensure(c, leading);
    c.page.drawText(line, { x, y: c.y, size, font: c.font, color: opts.color ?? INK });
    c.y -= leading;
  }
}
function header(c: Context, eyebrow: string, cycle: string) {
  const titleX = c.logo ? MARGIN + 52 : MARGIN;
  if (c.logo) {
    c.page.drawImage(c.logo, {
      x: MARGIN,
      y: c.y - 26,
      width: 42,
      height: 42,
    });
  }
  text(c, "സൗഹൃദ പണപ്പയറ്റ്", { x: titleX, size: 20, color: GREEN, leading: 25 });
  text(c, "Sir Syed College, Taliparamba", { x: titleX, size: 11, color: GREEN, leading: 19 });
  text(c, eyebrow, { size: 9, color: GOLD, leading: 15 });
  text(c, cycle, { size: 15, color: INK, leading: 22 });
  c.page.drawLine({ start: { x: MARGIN, y: c.y }, end: { x: WIDTH - MARGIN, y: c.y }, thickness: 1.5, color: GOLD });
  c.y -= 18;
}
export type DeskLedgerPdfInput = {
  event: SignedLedgerRef & {
    id: string;
    month: string;
    event_no: number;
    selection_type: string;
    recipient_member_id: string | null;
  };
  recipientName: string;
  payattDate: string;
  venue: string;
  members: { id: string; slot_no: number; name: string; department: string }[];
  contributions: { member_id: string; amount: number; status: string; published: boolean; payment_method: string | null }[];
};

function filePart(value: string): string {
  return value.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "Member";
}

export function deskLedgerFilename(month: string, recipientName: string): string {
  return `Sauhrida_Payattu_Ledger_${formatMonth(month).replace(" ", "_")}_${filePart(recipientName)}.pdf`;
}

export async function generateDeskLedgerPdf(input: DeskLedgerPdfInput): Promise<Blob> {
  if (!canViewSignedLedger(input.event)) throw new Error("Recipient sign-off and Admin approval are required");
  const c = await context();
  const e = input.event;
  header(c, "DIGITALLY SIGNED PAYATTU DESK LEDGER", `${formatMonth(e.month)} · ${deskLabel(e.event_no).en}`);
  const details = [
    `Recipient Name: ${input.recipientName}`,
    `Desk Date: ${formatDate(input.payattDate)}`,
    `Location: ${input.venue}`,
    `Desk Type: ${SELECTION_LABELS[e.selection_type as SelectionType]?.en ?? e.selection_type}`,
  ];
  const boxHeight = details.length * 17 + 18;
  c.page.drawRectangle({ x: MARGIN, y: c.y - boxHeight + 10, width: CONTENT_WIDTH, height: boxHeight, color: PALE, borderColor: GOLD, borderWidth: 1 });
  for (const line of details) text(c, line, { x: MARGIN + 12, width: CONTENT_WIDTH - 24, size: 10, leading: 17 });
  c.y -= 14;

  const columns = [MARGIN, MARGIN + 34, MARGIN + 224, MARGIN + 375, MARGIN + 456];
  const tableHeader = () => {
    const labels = ["No.", "Member Name", "Department", "Amount", "Payment"];
    labels.forEach((label, i) => c.page.drawText(label, { x: columns[i]!, y: c.y, size: 8.5, font: c.font, color: GREEN }));
    c.y -= 10;
    c.page.drawLine({ start: { x: MARGIN, y: c.y }, end: { x: WIDTH - MARGIN, y: c.y }, thickness: 1, color: GOLD });
    c.y -= 17;
  };
  tableHeader();
  const recipients = input.members.filter((m) => m.id !== e.recipient_member_id).sort((a, b) => a.slot_no - b.slot_no);
  const paid = new Map<string, { amount: number; method: string | null }>();
  for (const row of input.contributions) {
    if (row.status !== "verified" || !row.published) continue;
    const current = paid.get(row.member_id);
    paid.set(row.member_id, { amount: (current?.amount ?? 0) + row.amount, method: row.payment_method ?? current?.method ?? null });
  }
  recipients.forEach((m, index) => {
    if (c.y < MARGIN + 24) {
      ensure(c, 50, `${formatMonth(e.month)} · ${deskLabel(e.event_no).en} · ${input.recipientName}`);
      tableHeader();
    }
    const contribution = paid.get(m.id);
    const values = [
      String(m.slot_no),
      m.name,
      m.department,
      contribution ? formatINR(contribution.amount) : "Not paid",
      contribution?.method === "upi" ? "UPI" : contribution?.method === "cash" ? "Cash" : "—",
    ];
    if (index % 2) c.page.drawRectangle({ x: MARGIN - 3, y: c.y - 5, width: CONTENT_WIDTH + 6, height: 19, color: rgb(0.96, 0.97, 0.95) });
    values.forEach((value, i) => {
      const x = columns[i]!;
      const maxWidth = (columns[i + 1] ?? WIDTH - MARGIN) - x - 8;
      const line = wrap(value, c.font, 8.5, maxWidth)[0] ?? "";
      c.page.drawText(line, { x, y: c.y, size: 8.5, font: c.font, color: INK });
    });
    c.y -= 21;
  });
  const total = [...paid.values()].reduce((sum, row) => sum + row.amount, 0);
  ensure(c, 36);
  c.y -= 5;
  text(c, `Total Collected Amount: ${formatINR(total)}`, { size: 13, color: GREEN, leading: 22 });

  ensure(c, 142, `${formatMonth(e.month)} · ${deskLabel(e.event_no).en}`);
  const stampTop = c.y + 8;
  c.page.drawRectangle({ x: MARGIN, y: stampTop - 132, width: CONTENT_WIDTH, height: 132, color: PALE, borderColor: GOLD, borderWidth: 1.4 });
  c.y = stampTop - 20;
  text(c, "DIGITALLY VERIFIED & APPROVED", { x: MARGIN + 14, width: CONTENT_WIDTH - 28, size: 12, color: GREEN, leading: 19 });
  text(c, `Verified by Payattu Desk Recipient: ${input.recipientName} — ${formatIstDateTime(e.desk_verified_at!)} IST`, { x: MARGIN + 14, width: CONTENT_WIDTH - 28, size: 9, leading: 15 });
  text(c, `Approved by: Admin — ${formatIstDateTime(e.admin_approved_at!)} IST`, { x: MARGIN + 14, width: CONTENT_WIDTH - 28, size: 9, leading: 15 });
  text(c, `Digital Verification Reference ID: ${digitalVerificationReference(e.id, e.month, e.event_no)}`, { x: MARGIN + 14, width: CONTENT_WIDTH - 28, size: 9, leading: 15 });
  text(c, "Digitally Verified via സൗഹൃദ പണപ്പയറ്റ് Portal", { x: MARGIN + 14, width: CONTENT_WIDTH - 28, size: 9, color: GREEN, leading: 14 });
  return bytesBlob(await c.doc.save());
}

export type PriorityRequestPdfRow = {
  id: string;
  memberName: string;
  requestedMonth: string;
  reasonDetails: string;
  supportingDocument: "Attached" | "Not Attached";
  createdAt: string;
};

export function priorityRequestsFilename(month: string): string {
  return `Sauhrida_Priority_Requests_Under_Review_${month.slice(0, 7)}.pdf`;
}

export async function generatePriorityRequestsPdf(opts: { month: string; generatedAt: string; rows: PriorityRequestPdfRow[] }): Promise<Blob> {
  if (!opts.rows.length) throw new Error("No Under Admin Review requests for this cycle");
  const c = await context();
  header(c, "OFFICIAL PRIORITY REQUESTS · UNDER ADMIN REVIEW", `Target Cycle: ${formatMonth(opts.month)}`);
  text(c, `Generated: ${formatIstDateTime(opts.generatedAt)} IST`, { size: 9, color: MUTED, leading: 15 });
  text(c, `Total active requests under review: ${opts.rows.length}`, { size: 11, color: GREEN, leading: 24 });
  opts.rows.forEach((row, index) => {
    const reasonLines = wrap(row.reasonDetails, c.font, 9, CONTENT_WIDTH - 28);
    const boxHeight = 86 + reasonLines.length * 13;
    ensure(c, boxHeight + 12, `${formatMonth(opts.month)} · Priority Requests Under Admin Review`);
    const top = c.y + 7;
    c.page.drawRectangle({ x: MARGIN, y: top - boxHeight, width: CONTENT_WIDTH, height: boxHeight, color: index % 2 ? rgb(0.98, 0.98, 0.96) : PALE, borderColor: LINE, borderWidth: 0.8 });
    c.y = top - 18;
    text(c, `${index + 1}. ${row.memberName}`, { x: MARGIN + 12, width: CONTENT_WIDTH - 24, size: 11, color: GREEN, leading: 17 });
    text(c, `Requested Month / Cycle: ${formatMonth(row.requestedMonth)}`, { x: MARGIN + 12, width: CONTENT_WIDTH - 24, size: 9, leading: 14 });
    text(c, `Reason / Purpose Details: ${row.reasonDetails}`, { x: MARGIN + 12, width: CONTENT_WIDTH - 24, size: 9, leading: 13 });
    text(c, `Supporting Document Status: ${row.supportingDocument}`, { x: MARGIN + 12, width: CONTENT_WIDTH - 24, size: 9, leading: 14 });
    text(c, `Submitted: ${formatIstDateTime(row.createdAt)} IST`, { x: MARGIN + 12, width: CONTENT_WIDTH - 24, size: 9, color: MUTED, leading: 14 });
    c.y = top - boxHeight - 12;
  });
  ensure(c, 42);
  c.y -= 8;
  c.page.drawLine({ start: { x: MARGIN, y: c.y }, end: { x: WIDTH - MARGIN, y: c.y }, thickness: 1, color: GOLD });
  c.y -= 18;
  text(c, "Confidential — For Admin Committee Review | സൗഹൃദ പണപ്പയറ്റ് Portal", { size: 9, color: GREEN, leading: 14 });
  return bytesBlob(await c.doc.save());
}
