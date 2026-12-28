function assertRupiahAmount(value, fieldName) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${fieldName} harus berupa bilangan bulat Rupiah >= 0`);
  }
  return value;
}

/**
 * Menghitung total tagihan setiap anggota dari seluruh member bill
 * yang diberikan untuk satu grup.
 *
 * `members` harus berisi anggota grup yang ingin ditampilkan.
 * `member_bills` harus sudah difilter berdasarkan transaksi dalam group_id
 * yang sama oleh caller (misalnya query melalui transactions.group_id).
 *
 * Anggota tanpa tagihan tetap dikembalikan dengan total_amount 0.
 * Fungsi bersifat stateless; panggil ulang dengan data terbaru setiap kali
 * ada transaksi baru atau member bill berubah.
 *
 * @param {object} params
 * @param {Array<{user_id: string}>} params.members
 * @param {Array<{user_id: string, total_amount: number}>} params.member_bills
 * @returns {{members: Array<{user_id: string, total_amount: number, transaction_count: number}>, total_amount: number}}
 */
export function calculateGroupMemberTotals({ members, member_bills }) {
  if (!Array.isArray(members) || members.length === 0) {
    throw new TypeError('members harus berupa array yang tidak kosong');
  }
  if (!Array.isArray(member_bills)) {
    throw new TypeError('member_bills harus berupa array');
  }

  const memberIds = new Set();

  members.forEach((member, index) => {
    if (!member || typeof member !== 'object' || Array.isArray(member)) {
      throw new TypeError(`members[${index}] harus berupa object`);
    }
    if (typeof member.user_id !== 'string' || member.user_id.trim() === '') {
      throw new TypeError(`members[${index}].user_id wajib diisi`);
    }
    if (memberIds.has(member.user_id)) {
      throw new TypeError(`user_id anggota duplikat: ${member.user_id}`);
    }
    memberIds.add(member.user_id);
  });

  const totals = new Map(
    members.map((member) => [
      member.user_id,
      { user_id: member.user_id, total_amount: 0, transaction_count: 0 },
    ]),
  );

  member_bills.forEach((bill, index) => {
    if (!bill || typeof bill !== 'object' || Array.isArray(bill)) {
      throw new TypeError(`member_bills[${index}] harus berupa object`);
    }
    if (typeof bill.user_id !== 'string' || bill.user_id.trim() === '') {
      throw new TypeError(`member_bills[${index}].user_id wajib diisi`);
    }
    if (!totals.has(bill.user_id)) {
      throw new RangeError(
        `member_bills[${index}] merujuk user_id yang bukan anggota grup`,
      );
    }

    assertRupiahAmount(
      bill.total_amount,
      `member_bills[${index}].total_amount`,
    );

    const memberTotal = totals.get(bill.user_id);
    memberTotal.total_amount += bill.total_amount;
    memberTotal.transaction_count += 1;

    if (!Number.isSafeInteger(memberTotal.total_amount)) {
      throw new RangeError(
        `Total tagihan anggota ${bill.user_id} melebihi batas angka aman`,
      );
    }
  });

  const memberTotals = [...totals.values()];
  const totalAmount = memberTotals.reduce(
    (sum, member) => sum + member.total_amount,
    0,
  );

  if (!Number.isSafeInteger(totalAmount)) {
    throw new RangeError('Total tagihan grup melebihi batas angka aman');
  }

  return {
    members: memberTotals,
    total_amount: totalAmount,
  };
}
