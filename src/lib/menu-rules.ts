/** Menu rules shared by signed-in views and server-side request checks. */
export type DeskRef = { id: string; month: string; event_no: number; recipient_member_id: string | null };
export type ApprovalRef = { member_id: string; event_id: string | null; status: string; published: boolean };
export type PriorityRef = { id: string; member_id: string; status: string; assigned_month: string | null; reason: string; created_at: string };

export function memberMonthStatus(memberId: string, desks: DeskRef[], approvals: ApprovalRef[]) {
  // A recipient never pays into their own desk.
  const owed = desks.filter((d) => d.recipient_member_id !== memberId);
  const allApproved = desks.length > 0 && owed.every((d) => approvals.some((c) => c.member_id === memberId && c.event_id === d.id && c.status === "verified"));
  const allPublished = allApproved && owed.every((d) => approvals.some((c) => c.member_id === memberId && c.event_id === d.id && c.status === "verified" && c.published));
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
  const approved = requests.filter((r) => r.status === "approved" && r.assigned_month === month).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  for (const request of approved) {
    if (desks.some((d) => d.month === month && d.recipient_member_id === request.member_id)) continue;
    const eventNo = Array.from({ length: maxDesks }, (_, i) => i + 1).find((no) => !occupied.has(no));
    if (!eventNo) continue;
    occupied.add(eventNo);
    result.push({ eventNo, request });
  }
  return result;
}

export function canShareTeaInvite(isAdmin: boolean, memberId: string | undefined, desks: Pick<DeskRef, "recipient_member_id">[]) {
  return isAdmin || (!!memberId && desks.some((d) => d.recipient_member_id === memberId));
}

export function incomingContributions<C extends { event_id: string | null; member_id: string }>(memberId: string, desks: DeskRef[], rows: C[]) {
  const ownDesks = new Set(desks.filter((d) => d.recipient_member_id === memberId).map((d) => d.id));
  return rows.filter((c) => c.member_id !== memberId && c.event_id !== null && ownDesks.has(c.event_id));
}