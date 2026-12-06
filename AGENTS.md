<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Only the Admin uses a PIN: `loginStaff` checks a SHA-256 hash in `role_pins` (service-role only) and returns an HMAC-signed token (`PAYATT_SESSION_SECRET`) re-verified by `requireRole`. Conductors are members: a member conducts exactly the desks where they are the recipient (current month or later, `conductorDeskEvents`), and conductor server functions re-check that scope per entry. Why: no shared Conductor PIN, and each conductor is isolated to their own ledger.
- Members sign in with admin-issued username + PBKDF2 password in `member_accounts` (service-role only); member tokens are HMAC-signed with a session version, and `requireMember` blocks everything except password change while `must_change_password` is true. Why: forced first-login reset is enforced server-side, not just by the UI redirect.
- Each Payattu Desk is one `payatt_events` row; contributions reference `event_id` and every total is computed per event, never pooled. Why: each recipient has a strictly separate ledger.
- Confidential data (`priority_requests`, `member_accounts`) has RLS on with no policies and is read only through server functions. Why: only the member and the Admin may see it.
- Nothing is readable signed-out: all app tables have no anon/authenticated policies, and every read and write goes through server functions in `src/lib/payatt.functions.ts` using the admin client after `requireViewer`/`requireMember`/`requireRole`. Signed-out visitors only see the static landing page. Why: totals, names and schedules are private to the circle.
- Core financial/draw rules live in `src/lib/payatt-rules.ts`; menu approval, priority reservation and visibility rules live in `src/lib/menu-rules.ts`, with adjacent tests. Why: client and server share testable sources of truth.
- PDFs use lazy-loaded `pdf-lib` with a bundled Noto Malayalam font; signed ledgers are per-desk and approval locks target only that event. Why: Unicode sharing works without a server or cross-month locks.
- Installable via manifest; the only service worker is `public/push-sw.js`, which handles draw-alert notifications and never caches. Alerts are sent by the per-minute `/api/public/jobs/draw-alerts` cron with VAPID keys derived from the `VAPID_SEED` secret (`web-push.server.ts`). Why: offline was not requested, push was.
- Live wheel sync: DB triggers broadcast a data-free `changed` doorbell on the public `payatt-live` topic; clients re-fetch the snapshot. The server picks the winner and `live_draws` (unique per desk) is the first-come lock. Why: tables are not readable from the browser.
- Members leave a slot via `members.removed_at` (soft removal, unique slot only among active members) so past ledgers keep their names. Why: contributions and desks reference members.

- Approved priority requests reserve a desk number atomically via database triggers and remain private Cycles prefills until the Admin saves the event; deletion releases the approval transactionally. Why: concurrent approvals cannot overbook and recipients are not published prematurely.
- The signed-in snapshot exposes minimal verified approval flags separately from published contribution amounts. Why: roster shades reflect conductor approval without exposing pending financial details.

- ActivityProvider gates Query focus/network and the sole realtime channel on hidden/idle state; foreground interaction resumes and refreshes cached data. Why: background or unattended views must not keep polling or subscriptions alive.
- Member presence is recorded by authenticated event-driven calls with a short client throttle, never heartbeats; only Admin can read the recent-active count. Why: minimize writes and keep member activity private.
- Overdue reminders: daily 03:30 UTC (9:00 IST) cron `/api/public/jobs/overdue-reminders` uses `findOverdue` (`overdue.server.ts`, rule `overdueMemberIds`) and claims the day via `payatt_months.overdue_alert_last_date`; the in-app banner shows once per IST day per device. Why: no double sends, and paid/published stops alerts automatically.
