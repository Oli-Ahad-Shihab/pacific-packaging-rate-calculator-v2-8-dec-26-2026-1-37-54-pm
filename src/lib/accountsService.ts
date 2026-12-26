import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import type { UserAccess } from './accessControl';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  type AccountCustomer,
  clampMoney,
  computePaymentState,
  type CustomerPayment,
  type InvoiceItem,
  type InvoiceRecord,
  isValidEmailOrEmpty,
  LIMITS,
  type PaymentMethodAll,
  type PaymentMethodDirect,
  type PurchaseParty,
  type PurchaseTransaction,
  type PurchaseTxnType,
  round2,
  type SaleRecord,
  sanitizeText,
} from './accountsTypes';

export interface AccountsSnapshot {
  customers: AccountCustomer[];
  purchaseParties: PurchaseParty[];
  purchaseTransactions: PurchaseTransaction[];
  sales: SaleRecord[];
  customerPayments: CustomerPayment[];
  invoices: InvoiceRecord[];
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to access Accounts.');
  }
  return uid;
}

async function listCollection<T>(colName: string): Promise<T[]> {
  try {
    const q = query(collection(db, colName), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function fetchAllAccountsData(
  access: UserAccess
): Promise<AccountsSnapshot> {
  requireUid();
  const p = access.permissions;
  const canReadCustomers =
    access.isAdmin || p.customers || p.sales || p.invoices;
  const canReadSuppliers = access.isAdmin || p.suppliers || p.purchase;
  const canReadPurchases =
    access.isAdmin || p.purchase || p.suppliers || p.profitLoss;
  const canReadSales = access.isAdmin || p.sales || p.profitLoss;
  const canReadCustomerPayments =
    access.isAdmin || p.customers || p.sales || p.profitLoss;
  const canReadInvoices = access.isAdmin || p.invoices;

  const [
    customers,
    purchaseParties,
    purchaseTransactions,
    sales,
    customerPayments,
    invoices,
  ] = await Promise.all([
    canReadCustomers ? listCollection<AccountCustomer>('customers') : Promise.resolve([]),
    canReadSuppliers
      ? listCollection<PurchaseParty>('purchaseParties')
      : Promise.resolve([]),
    canReadPurchases
      ? listCollection<PurchaseTransaction>('purchaseTransactions')
      : Promise.resolve([]),
    canReadSales ? listCollection<SaleRecord>('sales') : Promise.resolve([]),
    canReadCustomerPayments
      ? listCollection<CustomerPayment>('customerPayments')
      : Promise.resolve([]),
    canReadInvoices ? listCollection<InvoiceRecord>('invoices') : Promise.resolve([]),
  ]);

  customers.sort((a, b) => a.name.localeCompare(b.name));
  purchaseParties.sort((a, b) => a.name.localeCompare(b.name));
  purchaseTransactions.sort((a, b) => b.date.localeCompare(a.date));
  sales.sort((a, b) => b.date.localeCompare(a.date));
  customerPayments.sort((a, b) => b.date.localeCompare(a.date));
  invoices.sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));

  return {
    customers,
    purchaseParties,
    purchaseTransactions,
    sales,
    customerPayments,
    invoices,
  };
}

// ---------- Customers ----------
export interface CustomerInput {
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  openingBalance: number;
  notes: string;
}

export async function createCustomer(input: CustomerInput): Promise<string> {
  const uid = requireUid();
  const name = sanitizeText(input.name, LIMITS.NAME);
  if (!name) throw new Error('Company name is required.');
  if (!isValidEmailOrEmpty(input.email)) {
    throw new Error('Please enter a valid email address or leave it blank.');
  }

  const payload = {
    ownerId: uid,
    name,
    company: sanitizeText(input.company, LIMITS.COMPANY),
    phone: sanitizeText(input.phone, LIMITS.PHONE),
    email: sanitizeText(input.email, LIMITS.EMAIL),
    address: sanitizeText(input.address, LIMITS.ADDRESS),
    openingBalance: clampMoney(input.openingBalance, true),
    notes: sanitizeText(input.notes, LIMITS.NOTES),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, 'customers'), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'customers');
  }
}

export async function updateCustomer(id: string, input: CustomerInput): Promise<void> {
  requireUid();
  const name = sanitizeText(input.name, LIMITS.NAME);
  if (!name) throw new Error('Company name is required.');
  if (!isValidEmailOrEmpty(input.email)) {
    throw new Error('Please enter a valid email address or leave it blank.');
  }

  try {
    await updateDoc(doc(db, 'customers', id), {
      name,
      company: sanitizeText(input.company, LIMITS.COMPANY),
      phone: sanitizeText(input.phone, LIMITS.PHONE),
      email: sanitizeText(input.email, LIMITS.EMAIL),
      address: sanitizeText(input.address, LIMITS.ADDRESS),
      openingBalance: clampMoney(input.openingBalance, true),
      notes: sanitizeText(input.notes, LIMITS.NOTES),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `customers/${id}`);
  }
}

export async function deleteCustomer(id: string): Promise<void> {
  requireUid();
  try {
    await deleteDoc(doc(db, 'customers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customers/${id}`);
  }
}

// ---------- Customer Payments ----------
export interface CustomerPaymentInput {
  customerId: string;
  customerName: string;
  date: string;
  amount: number;
  paymentMethod: PaymentMethodDirect;
  reference: string;
  notes: string;
}

export async function createCustomerPayment(
  input: CustomerPaymentInput
): Promise<string> {
  const uid = requireUid();
  if (!input.customerId) throw new Error('Please select a customer.');
  const amount = clampMoney(input.amount, false);
  if (amount <= 0) throw new Error('Payment amount must be greater than 0.');

  try {
    const ref = await addDoc(collection(db, 'customerPayments'), {
      ownerId: uid,
      customerId: input.customerId,
      customerName: sanitizeText(input.customerName, LIMITS.NAME),
      date: input.date,
      amount,
      paymentMethod: input.paymentMethod,
      reference: sanitizeText(input.reference, LIMITS.REFERENCE),
      notes: sanitizeText(input.notes, LIMITS.DESCRIPTION),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'customerPayments');
  }
}

export async function deleteCustomerPayment(id: string): Promise<void> {
  requireUid();
  try {
    await deleteDoc(doc(db, 'customerPayments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customerPayments/${id}`);
  }
}

// ---------- Purchase Parties ----------
export interface PurchasePartyInput {
  name: string;
  company: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  materialType: string;
  openingBalance: number;
  notes: string;
}

export async function createPurchaseParty(
  input: PurchasePartyInput
): Promise<string> {
  const uid = requireUid();
  const name = sanitizeText(input.name, LIMITS.NAME);
  if (!name) throw new Error('Party name is required.');
  if (!isValidEmailOrEmpty(input.email)) {
    throw new Error('Please enter a valid email address or leave it blank.');
  }

  try {
    const ref = await addDoc(collection(db, 'purchaseParties'), {
      ownerId: uid,
      name,
      company: sanitizeText(input.company, LIMITS.COMPANY),
      contactPerson: sanitizeText(input.contactPerson, LIMITS.NAME),
      phone: sanitizeText(input.phone, LIMITS.PHONE),
      email: sanitizeText(input.email, LIMITS.EMAIL),
      address: sanitizeText(input.address, LIMITS.ADDRESS),
      materialType: sanitizeText(input.materialType, LIMITS.MATERIAL_TYPE),
      openingBalance: clampMoney(input.openingBalance, true),
      notes: sanitizeText(input.notes, LIMITS.NOTES),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'purchaseParties');
  }
}

export async function updatePurchaseParty(
  id: string,
  input: PurchasePartyInput
): Promise<void> {
  requireUid();
  const name = sanitizeText(input.name, LIMITS.NAME);
  if (!name) throw new Error('Party name is required.');
  if (!isValidEmailOrEmpty(input.email)) {
    throw new Error('Please enter a valid email address or leave it blank.');
  }

  try {
    await updateDoc(doc(db, 'purchaseParties', id), {
      name,
      company: sanitizeText(input.company, LIMITS.COMPANY),
      contactPerson: sanitizeText(input.contactPerson, LIMITS.NAME),
      phone: sanitizeText(input.phone, LIMITS.PHONE),
      email: sanitizeText(input.email, LIMITS.EMAIL),
      address: sanitizeText(input.address, LIMITS.ADDRESS),
      materialType: sanitizeText(input.materialType, LIMITS.MATERIAL_TYPE),
      openingBalance: clampMoney(input.openingBalance, true),
      notes: sanitizeText(input.notes, LIMITS.NOTES),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchaseParties/${id}`);
  }
}

export async function deletePurchaseParty(id: string): Promise<void> {
  requireUid();
  try {
    await deleteDoc(doc(db, 'purchaseParties', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `purchaseParties/${id}`);
  }
}

// ---------- Purchase Transactions ----------
export interface PurchaseTxnInput {
  partyId: string;
  partyName: string;
  txnType: PurchaseTxnType;
  billNo: string;
  date: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethodAll;
}

export async function createPurchaseTransaction(
  input: PurchaseTxnInput
): Promise<string> {
  const uid = requireUid();
  if (!input.partyId) throw new Error('Please select a supplier.');
  const amount = clampMoney(input.amount, false);
  if (amount <= 0) throw new Error('Amount must be greater than 0.');

  try {
    const ref = await addDoc(collection(db, 'purchaseTransactions'), {
      ownerId: uid,
      partyId: input.partyId,
      partyName: sanitizeText(input.partyName, LIMITS.NAME),
      txnType: input.txnType,
      billNo: sanitizeText(input.billNo, LIMITS.BILL_NO),
      date: input.date,
      description: sanitizeText(input.description, LIMITS.DESCRIPTION),
      amount,
      paymentMethod: input.paymentMethod,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'purchaseTransactions');
  }
}

export async function deletePurchaseTransaction(id: string): Promise<void> {
  requireUid();
  try {
    await deleteDoc(doc(db, 'purchaseTransactions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `purchaseTransactions/${id}`);
  }
}

// ---------- Sales ----------
export interface SaleInput {
  customerId: string;
  customerName: string;
  invoiceNo: string;
  date: string;
  itemSummary: string;
  cartonType: string;
  quantity: number;
  unitRate: number;
  totalAmount?: number;
  paidAmount: number;
  paymentMethod: PaymentMethodAll;
  notes: string;
}

export async function createSale(input: SaleInput): Promise<string> {
  const uid = requireUid();
  if (!input.customerId) throw new Error('Please select a customer.');
  const itemSummary = sanitizeText(input.itemSummary, LIMITS.ITEM_SUMMARY);
  if (!itemSummary) throw new Error('Item summary is required.');
  const quantity = clampMoney(input.quantity, false);
  const unitRate = clampMoney(input.unitRate, true);
  const computedTotal =
    typeof input.totalAmount === 'number' && Number.isFinite(input.totalAmount)
      ? input.totalAmount
      : round2(quantity * unitRate);
  const payment = computePaymentState(computedTotal, input.paidAmount);

  try {
    const ref = await addDoc(collection(db, 'sales'), {
      ownerId: uid,
      customerId: input.customerId,
      customerName: sanitizeText(input.customerName, LIMITS.NAME),
      invoiceNo: sanitizeText(input.invoiceNo, LIMITS.BILL_NO),
      date: input.date,
      itemSummary,
      cartonType: sanitizeText(input.cartonType, LIMITS.CARTON_TYPE),
      quantity,
      unitRate,
      totalAmount: payment.total,
      paidAmount: payment.paid,
      dueAmount: payment.due,
      paymentMethod: input.paymentMethod,
      status: payment.status,
      notes: sanitizeText(input.notes, LIMITS.NOTES),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'sales');
  }
}

export async function recordSalePayment(
  sale: SaleRecord,
  additionalPaid: number,
  paymentMethod: PaymentMethodAll
): Promise<void> {
  requireUid();
  if (sale.status === 'paid') {
    throw new Error('This sale is already paid in full and locked.');
  }
  const addAmt = clampMoney(additionalPaid, false);
  const payment = computePaymentState(sale.totalAmount, sale.paidAmount + addAmt);
  try {
    await updateDoc(doc(db, 'sales', sale.id), {
      paidAmount: payment.paid,
      dueAmount: payment.due,
      status: payment.status,
      paymentMethod,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sales/${sale.id}`);
  }
}

export async function deleteSale(id: string): Promise<void> {
  requireUid();
  try {
    await deleteDoc(doc(db, 'sales', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sales/${id}`);
  }
}

// ---------- Invoices ----------
export interface InvoiceInput {
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string;
  customerId: string;
  customerName: string;
  customerCompany: string;
  customerPhone: string;
  customerAddress: string;
  items: InvoiceItem[];
  discount: number;
  vatPercent: number;
  paidAmount: number;
  notes: string;
}

export async function createInvoice(input: InvoiceInput): Promise<string> {
  const uid = requireUid();
  if (!input.customerId) throw new Error('Please select a customer.');
  const invoiceNo = sanitizeText(input.invoiceNo, LIMITS.BILL_NO);
  if (!invoiceNo) throw new Error('Invoice number is required.');

  const cleanItems: InvoiceItem[] = input.items
    .map((item) => {
      const description = sanitizeText(item.description, LIMITS.ITEM_DESC);
      const quantity = clampMoney(item.quantity, false);
      const unitPrice = clampMoney(item.unitPrice, true);
      const amount = round2(quantity * unitPrice);
      return { description, quantity, unitPrice, amount };
    })
    .filter((i) => i.description.length > 0 && i.quantity > 0)
    .slice(0, LIMITS.MAX_ITEMS);

  if (cleanItems.length === 0) {
    throw new Error('Add at least one invoice line item.');
  }

  const subtotal = round2(cleanItems.reduce((sum, i) => sum + i.amount, 0));
  const discount = Math.min(subtotal, clampMoney(input.discount, true));
  const vatPercent = Math.min(100, Math.max(0, round2(input.vatPercent || 0)));
  const taxable = Math.max(0, subtotal - discount);
  const vatAmount = round2((taxable * vatPercent) / 100);
  const grandTotal = round2(taxable + vatAmount);
  const payment = computePaymentState(grandTotal, input.paidAmount);

  try {
    const ref = await addDoc(collection(db, 'invoices'), {
      ownerId: uid,
      invoiceNo,
      invoiceDate: input.invoiceDate,
      dueDate: sanitizeText(input.dueDate, 10),
      customerId: input.customerId,
      customerName: sanitizeText(input.customerName, LIMITS.NAME),
      customerCompany: sanitizeText(input.customerCompany, LIMITS.COMPANY),
      customerPhone: sanitizeText(input.customerPhone, LIMITS.PHONE),
      customerAddress: sanitizeText(input.customerAddress, LIMITS.ADDRESS),
      items: cleanItems,
      subtotal,
      discount,
      vatPercent,
      vatAmount,
      grandTotal: payment.total,
      paidAmount: payment.paid,
      dueAmount: payment.due,
      status: payment.status,
      notes: sanitizeText(input.notes, LIMITS.INVOICE_NOTES),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'invoices');
  }
}

export async function recordInvoicePayment(
  invoice: InvoiceRecord,
  additionalPaid: number
): Promise<void> {
  requireUid();
  if (invoice.status === 'paid') {
    throw new Error('This invoice is already paid in full and locked.');
  }
  const addAmt = clampMoney(additionalPaid, false);
  const payment = computePaymentState(
    invoice.grandTotal,
    invoice.paidAmount + addAmt
  );
  try {
    await updateDoc(doc(db, 'invoices', invoice.id), {
      paidAmount: payment.paid,
      dueAmount: payment.due,
      status: payment.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `invoices/${invoice.id}`);
  }
}

export async function deleteInvoice(id: string): Promise<void> {
  requireUid();
  try {
    await deleteDoc(doc(db, 'invoices', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `invoices/${id}`);
  }
}
