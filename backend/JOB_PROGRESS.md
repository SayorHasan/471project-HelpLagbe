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
3. Accepting a quotation creates a booking and moves all related records to `booked`.
4. The assigned provider starts work: `in-progress`.
5. The assigned provider marks the job complete: `completed`.
6. The customer or assigned provider may cancel before completion: `cancelled`.

The booking detail screen shows the stage history. Providers can upload before photos while booked or in progress, and after photos while work is in progress. Both participants can view the request references and uploaded evidence.

## API

- `POST /api/service-requests` and `PATCH /api/service-requests/:requestId`: multipart form with JSON `payload` and up to five `referenceImages` files.
- `PATCH /api/bookings/:bookingId/status`: authenticated customer/provider; provider transitions are restricted to start and completion, and either participant can cancel an active booking.
- `POST /api/bookings/:bookingId/evidence`: assigned approved provider; multipart fields `beforeImages` and/or `afterImages`.
- `GET /api/bookings/:bookingId`: participant-only job details, progress history, references, and evidence.

## Checks

From `backend`, run `node --check` on the changed controller/model files. From `frontend`, run `npm run lint` and `npm run build`. The repository currently has unrelated existing whole-project ESLint errors; targeted lint on the changed frontend files is clean.
