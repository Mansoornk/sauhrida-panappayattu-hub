# Advance monthly lucky-wheel setup

## What changes

- Add a cycle-level **Lottery Payattu Desks** choice: Desk 1 only, Desk 2 only, Desk 1 & 2, or None. October remains limited to its single Desk 1.
- Save that choice on the target month and synchronize its desk records, so the wheel creates one or two winners in the selected slots without manual duplicate setup.
- Allow the target month's draw date and India time to be earlier than its Payattu day, including the preceding month's Payattu day.
- Add a clear **Edit / Reset Draw Date & Time** action. Rescheduling rearms the one-minute phone alert; completed draws stay locked.
- Label the Draw page, homepage countdown and alert with the target month, selected desk slots and scheduled date/time.
- Preserve approved priority-desk reservations and existing contribution/winner history.

## Technical work

- Add and backfill `payatt_months.lottery_desk_slots`, with a constrained default.
- Add shared, tested desk-selection helpers and extend the Admin-only cycle save function to validate and synchronize desk slots.
- Update the cycle form and live-draw views; keep the existing per-minute alert job working from the rescheduled timestamp.
- Run the focused and full tests, check the preview build, and verify the Admin setup and member countdown in the browser without completing a real draw.
