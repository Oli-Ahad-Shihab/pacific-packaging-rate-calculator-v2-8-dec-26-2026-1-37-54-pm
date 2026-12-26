export interface CustomerRecord {
  id: number;
  name: string;
  company: string;
  phone: string;
  address: string;
  updated_at: string;
}

export interface QuotationRecord {
  id: number;
  customer_id: number;
  quotation_no: string;
  quotation_date: string;
  created_at: string;
  amount: number;
  pdfBase64: string;
  filename: string;
}

interface SettingsData {
  lamination_rate_per_sq_in: number;
}

const SETTINGS_KEY = 'pacific_packaging_settings_v2_8';
const CUSTOMERS_KEY = 'pacific_packaging_customers_v2_8';
const QUOTATIONS_KEY = 'pacific_packaging_quotations_v2_8';

const memoryFallback: {
  settings: SettingsData;
  customers: CustomerRecord[];
  quotations: QuotationRecord[];
} = {
  settings: { lamination_rate_per_sq_in: 0.006 },
  customers: [],
  quotations: [],
};

export function loadSettings(): SettingsData {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const val = Number(parsed?.lamination_rate_per_sq_in);
      if (Number.isFinite(val) && val >= 0) {
        return { lamination_rate_per_sq_in: val };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { ...memoryFallback.settings };
}

export function saveLaminationRate(rate: number): void {
  const settings: SettingsData = { lamination_rate_per_sq_in: rate };
  memoryFallback.settings = settings;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function getCustomers(): CustomerRecord[] {
  try {
    const raw = window.localStorage.getItem(CUSTOMERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CustomerRecord[];
      if (Array.isArray(parsed)) {
        return [...parsed].sort((a, b) =>
          (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
        );
      }
    }
  } catch {
    // ignore storage errors
  }
  return [...memoryFallback.customers].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
  );
}

export function getQuotations(): QuotationRecord[] {
  try {
    const raw = window.localStorage.getItem(QUOTATIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as QuotationRecord[];
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [...memoryFallback.quotations];
}

export function getQuotationsForCustomer(customerId: number): QuotationRecord[] {
  return getQuotations()
    .filter((q) => q.customer_id === customerId)
    .sort((a, b) => b.id - a.id);
}

function persistCustomers(customers: CustomerRecord[]): void {
  memoryFallback.customers = customers;
  try {
    window.localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(customers));
  } catch {
    // ignore storage errors
  }
}

function persistQuotations(quotations: QuotationRecord[]): void {
  memoryFallback.quotations = quotations;
  try {
    window.localStorage.setItem(QUOTATIONS_KEY, JSON.stringify(quotations));
  } catch {
    // If localStorage quota is hit by stored PDF blobs, keep most recent 25
    try {
      const trimmed = [...quotations].sort((a, b) => b.id - a.id).slice(0, 25);
      window.localStorage.setItem(QUOTATIONS_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore
    }
  }
}

export function saveCustomerAndQuotation(params: {
  name: string;
  company: string;
  phone: string;
  address: string;
  quoteNo: string;
  quoteDate: string;
  amount: number;
  pdfBase64: string;
  filename: string;
}): void {
  const name = (params.name || '').trim();
  const phone = (params.phone || '').trim();
  if (!name) return;

  const now = new Date().toISOString().slice(0, 19);
  const customers = getCustomers();
  let customerId: number;

  const existingByPhone = phone
    ? customers.find((c) => (c.phone || '').trim() === phone)
    : undefined;

  if (existingByPhone) {
    customerId = existingByPhone.id;
    existingByPhone.name = name;
    existingByPhone.company = params.company;
    existingByPhone.address = params.address;
    existingByPhone.updated_at = now;
  } else {
    customerId = customers.reduce((max, c) => Math.max(max, c.id), 0) + 1;
    customers.push({
      id: customerId,
      name,
      company: params.company,
      phone,
      address: params.address,
      updated_at: now,
    });
  }
  persistCustomers(customers);

  const quotations = getQuotations();
  const nextQuoteId = quotations.reduce((max, q) => Math.max(max, q.id), 0) + 1;
  quotations.push({
    id: nextQuoteId,
    customer_id: customerId,
    quotation_no: params.quoteNo,
    quotation_date: params.quoteDate,
    created_at: now,
    amount: Number(params.amount),
    pdfBase64: params.pdfBase64,
    filename: params.filename,
  });
  persistQuotations(quotations);
}

export function triggerBase64PdfDownload(base64: string, filename: string): void {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
