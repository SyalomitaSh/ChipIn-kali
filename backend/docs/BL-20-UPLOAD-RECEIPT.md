# BL-20 — Unggah atau Foto Struk

## Tujuan
Pengguna aktif dalam group dapat mengunggah foto struk **sebelum transaksi dibuat**. BL-20 hanya menyimpan file dan metadata; OCR dan pembuatan transaksi dari hasil OCR merupakan backlog terpisah.

## Endpoint
`POST /api/groups/:groupId/receipts`

- Authentication: Bearer access token (wajib)
- Content-Type: `multipart/form-data` (dibuat otomatis oleh Postman/client)
- Field file: `receipt`
- Format: JPG/JPEG, PNG, WebP
- Maksimal ukuran: 5 MB
- Otorisasi: uploader harus menjadi anggota aktif group

## Contoh Postman
1. Method `POST`.
2. URL `{{base_url}}/groups/{{group_id}}/receipts`.
3. Tab Authorization → Bearer Token → `{{access_token}}`.
4. Tab Body → form-data.
5. Tambahkan key `receipt`, ubah type menjadi **File**, lalu pilih foto.
6. Jangan set header `Content-Type` manual; Postman menambahkan multipart boundary.

## Contoh response sukses (201)
```json
{
  "success": true,
  "data": {
    "receipt_scan": {
      "id": "<receipt_scan_uuid>",
      "group_id": "<group_uuid>",
      "transaction_id": null,
      "uploaded_by": "<user_uuid>",
      "image_url": "<signed_url>",
      "status": "pending",
      "scanned_at": "<timestamp>",
      "url_expires_in": 3600
    }
  }
}
```

`image_url` pada response adalah signed URL selama 1 jam. Kolom `receipt_scans.image_url` menyimpan object path di private bucket, bukan signed URL.

## Skenario pengujian
| Skenario | Expected |
|---|---|
| Upload JPG/PNG/WebP valid oleh anggota aktif | 201 |
| Tidak mengirim field `receipt` | 400 `RECEIPT_REQUIRED` |
| File PDF atau MIME tidak didukung | 400 `INVALID_FILE_TYPE` |
| File lebih dari 5 MB | 400 `FILE_TOO_LARGE` |
| Tanpa access token / token invalid | 401 |
| Group ID bukan UUID | 400 |
| Group tidak ditemukan atau user bukan anggota aktif | 403 `GROUP_ACCESS_FORBIDDEN` (keanggotaan tidak ditemukan) |
| Supabase Storage gagal | 500 `RECEIPT_UPLOAD_FAILED` |

## Database dan Storage
- Bucket: `receipts` (private)
- Object path: `{group_id}/{user_id}/{random_uuid}.{extension}`
- `receipt_scans.group_id` diisi saat upload.
- `receipt_scans.transaction_id` bernilai `NULL` sampai proses OCR/review membuat transaksi dan menghubungkan struk.
- `receipt_scans.status` dimulai dari `pending`.

## Migration
Jalankan `supabase/migrations/20261217010000_bl20_receipt_upload_before_transaction.sql` pada database yang sudah berjalan. Migration menambahkan `group_id`, mengizinkan `transaction_id` bernilai NULL, dan membuat private bucket `receipts`.

Untuk database baru yang dibangun dari `schema.sql`, definisi `receipt_scans` sudah disesuaikan. Jangan jalankan migration existing-database berulang sebagai pengganti initial schema.
