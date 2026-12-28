# BL-14 — Bagi Ongkir dan Diskon

## Scope
- Ongkir berupa nominal Rupiah dan dapat dibagi `equal` (rata) atau `proportional` (berdasarkan subtotal item anggota).
- Diskon mendukung `percentage` dan `flat`.
- Diskon dialokasikan proporsional berdasarkan tagihan masing-masing anggota sebelum diskon (subtotal item + alokasi ongkir).
- Diskon tidak boleh melebihi total sebelum diskon; total akhir tidak boleh negatif.
- Semua nominal menggunakan integer Rupiah. Pembagian menggunakan largest remainder agar total alokasi tepat sama dengan nominal sumber.
- Utility bersifat stateless; panggil ulang dengan input terbaru saat item, alokasi item, ongkir, metode pembagian, atau diskon berubah.
- Tidak menambahkan endpoint atau migration karena integrasi transaksi berada di backlog/sprint berikutnya.

## Asumsi perhitungan
Untuk diskon persentase, basis perhitungan adalah total sebelum diskon, yaitu subtotal item ditambah ongkir. Setelah nominal diskon didapat, nominal tersebut dibagikan proporsional terhadap total tagihan setiap anggota sebelum diskon. Konfirmasi basis persentase ini dengan PO bila aturan produk menghendaki diskon hanya atas subtotal item.

## Utility

`src/utils/shippingDiscountCalculator.js`

```js
calculateShippingAndDiscount({
  subtotal: 100000,
  shipping: {
    amount: 30000,
    distribution_type: 'proportional', // 'equal' | 'proportional'
  },
  discount: {
    calculation_type: 'flat', // 'percentage' | 'flat'
    value: 15000,
  },
  members: [
    { user_id: 'user-a', item_subtotal: 50000 },
    { user_id: 'user-b', item_subtotal: 30000 },
    { user_id: 'user-c', item_subtotal: 20000 },
  ],
});
```

## Aturan validasi
- `subtotal`, `shipping.amount`, dan diskon nominal wajib integer Rupiah dan tidak boleh negatif.
- `members` wajib berisi minimal satu anggota dengan `user_id` unik.
- Jumlah `item_subtotal` anggota harus sama dengan `subtotal`.
- Metode ongkir hanya `equal` atau `proportional`.
- Persentase diskon berada pada rentang 0–100, maksimal 4 angka desimal.
- Diskon nominal tidak boleh lebih besar daripada total sebelum diskon.
- Jika ongkir proporsional bernilai positif, total bobot `item_subtotal` harus lebih dari nol.
- Sisa pembulatan dibagikan dengan largest remainder; jika remainder sama, urutan anggota input menjadi tie-breaker deterministik.
- Jumlah total akhir anggota harus sama dengan total transaksi setelah diskon.

## Menjalankan test

```bash
npm test
```
