/** Menu rules shared by signed-in views and server-side request checks. */
export type DeskRef = { id: string; month: string; event_no: number; recipient_member_id: string | null };
export type ApprovalRef = { member_id: string; event_id: string | null; status: string; published: boolean };
export type PriorityRef = { id: string; member_id: string; status: string; assigned_month: string | null; assigned_event_no?: number | null; reason: string; created_at: string };

export function memberMonthStatus(memberId: string, desks: DeskRef[], approvals: ApprovalRef[], ledgerPublished = false) {
  // A recipient never pays into their own desk.
  const owed = desks.filter((d) => d.recipient_member_id !== memberId);
  const allApproved = desks.length > 0 && owed.every((d) => approvals.some((c) => c.member_id === memberId && c.event_id === d.id && c.status === "verified"));
  const allPublished = allApproved && (owed.length > 0 || ledgerPublished) && owed.every((d) => approvals.some((c) => c.member_id === memberId && c.event_id === d.id && c.status === "verified" && c.published));
  return { allApproved, allPublished };
}

export function priorityRequestProblem(memberId: string, hasConducted: boolean, desks: Pick<DeskRef, "recipient_member_id">[], requests: Pick<PriorityRef, "member_id" | "status">[]) {
  if (hasConducted || desks.some((d) => d.recipient_member_id === memberId)) return "A Payattu Desk has already been allotted to you";
  if (requests.some((r) => r.member_id === memberId && r.status === "approved")) return "Your priority slot is already approved";
  return null;
}

/** Approved requests reserve vacant desk numbers but remain private drafts until Save Payattu. */
export function priorityDrafts(month: string, desks: DeskRef[], requests: PriorityRef[], maxDesks = 2) {
  const occupied = new Set(desks.filter((d) => d.month === month && d.recipient_member_id).map((d) => d.event_no));
  const result: { eventNo: number; request: PriorityRef }[] = [];
  const approved = requests.filter((r) => r.status === "approved" && r.assigned_month === month).sort((a, b) => Number(!!b.assigned_event_no) - Number(!!a.assigned_event_no) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  for (const request of approved) {
    if (desks.some((d) => d.month === month && d.recipient_member_id === request.member_id)) continue;
    const eventNo = request.assigned_event_no ?? Array.from({ length: maxDesks }, (_, i) => i + 1).find((no) => !occupied.has(no));
    if (!eventNo || occupied.has(eventNo) || eventNo > maxDesks) continue;
    occupied.add(eventNo);
    result.push({ eventNo, request });
  }
  return result;
}

export function canShareTeaInvite(isAdmin: boolean, memberId: string | undefined, desks: Pick<DeskRef, "recipient_member_id">[]) {
  return isAdmin || (!!memberId && desks.some((d) => d.recipient_member_id === memberId));
}

export function canEditPriorityRequest(status: string) { return status === "declined"; }
export function canWithdrawPriorityRequest(status: string) { return ["submitted", "under_review", "declined"].includes(status); }
export function priorityReviewProblem(status: string, assignedMonth: string | null | undefined, note: string | null | undefined) {
  if (status === "approved" && !assignedMonth) return "Choose the month for this priority slot";
  if (status === "declined" && !note?.trim()) return "Please give a reason for declining this request";
  return null;
}

export function incomingContributions<C extends { event_id: string | null; member_id: string }>(memberId: string, desks: DeskRef[], rows: C[]) {
  const ownDesks = new Set(desks.filter((d) => d.recipient_member_id === memberId).map((d) => d.id));
  return rows.filter((c) => c.member_id !== memberId && c.event_id !== null && ownDesks.has(c.event_id));
}
export type OverdueMonthRef = { payatt_date: string; ledger_published: boolean; overdue_alerts_enabled: boolean };
/** Members still owing a desk once Payattu day has passed. A pending (submitted) or verified entry counts as paid; hosts are skipped. */
export function overdueMemberIds(today: string, month: OverdueMonthRef, desks: DeskRef[], memberIds: string[], contributions: Pick<ApprovalRef, "member_id" | "event_id" | "status">[]): string[] {
  if (!month.overdue_alerts_enabled || month.ledger_published || today <= month.payatt_date || desks.length === 0) return [];
  const hosts = new Set(desks.map((d) => d.recipient_member_id).filter(Boolean));
  return memberIds.filter(
    (id) => !hosts.has(id) && desks.some((d) => !contributions.some((c) => c.member_id === id && c.event_id === d.id && (c.status === "pending" || c.status === "verified"))),
  );
}

export type SignedLedgerRef = {
  desk_verified_by: string | null;
  desk_verified_at: string | null;
  admin_approved_at: string | null;
};

/** A conductor sees the final signed PDF only after recipient sign-off AND Admin approval. */
export function canViewSignedLedger(event: SignedLedgerRef): boolean {
  return !!(event.desk_verified_by && event.desk_verified_at && event.admin_approved_at);
}

export function deskSignoffProblem(rows: { status: string }[]): string | null {
  if (rows.some((r) => r.status === "pending")) return "Verify every pending payment before signing this desk";
  if (!rows.some((r) => r.status === "verified")) return "At least one verified payment is needed before signing";
  return null;
}

export type PriorityPdfRequest = {
  id: string;
  status: string;
  preferred_month: string | null;
  created_at: string;
};

/** Only pending committee decisions for the selected cycle, oldest submission first. */
export function priorityRequestsUnderReview<T extends PriorityPdfRequest>(rows: T[], month: string): T[] {
  return rows
    .filter((r) => r.status === "under_review" && r.preferred_month === month)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}
