import type { SupabaseClient } from "@supabase/supabase-js";
import { overdueMemberIds } from "./menu-rules";
import { todayIST } from "./payatt-rules";

/** The active month (latest unpublished month whose Payattu day has passed) and its unpaid members. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function findOverdue(sb: SupabaseClient<any>, today = todayIST()) {
  const { data: m, error } = await sb
    .from("payatt_months")
    .select("id, month, payatt_date, ledger_published, overdue_alerts_enabled, overdue_alert_last_date")
    .eq("ledger_published", false)
    .lt("payatt_date", today)
    .order("month", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!m) return null;
  const [desks, members, contribs] = await Promise.all([
    sb.from("payatt_events").select("id, month, event_no, recipient_member_id").eq("month", m.month),
    sb.from("members").select("id").is("removed_at", null),
    sb.from("contributions").select("member_id, event_id, status").eq("month", m.month).in("status", ["pending", "verified"]),
  ]);
  const unpaid = overdueMemberIds(today, m, desks.data ?? [], (members.data ?? []).map((x) => x.id as string), contribs.data ?? []);
  return { month: m, unpaid, today };
}
