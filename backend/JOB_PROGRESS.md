# Job Progress Tracking

## Setup

No new environment variables are required. Keep the backend's existing MongoDB, JWT, and client-origin configuration. Start the server from `backend`; the upload middleware creates the needed folders on startup:

- `uploads/requests` for customer reference images
- `uploads/evidence` for provider before/after photos
- `uploads/profile` for existing profile photos

The folders are served from `/uploads`. Uploaded images accept JPEG, PNG, and WebP. Reference images are limited to five at 1 MB each; work evidence is limited to five before and five after images at 5 MB each.

## Lifecycle

1. A customer submits a request: `requested`.
2. The first provider quotation moves it to `quotation-received`.
3. The customer and quoting provider can alternate price offers. The participant who did not make the latest offer can accept it.
4. Accepting the latest offer creates a booking at the agreed price and moves all related records to `booked`.
5. Before the scheduled time, the assigned provider can request an early start. The customer can approve from anywhere in the app, which starts the booking immediately, or decline; a declined request leaves the booking confirmed and the provider can start at the scheduled time.
6. At or after the scheduled time, the assigned provider starts work: `in-progress`.
7. The assigned provider marks the job complete: `completed`.
8. The customer or assigned provider may cancel before completion: `cancelled`.

The booking detail screen shows the stage history. Providers can upload before photos while booked or in progress, and after photos while work is in progress. Both participants can view the request references and uploaded evidence.

Socket.IO authenticates with the existing JWT and sends quotation, booking, and request updates to participants' private user rooms. Approved providers also receive new or closed marketplace request notifications. The frontend refetches authoritative API data after each event and when a socket reconnects. No additional environment variables are required.

Early-start requests are stored on the booking, so the customer can decide after navigating to another page or reconnecting. The request is no longer actionable at the scheduled start time; the provider can then start through the normal progress action.

## API

- `POST /api/service-requests` and `PATCH /api/service-requests/:requestId`: multipart form with JSON `payload` and up to five `referenceImages` files.
- `POST /api/quotations/:quotationId/offers`: authenticated customer or assigned provider; submit an alternating counteroffer on a pending quotation.
- `GET /api/quotations/provider`: approved provider views their submitted quotations and negotiations.
- `POST /api/bookings/accept/:quotationId`: either participant accepts the other participant's latest offer.
- `POST /api/bookings/:bookingId/early-start-request`: assigned approved provider requests customer approval to start early.
- `GET /api/bookings/customer/early-start-requests`: customer retrieves pending requests for their bookings.
- `POST /api/bookings/:bookingId/early-start-decision`: customer submits `{ "decision": "approve" }` or `{ "decision": "decline" }`.
- `PATCH /api/bookings/:bookingId/status`: authenticated customer/provider; provider transitions are restricted to start and completion, and either participant can cancel an active booking.
- `POST /api/bookings/:bookingId/evidence`: assigned approved provider; multipart fields `beforeImages` and/or `afterImages`.
- `GET /api/bookings/:bookingId`: participant-only job details, progress history, references, and evidence.

## Checks

From `backend`, run `npm test` and `node --check` on changed controller/model files. From `frontend`, run `npm run lint` and `npm run build`. The repository currently has unrelated existing whole-project ESLint errors; targeted lint on changed frontend files is clean.
