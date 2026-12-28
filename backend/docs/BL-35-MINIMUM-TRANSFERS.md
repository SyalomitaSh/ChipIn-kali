# BL-35 — Hitung Transfer Minimum

## Scope
- Menghitung saldo bersih tiap anggota dalam satu grup.
- Menghasilkan daftar transfer `from_user_id`, `to_user_id`, dan `amount`.
- Meminimalkan jumlah transfer secara matematis, bukan sekadar menggunakan pencocokan greedy.
- Menghitung ulang dari data terbaru ketika transaksi atau status settlement berubah.
- Tidak menambahkan endpoint atau migration; integrasi query/API dilakukan pada backlog transaksi dan pembayaran.

## Source data and business assumptions
Utility menerima data yang telah difilter untuk satu grup:
- `members`: anggota grup aktif yang menjadi peserta perhitungan.
- `transactions`: transaksi dengan `id`, `created_by`, `total_amount`, `status`.
- `member_bills`: rincian tanggungan anggota per transaksi (`transaction_id`, `user_id`, `total_amount`).
- `settlements`: transfer antaranggota (`transaction_id`, `from_user_id`, `to_user_id`, `amount`, `status`).

Asumsi implementasi berdasarkan schema saat ini:
1. `transactions.created_by` adalah anggota yang membayar total transaksi terlebih dahulu.
2. `member_bills.total_amount` adalah porsi biaya yang menjadi tanggung jawab masing-masing anggota.
3. Hanya transaksi berstatus `confirmed` dan `settled` yang masuk perhitungan. `draft`, `processing`, dan `cancelled` diabaikan.
4. Hanya settlement berstatus `confirmed` yang dianggap sudah dibayar. `unpaid`, `reported_paid`, dan `rejected` belum mengurangi saldo.
5. Caller wajib memfilter seluruh sumber data dengan `group_id` yang sama. Utility tidak melakukan query database.

## Formula saldo
Untuk setiap transaksi:
- Tambahkan `transactions.total_amount` ke saldo anggota `created_by` (pembayar awal).
- Kurangi `member_bills.total_amount` dari saldo masing-masing anggota.
- Untuk settlement confirmed, tambahkan amount ke saldo pengirim dan kurangi amount dari saldo penerima.

Interpretasi:
- Saldo positif: berhak menerima pembayaran.
- Saldo negatif: perlu membayar.
- Saldo nol: tidak perlu transfer.

Total seluruh saldo harus sama dengan nol. Jika total member bills tidak sama dengan total transaksi, kalkulasi ditolak agar hasil tidak menyesatkan.

## Optimal algorithm
`src/utils/minimumTransferCalculator.js`

Menggunakan dynamic programming berbasis subset:
- Membagi anggota dengan saldo non-zero ke dalam kelompok-kelompok yang jumlah saldonya nol.
- Mencari partisi dengan jumlah kelompok saldo nol sebanyak mungkin.
- Untuk n anggota non-zero, jumlah transfer minimum adalah `n - jumlah_kelompok`.
- Setiap kelompok kemudian diselesaikan dengan transfer antaranggota dalam kelompok tersebut.

Ini menghasilkan jumlah transfer minimum secara matematis untuk input yang valid.

### Batas performa
Exact subset DP memiliki kompleksitas eksponensial. Implementasi membatasi maksimal 16 anggota dengan saldo non-zero. Jika melewati batas, utility mengembalikan validation error; tidak diam-diam menurunkan hasil ke greedy.

## Recalculation
Panggil ulang utility dengan data terbaru saat:
- transaksi confirmed baru ditambahkan;
- total transaksi atau member bills berubah;
- settlement berubah menjadi confirmed atau status confirmed dibatalkan/diubah.

Utility stateless dan tidak menyimpan hasil. Endpoint/layer pemanggil bertanggung jawab mengambil data terbaru dan memfilter berdasarkan grup.

## Example
```js
calculateMinimumGroupTransfers({
  members: [{ user_id: 'a' }, { user_id: 'b' }],
  transactions: [{
    id: 'tx-1',
    created_by: 'a',
    total_amount: 100000,
    status: 'confirmed',
  }],
  member_bills: [
    { transaction_id: 'tx-1', user_id: 'a', total_amount: 40000 },
    { transaction_id: 'tx-1', user_id: 'b', total_amount: 60000 },
  ],
  settlements: [],
});
```

Expected balance:
- a: +60,000 (paid 100,000 and is responsible for 40,000)
- b: -60,000 (owes 60,000)

Expected transfer: b pays a 60,000.

## Test
```bash
npm test
```
