export interface Boutique {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  phone: string;
  isDefault: boolean;
}

export interface Product {
  id: string;
  boutiqueId: string;
  name: string;
  barcode: string;
  sku: string;
  category: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  wholesalePrice: number;
  minStockQuantity: number;
  currentStock: number;
  isArchived: boolean;
  updatedAt: number;
}

export interface CartItem {
  product: Product;
  quantity: number;
  isWholesale: boolean;
  unitPrice: number;
  lineTotal: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  creditLimit: number;
  currentDebt: number;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  address: string;
  currentDebt: number;
}

export type PaymentMethod = 'CASH' | 'MOMO' | 'ORANGE_MONEY' | 'CREDIT' | 'SPLIT';
export type NormalizedRole = 'OWNER' | 'CASHIER' | 'FERTY_ADMIN' | 'TESTER';
export type SaleSyncStatus = 'LOCAL_SAVED' | 'PENDING' | 'SYNCED' | 'CONFLICT' | 'FAILED';

export interface Sale {
  id: string;
  boutiqueId: string;
  saleNumber: string;
  customerId?: string | null;
  customerName?: string;
  totalGross?: number;
  subtotal?: number;
  discountAmount: number;
  taxAmount?: number;
  finalTotal: number;
  amountPaid?: number;
  amountTendered?: number;
  changeGiven: number;
  balanceDue?: number;
  paymentMethod: PaymentMethod;
  status?: 'COMPLETED' | 'CANCELLED';
  cancelReason?: string | null;
  customer?: Customer | null;
  cashierName: string;
  cashierRole?: string;
  createdAt: number;
  items: any[];
  // Attributs certifiés Mode Hors Connexion FERTY
  syncStatus?: SaleSyncStatus;
  localConfirmedAt?: number;
  offlineCreated?: boolean;
  syncError?: string;
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  unit: string;
  unitPrice: number;
  purchasePriceSnapshot: number;
  quantity: number;
  totalAmount: number;
}

export interface StockMovement {
  id: string;
  boutiqueId: string;
  productId: string;
  productName: string;
  type: 'PURCHASE' | 'SALE' | 'ADJUSTMENT_ADD' | 'ADJUSTMENT_SUB' | 'LOSS' | 'CANCEL_SALE';
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  userName: string;
  createdAt: number;
}

export interface Expense {
  id: string;
  boutiqueId: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  cashierName: string;
  createdAt: number;
}

export interface CashClosing {
  id: string;
  boutiqueId: string;
  openingCash: number;
  salesCashTotal: number;
  totalExpensesCash: number;
  theoreticalCash: number;
  actualCashCounted: number;
  discrepancy: number;
  note: string;
  cashierName: string;
  createdAt: number;
}

export interface StoreSettings {
  storeName: string;
  slogan: string;
  city: string;
  phone: string;
  taxRatePercent: number;
  currency: string;
  receiptHeader: string;
  receiptFooter: string;
}

export type UserRole =
  | 'OWNER'
  | 'CASHIER'
  | 'FERTY_ADMIN'
  | 'TESTER'
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'GERANT'
  | 'CAISSIER'
  | 'MAGASINIER'
  | 'COMPTABLE'
  | 'VIEW_ONLY';

export type FertyWorkspace = 'OWNER' | 'SELLER' | 'ADMIN' | 'TESTER';

export function normalizeUserRole(role: string): 'OWNER' | 'CASHIER' | 'FERTY_ADMIN' | 'TESTER' {
  const r = String(role || '').toUpperCase();
  if (r === 'FERTY_ADMIN' || r === 'SUPER_ADMIN') return 'FERTY_ADMIN';
  if (r === 'CASHIER' || r === 'CAISSIER') return 'CASHIER';
  if (r === 'TESTER') return 'TESTER';
  return 'OWNER';
}

export function getDefaultWorkspace(role: string): FertyWorkspace {
  const norm = normalizeUserRole(role);
  if (norm === 'FERTY_ADMIN') return 'ADMIN';
  if (norm === 'CASHIER') return 'SELLER';
  if (norm === 'TESTER') return 'TESTER';
  return 'OWNER';
}

export function canAccessWorkspace(role: string, workspace: FertyWorkspace): boolean {
  const norm = normalizeUserRole(role);
  if (workspace === 'ADMIN') {
    return norm === 'FERTY_ADMIN';
  }
  if (workspace === 'SELLER') {
    // Cashier, Owner and Tester can use the Cashier POS
    return true;
  }
  if (workspace === 'OWNER') {
    // Only Owner and Tester can access the Owner dashboard
    return norm === 'OWNER' || norm === 'TESTER';
  }
  if (workspace === 'TESTER') {
    return norm === 'TESTER';
  }
  return false;
}

export function canAccessBetaTools(role: string): boolean {
  return normalizeUserRole(role) === 'TESTER';
}

export interface AppUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  boutiqueIds?: string[];
  phone?: string;
  email?: string;
  active?: boolean;
  // Contrôle de blocage / suspension effectif par l'administrateur
  isBlocked?: boolean;
  blockReason?: string;
  blockedAt?: number;
  blockedBy?: string;
  accountId?: string; // Lien avec le compte commerce / tenant_id Supabase
}

// Entités d'administration générale FERTY (Plateforme)
export interface PlatformAccount {
  id: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  businessName: string;
  boutiquesCount: number;
  planId: 'START' | 'BUSINESS' | 'PRO';
  status: 'TRIAL_ACTIVE' | 'ACTIVE' | 'TRIAL_EXPIRED' | 'EXPIRED' | 'SUSPENDED';
  trialStartedAt: number;
  trialExpiresAt: number;
  currentPeriodExpiresAt: number;
  createdAt: number;
  totalSpentFCFA: number;
  associatedUserIds?: string[]; // IDs des utilisateurs liés à ce commerce
}

export interface SupportTicket {
  id: string;
  merchantName: string;
  businessName: string;
  phone: string;
  city: string;
  subject: string;
  category: 'IMPRESSION' | 'PAIEMENT' | 'SYNCHRONISATION' | 'STOCK' | 'ABONNEMENT' | 'AUTRE';
  priority: 'BASSE' | 'MOYENNE' | 'URGENTE';
  status: 'OUVERT' | 'EN_COURS' | 'RESOLU';
  createdAt: number;
  lastUpdateAt: number;
  messages: Array<{
    sender: 'MERCHANT' | 'SUPPORT_FERTY';
    senderName: string;
    text: string;
    timestamp: number;
  }>;
}

export interface AdminAuditLog {
  id: string;
  adminId: string;
  adminName: string;
  action: string;
  targetEntity: string;
  details: string;
  ipAddress?: string;
  timestamp: number;
}

export interface BillingPaymentRecord {
  id: string;
  accountId: string;
  businessName: string;
  ownerName: string;
  planId: 'START' | 'BUSINESS' | 'PRO';
  amountFCFA: number;
  operator: 'MTN_MOMO' | 'ORANGE_MONEY';
  phoneNumber: string;
  transactionReference: string;
  status: 'SUCCESS' | 'PENDING' | 'FAILED' | 'REJECTED';
  failureReason?: string;
  timestamp: number;
}
