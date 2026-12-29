# BL-10 – Create New Transaction

## Endpoint

`POST /api/groups/:groupId/transactions`

Authentication: Bearer access token required.

The transaction must belong to exactly one group. `groupId` is required in the URL and the authenticated user must be an active member of that group.

## Request body

```json
{
  "title": "Makan bersama",
  "payer_id": "11111111-1111-4111-8111-111111111111",
  "transaction_date": "2026-12-29"
}
```

`transaction_date` is optional. When omitted, PostgreSQL applies the `CURRENT_DATE` default.

## Success response

HTTP `201 Created`

```json
{
  "success": true,
  "data": {
    "transaction": {
      "id": "transaction-uuid",
      "group_id": "group-uuid",
      "created_by": "user-uuid",
      "payer_id": "payer-uuid",
      "title": "Makan bersama",
      "description": null,
      "transaction_date": "2026-12-29",
      "subtotal": 0,
      "total_amount": 0,
      "status": "draft",
      "created_at": "2026-12-29T00:00:00.000Z",
      "updated_at": "2026-12-29T00:00:00.000Z"
    }
  }
}
```

## Validation and authorization

- `groupId` must be a valid UUID.
- The authenticated user must be an active member of the group.
- `title` is required, trimmed, and 1–150 characters.
- `payer_id` is required and must identify an active member of the same group.
- `transaction_date`, when supplied, must be a valid `YYYY-MM-DD` date.
- Unknown request fields are rejected.
- New transactions start with status `draft`.

## Error cases

- `401 UNAUTHORIZED`: missing or invalid access token.
- `400 VALIDATION_ERROR`: invalid params or body.
- `403 FORBIDDEN` / `403 GROUP_ACCESS_INACTIVE`: user is not an active member.
- `400 INVALID_PAYER`: payer is not an active member of the selected group.
- `500 TRANSACTION_CREATE_FAILED`: database insert failed.

## Scope

This endpoint creates the transaction header only. Item entry, OCR result processing, item allocation, additional charges, and member bill calculation are handled by subsequent backlog items.
