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

function calculateDiscountAmount(baseAmount, discount) {
  if (!discount || typeof discount !== 'object' || Array.isArray(discount)) {
    throw new TypeError('discount harus berupa object');
  }

  if (discount.calculation_type === 'percentage') {
    const rateUnits = parsePercentage(discount.value, 'discount.value');
    return roundHalfUp(
      BigInt(baseAmount) * BigInt(rateUnits),
      BigInt(100 * RATE_SCALE),
    );
  }

  if (discount.calculation_type === 'flat') {
    return assertRupiahAmount(discount.value, 'discount.value');
  }

  throw new TypeError(
    'discount.calculation_type harus percentage atau flat',
  );
}

function allocateByWeights(totalAmount, members, weights, fieldName) {
  if (totalAmount === 0) {
    return members.map((member) => ({ user_id: member.user_id, amount: 0 }));
  }

  const totalWeight = weights.reduce((sum, weight) => sum + BigInt(weight), 0n);
  if (totalWeight === 0n) {
    throw new RangeError(`${fieldName}: total bobot harus lebih dari 0`);
  }

  const shares = members.map((member, index) => {
    const numerator = BigInt(totalAmount) * BigInt(weights[index]);
    return {
      index,
      user_id: member.user_id,
      amount: Number(numerator / totalWeight),
      remainder: numerator % totalWeight,
    };
  });

  const allocated = shares.reduce((sum, share) => sum + share.amount, 0);
  let remaining = totalAmount - allocated;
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
 * Menghitung pembagian ongkir dan diskon per anggota.
 *
 * Diskon percentage dihitung dari total sebelum diskon (subtotal item + ongkir).
 * Diskon kemudian dialokasikan proporsional berdasarkan tagihan anggota
 * sebelum diskon. Ongkir proportional menggunakan item_subtotal sebagai bobot.
 *
 * @param {object} params
 * @param {number} params.subtotal Subtotal seluruh item dalam integer Rupiah.
 * @param {{amount:number, distribution_type:'equal'|'proportional'}} params.shipping
 * @param {{calculation_type:'percentage'|'flat', value:number|string}} params.discount
 * @param {Array<{user_id:string,item_subtotal:number}>} params.members
 */
export function calculateShippingAndDiscount({
  subtotal,
  shipping,
  discount,
  members,
}) {
  assertRupiahAmount(subtotal, 'subtotal');
  validateMembers(members, subtotal);

  if (!shipping || typeof shipping !== 'object' || Array.isArray(shipping)) {
    throw new TypeError('shipping harus berupa object');
  }

  const shippingAmount = assertRupiahAmount(shipping.amount, 'shipping.amount');
  let shippingAllocations;

  if (shipping.distribution_type === 'equal') {
    shippingAllocations = allocateByWeights(
      shippingAmount,
      members,
      members.map(() => 1),
      'Pembagian ongkir rata',
    );
  } else if (shipping.distribution_type === 'proportional') {
    shippingAllocations = allocateByWeights(
      shippingAmount,
      members,
      members.map((member) => member.item_subtotal),
      'Pembagian ongkir proporsional',
    );
  } else {
    throw new TypeError(
      'shipping.distribution_type harus equal atau proportional',
    );
  }

  const shippingByMember = new Map(
    shippingAllocations.map(({ user_id, amount }) => [user_id, amount]),
  );
  const preDiscountMembers = members.map((member) => ({
    ...member,
    shipping_amount: shippingByMember.get(member.user_id),
    pre_discount_total:
      member.item_subtotal + shippingByMember.get(member.user_id),
  }));

  const totalBeforeDiscount = subtotal + shippingAmount;
  if (!Number.isSafeInteger(totalBeforeDiscount)) {
    throw new RangeError('Total sebelum diskon melebihi batas angka aman');
  }

  const discountAmount = calculateDiscountAmount(totalBeforeDiscount, discount);
  if (discountAmount > totalBeforeDiscount) {
    throw new RangeError('Diskon tidak boleh melebihi total tagihan');
  }

  const discountAllocations = allocateByWeights(
    discountAmount,
    preDiscountMembers,
    preDiscountMembers.map((member) => member.pre_discount_total),
    'Pembagian diskon proporsional',
  );
  const discountByMember = new Map(
    discountAllocations.map(({ user_id, amount }) => [user_id, amount]),
  );

  const memberBreakdown = preDiscountMembers.map((member) => {
    const discountMemberAmount = discountByMember.get(member.user_id);
    const totalAmount = member.pre_discount_total - discountMemberAmount;

    if (totalAmount < 0) {
      throw new RangeError('Diskon tidak boleh membuat total anggota negatif');
    }

    return {
      user_id: member.user_id,
      item_subtotal: member.item_subtotal,
      shipping_amount: member.shipping_amount,
      pre_discount_total: member.pre_discount_total,
      discount_amount: discountMemberAmount,
      total_amount: totalAmount,
    };
  });

  const totalAmount = totalBeforeDiscount - discountAmount;
  const allocatedTotal = memberBreakdown.reduce(
    (sum, member) => sum + member.total_amount,
    0,
  );

  if (allocatedTotal !== totalAmount) {
    throw new Error('Total tagihan anggota tidak sama dengan total transaksi');
  }

  return {
    subtotal,
    shipping: {
      amount: shippingAmount,
      distribution_type: shipping.distribution_type,
      allocations: shippingAllocations,
    },
    total_before_discount: totalBeforeDiscount,
    discount: {
      calculation_type: discount.calculation_type,
      value: discount.value,
      amount: discountAmount,
      allocations: discountAllocations,
    },
    total_discount: discountAmount,
    total_amount: totalAmount,
    members: memberBreakdown,
  };
}
