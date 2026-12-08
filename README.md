# Dadyar API

A TypeScript and Express backend for Dadyar's lawyer workspace, client portal and administration panel. It serves case files, consultation bookings, online contracts, petitions, subscriptions, payments and support tickets under `/api/v1`.

## Run locally

The service uses MongoDB for application records, Redis for supporting state and S3-compatible storage for attachments. Configure a root `.env` using the [environment schema](src/config/env.ts). Startup validates required fields even when you are developing a single feature.

| Area | Required settings |
| --- | --- |
| Database and browser access | `MONGO_URI`, `REDIS_URL`, `ORIGIN` (comma-separated frontend origins) |
| Authentication | `JWT_ACC_SECRET`, `JWT_REF_SECRET`, `OTP_HMAC_SECRET` (at least 32 characters each) |
| Object storage | `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` |
| Payments | `ZARINPAL_MERCHANT_ID` (UUID), `ZARINPAL_CALLBACK_URL`, `PAYMENT_RESULT_URL` |

```sh
npm ci
npm run dev
```

The default port is `5000`. For local API reference, set `ENABLE_API_DOCS=true` and open `/api/v1/docs`. Its machine-readable definition is available at `/api/v1/docs/openapi.json`. SMS and email flows also require the credentials for the provider you select.

## Navigate the backend

[Routes](src/routes) map requests to [controllers](src/controllers). The [OpenAPI definitions](src/docs) describe payloads and responses. Schema and data maintenance commands are listed separately in [package.json](package.json).

The [lawyer and client frontend](https://github.com/Aihan-2005/dadyar) and the [administration panel](https://github.com/Aihan-2005/admin-panel) are separate applications.
