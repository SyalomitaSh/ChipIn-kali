# BL-18 — Hitung Total Tagihan per Anggota

## Scope
- Menghitung total tagihan setiap anggota dari penjumlahan seluruh `member_bills` pada transaksi dalam satu grup.
- Menghitung total keseluruhan tagihan grup dari total seluruh anggota.
- Anggota grup tanpa transaksi tetap ditampilkan dengan total `0`.
- Total dihitung ulang dari data terbaru saat ada transaksi baru atau perubahan tagihan.
- Tidak menambahkan endpoint atau migration. Integrasi query dan endpoint dilakukan saat backlog transaksi/group summary dikerjakan.

## Data source
Tabel `member_bills` menjadi sumber nilai tagihan:
- `transaction_id`
- `user_id`
- `total_amount`

Caller wajib mengambil `member_bills` hanya dari transaksi dengan `transactions.group_id` yang sedang diminta. Jangan mengirim tagihan dari grup lain ke utility ini.

Schema saat ini menyimpan nilai uang sebagai `numeric(14,2)`. Utility mengikuti konvensi kalkulator BL-13/BL-14 dan menerima integer Rupiah. Saat integrasi Supabase, normalisasi nilai database ke integer Rupiah sebelum memanggil utility, dan pastikan konversinya aman serta tidak kehilangan nilai pecahan yang diizinkan schema.

## Utility
`src/utils/memberBillCalculator.js`

```js
calculateGroupMemberTotals({
  members: [
    { user_id: 'user-a' },
    { user_id: 'user-b' },
  ],
  member_bills: [
    { user_id: 'user-a', total_amount: 50000 },
    { user_id: 'user-a', total_amount: 25000 },
    { user_id: 'user-b', total_amount: 40000 },
  ],
});
```

Output:
```js
{
  members: [
    { user_id: 'user-a', total_amount: 75000, transaction_count: 2 },
    { user_id: 'user-b', total_amount: 40000, transaction_count: 1 },
  ],
  total_amount: 115000,
}
```

## Recalculation
Utility bersifat stateless. Panggil ulang dengan daftar member bills terbaru setiap kali:
- transaksi baru ditambahkan dan member bills dibuat;
- nilai member bill berubah;
- transaksi atau member bill dihapus/dibatalkan sesuai aturan status produk.

Utility ini tidak menyimpan cache atau memperbarui database. Konsistensi saat integrasi ditangani oleh query terbaru atau mekanisme invalidasi cache pada layer pemanggil.

## Aturan validasi
- `members` harus berisi minimal satu anggota dengan `user_id` unik.
- `member_bills` harus berupa array.
- Setiap bill harus merujuk ke anggota yang ada pada `members`.
- `total_amount` harus integer Rupiah non-negatif dan aman untuk JavaScript.
- Total per anggota dan total grup tidak boleh melebihi `Number.MAX_SAFE_INTEGER`.

## Menjalankan test
```bash
npm test
```
