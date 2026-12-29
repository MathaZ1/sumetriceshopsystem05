import { Customer, Sale } from '../types';

export const normalizeText = (value?: string | null): string =>
  String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

export const normalizeDigits = (value?: string | null): string =>
  String(value || '').replace(/\D+/g, '');

export const WALK_IN_LABEL = 'ลูกค้าทั่วไป';

/**
 * Links a sale record to a registered customer using normalized name, phone, or tax ID.
 * Falls back cleanly so legacy sales without a customerId still match their member profile.
 */
export const doesSaleMatchCustomer = (sale: Sale, customer: Customer): boolean => {
  const saleName = normalizeText(sale.customerName);
  const custName = normalizeText(customer.name);
  if (custName && saleName && saleName === custName) {
    return true;
  }

  const saleTax = normalizeDigits(sale.customerTaxId);
  const custTax = normalizeDigits(customer.taxId);
  if (custTax.length >= 10 && saleTax && saleTax === custTax) {
    return true;
  }

  const salePhone = normalizeDigits(sale.customerPhone);
  const custPhone = normalizeDigits(customer.phone);
  if (custPhone.length >= 9 && salePhone && salePhone === custPhone) {
    return true;
  }

  return false;
};

export const findMatchedCustomer = (sale: Sale, customers: Customer[]): Customer | null => {
  const saleName = normalizeText(sale.customerName);
  if (!saleName || saleName === normalizeText(WALK_IN_LABEL)) {
    // Still check tax ID / phone in case name was left generic
    const saleTax = normalizeDigits(sale.customerTaxId);
    const salePhone = normalizeDigits(sale.customerPhone);
    if (!saleTax && !salePhone) return null;
  }

  return customers.find((c) => doesSaleMatchCustomer(sale, c)) || null;
};
