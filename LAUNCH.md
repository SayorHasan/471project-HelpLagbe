# HelpLagbe launch checks

From the backend directory, after installing its regular dependencies, run the optional integration checks with an isolated database. The test helper downloads a MongoDB binary on first use. The script uses real Express routes, temporary users and simulated SMS and gateway replies.

```sh
npm install --no-save --package-lock=false mongodb-memory-server-core
node scripts/checkLaunch.cjs
npm test
```

## Service setup

Set credentials on the backend only. See [backend/.env.example](backend/.env.example).

- **Phone verification** uses Twilio Verify. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID. Customers and providers save a Bangladesh mobile number in My Profile, request an SMS and enter the received code. Verification is optional. Booking OTPs work independently without SMS.
- **Local payments** use SSLCOMMERZ hosted checkout for enabled channels such as bKash and Nagad. Set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD for the sandbox. Set SSLCOMMERZ_PUBLIC_URL to the public HTTPS backend origin and FRONTEND_URL to the web app origin. Allow form POSTs to /api/payments/local/return and /api/payments/local/return/ipn. Keep SSLCOMMERZ_LIVE=false for testing. Stripe and cash work independently.
- **Before launch**, test delivery on real phones and test both wallets with the merchant account. Check successful payment, cancellation, failure, resume, repeated callbacks and mismatched amounts. Ensure a pending online payment cannot also be collected as cash.

## Manual workflows

- Providers include their NID and professional certificate together in one application PDF. An administrator checks both items before approving. Review existing applications for missing documents and establish a privacy and retention policy before accepting real IDs.
- Booking Details supports mutually agreed time changes. Cancellation is free until completion.
- Customers can request one full refund per paid booking. Administrators approve or decline in Refunds & payouts. Record the refund reference only after returning the money externally.
- Providers can request one withdrawal per paid online booking in Earnings. Cash goes directly to the provider. Pending refunds block payout. Administrators enter the actual commission in BDT and record a transfer reference after sending the money. A refund after payout requires separate reconciliation. The original payment remains in history.
- The app tracks external transfers. It does not initiate bank transfers or gateway refunds.

## Operations dashboard

Choose a 7, 30 or 90 day window in Admin → Overview. Payments are grouped by receipt date and include confirmed cash. Refunds and commissions describe that payment cohort. Customer and provider counts are new registrations during the window. Coverage counts active approved providers listing each area. It does not guarantee an available appointment. Map circles use known area centres. Areas without centres appear in the list.

The support section lists the next ten open complaint deadlines and the oldest twenty pending appeals. Three or more cancellations by the same account in the window are flagged for review. These flags do not automatically suspend users. A suspended provider can sign in with their existing credentials to access the appeal form. An approved appeal restores account access. A declined appeal shows the decision on the next login attempt.

In Payment reconciliation, look up a booking ID or gateway reference and compare the recorded payment with a gateway statement. Enter the statement reference and amount in BDT to record the result in the admin audit log. This check does not move money or change payment status. Review discrepancies with the gateway before recording any refund or payout. Never enter a card number or payment credential.

Use Service catalogue and announcements to add, archive or restore options, or publish a workspace notice. Clear the notice by publishing a blank message. Archived names remain valid on historic records. Active workspaces refresh the catalogue on focus and periodically.

## Deployment checks

- Run `npm ci` in each app. Run `npm test` and the isolated launch check above in the backend. Run `npm run lint`, `npm run build` and `node --test test/earnings.test.js` in the frontend.
- Check existing Stripe checkout session and payment intent identifiers for duplicates before deploying the unique partial indexes. Resolve duplicates against gateway statements without deleting booking history. Verify the indexes were built in the target database.
- Monitor `/api/health/live` and `/api/health/ready`. Investigate repeated 503 responses, request latency and structured `http.error` events by request ID. Monitor the reminder worker and push delivery errors separately. An API process must stay running for the reminder timers.
- The isolated launch check serializes test collections to BSON and restores documents and indexes to a second disposable database. Separately restore an actual backup into an isolated staging environment with external delivery disabled. Verify booking counts, paid totals, access to protected uploads, indexes and recovery time before launch. Never point the drill at the live database.
- Serve the built frontend at the HTTPS origin root, including `/sw.js`, `/manifest.webmanifest` and the PNG icons. Exclude these paths from HTML fallback rewrites. The offline screen requires a reconnect for private data and payments.
- Optional push uses a dedicated VAPID pair. Run `npx web-push generate-vapid-keys` in the backend once, store the results in `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in the deployment secret store, and set `VAPID_SUBJECT` to a monitored mailto contact. Keep the private key off the frontend. Restart the API. In My Profile, enable push on a supported device, trigger a notification from another account, and verify opt-out and logout. Push contains a generic message. In-app notifications work without VAPID.

## Presentation accounts

Use a separate demo backend and database. Set `SKIP_EMAIL_VERIFICATION=true` on that backend and restart it. New registrations sign in immediately without sending a verification message. The registration limit is 20 attempts per IP per hour in demo mode. Existing unverified users can sign in with the correct password while the flag is enabled. Provider approval and account suspensions still apply.

For normal operation set `SKIP_EMAIL_VERIFICATION=false` or remove it and restart. The standard limit of five registration attempts per IP per hour returns. Accounts created in demo mode remain verified and issued sessions keep their normal lifetime. Keep the demo database separate from production.

## Admin workspace rollout

Deploy the API and frontend together. Sign in again to load current permissions. Review existing admins before giving staff access. Legacy admins without an assigned level retain Super Admin access. Newly promoted admins start in Support.

| Level | Responsibilities |
| --- | --- |
| Support | Investigate accounts, bookings, requests and complaints. |
| Operations | Support duties plus provider reviews, suspensions, appeals, matching and activity reports. |
| Finance | Investigate bookings and payment references, reconcile payments, handle refunds and withdrawals, and export financial reports. |
| Super Admin | All duties plus staff access, platform settings and audit logs. |

A Super Admin can search for another admin, open their account, choose a level and enter a reason. Changing access records an audit entry and invalidates the affected sessions. Keep at least one trusted Super Admin.

- Live Operations at `/admin/live` is available to Operations and Super Admins. It refreshes on Socket.IO signals and every 30 seconds while visible. Check the last update time if the connection drops.
- Online providers counts distinct active, approved accounts with connected sessions. Accepting work is the provider's preference. It does not guarantee a free time slot. An unavailable presence count appears as a dash.
- Past start time lists confirmed jobs whose scheduled start has passed. Upcoming lists the other confirmed jobs. Open requests and the top five areas include active requests with a future start.
- Needs Attention shows queues allowed by the signed-in role. Repeated cancellations means at least three cancellations by the same account in 30 days. Investigate before acting.
- Unmatched requests are active requests with a future start and zero quotations after two hours. The queue filter accepts 1–168 hours for that view only.
- Booking timelines use stored events. Detailed reschedule history starts with this release.
- Reports cover 7, 30 or 90 Dhaka calendar days including today. Registrations count current customers and providers by account creation date. Financial figures group refunds and commissions with the original payment date. This means earlier totals can change. Export CSV or PDF from Business reports.

## Customer and provider features

- Price estimates appear after a customer selects a category and area. The suggested per-visit budget uses the median of up to 50 recent completed jobs when at least three exist. Otherwise it uses up to 50 matching approved providers’ per-job rates. No sample means no estimate. The accepted quotation sets the actual price.
- Providers manage Basic, Standard and Premium packages under My Profile. Save Profile publishes them. Each service category can have one of each tier, up to 30 packages total. Customers can request a package from the public profile. The request keeps a copy of the offered terms.
- Repeat service creates 2–8 weekly or fortnightly requests together, using the same Dhaka time and budget per visit. Urgent jobs are one-off. Customers approve each visit independently. Editing or cancelling one visit leaves the others unchanged. There is no automatic charge or guaranteed reservation.
- Both parties can add up to 20 shared statements in total to an open booking complaint. Admins with case access use Dispute Center to compare statements, inspect booking evidence, assign a reviewer and record a resolution. Financial actions keep their separate permission checks.
- The theme switch stores a browser preference. Workspace guide progress is saved per account and role on that device. Use Workspace guide on Overview to repeat a dismissed tour.
