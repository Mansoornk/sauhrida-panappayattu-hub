import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { formatMonth } from "@/lib/payatt-rules";

/** Runs daily at 9:00 AM IST: reminds every member still unpaid after Payattu day. */
export const Route = createFileRoute("/api/public/jobs/overdue-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin: sb } = await import("@/integrations/supabase/client.server");
        const { findOverdue } = await import("@/lib/overdue.server");
        const { sendPush } = await import("@/lib/web-push.server");
        const found = await findOverdue(sb);
        if (!found || found.unpaid.length === 0) return Response.json({ ok: true, sent: 0 });
        // Claim today's run so a retry never double-sends.
        const claim = await sb
          .from("payatt_months")
          .update({ overdue_alert_last_date: found.today })
          .eq("id", found.month.id)
          .or(`overdue_alert_last_date.is.null,overdue_alert_last_date.neq.${found.today}`)
          .select("id");
        if (!claim.data?.length) return Response.json({ ok: true, sent: 0, already: true });

        const { data: subs } = await sb.from("push_subscriptions").select("id, endpoint, p256dh, auth, member_id").in("member_id", found.unpaid);
        const origin = new URL(request.url).origin;
        const message = {
          title: "⚠️ സൗഹൃദ പണപ്പയറ്റ് — Payment Reminder",
          body: `Payattu day has passed. Please complete your pending Payattu payment for ${formatMonth(found.month.month)} today.`,
          url: "/contribute",
          tag: `overdue-${found.today}`,
        };
        let sent = 0;
        await Promise.allSettled(
          (subs ?? []).map(async (s) => {
            const status = await sendPush(s, message, {
              subject: origin.startsWith("https://") ? origin : "https://sauhrida-panappayattu-hub.lovable.app",
              ttlSeconds: 6 * 3600,
              topic: "overdue",
            });
            if (status === 404 || status === 410) await sb.from("push_subscriptions").delete().eq("id", s.id);
            else if (status < 300) sent++;
          }),
        );
        return Response.json({ ok: true, members: found.unpaid.length, sent });
      },
    },
  },
});
