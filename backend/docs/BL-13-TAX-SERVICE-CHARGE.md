# BL-13 — Tax, Service Charge, dan Distribusi Proporsional

## Scope
- Tax mendukung `percentage` dan `flat`.
- Mendukung lebih dari satu tax; setiap tax dihitung independen dari subtotal transaksi.
- Service charge mendukung `percentage` dan `flat`.
- Tax dan service charge dialokasikan proporsional berdasarkan `item_subtotal` masing-masing anggota.
- Hasil Rupiah menggunakan integer dan pembagian menggunakan largest remainder.
- Kalkulasi bersifat stateless: panggil kembali fungsi dengan subtotal dan alokasi item terbaru setiap kali input berubah.
- Tidak menambahkan endpoint atau migration karena flow create transaction ada di sprint berikutnya.

## Utility
`src/utils/chargeCalculator.js`

```js
calculateTaxAndServiceCharge({
  subtotal: 117000,
  taxes: [
    { description: 'Tax', calculation_type: 'percentage', value: 10 },
  ],
  service_charge: {
    calculation_type: 'percentage',
    value: 5,
  },
  members: [
    { user_id: 'user-a', item_subtotal: 60000 },
    { user_id: 'user-b', item_subtotal: 40000 },
    { user_id: 'user-c', item_subtotal: 17000 },
  ],
});
```

## Aturan
- Semua percentage dihitung dari subtotal transaksi yang sama.
- Flat adalah nominal Rupiah tetap.
- Total `item_subtotal` seluruh anggota wajib sama dengan subtotal transaksi.
- Alokasi setiap komponen dilakukan terpisah menggunakan bobot `item_subtotal`.
- Jika terjadi sisa pembulatan, gunakan largest remainder; tie-breaker mengikuti urutan anggota input.
- Jumlah akhir seluruh tagihan anggota harus sama dengan `total_amount`.

## Automatic recalculation
Tidak ada state/cache di utility. Caller harus mengirim ulang data terbaru dan memanggil fungsi ini kembali setelah item atau alokasi berubah. Endpoint dan persistensi hasil menunggu backlog transaksi.

## Menjalankan test
```bash
npm test
```
