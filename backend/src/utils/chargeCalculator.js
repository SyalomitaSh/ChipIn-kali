const RATE_SCALE = 10_000;

function assertRupiahAmount(value, fieldName) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${fieldName} harus berupa bilangan bulat Rupiah >= 0`);
  }
  return value;
}

function parsePercentage(value, fieldName) {
  const normalized = typeof value === 'number' ? String(value) : value;

  if (
    typeof normalized !== 'string' ||
    !/^\d+(?:\.\d{1,4})?$/.test(normalized)
  ) {
    throw new TypeError(
      `${fieldName} harus berupa persentase dengan maksimal 4 angka desimal`,
    );
  }

  const [integerPart, decimalPart = ''] = normalized.split('.');
  const rateUnits =
    Number(integerPart) * RATE_SCALE +
    Number(decimalPart.padEnd(4, '0'));

  if (!Number.isSafeInteger(rateUnits) || rateUnits > 100 * RATE_SCALE) {
    throw new RangeError(`${fieldName} harus berada di antara 0 dan 100`);
  }

  return rateUnits;
}

function roundHalfUp(numerator, denominator) {
  return Number(
    (BigInt(numerator) + BigInt(denominator) / 2n) / BigInt(denominator),
  );
}

function calculateChargeAmount(subtotal, charge, fieldName) {
  if (!charge || typeof charge !== 'object' || Array.isArray(charge)) {
    throw new TypeError(`${fieldName} harus berupa object`);
  }

  if (charge.calculation_type === 'percentage') {
    const rateUnits = parsePercentage(charge.value, `${fieldName}.value`);
    return roundHalfUp(
      BigInt(subtotal) * BigInt(rateUnits),
      BigInt(100 * RATE_SCALE),
    );
  }

  if (charge.calculation_type === 'flat') {
    return assertRupiahAmount(charge.value, `${fieldName}.value`);
  }

  throw new TypeError(
    `${fieldName}.calculation_type harus percentage atau flat`,
  );
}

function validateMembers(members, subtotal) {
  if (!Array.isArray(members) || members.length === 0) {
    throw new TypeError('members harus berupa array yang tidak kosong');
  }

  const seen = new Set();
  let membersSubtotal = 0;

  members.forEach((member, index) => {
    if (!member || typeof member !== 'object' || Array.isArray(member)) {
      throw new TypeError(`members[${index}] harus berupa object`);
    }

    if (typeof member.user_id !== 'string' || member.user_id.trim() === '') {
      throw new TypeError(`members[${index}].user_id wajib diisi`);
    }

    if (seen.has(member.user_id)) {
      throw new TypeError(`user_id duplikat: ${member.user_id}`);
    }
    seen.add(member.user_id);

    assertRupiahAmount(member.item_subtotal, `members[${index}].item_subtotal`);
    membersSubtotal += member.item_subtotal;
  });

  if (!Number.isSafeInteger(membersSubtotal) || membersSubtotal !== subtotal) {
    throw new RangeError(
      'Jumlah item_subtotal seluruh anggota harus sama dengan subtotal transaksi',
    );
  }
}

/**
 * Membagi nominal charge secara proporsional berdasarkan item_subtotal anggota.
 * Menggunakan largest remainder agar jumlah alokasi tepat sama dengan nominal charge.
 * Jika remainder sama, urutan anggota pada input menjadi tie-breaker deterministik.
 */
function allocateProportionally(totalAmount, members, subtotal) {
  if (totalAmount === 0) {
    return members.map((member) => ({ user_id: member.user_id, amount: 0 }));
  }

  if (subtotal === 0) {
    throw new RangeError(
      'Tidak dapat membagikan biaya kepada anggota karena subtotal transaksi 0',
    );
  }

  const totalBigInt = BigInt(totalAmount);
  const subtotalBigInt = BigInt(subtotal);

  const shares = members.map((member, index) => {
    const numerator = totalBigInt * BigInt(member.item_subtotal);
    return {
      index,
      user_id: member.user_id,
      amount: Number(numerator / subtotalBigInt),
      remainder: numerator % subtotalBigInt,
    };
  });

  let remaining = totalAmount - shares.reduce((sum, share) => sum + share.amount, 0);
  const priority = [...shares].sort((a, b) => {
    if (a.remainder === b.remainder) return a.index - b.index;
    return a.remainder > b.remainder ? -1 : 1;
  });

  for (let index = 0; index < remaining; index += 1) {
    priority[index].amount += 1;
  }

  return shares
    .sort((a, b) => a.index - b.index)
    .map(({ user_id, amount }) => ({ user_id, amount }));
}

/**
 * Menghitung tax dan service charge serta membagikannya secara proporsional
 * kepada anggota berdasarkan subtotal item masing-masing.
 *
 * Seluruh percentage dihitung dari subtotal transaksi yang sama.
 * Nilai uang menggunakan integer Rupiah; hasil persentase dibulatkan half-up.
 *
 * Panggil ulang fungsi ini setiap kali item atau alokasi item berubah.
 *
 * @param {object} params
 * @param {number} params.subtotal Subtotal transaksi dalam integer Rupiah.
 * @param {Array<{description?: string, calculation_type: 'percentage'|'flat', value: number|string}>} [params.taxes]
 * @param {{description?: string, calculation_type: 'percentage'|'flat', value: number|string}} params.service_charge
 * @param {Array<{user_id: string, item_subtotal: number}>} params.members
 */
export function calculateTaxAndServiceCharge({
  subtotal,
  taxes = [],
  service_charge,
  members,
}) {
  assertRupiahAmount(subtotal, 'subtotal');

  if (!Array.isArray(taxes)) {
    throw new TypeError('taxes harus berupa array');
  }

  if (!service_charge) {
    throw new TypeError('service_charge wajib diisi');
  }

  validateMembers(members, subtotal);

  const calculatedTaxes = taxes.map((tax, index) => {
    const amount = calculateChargeAmount(subtotal, tax, `taxes[${index}]`);
    return {
      description: tax.description ?? `Tax ${index + 1}`,
      calculation_type: tax.calculation_type,
      value: tax.value,
      amount,
      allocations: allocateProportionally(amount, members, subtotal),
    };
  });

  const serviceChargeAmount = calculateChargeAmount(
    subtotal,
    service_charge,
    'service_charge',
  );

  const serviceAllocations = allocateProportionally(
    serviceChargeAmount,
    members,
    subtotal,
  );

  const totalTax = calculatedTaxes.reduce((sum, tax) => sum + tax.amount, 0);
  const totalTaxByMember = new Map(
    members.map((member) => [member.user_id, 0]),
  );

  for (const tax of calculatedTaxes) {
    for (const allocation of tax.allocations) {
      totalTaxByMember.set(
        allocation.user_id,
        totalTaxByMember.get(allocation.user_id) + allocation.amount,
      );
    }
  }

  const memberBreakdown = members.map((member) => {
    const taxAmount = totalTaxByMember.get(member.user_id);
    const serviceAmount = serviceAllocations.find(
      (allocation) => allocation.user_id === member.user_id,
    ).amount;

    return {
      user_id: member.user_id,
      item_subtotal: member.item_subtotal,
      tax_amount: taxAmount,
      service_charge_amount: serviceAmount,
      additional_charges: taxAmount + serviceAmount,
      total_amount: member.item_subtotal + taxAmount + serviceAmount,
    };
  });

  const totalServiceCharge = serviceChargeAmount;
  const totalAmount = subtotal + totalTax + totalServiceCharge;

  if (!Number.isSafeInteger(totalAmount)) {
    throw new RangeError('Total perhitungan melebihi batas angka aman');
  }

  const allocatedTotal = memberBreakdown.reduce(
    (sum, member) => sum + member.total_amount,
    0,
  );

  if (allocatedTotal !== totalAmount) {
    throw new Error('Total tagihan anggota tidak sama dengan total transaksi');
  }

  return {
    subtotal,
    taxes: calculatedTaxes,
    total_tax: totalTax,
    service_charge: {
      description: service_charge.description ?? 'Service Charge',
      calculation_type: service_charge.calculation_type,
      value: service_charge.value,
      amount: serviceChargeAmount,
      allocations: serviceAllocations,
    },
    total_service_charge: totalServiceCharge,
    total_amount: totalAmount,
    members: memberBreakdown,
  };
}
