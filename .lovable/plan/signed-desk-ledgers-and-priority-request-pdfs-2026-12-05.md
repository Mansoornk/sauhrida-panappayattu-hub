# Signed desk ledgers and priority-request PDFs

## Desk ledgers

- Store recipient sign-off (`desk_verified_by`, `desk_verified_at`) and Admin approval (`admin_approved_at`) on each Payattu Desk.
- Add a conductor **Verify all & sign desk** action, available only when that desk has verified entries and no pending payments.
- Keep the monthly Admin publish action, but require recipient sign-off and record approval separately on every desk.
- Replace the combined statement download with one standalone PDF per desk. Each contains only that recipient's details and the other active members' contributions.
- Add the digital stamp with recipient/Admin IST timestamps, a deterministic verification reference, and the Malayalam portal attribution.
- In Conductor Desk, show the signed PDF only after both recipient sign-off and Admin approval.

## Priority requests

- Pass the Admin Desk's selected cycle into Priority Requests.
- Prepare a Unicode PDF containing only Under Admin Review requests for that cycle, oldest first; all other statuses are excluded.
- Include the official header, cycle, IST generation time, count, request details, document status, submission time, and confidential footer.
- Add **Download PDF** and **Share PDF** at the top. Disable both with an explanation when none qualify; use native file sharing with download fallback.

## Verification

- Add tests for sign-off/publication visibility, request filtering/order, and verification references.
- Generate and visually inspect sample PDFs with English and Malayalam, then test browser download/share behavior without altering real ledgers.
