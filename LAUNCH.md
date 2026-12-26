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
