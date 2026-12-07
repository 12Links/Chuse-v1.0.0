# Go-Ready Price Ingestion Contract

`POST /api/internal/ingest-prices` allows a high-concurrency Go worker (or Python data-engineering job) to push batched live supermarket branch prices directly into Supabase/PostgreSQL and refresh the BFF catalog cache without modifying frontend or BFF application code.

## Authentication

Set `INGEST_API_KEY` in the server environment (Vercel / `.env`). Pass it on every write request via either header:

- `x-api-key: <INGEST_API_KEY>`
- `Authorization: Bearer <INGEST_API_KEY>`

Keys are verified with constant-time comparison (`crypto.timingSafeEqual`). If `INGEST_API_KEY` is unset, the endpoint returns `503 Service Unavailable`.

## Schema Inspection

- `GET /api/internal/ingest-prices/schema` returns the contract version, max batch size (`500`), supported South African retailer slugs, and an example payload.

## Request Payload (`POST /api/internal/ingest-prices`)

```json
{
  "source": "go-price-worker",
  "runId": "run-2026-12-06T02:00:00Z",
  "observedAt": "2026-12-06T02:00:05Z",
  "items": [
    {
      "productId": "sku-milk-2l",
      "barcode": "6001299011113",
      "name": "Clover Full Cream Fresh Milk 2L",
      "category": "Milk, Dairy & Eggs",
      "unit": "2L",
      "storeId": "checkers",
      "branchId": "checkers-menlyn-maine",
      "pricingMode": "IN_STORE",
      "priceZar": 34.99,
      "onSpecial": true,
      "specialDetail": "Xtra Savings",
      "inStock": true
    }
  ]
}
```

### Supported `storeId` Values
`woolworths`, `checkers`, `pnp`, `shoprite`, `spar`, `foodlovers`, `boxer`.

## Response

```json
{
  "status": "ok",
  "source": "go-price-worker",
  "runId": "run-2026-12-06T02:00:00Z",
  "receivedAt": "2026-12-06T02:00:06.120Z",
  "acceptedCount": 1,
  "rejectedCount": 0,
  "supabaseSynced": true,
  "errors": []
}
```
