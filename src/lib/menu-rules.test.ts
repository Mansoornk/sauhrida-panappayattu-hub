import { describe, expect, it } from "vitest";
import { overdueMemberIds, canEditPriorityRequest, canWithdrawPriorityRequest, priorityReviewProblem, canShareTeaInvite, incomingContributions, memberMonthStatus, priorityDrafts, priorityRequestProblem, canViewSignedLedger, deskSignoffProblem, priorityRequestsUnderReview } from "./menu-rules";

const desks = [
  { id: "desk1", month: "2026-11-01", event_no: 1, recipient_member_id: "host1" },
  { id: "desk2", month: "2026-11-01", event_no: 2, recipient_member_id: "host2" },
];
const approval = (event_id: string, published = false, status = "verified", member_id = "member") => ({ member_id, event_id, status, published });
const request = (id: string, member_id: string, status = "approved") => ({ id, member_id, status, assigned_month: "2026-11-01", reason: "house", created_at: id });

describe("Pool approvals", () => {
  it("requires both active desks to be approved", () => {
    expect(memberMonthStatus("member", desks, [approval("desk1")]).allApproved).toBe(false);
    expect(memberMonthStatus("member", desks, [approval("desk1"), approval("desk2", false, "pending")]).allApproved).toBe(false);
    expect(memberMonthStatus("member", desks, [approval("desk1"), approval("desk2")]).allApproved).toBe(true);
  });
  it("requires only the single desk when one is scheduled", () => {
    expect(memberMonthStatus("member", desks.slice(0, 1), [approval("desk1")]).allApproved).toBe(true);
    expect(memberMonthStatus("member", [], []).allApproved).toBe(false);
  });
  it("shows the publication tick only after every owed desk is published", () => {
    expect(memberMonthStatus("member", desks, [approval("desk1", true), approval("desk2")]).allPublished).toBe(false);
    expect(memberMonthStatus("member", desks, [approval("desk1", true), approval("desk2", true)]).allPublished).toBe(true);
  });
  it("exempts hosts from contributing to their own desk", () => {
    expect(memberMonthStatus("host1", desks, [approval("desk2", true, "verified", "host1")])).toEqual({ allApproved: true, allPublished: true });
    expect(memberMonthStatus("host1", desks, []).allApproved).toBe(false);
  });
});

describe("Priority workflow", () => {
  it("blocks past hosts", () => {
    expect(priorityRequestProblem("member", true, [], [])).toBe("A Payattu Desk has already been allotted to you");
  });
  it("blocks newly allotted hosts even before member flags update", () => {
    expect(priorityRequestProblem("host1", false, desks, [])).toBe("A Payattu Desk has already been allotted to you");
  });
  it("locks approved requests, including drafts", () => {
    expect(priorityRequestProblem("member", false, [], [request("1", "member")])).toBe("Your priority slot is already approved");
  });
  it("allows another request after its deleted desk releases the approval", () => {
    expect(priorityRequestProblem("member", false, [], [request("1", "member", "withdrawn")])).toBeNull();
  });
  it("reserves Desk 2 when Desk 1 is occupied", () => {
    expect(priorityDrafts("2026-11-01", desks.slice(0, 1), [request("1", "member")]).map((d) => d.eventNo)).toEqual([2]);
  });
  it("reserves two vacant desks and avoids already-saved recipients", () => {
    expect(priorityDrafts("2026-11-01", [], [request("1", "one"), request("2", "two")]).map((d) => [d.eventNo, d.request.member_id])).toEqual([[1, "one"], [2, "two"]]);
    expect(priorityDrafts("2026-11-01", desks, [request("1", "host1")])).toEqual([]);
    expect(priorityDrafts("2026-11-01", desks, [request("2", "other")])).toEqual([]);
  });
});

describe("Tea invitations and incoming passbook", () => {
  it("allows Admin and current hosts, never regular members", () => {
    expect(canShareTeaInvite(true, undefined, desks)).toBe(true);
    expect(canShareTeaInvite(false, "host1", desks)).toBe(true);
    expect(canShareTeaInvite(false, "host2", desks)).toBe(true);
    expect(canShareTeaInvite(false, "member", desks)).toBe(false);
    expect(canShareTeaInvite(false, undefined, desks)).toBe(false);
  });
  it("includes only incoming remitters for the member's own desk", () => {
    const rows = [{ event_id: "desk1", member_id: "member", amount: 3000 }, { event_id: "desk2", member_id: "member", amount: 4000 }, { event_id: "desk1", member_id: "host1", amount: 5000 }];
    expect(incomingContributions("host1", desks, rows)).toEqual([rows[0]]);
    expect(incomingContributions("member", desks, rows)).toEqual([]);
  });
});

describe("Declined request actions", () => {
  it("allows editing only a declined request", () => {
    expect(canEditPriorityRequest("declined")).toBe(true);
    expect(canEditPriorityRequest("approved")).toBe(false);
    expect(canEditPriorityRequest("under_review")).toBe(false);
  });
  it("allows withdrawing a declined request but not an approved one", () => {
    expect(canWithdrawPriorityRequest("declined")).toBe(true);
    expect(canWithdrawPriorityRequest("approved")).toBe(false);
    expect(canWithdrawPriorityRequest("withdrawn")).toBe(false);
  });
  it("requires a decline reason", () => {
    expect(priorityReviewProblem("declined", null, "  ")).not.toBeNull();
    expect(priorityReviewProblem("declined", null, "No vacant slot this month")).toBeNull();
  });
  it("requires a month for approval", () => {
    expect(priorityReviewProblem("approved", null, null)).not.toBeNull();
    expect(priorityReviewProblem("approved", "2027-01-01", null)).toBeNull();
  });
  it("keeps explicitly reserved desk numbers stable", () => {
    const reserved = { ...request("2", "two"), assigned_event_no: 1 };
    expect(priorityDrafts("2026-11-01", [], [request("1", "one"), reserved]).map((d) => [d.eventNo, d.request.member_id])).toEqual([[1, "two"], [2, "one"]]);
  });
  it("requires Admin publication before giving a sole exempt host a tick", () => {
    expect(memberMonthStatus("host1", desks.slice(0, 1), [])).toEqual({ allApproved: true, allPublished: false });
    expect(memberMonthStatus("host1", desks.slice(0, 1), [], true).allPublished).toBe(true);
  });
});

describe("overdueMemberIds", () => {
  const month = { payatt_date: "2026-11-28", ledger_published: false, overdue_alerts_enabled: true };
  const c = (member_id: string, event_id: string, status: string) => ({ member_id, event_id, status });
  it("starts only the day after Payattu day", () => {
    expect(overdueMemberIds("2026-11-28", month, desks, ["member"], [])).toEqual([]);
    expect(overdueMemberIds("2026-11-29", month, desks, ["member"], [])).toEqual(["member"]);
  });
  it("skips hosts and members who submitted or were verified for every desk", () => {
    const rows = [c("a", "desk1", "pending"), c("a", "desk2", "verified"), c("b", "desk1", "verified"), c("b", "desk2", "rejected")];
    expect(overdueMemberIds("2026-11-29", month, desks, ["host1", "a", "b"], rows)).toEqual(["b"]);
  });
  it("stops once the ledger is published or alerts are paused", () => {
    expect(overdueMemberIds("2026-11-29", { ...month, ledger_published: true }, desks, ["member"], [])).toEqual([]);
    expect(overdueMemberIds("2026-11-29", { ...month, overdue_alerts_enabled: false }, desks, ["member"], [])).toEqual([]);
  });
});

describe("signed desk ledgers", () => {
  const signed = { desk_verified_by: "host1", desk_verified_at: "2026-12-04T05:00:00Z", admin_approved_at: "2026-12-04T06:00:00Z" };
  it("shows the final PDF only after recipient sign-off and Admin approval", () => {
    expect(canViewSignedLedger(signed)).toBe(true);
    expect(canViewSignedLedger({ ...signed, desk_verified_at: null })).toBe(false);
    expect(canViewSignedLedger({ ...signed, admin_approved_at: null })).toBe(false);
  });
  it("requires no pending payments and at least one verified payment for sign-off", () => {
    expect(deskSignoffProblem([{ status: "pending" }, { status: "verified" }])).toContain("pending");
    expect(deskSignoffProblem([{ status: "rejected" }])).toContain("verified");
    expect(deskSignoffProblem([{ status: "verified" }])).toBeNull();
  });
});

describe("priority requests PDF selection", () => {
  const row = (id: string, status: string, preferred_month: string | null, created_at: string) => ({ id, status, preferred_month, created_at });
  it("includes only Under Admin Review requests for the selected cycle, oldest first", () => {
    const rows = [
      row("new", "under_review", "2027-01-01", "2026-12-02T00:00:00Z"),
      row("old", "under_review", "2027-01-01", "2026-12-01T00:00:00Z"),
      row("submitted", "submitted", "2027-01-01", "2026-11-01T00:00:00Z"),
      row("declined", "declined", "2027-01-01", "2026-11-01T00:00:00Z"),
      row("withdrawn", "withdrawn", "2027-01-01", "2026-11-01T00:00:00Z"),
      row("approved", "approved", "2027-01-01", "2026-11-01T00:00:00Z"),
      row("other-cycle", "under_review", "2027-02-01", "2026-11-01T00:00:00Z"),
    ];
    expect(priorityRequestsUnderReview(rows, "2027-01-01").map((r) => r.id)).toEqual(["old", "new"]);
    expect(priorityRequestsUnderReview(rows, "2027-03-01")).toEqual([]);
  });
});
