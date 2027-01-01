# HelpLagbe · Project handbook

HelpLagbe connects customers in Dhaka with local service providers. A customer posts a job or chooses a professional. Providers quote a price. Accepting a quote creates a booking. The two parties coordinate the visit, verify the work and record payment. Administrators review applications, investigate issues and manage the marketplace.

**New here?** Start with [Run your own copy](#run-your-own-copy), then [Create and transfer admin access](#create-and-transfer-admin-access). Follow [Your first complete booking](#your-first-complete-booking) to see how the screens fit together. No existing HelpLagbe account or access to the original owner's hosting is needed.

| I want to… | Go to |
|---|---|
| Install, start, stop or restart the app | [Local setup](#run-your-own-copy) |
| Create a Super Admin or hand over control | [Admin accounts](#create-and-transfer-admin-access) |
| Learn the workflow with three test accounts | [Practice booking](#your-first-complete-booking) |
| Manage my account, language, alerts and chat | [Shared controls](#shared-controls) |
| Request a service, compare offers or book again | [Customer workspace](#customer-workspace) |
| Get approved, find work or withdraw earnings | [Provider workspace](#provider-workspace) |
| Operate the site, review documents or resolve cases | [Admin workspace](#admin-workspace) |
| Understand money, OTPs and booking changes | [Booking and payment rules](#booking-and-payment-rules) |
| Connect email, maps, SMS, payments or push | [Optional integrations](#optional-integrations) |
| Change code, add features or test a change | [Developer guide](#developer-guide) |
| Host my own version | [Deployment](#deployment) |
| Diagnose a problem | [Troubleshooting](#troubleshooting) |

## Run your own copy

The project has **two Node applications and one database**. The browser loads the React frontend from Vite on port 5173. The frontend calls Express on port 3000. Express reads MongoDB and sends live updates through Socket.IO. Keep both terminals and the database running.

### 1. Get the files and tools

- Install [Node.js](https://nodejs.org/) with npm. The clean installation was checked with Node 22.17.1 and npm 10.9.2. Check with `node -v` and `npm -v`.
- Use [Git](https://git-scm.com/) for version history, or open [the project](https://github.com/SayorHasan/471project-HelpLagbe) and choose **Code → Download ZIP**. Extract the ZIP before opening it in an editor.
- You need a MongoDB connection that supports transactions. Use a separate development database. A plain standalone `mongod` can let you sign in and then fail when you accept a quote or save a request.
- Use a modern browser and a code editor such as VS Code. In VS Code, **File → Open Folder** should show `backend` and `frontend` next to one another.

If using Git, open a terminal where you keep projects and run the following. Skip this block if you extracted the ZIP.

```sh
git clone https://github.com/SayorHasan/471project-HelpLagbe.git
cd 471project-HelpLagbe
```

In this guide, **project root** means the folder containing this README. Each new terminal starts at that root unless stated otherwise. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm`. There is no root install command.

### 2. Choose one database

**Option A · MongoDB Atlas.** Create your own development cluster in [Atlas](https://cloud.mongodb.com/). Create a database user with access to your development database, allow your current IP in Network Access and copy the Node driver connection string. Replace the placeholders with your database credentials. URL-encode special characters in the password. Put `helplagbe_dev` between the hostname slash and the question mark. Keep the host and query options provided by Atlas. Your Atlas website login and the database user's password are separate.

**Option B · Local MongoDB.** Install MongoDB Community Server and MongoDB Shell. For a new, isolated single-node replica set, run the following from the root in a dedicated terminal. This uses a separate port and a data directory in your home folder. Leave this terminal running. English commands below use PowerShell.

```powershell
$database = Join-Path $HOME "helplagbe-dev-data"
New-Item -ItemType Directory -Force -Path $database
mongod --dbpath $database --bind_ip 127.0.0.1 --port 27018 --replSet rs0
```

On macOS or Linux the equivalent is:

```sh
mkdir -p "$HOME/helplagbe-dev-data"
mongod --dbpath "$HOME/helplagbe-dev-data" --bind_ip 127.0.0.1 --port 27018 --replSet rs0
```

In another terminal, initialize that **new** database once. Wait a few seconds and check that the second command returns `true`. On subsequent starts, run only the `mongod` command with the same data directory and options.

```sh
mongosh "mongodb://127.0.0.1:27018" --eval 'rs.initiate()'
mongosh "mongodb://127.0.0.1:27018" --eval 'db.hello().isWritablePrimary'
```

This example is for a private, loopback-only development machine. Keep it off public networks. For either option, a fresh database starts with no project users, jobs or payment history. You do not need a database dump.

### 3. Install and configure the backend

In terminal A, run:

```sh
cd backend
npm ci
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Copy the generated string into your local `JWT_SECRET`. In the editor, duplicate [backend/.env.example](backend/.env.example) as `backend/.env`. If an environment file already exists, edit it in place. Make sure your editor has not added `.txt`. Set each key once. These are example values for an isolated local demonstration.

```dotenv
NODE_ENV=development
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27018/helplagbe_dev?replicaSet=rs0
FRONTEND_URL=http://localhost:5173
CLIENT_URL=http://localhost:5173
JWT_SECRET=replace_with_the_generated_string
JWT_EXPIRES_IN=1h
AUTH_COOKIE_SAME_SITE=lax
AUTH_COOKIE_DOMAIN=
TRUST_PROXY_HOPS=0
SKIP_EMAIL_VERIFICATION=true
ADMIN_NAME="Demo Owner"
ADMIN_EMAIL=owner@example.test
ADMIN_PASSWORD="replace_with_a_unique_private_password"
```

- For Atlas, replace only the example `MONGODB_URI` with your own complete URI.
- Replace both placeholder secrets. Keep the signing secret separate from the administrator password. Quote values containing spaces or `#`. Never paste real environment files, identity documents or payment keys into a commit, screenshot or support ticket.
- Leave unused integration keys empty. The local example uses the development email bypass so you can practice with fictional addresses. Use real email delivery and `SKIP_EMAIL_VERIFICATION=false` on a public instance. Only the exact lowercase value `true` enables the bypass. It applies to the whole backend, including unverified logins. Turning it off later does not undo previously auto-verified accounts.
- The bypass does not approve providers, verify a phone, disable request limits or provide password-reset email. For a non-demo installation, configure email before registering users.

### 4. Create the first administrator and start the server

In terminal A, still in `backend`:

```sh
npm run create-admin
npm run dev
```

Look for `Admin account created successfully.` and a database connection log. Once the account works, remove the three `ADMIN_*` values from the environment file and store the credentials privately. Those values are needed by the creation script only. Restart the server after editing environment settings.

Open [API health](http://localhost:3000/api/health) and [API readiness](http://localhost:3000/api/health/ready). The first should report `alive`, the second `ready`. Readiness checks the database and signing secret. Try a real booking to verify transactions.

### 5. Start the frontend

In terminal B, from the root:

```sh
cd frontend
npm ci
npm run dev
```

[frontend/.env.example](frontend/.env.example) describes the development defaults. For the ports above you can leave the defaults alone. If overriding them, put these public values in `frontend/.env.local` before starting Vite.

```dotenv
VITE_API_URL=http://localhost:3000/api
VITE_API_ORIGIN=http://localhost:3000
```

Open [HelpLagbe](http://localhost:5173/) and use [Log in](http://localhost:5173/login) with the email and password you chose. The first admin should land at `/admin/dashboard`. Use `localhost` consistently in the browser. If Vite chose port 5174, free 5173 or update both backend origins and restart the API.

**Later runs.** Start your database, run `npm run dev` in `backend` and `frontend` separately, then open the site. Stop each process with Ctrl+C. Accounts persist in MongoDB. Reinstall with `npm ci` in a package when its lockfile changes. Running the admin script every time is unnecessary.

## Create and transfer admin access

There are two separate decisions. **Account role** chooses the workspace. **Admin level** chooses which administrative actions an administrator can perform. The server checks both. Changing which links appear in the sidebar does not grant access.

| Account or level | What the person can do |
|---|---|
| Customer | Post requests, accept quotes, manage bookings, pay, review and open cases. |
| Provider | Apply, set up a profile and schedule, quote eligible jobs after approval, perform work and track earnings. |
| Support admin | Investigate accounts and bookings, review requests, handle complaints and disputes. |
| Operations admin | Support work plus provider verification, suspension and appeals, live operations, matching and nonfinancial reporting. |
| Finance admin | Investigate bookings, look up payment references, reconcile payments, handle refunds and withdrawals and access financial reports. Finance does not grant general user or case management. |
| Super Admin | All permissions, including staff access changes, the audit log, service catalogue and announcements. |

### Create the first or a recovery Super Admin

Run `npm run create-admin` in `backend` against the intended database, using a **new email** and the three `ADMIN_*` variables above. The script requires at least eight password characters. It hashes the password and creates an active administrator. The current permissions code treats an administrator without an explicit level as `super` for backward compatibility. Review legacy accounts before launch. The script now sets the level explicitly and defaults to Super Admin.

For multiple staff accounts, check `MONGODB_URI` first. Set a fresh `ADMIN_NAME`, `ADMIN_EMAIL` and unique private `ADMIN_PASSWORD` in `backend/.env` for **each** account. From the backend directory run only the command for that person's level.

| Command | Typical responsibilities |
|---|---|
| `npm run create-admin -- support` | Customer cases and investigations |
| `npm run create-admin -- operations` | Provider verification and live operations |
| `npm run create-admin -- finance` | Refunds, withdrawals and reconciliation |
| `npm run create-admin -- super` | Full access including permissions, coupons and platform controls |

Remove bootstrap credentials after setup. Use separate browser profiles to test several accounts simultaneously. Tabs in one profile share the session.

If the email already belongs to an administrator, the script exits without changing its level or password. If it belongs to a customer or provider, the script refuses the duplicate. Changing `ADMIN_PASSWORD` and rerunning the script does not reset a password. For a lost login, use Forgot Password with working email. If locked out of an instance you own, bootstrap a separate recovery account, review the old account and remove unnecessary privileges afterward.

### Give another person admin access

1. Have the person register a dedicated customer account with their own email and finish verification. Prefer a separate staff account so their personal bookings remain accessible in their usual workspace.
2. As a Super Admin open **User Queue** (`/admin/users`). Match the email and user ID. Use the Customer filter and pagination as needed.
3. Choose **Change role → Administrator**, enter a reason such as “Joining the customer support team”, and confirm. A newly promoted admin starts at **Support**.
4. For a different level, open **Global Search** (`/admin/search`), search the full email or account ID and open the account. Under **Admin permissions**, choose `support`, `operations`, `finance` or `super`. Enter a reason of 5–500 characters, choose **Save permissions** and confirm the sign-out.
5. The affected person signs in again. Ask them to confirm the expected pages appear. Check **Audit Log** for the role and access changes. To change an existing admin's level, start at step 4.

### Transfer control without locking yourself out

| Order | Person | Action |
|---|---|---|
| 1 | Current owner A | Create or promote B, then give B the `super` level. |
| 2 | New owner B | Sign in separately. Open User Queue, Audit Log and the admin permissions panel for A. Verify access before changing A. |
| 3 | New owner B | To retain A as staff, change A's admin level. To remove admin access, choose A in User Queue and change the account role to Customer or an eligible Provider. |
| 4 | New owner B | Check the audit entries and have A verify the new login. Review hosting and database access separately. |

You cannot change your own role or admin level. Keep at least one verified working Super Admin. A role change ends current sessions and changes workspace access. It does not transfer bookings, earnings, files, GitHub ownership, Atlas access, Render services or Vercel projects. Resolve active work before repurposing an account. Only a previously approved provider can be assigned Provider directly. A new professional should use provider registration and document review.

## Your first complete booking

Use three separate browser profiles for the admin, customer and provider. Two tabs in one profile share login cookies. Use fictional details and a sample PDF in a private demo.

1. **Provider.** Register as a service provider. Choose Cleaning and Badda, add skills and experience, and upload the application document. Use a different email from the owner.
2. **Admin.** Open **Provider Verification**, inspect the application, then approve it. A normal application should include the national ID and professional certificate together in a single PDF. Never use someone else's real ID for a demo.
3. **Provider.** Open **My Profile**, check the category and area, set your approximate service pin and save. In **My Schedule**, set the selected weekday to working, for example 09:00–18:00. Save Schedule. Set Online and save job preferences separately. For the first test set radius, buffer and daily limit to zero. Choose a day without a holiday or unavailable period.
4. **Customer.** Create a Cleaning request for Badda on that weekday at a future Dhaka time within those hours. Drop a pin, confirm the address and area, enter a description and choose 60 minutes. Submit a single visit.
5. **Provider.** Open **Find Requests**, select the job and submit a quote with price, scope and duration. Check **My Quotations**.
6. **Customer.** Open **My Requests**, view quotations and accept the offer. Both users should now see the same booking ID under **My Bookings**. Record it for troubleshooting.
7. **Provider and customer.** Follow the arrival, start code, work photos, review and completion steps below. For an early demo use the early-start request and customer approval if available.
8. **Customer and provider.** Practice with cash in the test database. The customer selects cash. The provider confirms receipt. Check the paid status, invoice, receipt, review and provider earnings.
9. **Admin.** Search the booking ID. Review the timeline and compare it with the participants' screens. A completed job leaves the live In progress queue. Open Service History to find it again.

## Shared controls

- **Registration and access.** Use `/register` for Customer or Service provider. Provider registration has personal details, services and skills, then experience and verification. Email verification and provider approval are independent. If required, open the verification link or use `/verify-email` to resend. `/forgot-password` sends a one-time link to `/reset-password`. The reset page needs the token from the link.
- **Preferences.** Use the moon or sun button to change theme and the বাংলা or English button to change language. Check the mobile menu if the buttons are hidden. The Overview guide links to tasks for your role. Next, Back, Finish and Dismiss control it. Select Workspace guide to reopen it. Preferences are stored in the browser.
- **Profile.** Save contact changes and upload or remove your profile photo. Check your new inbox if an email change requires verification. Customer and provider profiles show mobile verification when configured. Save a Bangladeshi mobile number first, request the SMS, enter the received digits and choose Verify.
- **Notifications.** Opening the bell leaves unread items untouched. Select an item to read it and open its destination. Mark all as read keeps the list. Clear notifications removes entries. Push notifications are a separate browser opt-in under My Profile when supported and configured.
- **Communication.** Open Messages for conversations. From a booking use Open full workspace for its job-specific conversation and image sharing. Check the booking ID before adding private material. The booking room is intended for confirmed and in-progress work.
- **History and help.** Use My Bookings for current work, Service History for earlier jobs and Report Problem to open a preselected complaint. Complaints also supports non-booking issues. Search bookings by name, service or ID, choose a status filter, then check the selected summary. Change the booking if necessary before submitting.
- **Mobile.** Use the browser's install or Add to Home Screen option when offered. Offline fallback cannot save bookings or process payments. Reconnect and check current state before retrying a submission.

## Customer workspace

| Goal | Steps and result |
|---|---|
| Compare professionals | Search on the home page or `/professionals` by service and area. Open a profile to inspect coverage, rates, portfolio, reviews and packages. Save favourites from profiles and manage them under My Profile. |
| Post an open job | From Overview choose Find a Service or open `/customer/requests/new`. Enter a title, category, description, map location, preferred Dhaka time and duration. Add an optional budget and reference images. Submit, then check My Requests. |
| Choose a location | Click the map, drag the marker, pick a search result or allow current location. Confirm the suggested area. Use the manual selection or custom area option where appropriate. Save the pin as Home, Office or Family to reuse it. Replacing a slot changes its saved address. |
| Estimate the budget | Pick a category and area. Use estimate fills the budget, which you can edit. The local median uses up to 50 recent completed jobs when at least three exist. Otherwise it uses up to 50 approved providers' listed per-job rates. With no sample, leave it blank or set your own. |
| Request one provider | Choose a professional or a Basic, Standard or Premium package on their profile. Check the recipient, price, duration and scope. A direct request goes only to that provider. Editing the price or duration can turn a package into a custom request. A quote is required unless the customer confirms an eligible instant package. |
| Request urgent service | Select Urgent repair for a one-time job. Urgency flags the job for providers. It does not guarantee immediate attendance. |
| Repeat a service | Choose Weekly or Every two weeks, then 2–8 total visits. Review the preview dates. Submission creates separate requests together at the same Dhaka time. The budget applies per visit. Accept each quote separately. There is no automatic charge. Editing or cancelling one visit leaves the others intact. |
| Compare offers | In My Requests open quotations. Compare price, duration, scope, warranty, provider rating and availability. Use counteroffer or decline where available. Confirm the correct provider before accepting. Check My Bookings afterward. |
| Correct a request | Edit an active request before hiring. Read the warning about invalidating existing quotes if key details change. For an accepted job, use booking actions rather than editing the original request. |
| After service | Check the work, complete payment, download documents and leave a review. Book again starts a new request. If warranty coverage is still active, Request warranty support opens a related complaint. |

## Provider workspace

1. **Overview** shows application status, performance, profile completion and matching opportunities. If pending, wait for admin review. If rejected, read the reason and contact support about correcting your application. The online switch controls new matches. Existing appointments remain active.
2. **My Profile** sets skills, experience, categories, areas, approximate public service pin and rates. Use an approximate business location suitable for public display. Add portfolio images and captions using the portfolio controls. Save Profile for changes to profile fields.
3. **Packages.** Select a service category, then Add package. Enter a tier, whole-taka price, duration and included work. Save Profile to publish. Each category supports Basic, Standard and Premium once each, up to 30 packages in total. Remove affected packages before removing a category. Verify the public listing. Existing requests retain their selected terms.
4. **My Schedule.** Configure weekly hours, holidays and unavailable periods, then use Save Schedule. Travel radius, buffer between jobs and daily limit have a separate Save job preferences button. Zero disables an individual limit. Radius depends on the public pin. Use the month picker and booking list to inspect work. Grey dates are days off, dots indicate blocked periods and red counts indicate bookings.
5. **Find Requests.** Check category, area, proposed time, description, attachments, urgency and package or visit information. Open the quote form, enter a price, duration, proposal and applicable warranty. Save frequently used offers as named templates. Applying a template fills in the form. Review the values before submitting.
6. **My Quotations.** Review the offer status and any counteroffer. Follow the actions available on that offer. Once accepted, use My Bookings. Do not travel for an unaccepted quote.
7. **My Bookings and Service History.** Open the booking, confirm the address, coordinate in chat and follow the visit sequence below. Pay attention to any pending reschedule or early-start decision.
8. **Earnings.** Click a month or switch between three and six months. Use the search and payment filters to locate a transaction, then open its booking. Today and monthly earnings exclude refunds. The monthly chart shows payments before refunds. The available balance is eligible online payments before commission. Check the actual payout record for the net amount received.
9. **Review Insights** summarizes customer feedback. Check individual reviews alongside any automated analysis. Use Complaints for issues requiring admin review.

**Why a provider may not see a job.** Verify active status and approval, category and area overlap, future start, working hours, online setting, radius, holidays, blocked periods, buffer, daily limit and conflicts. A direct request is private to its recipient. Previously quoted and direct requests can remain visible even if new alerts would be suppressed. The customer recommendation shortlist is a separate ranking. It considers skills, distance, rating, completion, response time and budget, with room for a newcomer. Changing the profile or schedule can surface existing open matches.

## Booking and payment rules

### From confirmed to completed

| Stage | Who acts | What to do |
|---|---|---|
| Confirmed | Both | Check the agreed amount, time, service address and booking ID. The reminder job looks for confirmed starts in the next hour. |
| Change of plans | Either party | Propose a new time from Booking Details. The other party accepts or declines. Check the saved time after the decision. An early-start request is a separate approval. |
| Cancellation | Eligible participant | Open the cancellation dialog, read the displayed policy, supply the reason and confirm. The current policy allows free cancellation before completion. For completed work, use the complaints or refund path. |
| Travel | Provider | Choose On the way, then Arrived at the location. This is a status update, not continuous GPS tracking. |
| Start | Both | At the agreed time or after early-start approval, the customer displays the start code. The provider enters the six digits or scans the QR code where available. Verify that the status changes to In progress. |
| Work evidence | Provider | Add before and after photos. Add completion notes and at least one after photo. Choose Submit for customer review. |
| Review | Customer | Check notes and images. Report a problem if the work is incomplete. Share the completion code only when satisfied. |
| Complete | Provider | Verify the customer's completion code for this booking. Both sides should see Completed. Payment status is recorded separately. |

**Three different verification mechanisms.** Email links verify an account address. Twilio SMS verifies a phone. In-app job codes verify a booking stage and work without Twilio or Mailtrap. A job code lasts five minutes, includes leading zeroes and locks after five incorrect attempts. If it fails, match the booking ID, check the stage, regenerate once on the customer's device and use only the newest code. Never put codes in tickets or screenshots.

### Pay, refund and withdraw

| Action | Procedure |
|---|---|
| Cash | Customer selects cash after completion. Provider checks actual receipt and confirms received or not received. Only confirmed cash counts as paid. |
| Card | Customer opens checkout. On return, check booking payment status. If pending, use the payment refresh action and verify the gateway record before retrying. |
| Local wallets | Use hosted SSLCOMMERZ checkout when enabled. Available bKash or Nagad options depend on the merchant account. Do not collect cash while an online attempt is unresolved. |
| Documents | From the completed booking download the invoice for agreed charges. A paid booking also offers a receipt for amount, date, method and available reference. A fully refunded receipt shows the original payment and refund. |
| Refund | Customer requests a full refund on the paid job and supplies a reason. Finance reviews it, approves or declines, returns the money separately when approved, then records the actual reference. |
| Withdrawal | Provider opens Earnings → Withdrawals and refunds and requests withdrawal for an eligible paid online job. Finance checks the commission, sends the payment externally and records the transfer reference. Cash is already held by the provider. |

The application records external transfers. Clicking a record button does **not** send money. A pending refund can block payout. Reconcile any refund after an earlier payout separately. Preserve the original payment and reference when investigating discrepancies.

## Admin workspace

Start at `/admin/dashboard`. The sidebar is permission-specific. Missing screens can be expected for your level. For changing access see [Admin accounts](#create-and-transfer-admin-access).

| Screen | Daily procedure |
|---|---|
| Overview | Select the reporting window. Check growth, payments, demand map, popular services, cancellations, coverage, complaint deadlines and flagged accounts. Coverage counts providers serving an area, not free appointments. |
| Live Operations | Select In progress, Past start time, Upcoming, Open requests or Online providers. Open a record to investigate. A confirmed job past start is a reason to check, not proof of misconduct. Two tabs from one provider count once. Accepting work is a separate preference. Watch the last update time and connection status. |
| Global Search | Enter at least two characters. Search by service, name, phone, email, full record ID or an authorized payment reference. Open the matching person, booking or case. |
| Needs Attention | Work through the permitted queues for overdue complaints, verification, unmatched requests, appeals, repeated cancellations, refunds, withdrawals and payment discrepancies. Investigate before suspending anyone. |
| Unmatched Requests | Review future active requests that have received no quotes after two hours. Adjust the waiting filter for this view. Inspect category, location and supply before contacting anyone. |
| Provider Verification | Open the pending application, inspect the submitted document, check identity and qualifications, and approve or reject with the required reason. Use sample documents during testing. |
| User Queue | Filter by role, open the account and review activity. Use Change role for workspace changes. Authorized staff can suspend a provider with a documented reason. An affected provider can submit an appeal after attempting login. Review it under Overview → Suspension appeals. |
| Booking Queue | Filter by status and open the booking timeline. Compare the request, offer, schedule changes, arrival, completion evidence, complaints, reviews and payment record where permitted. Older records may lack individual event timestamps. |
| Complaints | Handle general and booking-related issues. Assign a reviewer, move the case into review and record a resolution outcome before closing or rejecting it. Choose a participant to issue a formal warning, suspend their account or lift an existing suspension; enter a reason for each action. Only the affected participant sees the enforcement details, including live updates. Watch the 24-hour target. |
| Dispute Center | Open `/admin/disputes` for booking-linked cases. Compare both sides and open the booking evidence. Review the price, photos and timeline. Record a reasoned decision. Any refund still needs the financial workflow. |
| Refunds & payouts | Verify the booking and recorded payment, then follow the refund or withdrawal procedure above. Use Overview → Payment reconciliation to compare a booking or reference to the external statement and record the finding. |
| Business Reports | Choose 7, 30 or 90 days and export CSV or PDF. Dhaka calendar days include today. Finance and Super Admin can see monetary columns. Refunds and commissions are grouped with the original payment date, so earlier totals can change. |
| Audit Log | Check who changed an account, access level or operational record, when, which object was affected and the stated reason. Avoid including credentials in notes. |

### Handle a disputed booking

1. Either participant opens Report Problem on the booking or selects the booking in Complaints. Enter type, subject and a specific description.
2. Both participants can use **Add statement** while the case is open or in review. Statements are visible to both participants and support. The current limit is 20 statements per case and 1,000 characters per statement. Use booking evidence for work photos. Keep private credentials out of replies.
3. The reviewer checks the Dispute Center, compares statements, opens the linked investigation and records the decision. A closed case stops accepting new statements. Verify the outcome is visible to the participants.

### Change services, areas and announcements without editing code

As Super Admin open **Overview → Service catalogue and announcements**. Add the new name in the correct list. Use an existing item's control to archive or restore it. Archiving preserves historical data. Allow the catalogue to refresh and test a new request. For a new geographic area, also add map aliases and coordinates in code if you want automatic pin detection. Enter an announcement and choose **Publish or clear**. Save an empty notice to remove it.

## Optional integrations

You can demonstrate the main booking flow with a transaction-capable database, the local demo email setting and cash. Internet access is needed for map tiles and address lookup. Hosted services need their own accounts and credentials. Use [backend/.env.example](backend/.env.example) as the starting point and [LAUNCH.md](LAUNCH.md) for operational checks.

| Feature | Setup and verification |
|---|---|
| Mailtrap email | The included sender uses the Mailtrap API. Set `MAILTRAP_API_TOKEN`, `MAILTRAP_FROM_EMAIL` and `MAILTRAP_FROM_NAME`. Use an authorized sender and supported recipient. Turn off the bypass and test registration, resend and password reset. Check the domain in each emailed link. |
| Twilio Verify | Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SERVICE_SID`. Test a permitted number in My Profile. Provider restrictions and SMS charges may apply. |
| Stripe | Set `STRIPE_SECRET_KEY` and the corresponding `STRIPE_WEBHOOK_SECRET`. Use test credentials first. Configure the endpoint `/api/payments/webhook` on your public API. Verify successful checkout, a cancelled attempt and duplicate delivery. Keep the raw webhook body intact. |
| SSLCOMMERZ | Set `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_PUBLIC_URL` and `SSLCOMMERZ_LIVE=false` for sandbox tests. The public URL is the HTTPS backend origin without `/api`. Allow POST callbacks at `/api/payments/local/return` and `/api/payments/local/return/ipn`. |
| Maps | Leaflet uses OpenStreetMap and the API's Nominatim service. Set `NOMINATIM_USER_AGENT` to identify your deployment. Test address search, Bengali names, manual corrections, a dragged pin and location permission. GPS requires browser permission and a secure context such as HTTPS or localhost. |
| Sentiment analysis | Configure `HF_SPACE_URL` and, if needed, `HF_TOKEN` on the backend. Inspect [the sentiment route](backend/src/routes/sentimentRoutes.js) for the expected response. Verify review insights with sample feedback. |
| Browser push | Generate a dedicated key pair with `npx web-push generate-vapid-keys`. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` on the server. Use a monitored `mailto:` contact. Restart, enable browser notifications on a profile and test from a second account. |
| Socket.IO across instances | A single API can use the memory adapter. Set `REDIS_URL` for shared Socket.IO delivery across multiple API instances. Ensure the hosting proxy supports the `/socket.io/` connection. Verify a booking update across two browsers. |

## Developer guide

### Find the code for a feature

Start from the route in [App.jsx](frontend/src/App.jsx). Find the component, follow the service call, find its `/api` mount in [app.js](backend/src/app.js), then read the route's middleware, controller, data model and tests. For example, the browser page `/admin/live` calls `GET /api/admin/desk/live`. The page path and API path serve different purposes.

| Change | Files to open first |
|---|---|
| First page, search, navigation | [Home](frontend/src/pages/Home.jsx), [home components](frontend/src/components/home), [Navbar](frontend/src/components/common/Navbar.jsx), [home styles](frontend/src/home.css) |
| Shared colors, typography and dark mode | [Theme](frontend/src/styles/theme.css), [feature styles](frontend/src/styles/features.css), [night colors](frontend/nightColors.js), [Vite configuration](frontend/vite.config.js) |
| Bangla text and onboarding | [Language](frontend/src/Language.jsx), [translations](frontend/src/bn.json), [preferences and guide](frontend/src/components/Preferences.jsx) |
| Sidebar, route access, badges and notifications | [DashboardLayout](frontend/src/layouts/DashboardLayout.jsx), [ProtectedRoute](frontend/src/layouts/ProtectedRoute.jsx), [NotificationPopover](frontend/src/layouts/NotificationPopover.jsx), [AuthContext](frontend/src/context/AuthContext.jsx) |
| Login and registration | [Login](frontend/src/pages/Login.jsx), [Register](frontend/src/pages/Register.jsx), [account styles](frontend/src/pages/auth.css), [auth controller](backend/src/controllers/authController.js), [User](backend/src/models/User.js) |
| Admin permissions and account changes | [Server grants](backend/src/utils/adminAccess.js), [admin routes](backend/src/routes/adminRoutes.js), [admin controller](backend/src/controllers/adminController.js), [frontend page rules](frontend/src/utils/adminAccess.js), [user queue](frontend/src/pages/admin/Queues.jsx) |
| Live operations, investigations and reports | [Live Operations](frontend/src/pages/admin/LiveOperations.jsx), [Desk](frontend/src/pages/admin/Desk.jsx), [desk API](backend/src/routes/adminDesk.js), [operations API](backend/src/routes/operations.js) |
| Profiles, provider packages and public listing | [Provider profile](frontend/src/pages/provider/Profile.jsx), [profile controller](backend/src/controllers/profileController.js), [professional details](frontend/src/pages/ProfessionalProfile.jsx), [public API](backend/src/controllers/professionalController.js) |
| Map matching, saved pins, favourites and estimates | [Location picker](frontend/src/components/customer/LocationPicker.jsx), [area detection](frontend/src/utils/detectServiceArea.js), [customer tools](frontend/src/components/customer/CustomerTools.jsx), [tools API](backend/src/routes/customerTools.js) |
| Request creation and repeats | [CreateRequest](frontend/src/pages/customer/CreateRequest.jsx), [request API client](frontend/src/services/serviceRequestService.js), [request controller](backend/src/controllers/serviceRequestController.js), [ServiceRequest](backend/src/models/ServiceRequest.js) |
| Category lists and matching | [Catalogue](backend/src/services/catalogue.js), [service options](backend/src/utils/serviceOptions.js), [matching rules](backend/src/utils/jobFit.js), [feed](backend/src/utils/marketplaceRequests.js), [opportunity sync](backend/src/services/syncProviderOpportunities.js) |
| Schedule, calendar and reusable quotes | [Schedule](frontend/src/pages/provider/Schedule.jsx), [provider tools](frontend/src/pages/provider/ProviderTools.jsx), [availability routes](backend/src/routes/availabilityRoutes.js), [time conversion](frontend/src/utils/timezone.js) |
| Offers, counteroffers and acceptance | [FindRequests](frontend/src/pages/provider/FindRequests.jsx), [RequestQuotations](frontend/src/pages/customer/RequestQuotations.jsx), [quotation controller](backend/src/controllers/quotationController.js), [booking controller](backend/src/controllers/bookingController.js) |
| Booking stages, codes, evidence and chat | [Booking screens](frontend/src/pages/booking), [booking actions](backend/src/controllers/bookingActions.js), [job codes](backend/src/utils/jobCode.js), [workspace routes](backend/src/routes/workspaceRoutes.js), [Booking](backend/src/models/Booking.js) |
| Money and PDF documents | [Payment controller](backend/src/controllers/paymentController.js), [finance routes](backend/src/routes/financeRoutes.js), [earnings calculations](frontend/src/pages/provider/earningsSummary.js), [invoice and receipt](frontend/src/pages/booking/BookingTools.jsx) |
| Complaints and disputes | [Participant cases](frontend/src/pages/complaints/MyComplaints.jsx), [admin cases](frontend/src/pages/admin/Complaints.jsx), [complaint controller](backend/src/controllers/complaintController.js), [Complaint](backend/src/models/Complaint.js) |
| API address, cookies, sockets and background work | [Axios](frontend/src/services/api.js), [auth cookies](backend/src/utils/authCookies.js), [socket server](backend/src/realtime.js), [socket client](frontend/src/context/RealtimeProvider.jsx), [server startup](backend/server.js) |

### Make a change without losing work

1. If you cloned the repository, check `git status`, then use `git switch -c feature/my-change`. With a ZIP, keep a backup or initialize your own repository first. A clone points to the original remote. Check `git remote -v` before publishing anything.
2. Run both development servers. Change one feature at a time. Vite updates the browser during development. Nodemon restarts the API when backend source changes. Restart explicitly after environment changes.
3. **Example · wording.** Find the visible phrase in the JSX. Use the existing `T` component and add the identical English key to `frontend/src/bn.json`. Test both languages at 375px and desktop width.
4. **Example · new area.** Use the admin catalogue for the active name. Add Bengali and English aliases and map coordinates in the detection utility. Check server area matching and update the location tests. Verify that a manual choice stays selected.
5. **Example · new booking field.** Update the form and API payload, server field whitelist and validation, model and response. Handle old records without the field. If the value should be visible to providers, check Find Requests. If it changes eligibility, update matching and notifications. Add a test for invalid input and another for unauthorized access.
6. **Example · new admin screen.** Add the permission and server middleware, register the React route, add its page rule and menu item, then test both an allowed and a denied role. Keep private fields out of responses. A hidden button is insufficient protection.
7. Review `git diff` and `git diff --check`. Stage only intended files. Keep real `.env` files, uploads, private documents, dependency folders, backups and generated builds out of commits.

### Test the change

Run each block from a new terminal at the project root. Use a disposable development environment. Do not point tests at production services.

```sh
cd backend
npm test
```

```sh
cd frontend
node --test
npm run lint
npm run build
```

For the integration exercise, run the following in a separate development copy. It starts an isolated MongoDB replica set, uses simulated gateways and checks real API and Socket.IO workflows. The first run needs network access for the MongoDB binary and permission to open local ports.

```sh
cd backend
npm install --no-save --package-lock=false mongodb-memory-server-core
node scripts/checkLaunch.cjs
```

Expect `Launch workflow checks passed.` Review the actual failure if a command exits early. The exercise does not verify real email, SMS, wallet settlement or a production backup. Run the [practice booking](#your-first-complete-booking) after changes to payments, matching or booking stages.

### Understand the running system

- Requests are generally `active`, `hired` or `cancelled`. A request can receive several quotes. A confirmed booking tracks the chosen customer, provider, service, amount and schedule. Job status and payment status are separate.
- The frontend calls authenticated routes using cookies. For a manual API test, request `GET /api/auth/csrf`, retain the cookies and send the returned `csrfToken` in `X-CSRF-Token` with the login POST. Keep the cookie jar for subsequent calls. Refresh the CSRF token after login before additional writes. Use the existing Axios client when adding UI calls.
- Save operations may update global workspace state. Socket.IO tells clients when to fetch fresh data. Check both the saved database record and the network response before diagnosing a display issue.
- Uploaded files live separately from MongoDB. The server uses paths relative to its working directory. Start it from `backend`. Preserve `backend/uploads` and `backend/private` with access controls when moving installations. Never expose the private directory as a public static site.
- `npm run migrate` in `backend` updates legacy request status values and backfills missing request IDs. It writes to the configured database. Review [the script](backend/scripts/migrate.js), back up data and test a copy first. It is unnecessary for an empty installation.

## Deployment

Use separate development and production databases and credentials. A public deployment should have verified email delivery and the demo bypass disabled.

1. **API on Render.** Set the service root to `backend`, build with `npm ci` and start with `npm start`. Supply the production database URI, signing secret, `NODE_ENV=production`, exact frontend origin and required integration keys through the service environment. Use its assigned port. Verify persistent storage for uploads and private files across restarts.
2. **Frontend on Vercel.** Set the root to `frontend`, install with `npm ci`, build with `npm run build` and publish `dist`. Inspect [vercel.json](frontend/vercel.json). It references the original Render hostname. Replace **both** the API and Socket.IO destinations with your own backend before hosting a separate copy. Keep the SPA fallback last.
3. **Connect them.** With same-origin proxying, set `VITE_API_URL` to your public frontend origin followed by `/api`. Configure `VITE_API_ORIGIN` for the origin serving images. Verify authenticated images as well as public ones. Set `FRONTEND_URL` and `CLIENT_URL` on the backend to your exact frontend origin. Keep the scheme and hostname consistent. Check the trusted proxy count for your host. Cross-site cookies require compatible HTTPS and SameSite settings. See [environment notes](backend/.env.example).
4. **Release together.** Confirm both providers are using the intended branch and revision. Restart the API after backend environment edits. Rebuild Vite after frontend environment edits. A frontend-only push can leave a new screen calling an absent API.
5. **Check production.** Open `/api/health/ready` via the API and the frontend proxy. Sign in with a permitted account, load Live Operations, check an image, save a profile, verify a socket update in another browser and confirm deep links work after reload. Keep an API process running for reminders.
6. **Before handing over.** Transfer repository and hosting access separately, review owners and billing, rotate secrets, verify a database and file restore in isolation, and document the last working release. Review [the launch checklist](LAUNCH.md) for payment reconciliation, indexes and monitoring.

## Troubleshooting

| Symptom | Check and fix |
|---|---|
| `npm` cannot find `package.json` | Run the command in `backend` or `frontend`. If `npm ci` fails, check Node/npm versions and that the corresponding lockfile was downloaded. |
| Database connection fails | Check the correct `backend/.env`, the database name, encoded credentials, Atlas network allowlist or local replica set. Ensure `db.hello().isWritablePrimary` returns true. |
| “Transaction numbers are only allowed…” | The app reached standalone MongoDB. Use the replica-set instructions or Atlas and restart the API with the correct URI. |
| Login returns 401 or 403 | Check the exact frontend origin, cookies, CSRF header and signing secret. Use development cookies on local HTTP. A role change signs out the affected user. Log in again. |
| First admin is missing | Check the database selected when the script ran. Confirm the email is unique. The script cannot promote an existing customer or upgrade an existing admin. |
| No registration email or password reset | Check the Mailtrap sender, allowed recipients and link origin. Demo registration intentionally skips verification email. Reset links still require delivery. |
| Provider cannot find a job | Check approval, Online, active service and area, Dhaka time, saved schedule, location and other matching rules. Confirm that the job was not sent directly to somebody else. |
| Booking code fails | Confirm both screens display the same booking and stage. Keep the leading zero. Wait at least 15 seconds between regeneration attempts and use the newest code. |
| Payment appears stuck | Check payment status and the gateway reference before retrying. Confirm webhook delivery or local return URLs. A completed booking alone does not prove payment. |
| Live Operations shows 404 or limited view | Use browser Developer Tools → Network and inspect the signed-in `GET /api/admin/desk/live?kind=active&page=1` request. Check the API revision and both Vercel rewrites. A public health check alone cannot confirm this protected route. In current builds a 404 can show a limited booking summary while the client retries. A 403 requires checking the admin level. |
| Data appears only after reload | Check the save response, workspace refresh, browser socket connection, `FRONTEND_URL` and proxy route. For several API instances check Redis. Confirm the saved record before submitting again. |
| Images disappear after deployment | Check the asset origin, authentication, file permissions and persistent disk. Restoring MongoDB alone does not restore binary uploads. |
| A page works locally but fails when hosted | Compare exact frontend and backend revisions, build-time variables, server logs and API status codes. Inspect `/api/health/live` and `/api/health/ready` separately. |
| A tester hits a rate limit | Wait for the limit window. Registration allows 20 attempts per IP per hour in demo mode and five normally. Do not disable global protections for a presentation. |

**When reporting a bug**, include the role, browser, screen, approximate time in Dhaka, expected result, actual result, sanitized request ID and HTTP status. Never include passwords, cookies, tokens, identity documents, private addresses or full payment details.


## Instant jobs and workspace tools

- Providers opt individual packages into instant booking in My Profile. Set the maximum coupon discount and guarantee period there. Customers choose a fixed package, keep its scope, price and duration unchanged, and select a single visit. Review the breakdown before confirming. The server rechecks availability and terms before booking.
- Super Admins open `/admin/executive` for 30-day results, coupon limits and expiry, instant booking and coupon switches. Maintenance pauses new requests, quotations and acceptance. Existing bookings, payments and support stay available. A redeemed coupon use stays consumed after cancellation.
- Customers open `/customer/household` to find completed services and spending by address. For eligible work, request a free revisit in booking details. The provider reviews the proposed time and the customer confirms resolution. Find Professionals stores up to six recent profiles locally and offers a clear action.
- Providers open `/provider/business` for the printable skill passport, performance score and monthly profit after recorded expenses. Record expenses manually. The score weights normalized ratings and completion rate equally.
- Use Ctrl+K or Command+K inside a workspace to find pages and permitted records. Admins can also use Global Search for investigations.
