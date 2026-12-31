# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Admin workspace overview

The overview cards link to the user, provider verification, booking, and complaint queues. Verified Pros opens the user queue filtered to active, approved providers; Completed Bookings opens the booking queue filtered to completed jobs. Active Requests links to the booking queue because there is no separate admin request queue.

Provider Verification and Complaints show live sidebar badges for active pending providers and unresolved complaints (open or in review). Admin mutations and realtime changes use `refreshWorkspaceState()` to refresh both the overview and sidebar counts.

The User Queue supports searching by name, email, phone or IP and filtering by active, suspended or flagged risk. Customers and providers can be suspended or unsuspended from that queue; suspension requires a reason and is recorded in the Audit Log. The existing provider suspension endpoint remains available; the generic endpoint is `PATCH /api/admin/users/:userId/suspension`.

Registration hard-blocks email aliases, normalized phone numbers and device tokens linked to suspended accounts. A shared IP only flags the account for review when it matches a suspension from the last 30 days. Run `npm --prefix backend run migrate` when upgrading an existing database to backfill normalized identities and existing suspended accounts.

Complaint cases use critical (2-hour), high (6-hour), and standard (24-hour) SLAs. Booking disputes hold payout status, preserve immutable booking/chat evidence, and support private complainant/reported-user channels plus admin-only notes. Admins can view evidence, record structured verdicts, issue warning strikes, and apply the existing suspension blacklist from the case. New case endpoints are additive: `GET/POST /api/complaints/:complaintId/messages`, `GET /api/complaints/:complaintId/evidence/:fileId`, and `POST /api/complaints/:complaintId/enforce`.
