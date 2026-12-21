import React, { useState, useMemo, useEffect } from 'react';
import {
  Home,
  ShoppingCart,
  Plus,
  Package,
  MoreHorizontal,
  Search,
  QrCode,
  Users,
  Wallet,
  TrendingUp,
  FileText,
  Settings,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  AlertCircle,
  Minus,
  Trash2,
  Printer,
  Download,
  Upload,
  Database,
  Save,
  HardDrive,
  ShieldCheck,
  Building2,
  Lock,
  ChevronRight,
  X,
  CreditCard,
  Check,
  LogOut,
  Sparkles,
  Eye,
  EyeOff,
  HelpCircle,
  Bell,
  Clock,
  Layers,
  Smartphone,
  Monitor
} from 'lucide-react';
import { FertyLogo } from './components/FertyLogo';
import { FertyWatermark } from './components/FertyWatermark';
import { HomeVariantA } from './components/HomeVariantA';
import { HomeVariantB } from './components/HomeVariantB';
import { HomeVariantC } from './components/HomeVariantC';
import { VariantsComparator } from './components/VariantsComparator';
import { SubscriptionBanner } from './components/SubscriptionBanner';
import { CommercialPricingPage } from './components/CommercialPricingPage';
import { BetaTestingPanel } from './components/BetaTestingPanel';
import { AndroidTesterModal } from './components/AndroidTesterModal';
import { FertyAdminWorkspace } from './components/admin/FertyAdminWorkspace';
import { FertySellerWorkspace } from './components/seller/FertySellerWorkspace';
import {
  recordConfirmedLocalSale,
  recordCustomerDebtRepayment,
  getStoredSales
} from './services/orderStorageService';
import {
  SubscriptionState,
  FERTY_PLANS,
  hasFeaturePermission,
  isReadOnlyMode,
  getDaysRemaining,
  createInitialSubscription
} from './config/plans';
import { loadSubscription, saveSubscription } from './services/subscriptionService';
import {
  enqueueOfflineOperation,
  hydrateOfflineQueueFromIndexedDB,
  isOffline,
  processSyncQueue,
  subscribeToSyncUpdates
} from './services/offlineSyncService';
import {
  idbPutRecord,
  idbReplaceAllRecords,
  STORES
} from './services/indexedDbService';
import {
  fetchAndStoreServerLicense,
  verifyStoredLicenseWithWebCrypto
} from './services/offlineLicenseService';
import {
  applySupabaseSession,
  clearSupabaseSession,
  fetchWorkspaceFromSupabase,
  syncCustomerToSupabase,
  syncExpenseToSupabase,
  syncProductToSupabase,
  syncStoreSettingsToSupabase
} from './services/supabaseClient';
import {
  enrollDeviceOfflineCredential,
  loadEnrolledDeviceCredentials,
  revokeDeviceOfflineCredential,
  switchDeviceTenantCache,
  verifyDeviceOfflineLogin
} from './services/offlineDeviceAuthService';
import {
  Boutique,
  Product,
  CartItem,
  Customer,
  Supplier,
  Sale,
  Expense,
  StoreSettings,
  AppUser,
  UserRole,
  FertyWorkspace,
  getDefaultWorkspace,
  normalizeUserRole,
  canAccessWorkspace,
  canAccessBetaTools
} from './types';
import {
  BRAND_COLORS,
  INITIAL_BOUTIQUES,
  INITIAL_SETTINGS,
  INITIAL_CUSTOMERS,
  INITIAL_SUPPLIERS,
  INITIAL_PRODUCTS,
  INITIAL_SALES,
  INITIAL_EXPENSES,
  formatFCFA
} from './data';

const EMPTY_GUEST_USER: AppUser = {
  id: '',
  username: '',
  fullName: '',
  role: 'CASHIER',
  boutiqueIds: [],
  isBlocked: false
};

const EMPTY_BOUTIQUE_PLACEHOLDER: Boutique = {
  id: 'unassigned',
  name: 'FERTY Commerce',
  code: '',
  city: 'Cameroun',
  address: '',
  phone: '',
  isDefault: true
};

// Helper de normalisation des numéros de téléphone camerounais (+237, 237, 00237, 9 chiffres)
export function extractCameroonPhone(raw: string): string {
  let digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('00237')) digits = digits.slice(5);
  else if (digits.startsWith('237') && digits.length >= 11) digits = digits.slice(3);
  return digits;
}

export default function App() {
  // Device Preview Switcher (option to view in compact phone width or full width, always in clean white theme)
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>('mobile');

  // Authentication State (sans aucun compte ou PIN codé en dur)
  const [currentUser, setCurrentUser] = useState<AppUser>(() => {
    const s = localStorage.getItem('ferty_current_user');
    if (s) {
      try {
        return JSON.parse(s);
      } catch (_) {}
    }
    return EMPTY_GUEST_USER;
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const authStored = localStorage.getItem('ferty_is_authenticated');
    return authStored === 'true';
  });
  const [authToken, setAuthToken] = useState<string>(() => {
    return localStorage.getItem('ferty_auth_token') || '';
  });
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Formulaire d'inscription d'une boutique
  const [regBusinessName, setRegBusinessName] = useState<string>('');
  const [regCity, setRegCity] = useState<string>('Yaoundé');
  const [regPhone, setRegPhone] = useState<string>('');
  const [regOwnerName, setRegOwnerName] = useState<string>('');
  const [regUsername, setRegUsername] = useState<string>('');
  const [regEmail, setRegEmail] = useState<string>('');
  const [regPin, setRegPin] = useState<string>('');
  const [regPinConfirm, setRegPinConfirm] = useState<string>('');
  const [isRegistering, setIsRegistering] = useState<boolean>(false);

  const [activeWorkspace, setActiveWorkspace] = useState<FertyWorkspace>(() => {
    const authStored = localStorage.getItem('ferty_is_authenticated');
    if (authStored !== 'true') return 'OWNER';
    return getDefaultWorkspace(currentUser.role);
  });

  // Outils Bêta (réservé exclusivement au rôle TESTER)
  const [showBetaConsole, setShowBetaConsole] = useState<boolean>(false);

  // Cloisonnement strict des espaces selon le rôle réel
  useEffect(() => {
    if (!isAuthenticated) return;
    const norm = normalizeUserRole(currentUser.role);
    if (norm === 'CASHIER' && activeWorkspace !== 'SELLER') {
      setActiveWorkspace('SELLER');
    }
    if (norm === 'OWNER' && activeWorkspace === 'ADMIN') {
      setActiveWorkspace('OWNER');
    }
  }, [isAuthenticated, currentUser.role, activeWorkspace]);

  // Liste des utilisateurs de la boutique (chargée depuis Supabase uniquement)
  const [users, setUsers] = useState<AppUser[]>(() => {
    try {
      const s = localStorage.getItem('ferty_users');
      if (s) {
        const parsed = JSON.parse(s);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch (_) {}
    return [];
  });

  useEffect(() => {
    try { localStorage.setItem('ferty_users', JSON.stringify(users)); } catch (_) {}
  }, [users]);

  // Modales d'employé et boutique
  const [showNewEmployeeModal, setShowNewEmployeeModal] = useState<boolean>(false);
  const [newEmployeeName, setNewEmployeeName] = useState<string>('');
  const [newEmployeeUsername, setNewEmployeeUsername] = useState<string>('');
  const [newEmployeeRole, setNewEmployeeRole] = useState<UserRole>('CAISSIER');
  const [newEmployeePin, setNewEmployeePin] = useState<string>('');
  const [newEmployeePhone, setNewEmployeePhone] = useState<string>('');

  const [showNewBoutiqueModal, setShowNewBoutiqueModal] = useState<boolean>(false);
  const [newBoutiqueName, setNewBoutiqueName] = useState<string>('');
  const [newBoutiqueCity, setNewBoutiqueCity] = useState<string>('Douala');
  const [newBoutiqueAddress, setNewBoutiqueAddress] = useState<string>('Akwa');
  const [newBoutiquePhone, setNewBoutiquePhone] = useState<string>('');

  // Subscription & Commercial Strategy State
  const [subscription, setSubscription] = useState<SubscriptionState>(() => loadSubscription());

  const [currentScreen, setCurrentScreen] = useState<string>(() => {
    const authStored = localStorage.getItem('ferty_is_authenticated');
    return authStored === 'true' ? 'home' : 'auth';
  });

  const [activeVariant, setActiveVariant] = useState<'A' | 'B' | 'C'>(() => {
    return 'B';
  });
  const [showComparator, setShowComparator] = useState<boolean>(false);

  // Login form state
  const [loginPhone, setLoginPhone] = useState<string>('');
  const [loginPin, setLoginPin] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [showForgotPinModal, setShowForgotPinModal] = useState<boolean>(false);

  // Store data (Supabase source principale + cache local hors-ligne)
  const [boutiques, setBoutiques] = useState<Boutique[]>(() => {
    try {
      const s = localStorage.getItem('ferty_boutiques');
      if (s) {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return INITIAL_BOUTIQUES;
  });
  const [currentBoutique, setCurrentBoutique] = useState<Boutique>(
    boutiques[0] || EMPTY_BOUTIQUE_PLACEHOLDER
  );

  useEffect(() => {
    if (boutiques.length > 0 && (currentBoutique.id === 'unassigned' || !boutiques.some(b => b.id === currentBoutique.id))) {
      setCurrentBoutique(boutiques[0]);
    } else if (boutiques.length === 0 && currentBoutique.id !== 'unassigned') {
      setCurrentBoutique(EMPTY_BOUTIQUE_PLACEHOLDER);
    }
  }, [boutiques, currentBoutique.id]);

  const [settings, setSettings] = useState<StoreSettings>(() => {
    try {
      const s = localStorage.getItem('ferty_settings');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return INITIAL_SETTINGS;
  });

  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const s = localStorage.getItem('ferty_products');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return INITIAL_PRODUCTS;
  });

  const [customers, setCustomers] = useState<Customer[]>(() => {
    try {
      const s = localStorage.getItem('ferty_customers');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return INITIAL_CUSTOMERS;
  });

  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);

  const [sales, setSales] = useState<Sale[]>(() => {
    try {
      const s = localStorage.getItem('ferty_sales');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return INITIAL_SALES;
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    try {
      const s = localStorage.getItem('ferty_expenses');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return INITIAL_EXPENSES;
  });

  // Sync state to localStorage
  useEffect(() => {
    try { localStorage.setItem('ferty_sales', JSON.stringify(sales)); } catch (_) {}
  }, [sales]);

  useEffect(() => {
    try { localStorage.setItem('ferty_products', JSON.stringify(products)); } catch (_) {}
  }, [products]);

  useEffect(() => {
    try { localStorage.setItem('ferty_customers', JSON.stringify(customers)); } catch (_) {}
  }, [customers]);

  useEffect(() => {
    try { localStorage.setItem('ferty_expenses', JSON.stringify(expenses)); } catch (_) {}
  }, [expenses]);

  useEffect(() => {
    try { localStorage.setItem('ferty_settings', JSON.stringify(settings)); } catch (_) {}
  }, [settings]);

  useEffect(() => {
    try { localStorage.setItem('ferty_boutiques', JSON.stringify(boutiques)); } catch (_) {}
  }, [boutiques]);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // --- POS CART STATE ---
  const [posSearch, setPosSearch] = useState('');
  const [posCategory, setPosCategory] = useState('Tous');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'MOMO' | 'ORANGE_MONEY' | 'CREDIT'>('CASH');
  const [amountTendered, setAmountTendered] = useState<number>(0);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  // Modals & Drawers
  const [showScanner, setShowScanner] = useState(false);
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [showNewProductModal, setShowNewProductModal] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductCategory, setNewProductCategory] = useState('Alimentation');
  const [newProductPrice, setNewProductPrice] = useState<number>(1000);
  const [newProductCost, setNewProductCost] = useState<number>(750);
  const [newProductStock, setNewProductStock] = useState<number>(10);
  const [newProductMinStock, setNewProductMinStock] = useState<number>(5);

  const [showNewExpenseModal, setShowNewExpenseModal] = useState(false);
  const [newExpenseDesc, setNewExpenseDesc] = useState('');
  const [newExpenseAmount, setNewExpenseAmount] = useState<number>(5000);
  const [newExpenseCategory, setNewExpenseCategory] = useState('Divers');

  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerCreditLimit, setNewCustomerCreditLimit] = useState<number>(100000);

  const [productToAdjust, setProductToAdjust] = useState<Product | null>(null);
  const [adjustmentQty, setAdjustmentQty] = useState<number>(5);
  const [adjustmentReason, setAdjustmentReason] = useState<string>('Livraison fournisseur');

  const [customerToRepay, setCustomerToRepay] = useState<Customer | null>(null);
  const [repaymentAmount, setRepaymentAmount] = useState<number>(10000);
  const [showAndroidModal, setShowAndroidModal] = useState(false);
  const [showDesignSystemModal, setShowDesignSystemModal] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [hideInstallBanner, setHideInstallBanner] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(standalone);

    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const handleTriggerInstall = async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        showToast('Application FERTY installée avec succès sur votre téléphone !');
        setDeferredInstallPrompt(null);
      }
    } else {
      setShowAndroidModal(true);
    }
  };

  // Reports screen state
  const [reportsPeriod, setReportsPeriod] = useState<'today' | 'week' | 'month'>('today');

  // Filtered products for current boutique
  const boutiqueProducts = useMemo(() => {
    return products.filter(p => p.boutiqueId === currentBoutique.id && !p.isArchived);
  }, [products, currentBoutique]);

  // Stock screen filter ('all' vs 'low' vs 'normal')
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'normal'>('all');
  const [stockSearchQuery, setStockSearchQuery] = useState('');
  const [stockSortMode, setStockSortMode] = useState<'urgency' | 'name' | 'stock'>('urgency');

  // Products currently below minimum threshold
  const lowStockProducts = useMemo(() => {
    return boutiqueProducts.filter(p => p.currentStock <= p.minStockQuantity);
  }, [boutiqueProducts]);
  const lowStockCount = lowStockProducts.length;

  // Products completely out of stock (Rupture)
  const outOfStockCount = useMemo(() => {
    return boutiqueProducts.filter(p => p.currentStock === 0).length;
  }, [boutiqueProducts]);

  // Products with normal/compliant stock level
  const normalStockProducts = useMemo(() => {
    return boutiqueProducts.filter(p => p.currentStock > p.minStockQuantity);
  }, [boutiqueProducts]);
  const normalStockCount = normalStockProducts.length;

  const displayedStockProducts = useMemo(() => {
    let list = boutiqueProducts;
    if (stockFilter === 'low') {
      list = lowStockProducts;
    } else if (stockFilter === 'normal') {
      list = normalStockProducts;
    }

    if (stockSearchQuery.trim()) {
      const q = stockSearchQuery.toLowerCase();
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.barcode.includes(q)
      );
    }

    // Sort order: default 'urgency' puts the most critical deficits (below threshold) first
    return [...list].sort((a, b) => {
      if (stockSortMode === 'urgency') {
        const aDeficit = Math.max(0, a.minStockQuantity - a.currentStock);
        const bDeficit = Math.max(0, b.minStockQuantity - b.currentStock);
        if (aDeficit !== bDeficit) return bDeficit - aDeficit; // Largest deficit first
        return a.currentStock - b.currentStock;
      }
      if (stockSortMode === 'stock') {
        return a.currentStock - b.currentStock;
      }
      return a.name.localeCompare(b.name);
    });
  }, [stockFilter, lowStockProducts, normalStockProducts, boutiqueProducts, stockSearchQuery, stockSortMode]);

  const quickAddStock = (p: Product, qty: number) => {
    if (isReadOnlyMode(subscription)) {
      showToast('Compte en mode consultation. Réactivez votre offre pour modifier les stocks.');
      setCurrentScreen('pricing');
      return;
    }
    const updatedProduct: Product = {
      ...p,
      currentStock: Math.max(0, p.currentStock + qty),
      updatedAt: Date.now()
    };
    setProducts(prev => prev.map(item => (item.id === p.id ? updatedProduct : item)));
    idbPutRecord(STORES.PRODUCTS, updatedProduct).catch(() => {});
    enqueueOfflineOperation('PRODUCT', 'UPDATE', { ...updatedProduct, stockDelta: qty });
    processSyncQueue().catch(() => {});
    showToast(`+${qty} ${p.unit}(s) ajoutés à ${p.name}`);
  };

  const openStockAdjustment = (p: Product) => {
    setProductToAdjust(p);
    const needed = p.currentStock < p.minStockQuantity ? p.minStockQuantity - p.currentStock : 5;
    setAdjustmentQty(needed);
  };

  const categories = useMemo(() => {
    return ['Tous', ...Array.from(new Set(boutiqueProducts.map(p => p.category)))];
  }, [boutiqueProducts]);

  const filteredProducts = useMemo(() => {
    return boutiqueProducts.filter(p => {
      const matchCat = posCategory === 'Tous' || p.category === posCategory;
      const matchSearch = posSearch.trim() === '' ||
        p.name.toLowerCase().includes(posSearch.toLowerCase()) ||
        p.barcode.includes(posSearch) ||
        p.sku.toLowerCase().includes(posSearch.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [boutiqueProducts, posCategory, posSearch]);

  // Cart Totals
  const cartSubtotal = useMemo(() => cart.reduce((sum, item) => sum + item.lineTotal, 0), [cart]);
  const cartDiscountAmount = useMemo(() => Math.round((cartSubtotal * discountPercent) / 100), [cartSubtotal, discountPercent]);
  const cartFinalTotal = useMemo(() => Math.max(0, cartSubtotal - cartDiscountAmount), [cartSubtotal, cartDiscountAmount]);
  const changeGiven = useMemo(() => {
    if (paymentMethod === 'CASH' && amountTendered > cartFinalTotal) {
      return amountTendered - cartFinalTotal;
    }
    return 0;
  }, [paymentMethod, amountTendered, cartFinalTotal]);

  // --- REAL-TIME CALCULATIONS FROM REAL SALES DATA ---
  const todaySales = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return sales.filter(s => s.status === 'COMPLETED' && s.createdAt >= todayStart.getTime());
  }, [sales]);

  const todaySalesTotal = useMemo(() => {
    return todaySales.reduce((sum, s) => sum + s.finalTotal, 0);
  }, [todaySales]);

  const todaySalesCount = todaySales.length;

  const todayCashCollected = useMemo(() => {
    return todaySales.reduce((sum, s) => sum + s.amountPaid, 0);
  }, [todaySales]);

  // Total customer debt
  const totalCustomerDebt = useMemo(() => {
    return customers.reduce((sum, c) => sum + c.currentDebt, 0);
  }, [customers]);

  // Stock inventory valuation
  const inventoryValuation = useMemo(() => {
    const totalPurchaseValue = boutiqueProducts.reduce((sum, p) => sum + (p.purchasePrice * p.currentStock), 0);
    const totalSalesValue = boutiqueProducts.reduce((sum, p) => sum + (p.sellingPrice * p.currentStock), 0);
    const potentialMargin = totalSalesValue - totalPurchaseValue;
    return { totalPurchaseValue, totalSalesValue, potentialMargin };
  }, [boutiqueProducts]);

  // Cart operations
  const addToCart = (product: Product, isWholesale: boolean = false) => {
    setCart(prev => {
      const existing = prev.find(i => i.product.id === product.id && i.isWholesale === isWholesale);
      const unitPrice = isWholesale ? (product.wholesalePrice || product.sellingPrice) : product.sellingPrice;
      if (existing) {
        return prev.map(item => {
          if (item.product.id === product.id && item.isWholesale === isWholesale) {
            const q = item.quantity + 1;
            return { ...item, quantity: q, lineTotal: q * unitPrice };
          }
          return item;
        });
      }
      return [...prev, {
        product,
        quantity: 1,
        isWholesale,
        unitPrice,
        lineTotal: unitPrice
      }];
    });
    showToast(`${product.name} ajouté`);
  };

  const updateCartQty = (idx: number, delta: number) => {
    setCart(prev => {
      const item = prev[idx];
      const newQty = item.quantity + delta;
      if (newQty <= 0) {
        return prev.filter((_, i) => i !== idx);
      }
      return prev.map((it, i) => i === idx ? { ...it, quantity: newQty, lineTotal: newQty * it.unitPrice } : it);
    });
  };

  const clearCart = () => {
    setCart([]);
    setSelectedCustomer(null);
    setDiscountPercent(0);
    setAmountTendered(0);
    setPaymentMethod('CASH');
  };

  // Complete checkout (Certified Offline-First avec décrémentation unique et dette client)
  const handleCheckout = () => {
    if (cart.length === 0) return;

    if (isReadOnlyMode(subscription)) {
      showToast('Votre compte est en mode consultation. Réactivez votre abonnement pour encaisser de nouvelles ventes.');
      setCurrentScreen('pricing');
      return;
    }

    if (paymentMethod === 'CREDIT') {
      const creditPerm = hasFeaturePermission(subscription, 'creditAndDebts');
      if (!creditPerm.allowed) {
        showToast(creditPerm.reason || 'Les ventes à crédit requièrent l’offre FERTY BUSINESS.');
        setCurrentScreen('pricing');
        return;
      }
      if (!selectedCustomer) {
        showToast('Un client enregistré est obligatoire pour valider une vente à crédit.');
        setShowCustomerPicker(true);
        return;
      }
    }

    const isCredit = paymentMethod === 'CREDIT';
    const result = recordConfirmedLocalSale({
      cart,
      cartSubtotal,
      cartDiscountAmount,
      cartFinalTotal,
      paymentMethod,
      amountTendered: isCredit ? 0 : (amountTendered > 0 ? amountTendered : cartFinalTotal),
      amountPaid: isCredit ? 0 : cartFinalTotal,
      changeGiven: isCredit ? 0 : changeGiven,
      selectedCustomer,
      currentBoutiqueId: currentBoutique.id,
      cashierName: currentUser.fullName.split(' ')[0],
      cashierRole: currentUser.role,
      subscription,
      currentProducts: products,
      currentCustomers: customers
    });

    if (result.success && result.sale) {
      if (result.updatedProducts) {
        setProducts(result.updatedProducts);
      }
      if (result.updatedCustomers) {
        setCustomers(result.updatedCustomers);
      } else if (result.updatedCustomer) {
        setCustomers(prev =>
          prev.map(c => (c.id === result.updatedCustomer!.id ? result.updatedCustomer! : c))
        );
      }

      setSales(prev => [result.sale!, ...prev]);
      setCompletedSale(result.sale);
      clearCart();
      processSyncQueue().catch(() => {});
      showToast(result.message);
    } else {
      showToast(result.error || 'Erreur lors de la validation');
      if (result.errorCode === 'READ_ONLY_EXPIRED' || result.errorCode === 'CREDIT_FORBIDDEN') {
        setCurrentScreen('pricing');
      } else if (result.errorCode === 'CUSTOMER_REQUIRED_FOR_CREDIT') {
        setShowCustomerPicker(true);
      }
    }
  };

  // Création d'un nouvel employé dans Supabase par le propriétaire authentifié
  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmployeeName.trim() || !newEmployeeUsername.trim() || !newEmployeePin.trim()) {
      showToast('Renseignez le nom, l’identifiant et un code PIN choisi (min. 4 caractères).');
      return;
    }

    if (newEmployeePin.trim().length < 4) {
      showToast('Le code PIN de l’employé doit contenir au moins 4 caractères.');
      return;
    }

    const planConfig = FERTY_PLANS[subscription.planId];
    if (users.length >= planConfig.maxUsers) {
      showToast(
        `Limite atteinte : l'offre ${planConfig.name} autorise ${planConfig.maxUsers} utilisateur(s). Passez à l'offre supérieure pour ajouter des employés.`
      );
      setCurrentScreen('pricing');
      setShowNewEmployeeModal(false);
      return;
    }

    if (!authToken) {
      showToast('Session serveur requise pour créer un employé.');
      return;
    }

    try {
      const res = await fetch('/api/users/employees', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          fullName: newEmployeeName.trim(),
          username: newEmployeeUsername.trim(),
          phone: newEmployeePhone.trim(),
          role: newEmployeeRole,
          boutiqueId: currentBoutique.id,
          pin: newEmployeePin.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.employee) {
        showToast(data?.error || 'Impossible de créer l’employé.');
        return;
      }

      setUsers(prev => [...prev, data.employee]);
      showToast(`Employé ${data.employee.fullName} créé dans Supabase (${data.employee.role})`);
      setShowNewEmployeeModal(false);
      setNewEmployeeName('');
      setNewEmployeeUsername('');
      setNewEmployeePhone('');
      setNewEmployeePin('');
    } catch {
      showToast('Connexion serveur requise pour créer un nouvel employé.');
    }
  };

  // Création d'une nouvelle boutique dans Supabase (Réservé FERTY PRO)
  const handleCreateBoutique = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBoutiqueName.trim()) return;

    const planConfig = FERTY_PLANS[subscription.planId];
    if (boutiques.length >= planConfig.maxBoutiques) {
      showToast(
        `Le multi-boutiques requiert l'offre FERTY PRO (15 000 FCFA/mois). Votre offre ${planConfig.name} autorise 1 boutique.`
      );
      setCurrentScreen('pricing');
      setShowNewBoutiqueModal(false);
      return;
    }

    if (!authToken) {
      showToast('Session serveur requise pour ajouter une boutique.');
      return;
    }

    try {
      const res = await fetch('/api/boutiques', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          name: newBoutiqueName.trim(),
          city: newBoutiqueCity.trim(),
          address: newBoutiqueAddress.trim(),
          phone: newBoutiquePhone.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.boutique) {
        showToast(data?.error || 'Impossible de créer la boutique.');
        return;
      }

      setBoutiques(prev => [...prev, data.boutique]);
      setCurrentBoutique(data.boutique);
      if (authToken) {
        await fetchAndStoreServerLicense(authToken, data.boutique.id).catch(() => {});
      }
      showToast(`Boutique ${data.boutique.name} créée avec succès et sélectionnée`);
      setShowNewBoutiqueModal(false);
      setNewBoutiqueName('');
    } catch {
      showToast('Connexion serveur requise pour ajouter une boutique.');
    }
  };

  // Stock adjustment
  const handleStockAdjustment = () => {
    if (!productToAdjust) return;

    if (isReadOnlyMode(subscription)) {
      showToast('Compte en mode consultation. Réactivez votre offre pour modifier les stocks.');
      setCurrentScreen('pricing');
      return;
    }

    const updatedProduct = {
      ...productToAdjust,
      currentStock: Math.max(0, productToAdjust.currentStock + adjustmentQty),
      updatedAt: Date.now()
    };

    setProducts(prev => prev.map(p => {
      if (p.id === productToAdjust.id) {
        return updatedProduct;
      }
      return p;
    }));

    idbPutRecord(STORES.PRODUCTS, updatedProduct).catch(() => {});
    enqueueOfflineOperation('PRODUCT', 'UPDATE', { ...updatedProduct, stockDelta: adjustmentQty });
    processSyncQueue().catch(() => {});

    showToast(`Stock de ${productToAdjust.name} mis à jour`);
    setProductToAdjust(null);
  };

  // Add new product
  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductName.trim()) return;

    if (isReadOnlyMode(subscription)) {
      showToast('Compte en mode consultation. Réactivez votre abonnement pour ajouter des produits.');
      setCurrentScreen('pricing');
      return;
    }

    const newProd: Product = {
      id: `p-${Date.now()}`,
      boutiqueId: currentBoutique.id,
      name: newProductName.trim(),
      barcode: `615${Date.now().toString().slice(-9)}`,
      sku: newProductName.slice(0, 4).toUpperCase(),
      category: newProductCategory,
      unit: 'unité',
      purchasePrice: newProductCost,
      sellingPrice: newProductPrice,
      wholesalePrice: newProductPrice,
      minStockQuantity: newProductMinStock,
      currentStock: newProductStock,
      isArchived: false,
      updatedAt: Date.now()
    };
    setProducts(prev => [newProd, ...prev]);
    setShowNewProductModal(false);
    setNewProductName('');

    idbPutRecord(STORES.PRODUCTS, newProd).catch(() => {});
    if (currentUser.accountId) {
      syncProductToSupabase(newProd, currentUser.accountId).catch(() => {});
    }
    enqueueOfflineOperation('PRODUCT', 'CREATE', newProd);
    processSyncQueue().catch(() => {});

    showToast(`${newProd.name} ajouté au catalogue`);
  };

  // Add new expense
  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExpenseDesc.trim() || newExpenseAmount <= 0) return;

    const perm = hasFeaturePermission(subscription, 'expensesTracking');
    if (!perm.allowed) {
      showToast(perm.reason || 'La gestion des dépenses requiert FERTY BUSINESS.');
      setCurrentScreen('pricing');
      return;
    }

    if (isReadOnlyMode(subscription)) {
      showToast('Compte en mode consultation. Réactivez votre abonnement pour enregistrer des dépenses.');
      setCurrentScreen('pricing');
      return;
    }

    const newExp: Expense = {
      id: `e-${Date.now()}`,
      boutiqueId: currentBoutique.id,
      category: newExpenseCategory,
      description: newExpenseDesc.trim(),
      amount: newExpenseAmount,
      paymentMethod: 'CASH',
      cashierName: currentUser.fullName.split(' ')[0],
      createdAt: Date.now()
    };
    setExpenses(prev => [newExp, ...prev]);
    setShowNewExpenseModal(false);
    setNewExpenseDesc('');

    idbPutRecord(STORES.EXPENSES, newExp).catch(() => {});
    if (currentUser.accountId) {
      syncExpenseToSupabase(newExp, currentUser.accountId).catch(() => {});
    }
    enqueueOfflineOperation('EXPENSE', 'CREATE', newExp);
    processSyncQueue().catch(() => {});

    showToast(`Dépense de ${formatFCFA(newExpenseAmount)} enregistrée`);
  };

  // Add new customer
  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) return;

    const perm = hasFeaturePermission(subscription, 'customerManagement');
    if (!perm.allowed) {
      showToast(perm.reason || 'La gestion des clients requiert FERTY BUSINESS.');
      setCurrentScreen('pricing');
      return;
    }

    if (isReadOnlyMode(subscription)) {
      showToast('Compte en mode consultation. Réactivez votre abonnement.');
      setCurrentScreen('pricing');
      return;
    }

    const newCust: Customer = {
      id: `c-${Date.now()}`,
      name: newCustomerName.trim(),
      phone: newCustomerPhone.trim() || '+237 600 00 00 00',
      address: currentBoutique.city,
      creditLimit: newCustomerCreditLimit,
      currentDebt: 0
    };
    setCustomers(prev => [...prev, newCust]);
    setShowNewCustomerModal(false);
    setNewCustomerName('');
    setNewCustomerPhone('');

    idbPutRecord(STORES.CUSTOMERS, { ...newCust, boutiqueId: currentBoutique.id }).catch(() => {});
    if (currentUser.accountId) {
      syncCustomerToSupabase(newCust, currentUser.accountId, currentBoutique.id).catch(() => {});
    }
    enqueueOfflineOperation('CUSTOMER', 'CREATE', { ...newCust, boutiqueId: currentBoutique.id });
    processSyncQueue().catch(() => {});

    showToast(`Client ${newCust.name} ajouté`);
  };

  // Customer debt repayment
  const handleCustomerRepayment = () => {
    if (!customerToRepay) return;
    const cleanAmount = Math.max(0, Math.min(Number(repaymentAmount) || 0, customerToRepay.currentDebt || 0));
    if (cleanAmount <= 0) {
      showToast('Montant de remboursement invalide.');
      return;
    }
    const repayResult = recordCustomerDebtRepayment({
      customer: customerToRepay,
      amount: cleanAmount,
      boutiqueId: currentBoutique.id,
      recordedBy: currentUser.fullName.split(' ')[0] || currentUser.username,
      currentCustomers: customers
    });
    if (repayResult.updatedCustomers) {
      setCustomers(repayResult.updatedCustomers);
    } else {
      setCustomers(prev =>
        prev.map(c => (c.id === customerToRepay.id ? repayResult.updatedCustomer : c))
      );
    }
    processSyncQueue().catch(() => {});
    showToast(`Remboursement de ${formatFCFA(cleanAmount)} enregistré`);
    setCustomerToRepay(null);
  };

  // Hydrate les données réelles de la boutique depuis Supabase après connexion
  const hydrateWorkspaceFromServerPayload = async (
    user: AppUser,
    payload?: {
      boutiques?: Boutique[];
      subscription?: SubscriptionState;
      users?: AppUser[];
      supabaseSession?: { access_token: string; refresh_token: string } | null;
    }
  ) => {
    const tenantId = user.accountId || (user.boutiqueIds && user.boutiqueIds[0]) || '';
    if (tenantId) {
      const switched = switchDeviceTenantCache(tenantId);
      if (switched) {
        setProducts([]);
        setCustomers([]);
        setSuppliers([]);
        setSales([]);
        setExpenses([]);
        setBoutiques([]);
        setCurrentBoutique(EMPTY_BOUTIQUE_PLACEHOLDER);
      }
    }

    if (payload?.supabaseSession) {
      await applySupabaseSession(payload.supabaseSession).catch(() => {});
    }

    const targetBoutiques = payload?.boutiques && payload.boutiques.length > 0 ? payload.boutiques : boutiques;
    if (payload?.boutiques) {
      setBoutiques(payload.boutiques);
      if (payload.boutiques.length > 0) {
        setCurrentBoutique(payload.boutiques[0]);
      }
    }
    if (payload?.subscription) {
      setSubscription(payload.subscription);
      saveSubscription(payload.subscription);
    }
    if (payload?.users) {
      setUsers(payload.users);
    }

    const activeBtkId = targetBoutiques[0]?.id || user.boutiqueIds?.[0];
    if (activeBtkId) {
      // Envoyer d'abord les opérations hors-ligne en attente avant de relire Supabase
      await processSyncQueue({ forceRetryFailed: true }).catch(() => {});
      const remote = await fetchWorkspaceFromSupabase(activeBtkId).catch(() => null);
      if (remote) {
        if (remote.boutiques.length > 0) {
          setBoutiques(remote.boutiques);
          setCurrentBoutique(remote.boutiques.find(b => b.id === activeBtkId) || remote.boutiques[0]);
        }
        if (remote.settings) setSettings(remote.settings);
        setProducts(remote.products);
        setCustomers(remote.customers);
        setSuppliers(remote.suppliers);
        setSales(remote.sales);
        setExpenses(remote.expenses);
        idbReplaceAllRecords(STORES.PRODUCTS, remote.products).catch(() => {});
        idbReplaceAllRecords(STORES.CUSTOMERS, remote.customers).catch(() => {});
        idbReplaceAllRecords(STORES.SALES, remote.sales).catch(() => {});
        idbReplaceAllRecords(STORES.EXPENSES, remote.expenses).catch(() => {});
        if (remote.users.length > 0) setUsers(remote.users);
        if (remote.subscription) {
          setSubscription(remote.subscription);
          saveSubscription(remote.subscription);
        }
      }
    }
  };

  // Application de la session utilisateur vérifiée (en ligne ou hors-ligne enrôlé)
  const applyAuthenticatedUser = (user: AppUser, token: string) => {
    const safeUser: AppUser = {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      phone: user.phone,
      email: user.email,
      boutiqueIds: user.boutiqueIds,
      accountId: user.accountId,
      isBlocked: false
    };

    setCurrentUser(safeUser);
    setIsAuthenticated(true);
    setAuthToken(token);
    try {
      localStorage.setItem('ferty_is_authenticated', 'true');
      localStorage.setItem('ferty_current_user', JSON.stringify(safeUser));
      localStorage.setItem('ferty_auth_token', token);
    } catch (_) {}

    const defaultWs = getDefaultWorkspace(safeUser.role);
    setActiveWorkspace(defaultWs);

    if (defaultWs === 'SELLER') {
      setCurrentScreen('pos');
      showToast(`Espace Caisse Vendeur : Bienvenue, ${safeUser.fullName.split(' ')[0]} !`);
    } else if (defaultWs === 'ADMIN') {
      setCurrentScreen('home');
      showToast('Console d’Administration Générale FERTY activée.');
    } else {
      setCurrentScreen('home');
      showToast(`Bienvenue dans votre commerce, ${safeUser.fullName.split(' ')[0]} !`);
    }
  };

  // Inscription d'une nouvelle boutique (Propriétaire + PIN choisi)
  const handleRegisterBoutique = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (regPin.trim().length < 4) {
      setLoginError('Le code PIN doit contenir au moins 4 caractères.');
      return;
    }
    if (regPin.trim() !== regPinConfirm.trim()) {
      setLoginError('La confirmation du code PIN ne correspond pas.');
      return;
    }

    setIsRegistering(true);
    try {
      const res = await fetch('/api/auth/register-boutique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: regBusinessName.trim(),
          city: regCity.trim(),
          phone: regPhone.trim(),
          ownerName: regOwnerName.trim(),
          username: regUsername.trim(),
          email: regEmail.trim() || undefined,
          pin: regPin.trim()
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.user) {
        setLoginError(data?.error || 'Impossible de créer votre boutique.');
        setIsRegistering(false);
        return;
      }

      const newUser: AppUser = {
        id: data.user.id,
        username: data.user.username,
        fullName: data.user.fullName,
        role: data.user.role,
        phone: data.user.phone,
        email: data.user.email,
        boutiqueIds: data.user.boutiqueIds || [],
        accountId: data.user.tenantId,
        isBlocked: false
      };

      await enrollDeviceOfflineCredential(newUser, regPin.trim());
      await hydrateWorkspaceFromServerPayload(newUser, {
        boutiques: data.boutiques,
        subscription: data.subscription,
        users: data.users,
        supabaseSession: data.supabaseSession
      });

      const firstBtkId = data.boutiques?.[0]?.id || newUser.boutiqueIds?.[0];
      if (firstBtkId && data.token) {
        const licRes = await fetchAndStoreServerLicense(data.token, firstBtkId);
        if (!licRes.ok && licRes.error) {
          showToast(licRes.error);
        }
      }

      applyAuthenticatedUser(newUser, data.token);
      setRegPin('');
      setRegPinConfirm('');
      setIsRegistering(false);
    } catch {
      setLoginError('Connexion internet requise pour créer une nouvelle boutique.');
      setIsRegistering(false);
    }
  };

  // Soumission et vérification des identifiants (Supabase en ligne, PBKDF2 enrôlé hors-ligne)
  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);

    const identifier = loginPhone.trim();
    const pin = loginPin.trim();
    if (!identifier || !pin) {
      setLoginError('Renseignez votre identifiant (téléphone, nom d’utilisateur ou e-mail) et votre code PIN.');
      setIsLoggingIn(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier,
          username: identifier,
          phone: identifier,
          pin
        })
      });

      let data: any = null;
      try {
        data = await res.json();
      } catch (_) {}

      if (res.status === 403 || (data && data.error === 'ACCOUNT_BLOCKED')) {
        revokeDeviceOfflineCredential(identifier);
        const msg = data?.message || "Accès refusé : Ce profil est actuellement bloqué ou suspendu par l'administration FERTY.";
        setLoginError(`⛔ Profil Bloqué : ${msg}`);
        showToast("Accès refusé : Profil suspendu par l'administrateur.");
        setIsLoggingIn(false);
        return;
      }

      if (res.status === 401 || res.status === 429 || res.status === 400) {
        setLoginError(data?.error || 'Identifiant ou code PIN incorrect.');
        setIsLoggingIn(false);
        return;
      }

      if (res.status === 503) {
        setLoginError(data?.error || 'Service d’authentification Supabase non configuré.');
        setIsLoggingIn(false);
        return;
      }

      if (data && res.ok && data.success && data.user) {
        const verifiedUser: AppUser = {
          id: data.user.id,
          username: data.user.username,
          fullName: data.user.fullName,
          role: data.user.role,
          phone: data.user.phone,
          email: data.user.email,
          boutiqueIds: data.user.boutiqueIds || (data.user.boutiqueId ? [data.user.boutiqueId] : []),
          accountId: data.user.tenantId,
          isBlocked: false
        };

        if (verifiedUser.role !== 'FERTY_ADMIN') {
          await enrollDeviceOfflineCredential(verifiedUser, pin);
        }
        await hydrateWorkspaceFromServerPayload(verifiedUser, {
          boutiques: data.boutiques,
          subscription: data.subscription,
          users: data.users,
          supabaseSession: data.supabaseSession
        });

        if (verifiedUser.role !== 'FERTY_ADMIN' && data.token) {
          const activeBtkId = data.boutiques?.[0]?.id || verifiedUser.boutiqueIds?.[0];
          if (activeBtkId) {
            const licRes = await fetchAndStoreServerLicense(data.token, activeBtkId);
            if (!licRes.ok && licRes.error) {
              showToast(licRes.error);
            }
          }
        }

        applyAuthenticatedUser(verifiedUser, data.token);
        setLoginPin('');
        setIsLoggingIn(false);
        return;
      }
    } catch {
      // Réseau indisponible -> tentative hors-ligne UNIQUEMENT si déjà enrôlé en ligne sur cet appareil
    }

    const offlineCheck = await verifyDeviceOfflineLogin(identifier, pin);
    if (offlineCheck.ok) {
      switchDeviceTenantCache(offlineCheck.tenantId);
      await verifyStoredLicenseWithWebCrypto().catch(() => false);
      applyAuthenticatedUser(offlineCheck.user, '');
      setLoginPin('');
      setIsLoggingIn(false);
      return;
    }

    const offlineErrMsg =
      (offlineCheck as { message?: string }).message ||
      'Première connexion en ligne requise sur cet appareil avant d’utiliser le mode hors-ligne.';
    setLoginError(offlineErrMsg);
    showToast('Connexion impossible.');
    setIsLoggingIn(false);
  };

  // Vérification WebCrypto et hydratation file IndexedDB au montage
  useEffect(() => {
    verifyStoredLicenseWithWebCrypto().catch(() => {});
    hydrateOfflineQueueFromIndexedDB()
      .then(() => {
        if (isAuthenticated && authToken && !isOffline()) {
          return processSyncQueue({ forceRetryFailed: true });
        }
        return undefined;
      })
      .catch(() => {});
  }, []);

  // Reprise automatique de la synchronisation au retour du réseau + relance périodique des échecs
  useEffect(() => {
    if (!isAuthenticated) return;

    const handleOnlineSync = () => {
      if (authToken && !isOffline()) {
        processSyncQueue({ forceRetryFailed: true }).catch(() => {});
      }
    };

    const unsubscribeSync = subscribeToSyncUpdates(() => {
      const stored = getStoredSales();
      if (stored.length > 0) {
        setSales(prev => {
          const storedById = new Map(stored.map(s => [s.id, s]));
          let changed = false;
          const next = prev.map(s => {
            const match = storedById.get(s.id);
            if (match && match.syncStatus && match.syncStatus !== s.syncStatus) {
              changed = true;
              return { ...s, syncStatus: match.syncStatus };
            }
            return s;
          });
          return changed ? next : prev;
        });
      }
      try {
        const rawProds = localStorage.getItem('ferty_products');
        const storedProds: Product[] = rawProds ? JSON.parse(rawProds) : [];
        if (Array.isArray(storedProds) && storedProds.length > 0) {
          const byId = new Map(storedProds.map(p => [p.id, p]));
          setProducts(prev => {
            let changed = false;
            const next = prev.map(p => {
              const m = byId.get(p.id);
              if (m && m.currentStock !== p.currentStock) {
                changed = true;
                return { ...p, currentStock: m.currentStock };
              }
              return p;
            });
            return changed ? next : prev;
          });
        }
        const rawCusts = localStorage.getItem('ferty_customers');
        const storedCusts: Customer[] = rawCusts ? JSON.parse(rawCusts) : [];
        if (Array.isArray(storedCusts) && storedCusts.length > 0) {
          const byId = new Map(storedCusts.map(c => [c.id, c]));
          setCustomers(prev => {
            let changed = false;
            const next = prev.map(c => {
              const m = byId.get(c.id);
              if (m && m.currentDebt !== c.currentDebt) {
                changed = true;
                return { ...c, currentDebt: m.currentDebt };
              }
              return c;
            });
            return changed ? next : prev;
          });
        }
      } catch (_) {}
    });

    window.addEventListener('online', handleOnlineSync);
    const intervalId = window.setInterval(() => {
      if (authToken && !isOffline()) {
        processSyncQueue().catch(() => {});
      }
    }, 30000);

    return () => {
      unsubscribeSync();
      window.removeEventListener('online', handleOnlineSync);
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated, authToken]);

  // Vérification périodique en ligne du statut (blocage / données à jour)
  useEffect(() => {
    if (!isAuthenticated || !authToken || typeof navigator !== 'undefined' && !navigator.onLine) return;
    fetch('/api/auth/me', {
      headers: { 'Authorization': `Bearer ${authToken}` }
    })
      .then(async res => {
        if (res.status === 403) {
          revokeDeviceOfflineCredential(currentUser.id || currentUser.username);
          handleLogout();
          setLoginError('Votre compte ou boutique a été suspendu par l’administration.');
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (data?.success && data.user) {
          await hydrateWorkspaceFromServerPayload(
            { ...currentUser, accountId: data.user.tenantId, boutiqueIds: data.user.boutiqueIds },
            { boutiques: data.boutiques, subscription: data.subscription, users: data.users }
          );
          const activeBtkId = data.boutiques?.[0]?.id || data.user.boutiqueIds?.[0];
          if (activeBtkId && data.user.role !== 'FERTY_ADMIN') {
            fetchAndStoreServerLicense(authToken, activeBtkId).catch(() => {});
          }
        }
      })
      .catch(() => {});
  }, [isAuthenticated, authToken]);

  // Déconnexion complète vers la page des accès
  const handleLogout = () => {
    if (authToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      }).catch(() => {});
    }
    clearSupabaseSession().catch(() => {});
    setIsAuthenticated(false);
    setAuthToken('');
    setCurrentUser(EMPTY_GUEST_USER);
    setCurrentBoutique(EMPTY_BOUTIQUE_PLACEHOLDER);
    setCurrentScreen('auth');
    setActiveWorkspace('OWNER');
    try {
      localStorage.setItem('ferty_is_authenticated', 'false');
      localStorage.removeItem('ferty_auth_token');
      localStorage.removeItem('ferty_current_user');
      localStorage.removeItem('ferty_admin_auth');
    } catch (_) {}
    showToast('Session fermée.');
  };

  // Synchronisation du blocage / déblocage de profil par l'administrateur
  const handleToggleBlockUserInApp = (userId: string, reason?: string) => {
    setUsers(prev =>
      prev.map(u => {
        if (u.id === userId || u.username === userId) {
          const willBeBlocked = !u.isBlocked;
          if (willBeBlocked) revokeDeviceOfflineCredential(u.id);
          return {
            ...u,
            isBlocked: willBeBlocked,
            blockReason: willBeBlocked ? (reason || 'Suspension administrative temporaire') : undefined,
            blockedAt: willBeBlocked ? Date.now() : undefined,
            blockedBy: willBeBlocked ? 'Direction FERTY (Plateforme)' : undefined
          };
        }
        return u;
      })
    );
  };

  // Synchronisation du blocage lié à la suspension d'un compte commerce
  const handleBlockCommerceAccountInApp = (accountId: string, suspend: boolean, reason?: string) => {
    setUsers(prev =>
      prev.map(u => {
        if (u.accountId === accountId) {
          if (suspend) revokeDeviceOfflineCredential(u.id);
          return {
            ...u,
            isBlocked: suspend,
            blockReason: suspend ? (reason || 'Commerce suspendu par la direction') : undefined,
            blockedAt: suspend ? Date.now() : undefined,
            blockedBy: suspend ? 'Direction FERTY (Plateforme)' : undefined
          };
        }
        return u;
      })
    );
  };

  const handleAdminTestLoginAsUser = (_user: AppUser) => {
    handleLogout();
    showToast('Saisissez les identifiants du compte à tester.');
  };

  // ==========================================
  // GESTION DES SAUVEGARDES ET DE LA PERSISTANCE
  // ==========================================
  const handleExportBackup = () => {
    try {
      const backupData = {
        fertyApp: 'FERTY_COMMERCE_PRO',
        version: '1.2.0',
        exportedAt: new Date().toISOString(),
        exportedFormatted: new Date().toLocaleString(),
        storeName: settings.storeName,
        boutique: currentBoutique,
        settings,
        boutiques,
        products,
        customers,
        suppliers,
        sales,
        expenses,
        activeVariant
      };

      const jsonStr = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `ferty_sauvegarde_${dateStr}_${Date.now().toString().slice(-4)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast('Sauvegarde FERTY exportée avec succès !');
    } catch (err) {
      showToast("Erreur lors de l'export de la sauvegarde.");
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const data = JSON.parse(text);

        if (!data || !Array.isArray(data.products) || !Array.isArray(data.sales)) {
          showToast('Fichier invalide : structure FERTY non reconnue.');
          return;
        }

        if (data.boutiques) {
          setBoutiques(data.boutiques);
          localStorage.setItem('ferty_boutiques', JSON.stringify(data.boutiques));
        }
        if (data.settings) {
          setSettings(data.settings);
          localStorage.setItem('ferty_settings', JSON.stringify(data.settings));
        }
        if (data.products) {
          setProducts(data.products);
          localStorage.setItem('ferty_products', JSON.stringify(data.products));
        }
        if (data.customers) {
          setCustomers(data.customers);
          localStorage.setItem('ferty_customers', JSON.stringify(data.customers));
        }
        if (data.sales) {
          setSales(data.sales);
          localStorage.setItem('ferty_sales', JSON.stringify(data.sales));
        }
        if (data.expenses) {
          setExpenses(data.expenses);
          localStorage.setItem('ferty_expenses', JSON.stringify(data.expenses));
        }
        if (data.activeVariant && (data.activeVariant === 'A' || data.activeVariant === 'B' || data.activeVariant === 'C')) {
          setActiveVariant(data.activeVariant);
          localStorage.setItem('ferty_active_variant', data.activeVariant);
        }

        showToast('Données FERTY restaurées avec succès !');
      } catch (err) {
        showToast('Erreur lors du décodage du fichier de sauvegarde.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetDefaultData = () => {
    showToast('Les données sont gérées dans Supabase. Utilisez vos paramètres boutique.');
  };

  // ==========================================
  // RENDER SCREEN CONTENT
  // ==========================================
  const renderScreenContent = () => {
    switch (currentScreen) {
      // ----------------------------------------------------
      // ÉCRAN 1 : CONNEXION ET INSCRIPTION DE BOUTIQUE
      // ----------------------------------------------------
      case 'auth': {
        const enrolledAccounts = loadEnrolledDeviceCredentials();
        return (
          <div className="space-y-5 py-4 animate-fadeIn relative">
            {/* Logo FERTY officiel & Slogan */}
            <div className="text-center pt-2">
              <div className="flex justify-center mb-2">
                <FertyLogo size="hero" layout="vertical" showSlogan />
              </div>
              <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">
                Espace commerçant FERTY
              </h2>
              <p className="text-xs text-[#475467] mt-0.5">
                {authMode === 'login'
                  ? 'Connectez-vous à votre boutique ou caisse'
                  : 'Créez votre boutique en ligne et choisissez votre code PIN'}
              </p>
            </div>

            {/* Sélecteur Connexion / Inscription boutique */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F7F8FA] border border-[#E9EDF2] rounded-xl text-xs font-extrabold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setLoginError(null);
                }}
                className={`py-2 rounded-lg transition ${
                  authMode === 'login'
                    ? 'bg-[#0B1730] text-[#39D6D0] shadow-xs'
                    : 'text-[#475467] hover:text-[#0B1730]'
                }`}
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setLoginError(null);
                }}
                className={`py-2 rounded-lg transition ${
                  authMode === 'register'
                    ? 'bg-[#0B1730] text-[#39D6D0] shadow-xs'
                    : 'text-[#475467] hover:text-[#0B1730]'
                }`}
              >
                Créer ma boutique
              </button>
            </div>

            {/* Message d'erreur éventuel */}
            {loginError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{loginError}</span>
              </div>
            )}

            {authMode === 'login' ? (
              <form onSubmit={handleLogin} className="bg-white/90 backdrop-blur-sm p-4.5 rounded-2xl border border-[#E9EDF2] shadow-xs space-y-3.5 relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#39D6D0] via-[#218653] to-[#0B79D0]" />

                <div>
                  <label className="text-xs font-bold text-[#475467] block mb-1">
                    Téléphone, identifiant ou e-mail
                  </label>
                  <div className="relative flex items-center">
                    {/^[+0-9\s\-()]+$/.test(loginPhone.trim()) && loginPhone.trim().length > 0 ? (
                      <div className="absolute left-3 text-xs font-bold text-[#475467] flex items-center gap-1 border-r border-[#E9EDF2] pr-2 pointer-events-none">
                        <span>🇨🇲 +237</span>
                      </div>
                    ) : (
                      <div className="absolute left-3 text-xs font-bold text-[#0B79D0] flex items-center gap-1 border-r border-[#E9EDF2] pr-2 pointer-events-none">
                        <span>👤 ID</span>
                      </div>
                    )}
                    <input
                      type="text"
                      value={loginPhone}
                      onChange={e => {
                        setLoginPhone(e.target.value);
                        if (loginError) setLoginError(null);
                      }}
                      placeholder="677 12 34 56, identifiant ou e-mail"
                      className={`w-full pr-3 py-2.5 bg-white border border-[#E9EDF2] rounded-xl text-xs font-bold text-[#0B1730] focus:outline-none focus:border-[#39D6D0] ${
                        /^[+0-9\s\-()]+$/.test(loginPhone.trim()) && loginPhone.trim().length > 0 ? 'pl-24' : 'pl-20'
                      }`}
                      required
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-[#475467]">
                      Code PIN personnel ou mot de passe
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowForgotPinModal(true)}
                      className="text-[11px] font-semibold text-[#0B79D0] hover:underline"
                    >
                      PIN oublié ?
                    </button>
                  </div>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 absolute left-3 text-[#475467]" />
                    <input
                      type={showPin ? 'text' : 'password'}
                      value={loginPin}
                      onChange={e => {
                        setLoginPin(e.target.value);
                        if (loginError) setLoginError(null);
                      }}
                      placeholder="Votre code PIN secret"
                      className="w-full pl-9 pr-10 py-2.5 bg-white border border-[#E9EDF2] rounded-xl text-xs font-mono font-bold tracking-widest text-[#0B1730] focus:outline-none focus:border-[#39D6D0]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin(!showPin)}
                      className="absolute right-3 text-[#475467] hover:text-[#0B1730]"
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full h-12 bg-gradient-to-r from-[#39D6D0] to-[#25b5af] hover:from-[#42e4de] hover:to-[#2bc0ba] text-[#0B1730] font-black text-sm rounded-xl shadow-xs transition active:scale-[0.99] flex items-center justify-center gap-2 mt-2 border border-white/40 disabled:opacity-50"
                >
                  {isLoggingIn ? (
                    <span>Vérification sécurisée...</span>
                  ) : (
                    <>
                      <span>Accéder à mon espace FERTY</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <p className="text-[11px] text-[#475467] text-center pt-1">
                  {enrolledAccounts.length > 0
                    ? `Hors-ligne disponible sur cet appareil pour ${enrolledAccounts.length} compte(s) déjà connecté(s) en ligne.`
                    : 'Une première connexion en ligne est requise sur cet appareil avant tout accès hors-ligne.'}
                </p>
              </form>
            ) : (
              <form onSubmit={handleRegisterBoutique} className="bg-white/90 backdrop-blur-sm p-4.5 rounded-2xl border border-[#E9EDF2] shadow-xs space-y-3 relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#218653] via-[#39D6D0] to-[#0B79D0]" />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-[#475467] block mb-1">Nom de la boutique *</label>
                    <input
                      type="text"
                      value={regBusinessName}
                      onChange={e => setRegBusinessName(e.target.value)}
                      placeholder="Ex: Alimentation Le Progrès"
                      className="w-full px-3 py-2 bg-white border border-[#E9EDF2] rounded-xl text-xs font-bold text-[#0B1730] focus:outline-none focus:border-[#39D6D0]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#475467] block mb-1">Ville *</label>
                    <input
                      type="text"
                      value={regCity}
                      onChange={e => setRegCity(e.target.value)}
                      placeholder="Yaoundé, Douala..."
                      className="w-full px-3 py-2 bg-white border border-[#E9EDF2] rounded-xl text-xs font-bold text-[#0B1730] focus:outline-none focus:border-[#39D6D0]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-[#475467] block mb-1">Nom du propriétaire *</label>
                    <input
                      type="text"
                      value={regOwnerName}
                      onChange={e => setRegOwnerName(e.target.value)}
                      placeholder="Votre nom complet"
                      className="w-full px-3 py-2 bg-white border border-[#E9EDF2] rounded-xl text-xs font-bold text-[#0B1730] focus:outline-none focus:border-[#39D6D0]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#475467] block mb-1">Téléphone *</label>
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={e => setRegPhone(e.target.value)}
                      placeholder="677 00 00 00"
                      className="w-full px-3 py-2 bg-white border border-[#E9EDF2] rounded-xl text-xs font-bold text-[#0B1730] focus:outline-none focus:border-[#39D6D0]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-[#475467] block mb-1">Identifiant de connexion *</label>
                    <input
                      type="text"
                      value={regUsername}
                      onChange={e => setRegUsername(e.target.value)}
                      placeholder="Ex: progres_yde"
                      className="w-full px-3 py-2 bg-white border border-[#E9EDF2] rounded-xl text-xs font-bold text-[#0B1730] focus:outline-none focus:border-[#39D6D0]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#475467] block mb-1">E-mail (optionnel)</label>
                    <input
                      type="email"
                      value={regEmail}
                      onChange={e => setRegEmail(e.target.value)}
                      placeholder="contact@boutique.cm"
                      className="w-full px-3 py-2 bg-white border border-[#E9EDF2] rounded-xl text-xs font-bold text-[#0B1730] focus:outline-none focus:border-[#39D6D0]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-[#475467] block mb-1">Choisissez votre PIN *</label>
                    <input
                      type="password"
                      value={regPin}
                      onChange={e => setRegPin(e.target.value)}
                      placeholder="Min. 4 caractères"
                      minLength={4}
                      maxLength={32}
                      className="w-full px-3 py-2 bg-white border border-[#E9EDF2] rounded-xl text-xs font-mono font-bold text-[#0B1730] focus:outline-none focus:border-[#39D6D0]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#475467] block mb-1">Confirmer le PIN *</label>
                    <input
                      type="password"
                      value={regPinConfirm}
                      onChange={e => setRegPinConfirm(e.target.value)}
                      placeholder="Répéter le PIN"
                      minLength={4}
                      maxLength={32}
                      className="w-full px-3 py-2 bg-white border border-[#E9EDF2] rounded-xl text-xs font-mono font-bold text-[#0B1730] focus:outline-none focus:border-[#39D6D0]"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isRegistering}
                  className="w-full h-11 bg-[#0B1730] hover:bg-[#13244a] text-[#39D6D0] font-black text-sm rounded-xl shadow-xs transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isRegistering ? 'Création de votre boutique...' : 'Créer ma boutique (14 jours d’essai)'}
                </button>
              </form>
            )}

            {/* Bannière d'installation Android officielle */}
            <div className="bg-gradient-to-r from-[#0B1730] to-[#152549] text-white p-3.5 rounded-2xl border border-slate-700/80 shadow-md flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#39D6D0]/20 border border-[#39D6D0]/30 flex items-center justify-center text-[#39D6D0] shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black flex items-center gap-1.5">
                    <span>Application Android Officielle FERTY</span>
                    <span className="text-[9px] bg-[#39D6D0] text-[#0B1730] font-black px-1.5 py-0.2 rounded-full">v1.3.0</span>
                  </div>
                  <p className="text-[10px] text-slate-300 truncate">
                    Vraie application 100% hors-ligne (Design officiel Bleu Nuit & Caisse POS)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleTriggerInstall}
                className="px-3.5 py-2 bg-[#39D6D0] hover:bg-[#34c4be] text-[#0B1730] font-black text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 shrink-0"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{deferredInstallPrompt ? "Installer sur ce tél." : "Installer / APK"}</span>
              </button>
            </div>

            <div className="text-center text-xs text-[#475467] space-y-1">
              <p className="font-bold text-[#0B1730]">Fonctionne sans connexion Internet</p>
              <p className="text-[11px]">Enregistrez vos ventes et suivez vos stocks même en cas de coupure réseau.</p>
            </div>
          </div>
        );
      }

      // ----------------------------------------------------
      // ÉCRAN 2 : ACCUEIL — EXPLORATION UI/UX FERTY PRO (3 VARIANTES)
      // ----------------------------------------------------
      case 'home':
        if (showComparator) {
          return (
            <VariantsComparator
              activeVariant={activeVariant}
              onSelectVariant={(v) => {
                setActiveVariant(v);
                localStorage.setItem('ferty_active_variant', v);
                setShowComparator(false);
                showToast(`Variante ${v} activée pour le test`);
              }}
              onClose={() => setShowComparator(false)}
            />
          );
        }

        if (activeVariant === 'A') {
          return (
            <HomeVariantA
              currentBoutique={currentBoutique}
              currentUser={currentUser}
              todaySalesCount={todaySalesCount}
              todaySalesTotal={todaySalesTotal}
              todayCashCollected={todayCashCollected}
              sales={sales}
              lowStockCount={lowStockCount}
              onStartSale={() => setCurrentScreen('pos')}
              onNavigate={(screen) => setCurrentScreen(screen)}
              onFilterStocks={(filter) => setStockFilter(filter)}
              formatFCFA={formatFCFA}
              onShowToast={showToast}
            />
          );
        }

        if (activeVariant === 'B') {
          return (
            <HomeVariantB
              currentBoutique={currentBoutique}
              currentUser={currentUser}
              todaySalesCount={todaySalesCount}
              todaySalesTotal={todaySalesTotal}
              todayCashCollected={todayCashCollected}
              sales={sales}
              lowStockCount={lowStockCount}
              onStartSale={() => setCurrentScreen('pos')}
              onNavigate={(screen) => setCurrentScreen(screen)}
              onFilterStocks={(filter) => setStockFilter(filter)}
              formatFCFA={formatFCFA}
              onShowToast={showToast}
            />
          );
        }

        // VARIANTE C — FERTY PRO SIGNATURE (Direction privilégiée)
        return (
          <HomeVariantC
            currentBoutique={currentBoutique}
            currentUser={currentUser}
            todaySalesCount={todaySalesCount}
            todaySalesTotal={todaySalesTotal}
            todayCashCollected={todayCashCollected}
            sales={sales}
            lowStockCount={lowStockCount}
            onStartSale={() => setCurrentScreen('pos')}
            onNavigate={(screen) => setCurrentScreen(screen)}
            onFilterStocks={(filter) => setStockFilter(filter)}
            formatFCFA={formatFCFA}
            onShowToast={showToast}
          />
        );

      // ----------------------------------------------------
      // ÉCRAN 3 : CAISSE & NOUVELLE VENTE (VENDRE)
      // ----------------------------------------------------
      case 'pos':
        return (
          <div className="space-y-3.5 pb-28 animate-fadeIn relative">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Nouvelle vente</h2>
                <p className="text-xs text-[#475467]">Sélectionnez les articles à encaisser</p>
              </div>
              <button
                onClick={() => setCurrentScreen('home')}
                className="text-xs font-semibold text-[#0B1730] hover:bg-slate-100 bg-white/80 backdrop-blur-xs px-3 py-1.5 rounded-xl border border-[#E9EDF2] shadow-2xs transition"
              >
                ← Retour
              </button>
            </div>

            {/* Search and Scan Bar */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-3 text-[#475467]" />
                <input
                  type="text"
                  placeholder="Rechercher un produit..."
                  value={posSearch}
                  onChange={e => setPosSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-white/90 backdrop-blur-xs border border-[#E9EDF2] rounded-xl text-xs font-semibold text-[#0B1730] focus:outline-none focus:border-[#39D6D0] shadow-2xs"
                />
              </div>
              <button
                onClick={() => {
                  showToast('Scan code-barres simulé');
                }}
                className="p-2.5 bg-white/90 backdrop-blur-xs border border-[#E9EDF2] rounded-xl text-[#0B1730] hover:bg-slate-50 shadow-2xs transition"
                title="Scanner un code-barres"
              >
                <QrCode className="w-4 h-4 text-[#0B1730]" />
              </button>
            </div>

            {/* Categories horizontal scroll */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setPosCategory(cat)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition shadow-2xs ${
                    posCategory === cat
                      ? 'bg-gradient-to-r from-[#0B1730] to-[#13284f] text-white border border-slate-700'
                      : 'bg-white/80 backdrop-blur-xs text-[#475467] border border-[#E9EDF2] hover:bg-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Catalog Grid */}
            <div className="grid grid-cols-2 gap-2">
              {filteredProducts.map(p => (
                <div
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className="bg-white/85 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-3 flex flex-col justify-between shadow-2xs hover:border-[#39D6D0] hover:shadow-xs cursor-pointer transition active:scale-[0.98] group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] text-[#475467] font-medium">{p.category}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full border ${
                        p.currentStock <= p.minStockQuantity ? 'bg-amber-50 text-[#D9822B] border-amber-200' : 'bg-[#F7F8FA] text-[#475467] border-[#E9EDF2]'
                      }`}>
                        Stock: {p.currentStock}
                      </span>
                    </div>
                    <h4 className="font-bold text-xs text-[#0B1730] leading-snug line-clamp-2">{p.name}</h4>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-[#E9EDF2]/70 flex items-center justify-between">
                    <span className="font-mono font-black text-xs text-[#0B1730]">
                      {formatFCFA(p.sellingPrice)}
                    </span>
                    <span className="w-6 h-6 rounded-lg bg-[#F7F8FA] text-[#0B1730] group-hover:bg-[#39D6D0] flex items-center justify-center font-black text-xs transition">
                      +
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Current Cart Drawer */}
            {cart.length > 0 && (
              <div className="bg-white/95 backdrop-blur-md border border-[#E9EDF2] rounded-2xl p-4 shadow-lg space-y-3 mt-3 relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#39D6D0] via-[#218653] to-[#0B79D0]" />

                <div className="flex items-center justify-between border-b border-[#E9EDF2] pb-2">
                  <span className="font-extrabold text-xs text-[#0B1730]">
                    Panier en cours ({cart.reduce((s, i) => s + i.quantity, 0)} articles)
                  </span>
                  <button onClick={clearCart} className="text-xs text-[#D64545] font-semibold hover:underline">
                    Vider
                  </button>
                </div>

                {/* Items */}
                <div className="max-h-36 overflow-y-auto divide-y divide-[#E9EDF2]/70 text-xs">
                  {cart.map((item, idx) => (
                    <div key={idx} className="py-1.5 flex items-center justify-between">
                      <div className="truncate pr-2">
                        <span className="font-bold text-[#0B1730] block truncate">{item.product.name}</span>
                        <span className="text-[11px] text-[#475467]">{formatFCFA(item.unitPrice)}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center bg-[#F7F8FA] border border-[#E9EDF2] rounded-lg">
                          <button onClick={() => updateCartQty(idx, -1)} className="px-2 py-0.5 text-xs font-bold text-[#475467] hover:bg-slate-200 rounded-l">-</button>
                          <span className="px-1 text-xs font-black">{item.quantity}</span>
                          <button onClick={() => updateCartQty(idx, 1)} className="px-2 py-0.5 text-xs font-bold text-[#475467] hover:bg-slate-200 rounded-r">+</button>
                        </div>
                        <span className="font-mono font-bold text-xs text-[#0B1730] w-16 text-right">
                          {formatFCFA(item.lineTotal)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Customer Picker */}
                <div className="pt-2 border-t border-[#E9EDF2] flex items-center justify-between">
                  <button
                    onClick={() => setShowCustomerPicker(true)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#0B1730] bg-[#F7F8FA] hover:bg-slate-100 px-2.5 py-1.5 rounded-xl border border-[#E9EDF2]"
                  >
                    <Users className="w-3.5 h-3.5 text-[#0B1730]" />
                    <span>{selectedCustomer ? selectedCustomer.name : 'Client comptoir (Anonyme)'}</span>
                  </button>
                  {selectedCustomer && (
                    <button onClick={() => setSelectedCustomer(null)} className="text-[11px] text-[#475467] hover:underline">
                      Retirer
                    </button>
                  )}
                </div>

                {/* Payment Methods */}
                <div>
                  <span className="text-[11px] font-bold text-[#475467] block mb-1">Moyen de règlement</span>
                  <div className="grid grid-cols-4 gap-1.5 text-[11px] font-bold">
                    <button
                      onClick={() => setPaymentMethod('CASH')}
                      className={`p-2 rounded-xl border text-center transition ${
                        paymentMethod === 'CASH' ? 'bg-[#0B1730] text-white border-[#0B1730]' : 'border-[#E9EDF2] text-[#475467] bg-white'
                      }`}
                    >
                      Espèces
                    </button>
                    <button
                      onClick={() => setPaymentMethod('MOMO')}
                      className={`p-2 rounded-xl border text-center transition ${
                        paymentMethod === 'MOMO' ? 'bg-amber-600 text-white border-amber-600' : 'border-[#E9EDF2] text-[#475467] bg-white'
                      }`}
                    >
                      MTN MoMo
                    </button>
                    <button
                      onClick={() => setPaymentMethod('ORANGE_MONEY')}
                      className={`p-2 rounded-xl border text-center transition ${
                        paymentMethod === 'ORANGE_MONEY' ? 'bg-orange-600 text-white border-orange-600' : 'border-[#E9EDF2] text-[#475467] bg-white'
                      }`}
                    >
                      Orange Money
                    </button>
                    <button
                      onClick={() => {
                        setPaymentMethod('CREDIT');
                        if (!selectedCustomer) setShowCustomerPicker(true);
                      }}
                      className={`p-2 rounded-xl border text-center transition ${
                        paymentMethod === 'CREDIT' ? 'bg-[#D64545] text-white border-[#D64545]' : 'border-[#E9EDF2] text-[#475467] bg-white'
                      }`}
                    >
                      Crédit
                    </button>
                  </div>
                  {paymentMethod === 'CREDIT' && !selectedCustomer && (
                    <button
                      type="button"
                      onClick={() => setShowCustomerPicker(true)}
                      className="mt-1.5 w-full text-left text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5"
                    >
                      Client enregistré obligatoire pour une vente à crédit — Touchez pour choisir.
                    </button>
                  )}
                </div>

                {/* Total & Checkout */}
                <div className="pt-2 border-t border-[#E9EDF2] flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-[#475467] block">Total net</span>
                    <span className="font-mono font-black text-xl text-[#0B1730]">
                      {formatFCFA(cartFinalTotal)}
                    </span>
                  </div>
                  <button
                    onClick={handleCheckout}
                    className="h-12 px-6 bg-gradient-to-r from-[#39D6D0] to-[#25b5af] hover:from-[#42e4de] hover:to-[#2bc0ba] text-[#0B1730] font-black text-sm rounded-xl shadow-xs transition active:scale-[0.98] flex items-center gap-1.5 border border-white/40"
                  >
                    <span>ENCAISSER</span>
                    <Check className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </div>
            )}
          </div>
        );

      // ----------------------------------------------------
      // ÉCRAN 4 : GESTION DES STOCKS & CATALOGUE
      // ----------------------------------------------------
      case 'stocks':
        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            {/* Header with Title and Add Product */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Gestion du stock</h2>
                <p className="text-xs text-[#475467]">{boutiqueProducts.length} articles répertoriés</p>
              </div>
              <button
                onClick={() => setShowNewProductModal(true)}
                className="bg-gradient-to-r from-[#0B1730] to-[#14284d] hover:to-[#0B1730] text-white font-extrabold text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-xs transition active:scale-95 border border-slate-700"
              >
                <Plus className="w-3.5 h-3.5 text-[#39D6D0]" />
                <span>Ajouter un produit</span>
              </button>
            </div>

            {/* Quick Status Metric Cards */}
            <div className="grid grid-cols-3 gap-2">
              {/* Card 1: Alertes & Ruptures */}
              <div
                onClick={() => setStockFilter(stockFilter === 'low' ? 'all' : 'low')}
                className={`cursor-pointer rounded-2xl p-3 border transition shadow-xs relative overflow-hidden backdrop-blur-xs ${
                  stockFilter === 'low'
                    ? 'bg-amber-100/90 border-[#D9822B] ring-2 ring-[#D9822B]/20'
                    : 'bg-gradient-to-br from-amber-50/90 to-orange-50/70 border-amber-200/90 hover:border-amber-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-amber-950 uppercase tracking-wider">Sous le seuil</span>
                  <AlertTriangle className="w-3.5 h-3.5 text-[#D9822B]" />
                </div>
                <div className="text-2xl font-black font-mono text-[#D9822B] mt-1">
                  {lowStockCount}
                </div>
                <span className="text-[10px] text-amber-900 font-bold block mt-0.5">
                  {outOfStockCount > 0 ? `dont ${outOfStockCount} épuisé(s)` : 'à commander'}
                </span>
              </div>

              {/* Card 2: Conformes */}
              <div
                onClick={() => setStockFilter(stockFilter === 'normal' ? 'all' : 'normal')}
                className={`cursor-pointer rounded-2xl p-3 border transition shadow-xs relative overflow-hidden backdrop-blur-xs ${
                  stockFilter === 'normal'
                    ? 'bg-emerald-100/90 border-[#218653] ring-2 ring-[#218653]/20'
                    : 'bg-gradient-to-br from-emerald-50/90 to-teal-50/70 border-emerald-200/90 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-emerald-950 uppercase tracking-wider">Conformes</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#218653]" />
                </div>
                <div className="text-2xl font-black font-mono text-[#218653] mt-1">
                  {normalStockCount}
                </div>
                <span className="text-[10px] text-emerald-800 font-bold block mt-0.5">
                  Niveau optimal
                </span>
              </div>

              {/* Card 3: Total catalogue */}
              <div
                onClick={() => setStockFilter('all')}
                className={`cursor-pointer rounded-2xl p-3 border transition shadow-xs relative overflow-hidden backdrop-blur-xs ${
                  stockFilter === 'all'
                    ? 'bg-blue-100/90 border-[#0B79D0] ring-2 ring-[#0B79D0]/20'
                    : 'bg-gradient-to-br from-blue-50/90 to-slate-50/70 border-blue-200/90 hover:border-blue-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-blue-950 uppercase tracking-wider">Total</span>
                  <Package className="w-3.5 h-3.5 text-[#0B79D0]" />
                </div>
                <div className="text-2xl font-black font-mono text-[#0B1730] mt-1">
                  {boutiqueProducts.length}
                </div>
                <span className="text-[10px] text-blue-800 font-bold block mt-0.5">
                  Tous les rayons
                </span>
              </div>
            </div>

            {/* Search, Sort and Filter Toolbar */}
            <div className="bg-white/90 backdrop-blur-xs p-2.5 rounded-2xl border border-[#E9EDF2] shadow-2xs space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex-1 relative">
                  <Search className="w-4 h-4 text-[#475467] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={stockSearchQuery}
                    onChange={e => setStockSearchQuery(e.target.value)}
                    placeholder="Rechercher par nom, catégorie, code..."
                    className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#39D6D0] focus:bg-white text-[#0B1730] transition placeholder:text-slate-400 font-medium"
                  />
                  {stockSearchQuery && (
                    <button
                      onClick={() => setStockSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Quick Sort Dropdown */}
                <select
                  value={stockSortMode}
                  onChange={e => setStockSortMode(e.target.value as any)}
                  className="text-[11px] font-extrabold bg-slate-50 border border-slate-200 rounded-xl py-2 px-2.5 text-[#0B1730] focus:outline-none focus:border-[#39D6D0] transition shrink-0 cursor-pointer"
                  title="Ordre de tri des articles"
                >
                  <option value="urgency">⚡ Tri : Urgence réassort</option>
                  <option value="name">🔤 Tri : Nom (A-Z)</option>
                  <option value="stock">📦 Tri : Stock croissant</option>
                </select>
              </div>

              {/* Status Filter Tabs */}
              <div className="flex items-center gap-1.5 bg-slate-100/70 p-1 rounded-xl text-xs font-semibold">
                <button
                  onClick={() => setStockFilter('all')}
                  className={`flex-1 py-1.5 rounded-lg transition text-center font-extrabold text-[11px] ${
                    stockFilter === 'all' ? 'bg-[#0B1730] text-white shadow-xs' : 'text-[#475467] hover:bg-white/60'
                  }`}
                >
                  Tous ({boutiqueProducts.length})
                </button>
                <button
                  onClick={() => setStockFilter('low')}
                  className={`flex-1 py-1.5 rounded-lg transition text-center flex items-center justify-center gap-1 font-extrabold text-[11px] ${
                    stockFilter === 'low' ? 'bg-[#D9822B] text-white shadow-xs' : 'text-[#D9822B] hover:bg-amber-50'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Sous le seuil ({lowStockCount})</span>
                </button>
                <button
                  onClick={() => setStockFilter('normal')}
                  className={`flex-1 py-1.5 rounded-lg transition text-center flex items-center justify-center gap-1 font-extrabold text-[11px] ${
                    stockFilter === 'normal' ? 'bg-[#218653] text-white shadow-xs' : 'text-[#218653] hover:bg-emerald-50'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Conformes ({normalStockCount})</span>
                </button>
              </div>
            </div>

            {/* Product items list with Color-coded Status Badges & Gauges */}
            <div className="space-y-3">
              {displayedStockProducts.length === 0 ? (
                <div className="bg-white/85 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-6 text-center text-xs text-[#475467] space-y-1.5 shadow-2xs">
                  <CheckCircle2 className="w-8 h-8 text-[#218653] mx-auto" />
                  <p className="font-extrabold text-[#0B1730]">Aucun article trouvé</p>
                  <p className="text-[11px] text-[#475467]">Modifiez les critères de recherche ou réinitialisez les filtres.</p>
                  <button
                    onClick={() => { setStockFilter('all'); setStockSearchQuery(''); }}
                    className="text-[#0B79D0] font-bold underline mt-2 block mx-auto cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                </div>
              ) : (
                displayedStockProducts.map(p => {
                  const isOutOfStock = p.currentStock === 0;
                  const isLowStock = !isOutOfStock && p.currentStock <= p.minStockQuantity;
                  const isNormal = p.currentStock > p.minStockQuantity;
                  const deficit = Math.max(0, p.minStockQuantity - p.currentStock);
                  const surplus = Math.max(0, p.currentStock - p.minStockQuantity);
                  const maxRef = Math.max(1, p.minStockQuantity);
                  const percentage = Math.min(100, Math.round((p.currentStock / maxRef) * 100));

                  return (
                    <div
                      key={p.id}
                      className={`bg-white/95 backdrop-blur-xs border rounded-2xl p-4 shadow-2xs space-y-3 transition hover:shadow-sm relative overflow-hidden ${
                        isOutOfStock
                          ? 'border-red-300 bg-red-50/40 ring-1 ring-red-400/25'
                          : isLowStock
                          ? 'border-amber-300 bg-amber-50/40 ring-1 ring-amber-400/25'
                          : 'border-[#E9EDF2] hover:border-emerald-300'
                      }`}
                    >
                      {/* Top Bar Indicator Color */}
                      <div
                        className={`absolute top-0 left-0 right-0 h-1.5 ${
                          isOutOfStock
                            ? 'bg-gradient-to-r from-red-500 via-[#D64545] to-red-600'
                            : isLowStock
                            ? 'bg-gradient-to-r from-amber-400 via-[#D9822B] to-orange-500'
                            : 'bg-gradient-to-r from-emerald-400 via-[#218653] to-teal-500'
                        }`}
                      />

                      {/* Header with Title and Visual Status Badge */}
                      <div className="flex items-start justify-between gap-2 pt-1">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-extrabold text-sm text-[#0B1730]">{p.name}</h3>

                            {/* VISUAL COLOR-CODED STATUS BADGE ON PRODUCT ITEMS */}
                            {isOutOfStock && (
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-black px-2.5 py-1 rounded-full bg-red-100 text-[#D64545] border border-red-300 shadow-2xs">
                                <span className="relative flex h-2 w-2">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
                                </span>
                                <AlertOctagon className="w-3.5 h-3.5 text-[#D64545] shrink-0" />
                                <span>RUPTURE CRITIQUE • 0 EN RAYON</span>
                              </span>
                            )}

                            {isLowStock && (
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-black px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-100 to-orange-100 text-[#8C4700] border border-amber-300 shadow-2xs">
                                <span className="relative flex h-2 w-2">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#D9822B]"></span>
                                </span>
                                <AlertTriangle className="w-3.5 h-3.5 text-[#D9822B] shrink-0" />
                                <span>SOUS LE SEUIL MINIMAL • DÉFICIT : -{deficit} {p.unit}s</span>
                              </span>
                            )}

                            {isNormal && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.8 rounded-full bg-emerald-50 text-[#218653] border border-emerald-200 shadow-2xs">
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#218653] shrink-0" />
                                <span>STOCK CONFORME (+{surplus} {p.unit}s)</span>
                              </span>
                            )}
                          </div>

                          <span className="text-[11px] text-[#475467] block">
                            Rayon : <strong>{p.category}</strong> • Seuil d'alerte configuré : <strong>{p.minStockQuantity} {p.unit}s</strong>
                          </span>
                        </div>

                        {/* Current Stock Pill */}
                        <div className="text-right shrink-0">
                          <span
                            className={`inline-block font-mono font-black text-sm px-3 py-1 rounded-xl border shadow-2xs ${
                              isOutOfStock
                                ? 'bg-red-100 text-[#D64545] border-red-300'
                                : isLowStock
                                ? 'bg-amber-100 text-[#D9822B] border-amber-300'
                                : 'bg-emerald-50 text-[#218653] border-emerald-200'
                            }`}
                          >
                            {p.currentStock} {p.unit}s
                          </span>
                        </div>
                      </div>

                      {/* COLOR-CODED STATUS UPDATE BANNER */}
                      <div
                        className={`p-3 rounded-xl border space-y-1.5 transition ${
                          isOutOfStock
                            ? 'bg-gradient-to-r from-red-100/90 via-red-50 to-rose-100/80 border-red-300 text-red-950'
                            : isLowStock
                            ? 'bg-gradient-to-r from-amber-100/90 via-amber-50 to-orange-100/80 border-amber-300 text-amber-950'
                            : 'bg-gradient-to-r from-emerald-50/90 via-teal-50/40 to-emerald-100/60 border-emerald-200 text-emerald-950'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                                isOutOfStock
                                  ? 'bg-red-600 text-white'
                                  : isLowStock
                                  ? 'bg-[#D9822B] text-white'
                                  : 'bg-[#218653] text-white'
                              }`}
                            >
                              {isOutOfStock ? 'Statut : Rupture' : isLowStock ? 'Statut : Sous le seuil' : 'Statut : Optimal'}
                            </span>
                            <span className="text-[10px] font-extrabold text-[#475467]">
                              {isOutOfStock
                                ? 'Alerte immédiate'
                                : isLowStock
                                ? `Seuil requis : ${p.minStockQuantity} ${p.unit}s`
                                : `Marge de sécurité : +${surplus} ${p.unit}s`}
                            </span>
                          </div>

                          <span className="font-mono font-black text-xs">
                            {p.currentStock} / {p.minStockQuantity} {p.unit}s ({percentage}%)
                          </span>
                        </div>

                        {/* Status explanation */}
                        <p className="text-[11px] font-bold leading-snug">
                          {isOutOfStock ? (
                            <span className="text-[#D64545]">
                              Rayon entièrement épuisé (0 en stock). Réapprovisionnement urgent de {p.minStockQuantity} {p.unit}(s) nécessaire pour assurer les ventes.
                            </span>
                          ) : isLowStock ? (
                            <span className="text-amber-950">
                              Attention, stock sous le seuil d'alerte ! Il manque <strong className="font-mono text-[#D9822B]">-{deficit} {p.unit}(s)</strong> pour revenir au seuil de sécurité.
                            </span>
                          ) : (
                            <span className="text-emerald-900">
                              Niveau sécurisé : stock suffisant pour couvrir l'activité courante (+{surplus} {p.unit}s au-dessus du seuil minimum).
                            </span>
                          )}
                        </p>
                      </div>

                      {/* VISUAL STOCK LEVEL GAUGE */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] font-bold text-[#475467]">
                          <span>Jauge par rapport au seuil minimum</span>
                          <span
                            className={
                              isOutOfStock
                                ? 'text-[#D64545] font-black'
                                : isLowStock
                                ? 'text-[#D9822B] font-black'
                                : 'text-[#218653] font-black'
                            }
                          >
                            {percentage}% du seuil requis
                          </span>
                        </div>
                        <div className="w-full bg-[#E9EDF2] h-2 rounded-full overflow-hidden p-0.5">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isOutOfStock
                                ? 'bg-[#D64545] w-2'
                                : isLowStock
                                ? 'bg-gradient-to-r from-amber-400 to-[#D9822B]'
                                : 'bg-gradient-to-r from-emerald-400 to-[#218653]'
                            }`}
                            style={{ width: `${Math.max(isOutOfStock ? 2 : 6, percentage)}%` }}
                          />
                        </div>
                      </div>

                      {/* Footer: Price, Quick Restock Action and Adjustment Button */}
                      <div className="flex items-center justify-between text-xs pt-2.5 border-t border-[#E9EDF2]/70 flex-wrap gap-2">
                        <div>
                          <span className="text-[#475467] font-medium">Prix vente : </span>
                          <strong className="font-mono font-black text-[#0B1730]">{formatFCFA(p.sellingPrice)}</strong>
                          <span className="text-[10px] text-[#475467] ml-1">/ {p.unit}</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {/* One-Tap Restock: missing deficit button if below threshold */}
                          {deficit > 0 && (
                            <button
                              onClick={() => quickAddStock(p, deficit)}
                              className="text-[11px] font-black text-amber-900 bg-amber-100 hover:bg-amber-200 px-2.5 py-1.5 rounded-lg border border-amber-300 transition active:scale-95 flex items-center gap-1 shadow-2xs"
                              title={`Ajouter exactement ${deficit} ${p.unit}(s) pour revenir au seuil minimum`}
                            >
                              <span>+{deficit}</span>
                              <span className="text-[9px] font-extrabold uppercase">(au seuil)</span>
                            </button>
                          )}

                          {/* Quick One-Tap Add Buttons */}
                          <button
                            onClick={() => quickAddStock(p, 5)}
                            className="text-[11px] font-bold text-[#0B1730] bg-[#F7F8FA] hover:bg-slate-200 px-2 py-1.5 rounded-lg border border-[#E9EDF2] transition active:scale-95"
                            title="Ajouter immédiatement 5 unités"
                          >
                            +5
                          </button>
                          <button
                            onClick={() => quickAddStock(p, 10)}
                            className="text-[11px] font-bold text-[#0B1730] bg-[#F7F8FA] hover:bg-slate-200 px-2 py-1.5 rounded-lg border border-[#E9EDF2] transition active:scale-95"
                            title="Ajouter immédiatement 10 unités"
                          >
                            +10
                          </button>

                          {/* Main Adjustment / Restock Button */}
                          <button
                            onClick={() => openStockAdjustment(p)}
                            className={`text-xs font-black px-3.5 py-1.5 rounded-xl border shadow-2xs transition active:scale-95 flex items-center gap-1.5 ${
                              isOutOfStock
                                ? 'bg-gradient-to-r from-red-600 to-rose-700 text-white border-red-500 hover:brightness-105'
                                : isLowStock
                                ? 'bg-gradient-to-r from-[#D9822B] to-amber-600 text-white border-amber-400 hover:brightness-105'
                                : 'bg-white hover:bg-slate-100 text-[#0B1730] border-[#E9EDF2]'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[3]" />
                            <span>{isOutOfStock || isLowStock ? 'Réapprovisionner' : 'Ajuster'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );

      // ----------------------------------------------------
      // ÉCRAN 5 : DÉPENSES
      // ----------------------------------------------------
      case 'expenses': {
        const expPerm = hasFeaturePermission(subscription, 'expensesTracking');
        if (!expPerm.allowed) {
          return (
            <div className="space-y-4 pb-24 animate-fadeIn relative">
              <div className="p-6 rounded-3xl bg-white/95 border border-slate-200 text-center space-y-4 shadow-sm">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0B1730] to-[#162a52] text-rose-400 flex items-center justify-center mx-auto shadow-xs">
                  <Wallet className="w-7 h-7" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <span className="text-[10px] font-black uppercase text-rose-600 tracking-wider">Fonctionnalité FERTY BUSINESS</span>
                  <h3 className="text-base font-black text-[#0B1730]">Suivi des Charges & Dépenses d'Exploitation</h3>
                  <p className="text-xs text-[#475467] leading-relaxed">
                    L'enregistrement des dépenses (loyers, factures, salaires) et le calcul précis du bénéfice net sont inclus dans l'offre <strong>FERTY BUSINESS (7 500 FCFA/mois)</strong>.
                  </p>
                </div>
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                  <button
                    onClick={() => setCurrentScreen('pricing')}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B1730] to-[#14284d] text-white text-xs font-black hover:opacity-95 transition active:scale-95 shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#39D6D0]" />
                    <span>Découvrir l'offre FERTY BUSINESS</span>
                  </button>
                  <button
                    onClick={() => setCurrentScreen('home')}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Retour à l'accueil
                  </button>
                </div>
              </div>
            </div>
          );
        }

        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Dépenses</h2>
                <p className="text-xs text-[#475467]">Charges d'exploitation enregistrées</p>
              </div>
              <button
                onClick={() => setShowNewExpenseModal(true)}
                className="bg-gradient-to-r from-[#0B1730] to-[#14284d] hover:to-[#0B1730] text-white font-extrabold text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-xs transition active:scale-95 border border-slate-700"
              >
                <Plus className="w-3.5 h-3.5 text-[#39D6D0]" />
                <span>Ajouter une dépense</span>
              </button>
            </div>

            {/* Total card pastel rose doux Commerce B avec liseré lumineux */}
            <div className="bg-gradient-to-br from-rose-50/90 via-rose-50/60 to-amber-50/40 border border-rose-200/90 rounded-2xl p-4.5 shadow-xs relative overflow-hidden backdrop-blur-xs">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-400 via-orange-400 to-[#D64545]" />
              <span className="text-xs font-bold text-rose-900 uppercase tracking-wider block mb-1">
                Total des dépenses d'exploitation
              </span>
              <div className="text-3xl font-black font-mono text-[#D64545]">
                {formatFCFA(expenses.reduce((s, e) => s + e.amount, 0))}
              </div>
            </div>

            {/* List */}
            <div className="space-y-2.5">
              {expenses.length === 0 ? (
                <div className="bg-white/80 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-6 text-center text-xs text-[#475467] shadow-2xs">
                  <p className="font-semibold text-[#0B1730]">Aucune dépense enregistrée.</p>
                  <p className="text-[11px] mt-0.5">Enregistrez vos factures, loyers et frais pour calculer vos bénéfices nets.</p>
                </div>
              ) : (
                expenses.map(e => (
                  <div key={e.id} className="bg-white/85 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-3.5 flex items-center justify-between text-xs shadow-2xs transition hover:shadow-xs">
                    <div>
                      <span className="font-bold text-[#0B1730] block">{e.description}</span>
                      <span className="text-[11px] text-[#475467] mt-0.5 block">
                        {e.category} • {new Date(e.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <span className="font-mono font-black text-sm text-[#D64545] bg-rose-50/80 px-2.5 py-1 rounded-lg border border-rose-200/80">
                      -{formatFCFA(e.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      }

      // ----------------------------------------------------
      // ÉCRAN 6 : RAPPORTS & BÉNÉFICES
      // ----------------------------------------------------
      case 'reports':
        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Rapports financiers</h2>
                <p className="text-xs text-[#475467]">Calculs basés sur vos ventes réelles</p>
              </div>
              <div className="flex bg-white/80 backdrop-blur-xs p-1 rounded-xl border border-[#E9EDF2] text-xs font-bold shadow-2xs">
                <button
                  onClick={() => setReportsPeriod('today')}
                  className={`px-3 py-1 rounded-lg transition ${reportsPeriod === 'today' ? 'bg-[#0B1730] text-white shadow-xs' : 'text-[#475467]'}`}
                >
                  Jour
                </button>
                <button
                  onClick={() => setReportsPeriod('month')}
                  className={`px-3 py-1 rounded-lg transition ${reportsPeriod === 'month' ? 'bg-[#0B1730] text-white shadow-xs' : 'text-[#475467]'}`}
                >
                  Mois
                </button>
              </div>
            </div>

            {/* Overview cards avec style Commerce B pastel et reflets lumineux */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-gradient-to-br from-emerald-50/90 via-emerald-50/60 to-teal-50/70 border border-emerald-200/90 rounded-2xl p-3 shadow-xs backdrop-blur-xs relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-0.5 bg-emerald-400 opacity-60" />
                <span className="text-[10px] text-emerald-900 font-bold block uppercase tracking-wider">Ventes</span>
                <span className="text-base font-black font-mono text-[#218653] mt-1 block">
                  {formatFCFA(todaySalesTotal)}
                </span>
                <span className="text-[10px] text-emerald-700 font-semibold">{todaySalesCount} vente(s)</span>
              </div>

              <div className="bg-gradient-to-br from-rose-50/90 via-rose-50/60 to-amber-50/60 border border-rose-200/90 rounded-2xl p-3 shadow-xs backdrop-blur-xs relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-0.5 bg-rose-400 opacity-60" />
                <span className="text-[10px] text-rose-900 font-bold block uppercase tracking-wider">Charges</span>
                <span className="text-base font-black font-mono text-[#D64545] mt-1 block">
                  {formatFCFA(expenses.reduce((s, e) => s + e.amount, 0))}
                </span>
                <span className="text-[10px] text-rose-700 font-semibold">{expenses.length} dépense(s)</span>
              </div>

              <div className="bg-gradient-to-br from-blue-50/90 via-blue-50/60 to-cyan-50/60 border border-blue-200/90 rounded-2xl p-3 shadow-xs backdrop-blur-xs relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-0.5 bg-blue-400 opacity-60" />
                <span className="text-[10px] text-[#0B79D0] font-bold block uppercase tracking-wider">Bénéfice</span>
                <span className="text-base font-black font-mono text-[#0B79D0] mt-1 block">
                  {formatFCFA(Math.max(0, todaySalesTotal - expenses.reduce((s, e) => s + e.amount, 0)))}
                </span>
                <span className="text-[10px] text-blue-700 font-semibold">Estimé net</span>
              </div>
            </div>

            {/* Top products */}
            <div className="bg-white/85 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-4 shadow-2xs space-y-3">
              <h3 className="font-extrabold text-xs text-[#0B1730] uppercase tracking-wider">Articles les plus vendus</h3>
              <div className="divide-y divide-[#E9EDF2]/70 text-xs">
                {boutiqueProducts.slice(0, 3).map((p, i) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-[#0B1730] block">{i + 1}. {p.name}</span>
                      <span className="text-[11px] text-[#475467]">{formatFCFA(p.sellingPrice)}</span>
                    </div>
                    <span className="text-xs font-bold text-[#218653] bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                      En stock : {p.currentStock}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      // ----------------------------------------------------
      // ÉCRAN 7 : CLIENTS ET CRÉDITS
      // ----------------------------------------------------
      case 'debts': {
        const debtPerm = hasFeaturePermission(subscription, 'customerManagement');
        if (!debtPerm.allowed) {
          return (
            <div className="space-y-4 pb-24 animate-fadeIn relative">
              <div className="p-6 rounded-3xl bg-white/95 border border-slate-200 text-center space-y-4 shadow-sm">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0B1730] to-[#162a52] text-[#39D6D0] flex items-center justify-center mx-auto shadow-xs">
                  <Users className="w-7 h-7" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <span className="text-[10px] font-black uppercase text-[#0B79D0] tracking-wider">Fonctionnalité FERTY BUSINESS</span>
                  <h3 className="text-base font-black text-[#0B1730]">Gestion des Clients, Carnets de Dettes & Règlements</h3>
                  <p className="text-xs text-[#475467] leading-relaxed">
                    Le suivi des arriérés, le carnet de crédit client, les acomptes et le fichier clients sont inclus dans l'offre <strong>FERTY BUSINESS (7 500 FCFA/mois)</strong>.
                  </p>
                </div>
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                  <button
                    onClick={() => setCurrentScreen('pricing')}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B1730] to-[#14284d] text-white text-xs font-black hover:opacity-95 transition active:scale-95 shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#39D6D0]" />
                    <span>Découvrir l'offre FERTY BUSINESS</span>
                  </button>
                  <button
                    onClick={() => setCurrentScreen('home')}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Retour à l'accueil
                  </button>
                </div>
              </div>
            </div>
          );
        }

        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Clients & Crédits</h2>
                <p className="text-xs text-[#475467]">Suivi des arriérés et des règlements</p>
              </div>
              <button
                onClick={() => setShowNewCustomerModal(true)}
                className="bg-gradient-to-r from-[#0B1730] to-[#14284d] hover:to-[#0B1730] text-white font-extrabold text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-xs transition active:scale-95 border border-slate-700"
              >
                <Plus className="w-3.5 h-3.5 text-[#39D6D0]" />
                <span>Nouveau client</span>
              </button>
            </div>

            {/* Total credit due banner pastel Commerce B */}
            <div className="bg-gradient-to-r from-rose-50/90 via-rose-50/60 to-indigo-50/60 border border-rose-200/90 rounded-2xl p-4.5 shadow-xs flex items-center justify-between relative overflow-hidden backdrop-blur-xs">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-400 via-purple-400 to-[#D64545]" />
              <div>
                <span className="text-xs font-bold text-rose-900 uppercase tracking-wider block">Total créances clients</span>
                <div className="text-3xl font-black font-mono text-[#D64545] mt-1">
                  {formatFCFA(totalCustomerDebt)}
                </div>
              </div>
              <span className="text-xs font-bold text-rose-900 bg-white/95 border border-rose-200 px-3 py-1.5 rounded-xl shadow-2xs">
                {customers.filter(c => c.currentDebt > 0).length} client(s) à relancer
              </span>
            </div>

            {/* Customer list */}
            <div className="space-y-2.5">
              {customers.map(c => (
                <div key={c.id} className="bg-white/85 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-3.5 flex items-center justify-between shadow-2xs text-xs transition hover:shadow-xs">
                  <div>
                    <span className="font-bold text-[#0B1730] block">{c.name}</span>
                    <span className="text-[11px] text-[#475467]">{c.phone}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`font-mono font-black text-sm px-2 py-0.5 rounded-md border ${
                      c.currentDebt > 0 ? 'text-[#D64545] bg-rose-50 border-rose-200' : 'text-[#218653] bg-emerald-50 border-emerald-200'
                    }`}>
                      {formatFCFA(c.currentDebt)}
                    </span>
                    {c.currentDebt > 0 && (
                      <button
                        onClick={() => {
                          setCustomerToRepay(c);
                          setRepaymentAmount(c.currentDebt);
                        }}
                        className="bg-gradient-to-r from-[#218653] to-teal-700 hover:to-[#218653] text-white font-bold text-[11px] px-3 py-1.5 rounded-xl shadow-2xs transition active:scale-95"
                      >
                        Encaisser
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      }

      // ----------------------------------------------------
      // HISTORIQUE DES VENTES
      // ----------------------------------------------------
      case 'sales':
        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Historique des ventes</h2>
                <p className="text-xs text-[#475467]">{sales.length} transactions enregistrées</p>
              </div>
              <button
                onClick={() => {
                  const csv = "Ticket,Client,Montant,Mode,Date\n" + sales.map(s => `${s.saleNumber},\"${s.customerName}\",${s.finalTotal},${s.paymentMethod},${new Date(s.createdAt).toISOString()}`).join("\n");
                  const blob = new Blob([csv], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `ventes_ferty_${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                  showToast('Export CSV téléchargé');
                }}
                className="text-xs font-bold text-[#0B1730] bg-white/90 hover:bg-slate-100 px-3.5 py-2 rounded-xl border border-[#E9EDF2] flex items-center gap-1.5 shadow-2xs transition active:scale-95"
              >
                <Download className="w-3.5 h-3.5 text-[#39D6D0]" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {sales.length === 0 ? (
                <div className="bg-white/80 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-8 text-center text-xs text-[#475467] shadow-2xs">
                  <p className="font-bold text-[#0B1730]">Aucune vente pour le moment.</p>
                  <p className="text-[11px] mt-0.5">Enregistrez des ventes depuis l'écran Caisse ou l'accueil.</p>
                </div>
              ) : (
                sales.map(s => (
                  <div
                    key={s.id}
                    onClick={() => setCompletedSale(s)}
                    className="bg-white/85 backdrop-blur-xs border border-[#E9EDF2] hover:border-[#39D6D0] rounded-2xl p-3.5 flex items-center justify-between shadow-2xs text-xs cursor-pointer transition hover:shadow-xs group"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-[#0B1730]">#{s.saleNumber}</span>
                        <span className="text-[10px] font-bold bg-[#F7F8FA] text-[#475467] px-2 py-0.5 rounded-full border border-[#E9EDF2]">
                          {s.paymentMethod === 'MOMO' ? 'MTN MoMo' : s.paymentMethod}
                        </span>
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.2 rounded-md ${
                            s.syncStatus === 'SYNCED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.syncStatus === 'LOCAL_SAVED'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {s.syncStatus === 'SYNCED'
                            ? '✓ Synchronisé'
                            : s.syncStatus === 'LOCAL_SAVED'
                            ? '⏳ Local (Attente réseau)'
                            : 'En cours'}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#475467] block mt-0.5">
                        {s.customerName || 'Client Comptoir'} • {new Date(s.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="font-mono font-black text-sm text-[#218653] bg-emerald-50/80 px-2.5 py-1 rounded-md border border-emerald-100 block">
                        +{formatFCFA(s.finalTotal)}
                      </span>
                      <span className="text-[10px] text-[#0B79D0] font-bold group-hover:underline mt-0.5 block">Voir ticket</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );

      // ----------------------------------------------------
      // ÉCRAN 8 : PROFIL ET PARAMÈTRES
      // ----------------------------------------------------
      case 'settings':
        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Paramètres de la boutique</h2>

            <div className="bg-white/90 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-4.5 space-y-3.5 text-xs shadow-2xs relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#39D6D0] via-[#218653] to-[#0B79D0]" />
              <span className="font-extrabold text-[#0B1730] uppercase tracking-wider block">Informations générales</span>
              <div>
                <label className="text-[#475467] font-bold block mb-1">Nom du commerce</label>
                <input
                  type="text"
                  value={settings.storeName}
                  onChange={e => setSettings({ ...settings, storeName: e.target.value })}
                  className="w-full p-2.5 border border-[#E9EDF2] rounded-xl text-xs font-semibold text-[#0B1730] bg-white focus:outline-none focus:border-[#39D6D0]"
                />
              </div>

              <div>
                <label className="text-[#475467] font-bold block mb-1">Slogan officiel</label>
                <input
                  type="text"
                  value={settings.slogan}
                  onChange={e => setSettings({ ...settings, slogan: e.target.value })}
                  className="w-full p-2.5 border border-[#E9EDF2] rounded-xl text-xs font-semibold text-[#0B1730] bg-white focus:outline-none focus:border-[#39D6D0]"
                />
              </div>

              <div>
                <label className="text-[#475467] font-bold block mb-1">Devise de transaction</label>
                <input
                  type="text"
                  disabled
                  value="Franc CFA (FCFA / XAF)"
                  className="w-full p-2.5 bg-[#F7F8FA] border border-[#E9EDF2] rounded-xl text-xs font-black text-[#0B1730]"
                />
              </div>

              <button
                type="button"
                onClick={async () => {
                  try {
                    localStorage.setItem('ferty_settings', JSON.stringify(settings));
                  } catch (_) {}
                  if (currentUser.accountId && currentBoutique.id !== 'unassigned') {
                    await syncStoreSettingsToSupabase(settings, currentUser.accountId, currentBoutique.id).catch(() => {});
                  }
                  if (currentBoutique.id !== 'unassigned') {
                    enqueueOfflineOperation('SETTINGS', 'UPDATE', {
                      ...settings,
                      boutiqueId: currentBoutique.id
                    });
                    processSyncQueue().catch(() => {});
                  }
                  showToast('Paramètres de la boutique enregistrés.');
                }}
                className="w-full py-2.5 bg-[#0B1730] hover:bg-[#162a52] text-[#39D6D0] font-black text-xs rounded-xl flex items-center justify-center gap-1.5 transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Enregistrer les paramètres</span>
              </button>
            </div>

            {/* Offline status info */}
            <div className="bg-emerald-50/80 backdrop-blur-xs border border-emerald-200/90 rounded-2xl p-4.5 text-xs space-y-1.5 shadow-2xs">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-[#218653] animate-pulse" />
                <strong className="text-[#0B1730] font-bold">Fonctionnement hors-ligne sécurisé</strong>
              </div>
              <p className="text-emerald-950 text-[11px] leading-relaxed">
                Toutes vos ventes et stocks sont enregistrés en continu sur cet appareil. Aucune perte de données en cas de coupure de réseau.
              </p>
            </div>

            {/* Carte Sauvegarde & Données dans Paramètres */}
            <div className="bg-white border border-[#E9EDF2] rounded-2xl p-4 text-xs space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#39D6D0]" />
                  <strong className="text-[#0B1730]">Sauvegarde complète du commerce</strong>
                </div>
                <span className="text-[10px] text-[#218653] font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                  À jour
                </span>
              </div>
              <p className="text-[#475467] text-[11px]">
                Téléchargez un fichier de sauvegarde (.json) contenant l'ensemble de votre boutique ou restaurez des données sur un nouvel appareil.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="py-2.5 px-3 bg-[#39D6D0] hover:bg-[#2dc4be] text-[#0B1730] font-black rounded-xl flex items-center justify-center gap-1.5 transition text-xs shadow-xs"
                >
                  <Download className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Exporter (.json)</span>
                </button>
                <label className="py-2.5 px-3 bg-[#F7F8FA] hover:bg-slate-200 border border-[#E9EDF2] text-[#0B1730] font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition text-xs">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Restaurer</span>
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Logout button */}
            <button
              onClick={handleLogout}
              className="w-full py-2.5 bg-[#F7F8FA] hover:bg-rose-50 text-[#D64545] border border-[#E9EDF2] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Changer d'utilisateur / Déconnexion</span>
            </button>
          </div>
        );

      // ----------------------------------------------------
      // ÉCRAN DÉDIÉ : SAUVEGARDE & SÉCURITÉ DES DONNÉES
      // ----------------------------------------------------
      case 'backup':
        return (
          <div className="space-y-4 pb-28 animate-fadeIn relative">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Sauvegarde & Données</h2>
                <p className="text-xs text-[#475467]">Sécurité, export hors-ligne et restauration</p>
              </div>
              <button
                onClick={() => setCurrentScreen('home')}
                className="text-xs font-bold text-[#0B1730] bg-white/90 hover:bg-slate-100 border border-[#E9EDF2] px-3.5 py-1.5 rounded-xl transition shadow-2xs"
              >
                ← Retour
              </button>
            </div>

            {/* État de la persistance locale */}
            <div className="bg-white/90 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-4.5 shadow-xs space-y-3 relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 via-[#39D6D0] to-[#0B79D0]" />

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#218653] flex items-center justify-center border border-emerald-100">
                    <ShieldCheck className="w-5 h-5 text-[#218653]" />
                  </div>
                  <div>
                    <strong className="text-xs font-extrabold text-[#0B1730] block">Stockage local actif & sécurisé</strong>
                    <span className="text-[11px] text-[#218653] font-bold">Toutes vos données sont enregistrées en direct</span>
                  </div>
                </div>
                <span className="text-[10px] bg-emerald-100/80 text-[#218653] border border-emerald-200 px-2.5 py-0.5 rounded-full font-black">
                  Protégé
                </span>
              </div>

              {/* Inventaire des données sauvegardées */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E9EDF2] text-xs">
                <div className="bg-[#F7F8FA] p-2.5 rounded-xl border border-[#E9EDF2]">
                  <span className="text-[10px] text-[#475467] block">Ventes notées</span>
                  <span className="font-mono font-black text-[#0B1730] text-sm">{sales.length}</span>
                </div>
                <div className="bg-[#F7F8FA] p-2.5 rounded-xl border border-[#E9EDF2]">
                  <span className="text-[10px] text-[#475467] block">Articles catalogue</span>
                  <span className="font-mono font-black text-[#0B1730] text-sm">{products.length}</span>
                </div>
                <div className="bg-[#F7F8FA] p-2.5 rounded-xl border border-[#E9EDF2]">
                  <span className="text-[10px] text-[#475467] block">Clients & Dettes</span>
                  <span className="font-mono font-black text-[#0B1730] text-sm">{customers.length}</span>
                </div>
                <div className="bg-[#F7F8FA] p-2.5 rounded-xl border border-[#E9EDF2]">
                  <span className="text-[10px] text-[#475467] block">Dépenses notées</span>
                  <span className="font-mono font-black text-[#0B1730] text-sm">{expenses.length}</span>
                </div>
              </div>
            </div>

            {/* Action 1 : Exporter une sauvegarde complète */}
            <div className="bg-white/90 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-4.5 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-cyan-50 text-[#0B79D0] flex items-center justify-center border border-cyan-100">
                  <Download className="w-4 h-4 text-[#0B79D0]" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#0B1730]">Créer une sauvegarde complète</h3>
                  <p className="text-[11px] text-[#475467]">Télécharge un fichier JSON contenant l'intégralité de vos ventes, stocks, clients et dépenses.</p>
                </div>
              </div>

              <button
                onClick={handleExportBackup}
                className="w-full h-12 bg-gradient-to-r from-[#39D6D0] to-[#25b5af] hover:from-[#42e4de] hover:to-[#2bc0ba] text-[#0B1730] font-black text-xs rounded-xl flex items-center justify-center gap-2 shadow-xs transition active:scale-[0.99] border border-white/40"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                <span>Télécharger le fichier de sauvegarde (.json)</span>
              </button>
            </div>

            {/* Action 2 : Restaurer une sauvegarde */}
            <div className="bg-white/90 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-4.5 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#0B1730] flex items-center justify-center border border-[#E9EDF2]">
                  <Upload className="w-4 h-4 text-[#0B1730]" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#0B1730]">Restaurer une sauvegarde existante</h3>
                  <p className="text-[11px] text-[#475467]">Rechargez vos données sur un nouveau smartphone ou après réinitialisation.</p>
                </div>
              </div>

              <label className="w-full h-12 bg-white/90 hover:bg-slate-100 border border-[#E9EDF2] text-[#0B1730] font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition shadow-2xs">
                <Upload className="w-4 h-4 text-[#0B1730]" />
                <span>Sélectionner un fichier de sauvegarde (.json)</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </label>
            </div>

            {/* Explications & Bonnes pratiques */}
            <div className="bg-white/70 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-4 text-xs text-[#475467] space-y-2">
              <strong className="text-[#0B1730] block font-bold">Conseils pour votre commerce :</strong>
              <p>• <strong>Sauvegarde régulière :</strong> Téléchargez une sauvegarde chaque fin de semaine sur votre téléphone, carte mémoire ou clé USB.</p>
              <p>• <strong>Zéro perte de données :</strong> Vos données restent sur l'appareil même lorsque l'application est fermée ou en cas de coupure de courant.</p>
              <p>• <strong>Changement d'appareil :</strong> En cas de changement de téléphone, le fichier téléchargé permet de retrouver tous vos stocks et crédits en 2 secondes.</p>
            </div>
          </div>
        );

      // ----------------------------------------------------
      // ÉCRAN 8 BIS : OFFRES & TARIFS FERTY (COMMERCIAL)
      // ----------------------------------------------------
      case 'pricing':
        return (
          <CommercialPricingPage
            currentSubscription={subscription}
            onSubscriptionUpdated={(newSub) => {
              setSubscription(newSub);
              saveSubscription(newSub);
            }}
            onClose={() => setCurrentScreen('home')}
            onExportData={handleExportBackup}
            onShowToast={showToast}
          />
        );

      // ----------------------------------------------------
      // ÉCRAN 9 : MENU (SECTION 4 DU PROMPT)
      // ----------------------------------------------------
      case 'more':
        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            {/* Header User profile */}
            <div className="bg-white/90 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl p-4.5 flex items-center gap-3 shadow-xs relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#39D6D0] via-[#218653] to-[#0B79D0]" />
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0B1730] to-[#162a52] text-[#39D6D0] font-black flex items-center justify-center text-sm shadow-xs border border-slate-700">
                {currentUser.fullName.slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1">
                <strong className="text-sm font-extrabold text-[#0B1730] block">{currentUser.fullName}</strong>
                <span className="text-xs text-[#475467] font-medium">{currentBoutique.name} • {currentBoutique.city}</span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#218653] border border-emerald-200">
                En ligne
              </span>
            </div>

            {/* Menu List */}
            <div className="bg-white/85 backdrop-blur-xs border border-[#E9EDF2] rounded-2xl divide-y divide-[#E9EDF2]/70 text-xs shadow-xs overflow-hidden">
              {/* Commercial Subscription Tile */}
              <button
                onClick={() => setCurrentScreen('pricing')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-teal-50/50 transition bg-gradient-to-r from-teal-50/60 via-sky-50/30 to-transparent"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#0B1730] text-[#39D6D0] flex items-center justify-center shrink-0 shadow-2xs">
                    <Sparkles className="w-4 h-4 text-[#39D6D0]" />
                  </div>
                  <div className="text-left">
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-[#0B1730] block">Offre & Tarifs FERTY</span>
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-[#0B1730] text-[#39D6D0]">
                        {FERTY_PLANS[subscription.planId].name}
                      </span>
                    </div>
                    <span className="text-[10px] text-[#475467] font-medium">
                      {subscription.status === 'TRIAL_ACTIVE'
                        ? `Essai gratuit en cours (${getDaysRemaining(subscription)}j restants)`
                        : isReadOnlyMode(subscription)
                        ? 'Accès expiré • Mode consultation'
                        : `${FERTY_PLANS[subscription.planId].priceMonthlyFCFA.toLocaleString('fr-FR')} FCFA / mois`}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>
              <button
                onClick={() => setCurrentScreen('debts')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <Users className="w-4 h-4 text-[#0B1730]" />
                  <span className="font-bold text-[#0B1730]">Clients & Crédits</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => setCurrentScreen('expenses')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <Wallet className="w-4 h-4 text-[#D64545]" />
                  <span className="font-bold text-[#0B1730]">Dépenses d'exploitation</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => setCurrentScreen('sales')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-[#218653]" />
                  <span className="font-bold text-[#0B1730]">Journal des ventes</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => setCurrentScreen('reports')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <TrendingUp className="w-4 h-4 text-[#0B79D0]" />
                  <span className="font-bold text-[#0B1730]">Rapports financiers</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => setCurrentScreen('backup')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-emerald-50/50 transition bg-emerald-50/25"
              >
                <div className="flex items-center gap-3">
                  <Database className="w-4 h-4 text-[#218653]" />
                  <div>
                    <span className="font-bold text-[#0B1730] block">Sauvegarde & Restauration</span>
                    <span className="text-[10px] text-[#218653] font-semibold">Export / Import complet (.json)</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => setCurrentScreen('settings')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <Settings className="w-4 h-4 text-[#475467]" />
                  <span className="font-bold text-[#0B1730]">Paramètres de la boutique</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => setCurrentScreen('employees')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <Users className="w-4 h-4 text-[#0B1730]" />
                  <div className="text-left">
                    <span className="font-bold text-[#0B1730] block">Employés & Rôles</span>
                    <span className="text-[10px] text-[#475467]">
                      {users.length} / {FERTY_PLANS[subscription.planId].maxUsers > 10 ? 'Illimité' : FERTY_PLANS[subscription.planId].maxUsers} utilisateur(s) autorisés
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => setCurrentScreen('boutiques')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <Building2 className="w-4 h-4 text-[#0B79D0]" />
                  <div className="text-left">
                    <span className="font-bold text-[#0B1730] block">Mes Boutiques (Points de Vente)</span>
                    <span className="text-[10px] text-[#475467]">
                      {boutiques.length} / {FERTY_PLANS[subscription.planId].maxBoutiques > 10 ? 'Illimité' : FERTY_PLANS[subscription.planId].maxBoutiques} boutique(s)
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => setCurrentScreen('suppliers')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <Package className="w-4 h-4 text-[#D9822B]" />
                  <span className="font-bold text-[#0B1730]">Fournisseurs & Achats</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => setCurrentScreen('invoices')}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <FileText className="w-4 h-4 text-[#218653]" />
                  <span className="font-bold text-[#0B1730]">Factures & Reçus d'abonnement</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              <button
                onClick={() => {
                  setActiveWorkspace('SELLER');
                  showToast('Basculement vers Caisse Mobile Vendeur Android');
                }}
                className="w-full p-3.5 flex items-center justify-between hover:bg-emerald-50/50 transition bg-emerald-50/30"
              >
                <div className="flex items-center gap-3">
                  <ShoppingCart className="w-4 h-4 text-[#218653]" />
                  <div className="text-left">
                    <span className="font-bold text-[#218653] block">Mode Vendeur Mobile (Android)</span>
                    <span className="text-[10px] text-[#475467]">Caisse rapide & ergonomie smartphone</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#218653]" />
              </button>

              {/* Application Mobile Android pour le commerçant */}
              <button
                onClick={() => setShowAndroidModal(true)}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <Smartphone className="w-4 h-4 text-[#0B1730]" />
                  <div className="text-left">
                    <span className="font-bold text-[#0B1730] block">Application Mobile Android (PWA)</span>
                    <span className="text-[10px] text-[#475467]">Installation sur smartphone & usage hors-ligne</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>

              {/* Console FERTY ADMIN : Strictement réservée à FERTY_ADMIN */}
              {currentUser.role === 'FERTY_ADMIN' && (
                <button
                  onClick={() => {
                    setActiveWorkspace('ADMIN');
                    showToast('Accès à la Console FERTY ADMIN');
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-indigo-50/50 transition bg-indigo-50/20"
                >
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    <div className="text-left">
                      <span className="font-bold text-indigo-950 block">Administration Générale FERTY</span>
                      <span className="text-[10px] text-indigo-600">Réservé à l'équipe FERTY Cameroun</span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-indigo-600" />
                </button>
              )}

              {/* Exploration des variantes : Strictement réservée au rôle TESTER */}
              {currentUser.role === 'TESTER' && (
                <button
                  onClick={() => {
                    setCurrentScreen('home');
                    setShowComparator(true);
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-teal-50/50 transition bg-teal-50/25"
                >
                  <div className="flex items-center gap-3">
                    <Sparkles className="w-4 h-4 text-[#39D6D0]" />
                    <div>
                      <span className="font-bold text-[#0B1730] block">Exploration FERTY PRO (3 Variantes)</span>
                      <span className="text-[10px] text-[#475467]">Variante B Active (Commerce Chic & Filigrane)</span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#475467]" />
                </button>
              )}

              <button
                onClick={() => setShowDesignSystemModal(true)}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <Sparkles className="w-4 h-4 text-[#0B79D0]" />
                  <span className="font-bold text-[#0B1730]">Charte Graphique FERTY</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#475467]" />
              </button>
            </div>

            {/* Logout button */}
            <button
              onClick={handleLogout}
              className="w-full py-3 bg-white/90 hover:bg-rose-50 text-[#D64545] border border-rose-200/80 font-bold text-xs rounded-2xl flex items-center justify-center gap-1.5 transition shadow-2xs"
            >
              <LogOut className="w-4 h-4" />
              <span>Changer d'utilisateur / Déconnexion</span>
            </button>
          </div>
        );

      // ----------------------------------------------------
      // GESTION DES EMPLOYÉS ET DES RÔLES (SELON PACKAGE)
      // ----------------------------------------------------
      case 'employees': {
        const planConfig = FERTY_PLANS[subscription.planId];
        const canAddUser = users.length < planConfig.maxUsers;
        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Gestion des employés</h2>
                <p className="text-xs text-[#475467]">
                  {users.length} employé(s) actif(s) • Quota : {planConfig.maxUsers > 10 ? 'Illimité' : planConfig.maxUsers} max
                </p>
              </div>
              <button
                onClick={() => {
                  if (!canAddUser) {
                    showToast(
                      `Quota atteint (${users.length}/${planConfig.maxUsers}). Passez à l'offre supérieure pour ajouter des employés.`
                    );
                    setCurrentScreen('pricing');
                    return;
                  }
                  setShowNewEmployeeModal(true);
                }}
                className={`text-xs font-black px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition active:scale-95 ${
                  canAddUser
                    ? 'bg-[#0B1730] text-[#39D6D0] hover:bg-[#162a52]'
                    : 'bg-amber-100 text-amber-900 border border-amber-300'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{canAddUser ? 'Ajouter employé' : 'Améliorer offre'}</span>
              </button>
            </div>

            {/* Quota reminder banner */}
            <div className="bg-[#F7F8FA] border border-[#E9EDF2] p-3.5 rounded-2xl text-xs space-y-1">
              <div className="flex items-center justify-between font-bold">
                <span className="text-[#0B1730]">Offre active : {planConfig.name}</span>
                <span className="text-[#218653] font-mono">
                  {users.length} / {planConfig.maxUsers > 10 ? 'Illimité' : planConfig.maxUsers} utilisateur(s)
                </span>
              </div>
              <p className="text-[11px] text-[#475467]">
                {subscription.planId === 'START'
                  ? 'FERTY START (3 000 FCFA) comprend 1 seul utilisateur. FERTY BUSINESS (7 500 FCFA) permet jusqu’à 3 utilisateurs.'
                  : subscription.planId === 'BUSINESS'
                  ? 'FERTY BUSINESS permet 3 utilisateurs avec rôles distincts. Pour des utilisateurs illimités, choisissez FERTY PRO.'
                  : 'FERTY PRO : Nombre d’utilisateurs illimité et traçabilité avancée par employé.'}
              </p>
            </div>

            {/* New Employee Form Modal */}
            {showNewEmployeeModal && (
              <form onSubmit={handleCreateEmployee} className="bg-white border-2 border-[#39D6D0] p-4 rounded-2xl shadow-lg space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-xs text-[#0B1730]">Créer un nouvel employé</h3>
                  <button
                    type="button"
                    onClick={() => setShowNewEmployeeModal(false)}
                    className="text-xs text-slate-400 font-bold"
                  >
                    Fermer
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Nom complet :</label>
                    <input
                      type="text"
                      value={newEmployeeName}
                      onChange={e => setNewEmployeeName(e.target.value)}
                      placeholder="Ex: Jean Paul Nguema"
                      className="w-full p-2 bg-[#F7F8FA] border border-slate-200 rounded-xl text-xs font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Identifiant de connexion :</label>
                    <input
                      type="text"
                      value={newEmployeeUsername}
                      onChange={e => setNewEmployeeUsername(e.target.value)}
                      placeholder="Ex: jp_caisse"
                      className="w-full p-2 bg-[#F7F8FA] border border-slate-200 rounded-xl text-xs font-bold"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Téléphone (optionnel) :</label>
                  <input
                    type="tel"
                    value={newEmployeePhone}
                    onChange={e => setNewEmployeePhone(e.target.value)}
                    placeholder="677 00 00 00"
                    className="w-full p-2 bg-[#F7F8FA] border border-slate-200 rounded-xl text-xs font-bold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Rôle :</label>
                    <select
                      value={newEmployeeRole}
                      onChange={e => setNewEmployeeRole(e.target.value as UserRole)}
                      className="w-full p-2 bg-[#F7F8FA] border border-slate-200 rounded-xl text-xs font-bold"
                    >
                      <option value="CAISSIER">Caissier (Ventes)</option>
                      <option value="GERANT">Gérant / Co-propriétaire</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Code PIN choisi :</label>
                    <input
                      type="password"
                      minLength={4}
                      maxLength={32}
                      value={newEmployeePin}
                      onChange={e => setNewEmployeePin(e.target.value)}
                      placeholder="Min. 4 caractères"
                      className="w-full p-2 bg-[#F7F8FA] border border-slate-200 rounded-xl text-xs font-bold"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#0B1730] text-[#39D6D0] font-black text-xs rounded-xl shadow-xs"
                >
                  Enregistrer l'employé dans Supabase
                </button>
              </form>
            )}

            {/* List of employees */}
            <div className="space-y-2.5">
              {users.map(u => (
                <div
                  key={u.id}
                  className="bg-white border border-[#E9EDF2] p-3.5 rounded-2xl shadow-2xs flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#0B1730] text-[#39D6D0] font-black flex items-center justify-center text-xs">
                      {u.fullName.charAt(0)}
                    </div>
                    <div>
                      <div className="font-extrabold text-xs text-[#0B1730]">{u.fullName}</div>
                      <div className="text-[10px] text-[#475467] flex items-center gap-2 mt-0.5">
                        <span className="font-bold text-[#0B79D0]">Rôle : {u.role}</span>
                        <span>• Code PIN configuré</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-black ${
                        u.role === 'ADMIN'
                          ? 'bg-purple-100 text-purple-800'
                          : u.role === 'GERANT'
                          ? 'bg-blue-100 text-blue-800'
                          : u.role === 'CAISSIER'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {u.role}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      }

      // ----------------------------------------------------
      // GESTION DES BOUTIQUES (MULTI-POINTS DE VENTE PRO)
      // ----------------------------------------------------
      case 'boutiques': {
        const planConfig = FERTY_PLANS[subscription.planId];
        const canAddBoutique = boutiques.length < planConfig.maxBoutiques;
        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Mes Boutiques</h2>
                <p className="text-xs text-[#475467]">
                  {boutiques.length} boutique(s) répertoriée(s) • Quota : {planConfig.maxBoutiques > 10 ? 'Illimité' : planConfig.maxBoutiques} max
                </p>
              </div>
              <button
                onClick={() => {
                  if (!canAddBoutique) {
                    showToast(
                      `Le multi-boutiques requiert l'offre FERTY PRO (15 000 FCFA/mois). Votre offre actuelle est limitée à 1 boutique.`
                    );
                    setCurrentScreen('pricing');
                    return;
                  }
                  setShowNewBoutiqueModal(true);
                }}
                className={`text-xs font-black px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition active:scale-95 ${
                  canAddBoutique
                    ? 'bg-[#0B1730] text-[#39D6D0] hover:bg-[#162a52]'
                    : 'bg-amber-100 text-amber-900 border border-amber-300'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{canAddBoutique ? 'Créer boutique' : 'Activer FERTY PRO'}</span>
              </button>
            </div>

            {/* Modal de création de boutique */}
            {showNewBoutiqueModal && (
              <form onSubmit={handleCreateBoutique} className="bg-white border-2 border-[#39D6D0] p-4 rounded-2xl shadow-lg space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-xs text-[#0B1730]">Créer une nouvelle boutique (FERTY PRO)</h3>
                  <button
                    type="button"
                    onClick={() => setShowNewBoutiqueModal(false)}
                    className="text-xs text-slate-400 font-bold"
                  >
                    Fermer
                  </button>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Nom de la boutique :</label>
                  <input
                    type="text"
                    value={newBoutiqueName}
                    onChange={e => setNewBoutiqueName(e.target.value)}
                    placeholder="Ex: FERTY Dépôt Akwa 2"
                    className="w-full p-2 bg-[#F7F8FA] border border-slate-200 rounded-xl text-xs font-bold"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Ville camerounaise :</label>
                    <select
                      value={newBoutiqueCity}
                      onChange={e => setNewBoutiqueCity(e.target.value)}
                      className="w-full p-2 bg-[#F7F8FA] border border-slate-200 rounded-xl text-xs font-bold"
                    >
                      <option value="Yaoundé">Yaoundé</option>
                      <option value="Douala">Douala</option>
                      <option value="Bafoussam">Bafoussam</option>
                      <option value="Garoua">Garoua</option>
                      <option value="Bamenda">Bamenda</option>
                      <option value="Kribi">Kribi</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Quartier / Adresse :</label>
                    <input
                      type="text"
                      value={newBoutiqueAddress}
                      onChange={e => setNewBoutiqueAddress(e.target.value)}
                      placeholder="Ex: Marché Central"
                      className="w-full p-2 bg-[#F7F8FA] border border-slate-200 rounded-xl text-xs font-bold"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#0B1730] text-[#39D6D0] font-black text-xs rounded-xl shadow-xs"
                >
                  Ajouter ce point de vente
                </button>
              </form>
            )}

            {/* List of boutiques */}
            <div className="space-y-2.5">
              {boutiques.map(b => (
                <div
                  key={b.id}
                  onClick={() => {
                    setCurrentBoutique(b);
                    if (authToken) {
                      fetchAndStoreServerLicense(authToken, b.id).catch(() => {});
                    }
                    showToast(`Boutique active : ${b.name}`);
                  }}
                  className={`p-4 rounded-2xl border cursor-pointer transition shadow-2xs flex items-center justify-between gap-3 ${
                    currentBoutique.id === b.id
                      ? 'bg-white border-[#39D6D0] ring-2 ring-[#39D6D0]/30'
                      : 'bg-white/90 border-[#E9EDF2] hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#0B1730] flex items-center justify-center">
                      <Building2 className="w-5 h-5 text-[#39D6D0]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="text-xs font-extrabold text-[#0B1730]">{b.name}</strong>
                        {currentBoutique.id === b.id && (
                          <span className="text-[9px] bg-emerald-100 text-emerald-800 font-black px-1.5 py-0.2 rounded">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#475467] mt-0.5">
                        {b.city} • {b.address} ({b.phone})
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-mono font-bold text-slate-400">{b.code}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      }

      // ----------------------------------------------------
      // GESTION DES FOURNISSEURS ET ACHATS (BUSINESS & PRO)
      // ----------------------------------------------------
      case 'suppliers': {
        const perm = hasFeaturePermission(subscription, 'supplierManagement');
        if (!perm.allowed) {
          return (
            <div className="space-y-4 pb-24 animate-fadeIn">
              <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
                <h3 className="text-sm font-black text-amber-900">Fournisseurs & Achats réservés à FERTY BUSINESS</h3>
                <p className="text-xs text-amber-800 leading-relaxed max-w-sm mx-auto">
                  La gestion complète des fournisseurs, dettes d’approvisionnement et commandes d’achat est incluse dans
                  FERTY BUSINESS (7 500 FCFA/mois) et FERTY PRO (15 000 FCFA/mois).
                </p>
                <button
                  onClick={() => setCurrentScreen('pricing')}
                  className="px-5 py-2.5 bg-[#0B1730] text-[#39D6D0] font-black text-xs rounded-xl shadow-md"
                >
                  Découvrir les offres FERTY
                </button>
              </div>
            </div>
          );
        }

        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Fournisseurs & Achats</h2>
                <p className="text-xs text-[#475467]">{suppliers.length} fournisseur(s) répertorié(s)</p>
              </div>
            </div>

            <div className="space-y-2.5">
              {suppliers.map(s => (
                <div
                  key={s.id}
                  className="p-3.5 bg-white border border-[#E9EDF2] rounded-2xl shadow-2xs flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-extrabold text-[#0B1730]">{s.name}</div>
                    <div className="text-[11px] text-[#475467] mt-0.5">
                      {s.address} • Tél: {s.phone}
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] text-[#475467] block">Dette fournisseur</span>
                    <span className="font-mono font-black text-xs text-[#D64545]">
                      {formatFCFA(s.currentDebt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      }

      // ----------------------------------------------------
      // FACTURES & HISTORIQUE DES PAIEMENTS
      // ----------------------------------------------------
      case 'invoices':
        return (
          <div className="space-y-4 pb-24 animate-fadeIn relative">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0B1730] tracking-tight">Factures & Reçus d'Abonnement</h2>
                <p className="text-xs text-[#475467]">Historique certifié de vos souscriptions FERTY en Francs CFA</p>
              </div>
            </div>

            <div className="bg-white border border-[#E9EDF2] rounded-2xl p-4 shadow-2xs space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-[#E9EDF2]">
                <div>
                  <span className="font-mono font-bold text-[#0B1730] block">#FACT-202610-001</span>
                  <span className="text-[10px] text-[#475467]">Offre : {FERTY_PLANS[subscription.planId].name}</span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-black text-sm text-[#0B1730]">
                    {FERTY_PLANS[subscription.planId].priceMonthlyFCFA.toLocaleString('fr-FR')} FCFA
                  </span>
                  <span className="text-[10px] font-bold text-emerald-600 block">
                    {subscription.status === 'TRIAL_ACTIVE' ? 'Essai 14j (0 FCFA)' : 'Payé via MoMo'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#475467] pt-1">
                <span>Règlement : MTN Mobile Money / Orange Money</span>
                <button
                  onClick={() => showToast('Reçu PDF officiel FERTY téléchargé.')}
                  className="text-[#39D6D0] hover:underline font-bold"
                >
                  Télécharger reçu
                </button>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0B1730] flex flex-col font-sans select-none antialiased">
      {/* ============================================================== */}
      {/* VÉRIFICATION DE BLOCAGE EFFECTIF ET RÉVOCATION EN DIRECT         */}
      {/* ============================================================== */}
      {isAuthenticated && currentUser?.isBlocked && (
        <div className="fixed inset-0 z-50 bg-[#0B1730]/95 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border-2 border-red-500 text-center space-y-4 animate-scaleUp">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto text-red-600">
              <AlertOctagon className="w-10 h-10" />
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-black uppercase tracking-wider text-red-600 bg-red-50 px-3 py-1 rounded-full border border-red-200">
                Session Révoquée • Profil Bloqué
              </span>
              <h2 className="text-xl font-black text-[#0B1730] mt-2">
                Accès Suspendu par l'Administration
              </h2>
              <p className="text-xs font-semibold text-[#475467]">
                Le profil <strong className="text-[#0B1730]">{currentUser.fullName}</strong> (@{currentUser.username}) a été bloqué par la direction FERTY.
              </p>
            </div>
            
            <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 text-left text-xs space-y-1">
              <div className="font-bold text-red-800">Motif de la suspension :</div>
              <div className="text-red-700 italic font-medium">« {currentUser.blockReason || 'Suspension administrative'} »</div>
              {currentUser.blockedAt && (
                <div className="text-[10px] text-red-500 mt-1">
                  Bloqué le : {new Date(currentUser.blockedAt).toLocaleString('fr-FR')}
                </div>
              )}
            </div>

            <p className="text-xs text-[#475467] leading-relaxed">
              Toutes les opérations commerciales (ventes, encaissements, stocks) sont temporairement verrouillées pour ce compte.
            </p>

            <div className="pt-2 flex flex-col gap-2">
              <button
                onClick={handleLogout}
                className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Fermer la session & Retour aux accès
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* EN-TÊTE OFFICIEL FERTY (ÉPURÉ, CONFORME AUX RÔLES ET DESIGN)   */}
      {/* ============================================================== */}
      <header className="bg-white border-b border-[#EAECF0] px-4 py-2 flex items-center justify-between shrink-0 z-30 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <FertyLogo size="sm" showSlogan={false} />
          {isAuthenticated && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-[#EAECF0]">
              <span className="text-xs font-black text-[#0B1730] flex items-center gap-1">
                {activeWorkspace === 'ADMIN'
                  ? '👑 FERTY Platform Admin'
                  : activeWorkspace === 'SELLER'
                  ? `📱 Caisse Vendeur • ${currentBoutique.name}`
                  : `🏪 ${currentBoutique.name}`}
              </span>
              {activeWorkspace === 'OWNER' && (
                <span className="text-[10px] text-[#475467] hidden md:inline font-medium">
                  ({currentBoutique.city})
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Format Toggle (mobile vs desktop) */}
          <div className="flex items-center bg-[#F5F7FA] p-0.5 rounded-lg border border-[#EAECF0] text-xs">
            <button
              onClick={() => setViewMode('mobile')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition font-medium ${
                viewMode === 'mobile' ? 'bg-white text-[#0B1730] font-bold shadow-2xs' : 'text-[#475467]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Format mobile</span>
            </button>
            <button
              onClick={() => setViewMode('desktop')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition font-medium ${
                viewMode === 'desktop' ? 'bg-white text-[#0B1730] font-bold shadow-2xs' : 'text-[#475467]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Plein écran</span>
            </button>
          </div>

          {/* Bouton direct d'installation / test Android accessible à tous */}
          <button
            onClick={() => setShowAndroidModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-[#0B1730] hover:bg-[#152a55] text-[#39D6D0] rounded-lg text-xs font-bold transition shadow-2xs border border-slate-700"
            title="Installer l'application officielle FERTY sur smartphone Android"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#39D6D0]" />
            <span className="hidden sm:inline">Installer sur Android</span>
          </button>

          {/* Outils Bêta réservés STRICTEMENT et EXCLUSIVEMENT au rôle TESTER */}
          {isAuthenticated && currentUser.role === 'TESTER' && (
            <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
              <button
                onClick={() => setShowBetaConsole(!showBetaConsole)}
                className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-bold transition ${
                  showBetaConsole ? 'bg-amber-600 text-white shadow-2xs' : 'text-amber-800 hover:bg-amber-100'
                }`}
                title="Afficher/Masquer la Console Bêta"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span className="text-[11px]">Console Bêta</span>
              </button>
            </div>
          )}

          {/* Notifications de stock pour l'espace Propriétaire */}
          {isAuthenticated && activeWorkspace === 'OWNER' && (
            <button
              onClick={() => {
                setStockFilter('low');
                setCurrentScreen('stocks');
                showToast(
                  lowStockCount > 0
                    ? `${lowStockCount} article(s) sous le seuil d'alerte`
                    : 'Tous les stocks sont à niveau.'
                );
              }}
              className="relative p-1.5 rounded-lg text-[#0B1730] hover:bg-[#F5F7FA] border border-[#EAECF0] transition flex items-center justify-center"
              title={lowStockCount > 0 ? `${lowStockCount} article(s) sous le seuil d'alerte` : 'Stocks à niveau'}
              aria-label="Alertes stock"
            >
              <Bell className="w-4 h-4 text-[#0B1730]" />
              {lowStockCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 bg-[#D9822B] text-white text-[9px] font-black rounded-full flex items-center justify-center shadow-2xs">
                  {lowStockCount}
                </span>
              )}
            </button>
          )}

          {/* Profil utilisateur & Rôle authentifié */}
          {isAuthenticated && (
            <div className="flex items-center gap-2 pl-2 border-l border-[#EAECF0]">
              <div className="flex items-center gap-1.5">
                <div className="w-7 h-7 rounded-full bg-[#0B1730] text-[#39D6D0] font-black text-xs flex items-center justify-center shadow-2xs">
                  {currentUser.fullName.slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden sm:flex flex-col text-left">
                  <span className="text-xs font-bold text-[#0B1730] leading-tight">
                    {currentUser.fullName.split(' ')[0]}
                  </span>
                  <span className={`text-[9px] font-black uppercase tracking-wider ${
                    currentUser.role === 'FERTY_ADMIN'
                      ? 'text-indigo-600'
                      : currentUser.role === 'CASHIER'
                      ? 'text-[#218653]'
                      : currentUser.role === 'TESTER'
                      ? 'text-amber-600'
                      : 'text-[#0B79D0]'
                  }`}>
                    {currentUser.role === 'FERTY_ADMIN'
                      ? 'Admin Platform'
                      : currentUser.role === 'CASHIER'
                      ? 'Caisse Vendeur'
                      : currentUser.role === 'TESTER'
                      ? 'Bêta-Testeur'
                      : 'Propriétaire'}
                  </span>
                </div>
              </div>

              {/* Bouton de déconnexion */}
              <button
                onClick={handleLogout}
                className="p-1.5 text-[#475467] hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                title="Déconnexion sécurisée"
                aria-label="Déconnexion"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Bannière d'installation mobile 1-clic (affichée sur smartphone si non encore installé en plein écran) */}
      {!isStandalone && !hideInstallBanner && (
        <div className="bg-gradient-to-r from-[#0B1730] via-[#102347] to-[#0B1730] text-white px-3.5 py-2 flex items-center justify-between gap-2.5 text-xs border-b border-[#39D6D0]/30 shadow-xs z-20 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-[#39D6D0]/20 flex items-center justify-center text-[#39D6D0] shrink-0">
              <Smartphone className="w-3.5 h-3.5" />
            </span>
            <span className="truncate text-[11px] sm:text-xs">
              <strong className="text-[#39D6D0] font-black">Application FERTY POS :</strong> Installez la vraie application sur votre téléphone
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleTriggerInstall}
              className="px-2.5 py-1 bg-[#39D6D0] hover:bg-[#34c2bc] text-slate-950 font-black text-[11px] rounded-lg shadow-2xs transition flex items-center gap-1 cursor-pointer"
            >
              <Smartphone className="w-3 h-3 text-slate-950" />
              <span>{deferredInstallPrompt ? "Installer (1 clic)" : "Installer"}</span>
            </button>
            <button
              onClick={() => setHideInstallBanner(true)}
              className="text-slate-400 hover:text-white p-1 rounded-md"
              title="Masquer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* CONSOLE BÊTA-TEST : STRICTEMENT RÉSERVÉE AU RÔLE TESTER        */}
      {/* ============================================================== */}
      {isAuthenticated && currentUser.role === 'TESTER' && showBetaConsole && (
        <BetaTestingPanel
          subscription={subscription}
          onSubscriptionChange={(newSub) => {
            setSubscription(newSub);
            saveSubscription(newSub);
            showToast(`Profil appliqué : ${FERTY_PLANS[newSub.planId].name} (${newSub.status})`);
          }}
          onOpenPricing={() => setCurrentScreen('pricing')}
          onExportData={handleExportBackup}
          onResetDemoData={handleResetDefaultData}
        />
      )}

      {/* ============================================================== */}
      {/* AFFICHAGE DU WORKSPACE SELON LE RÔLE VÉRIFIÉ                   */}
      {/* ============================================================== */}
      {!isAuthenticated ? (
        <main className="flex-1 flex justify-center p-0 sm:p-4 bg-slate-50 overflow-y-auto relative">
          <div
            className={`w-full bg-white sm:border sm:border-slate-200/80 sm:rounded-2xl flex flex-col relative transition-all min-h-screen sm:min-h-[85vh] z-10 overflow-hidden ${
              viewMode === 'mobile' ? 'max-w-md sm:shadow-lg' : 'max-w-2xl sm:shadow-lg'
            }`}
          >
            <div className="flex-1 p-4 overflow-y-auto relative z-10">
              {renderScreenContent()}
            </div>
          </div>
        </main>
      ) : activeWorkspace === 'ADMIN' ? (
        currentUser.role === 'FERTY_ADMIN' ? (
          <FertyAdminWorkspace
            onBackToApp={handleLogout}
            users={users}
            onToggleBlockUser={handleToggleBlockUserInApp}
            onBlockCommerceAccount={handleBlockCommerceAccountInApp}
            onTestLoginAsUser={handleAdminTestLoginAsUser}
            onOpenAndroidGuide={() => setShowAndroidModal(true)}
          />
        ) : (
          <div className="p-8 text-center bg-white m-4 rounded-2xl border border-red-200 shadow-sm max-w-md mx-auto my-12">
            <AlertOctagon className="w-12 h-12 text-red-500 mx-auto mb-3" />
            <h2 className="text-base font-black text-red-700">Accès Refusé</h2>
            <p className="text-xs text-[#475467] mt-1">Vous n'avez pas les autorisations d'administration de la plateforme FERTY.</p>
            <button
              onClick={() => setActiveWorkspace(getDefaultWorkspace(currentUser.role))}
              className="mt-4 px-4 py-2 bg-[#0B1730] text-white text-xs font-bold rounded-xl shadow-xs"
            >
              Retour à mon espace
            </button>
          </div>
        )
      ) : activeWorkspace === 'SELLER' ? (
        <FertySellerWorkspace
          currentBoutique={currentBoutique}
          currentUser={currentUser}
          products={products}
          customers={customers}
          settings={settings}
          subscription={subscription}
          onSaleCompleted={(newSale, updatedProducts, updatedCustomer) => {
            setSales(prev => [newSale, ...prev]);
            if (updatedProducts) {
              setProducts(updatedProducts);
            }
            if (updatedCustomer) {
              setCustomers(prev =>
                prev.map(c => (c.id === updatedCustomer.id ? updatedCustomer : c))
              );
            }
            processSyncQueue().catch(() => {});
          }}
          onStockAdjusted={(id, newStock) => {
            const target = products.find(p => p.id === id);
            const stockDelta = target ? newStock - target.currentStock : 0;
            const updatedProd: Product | null = target
              ? { ...target, currentStock: newStock, updatedAt: Date.now() }
              : null;
            setProducts(prev =>
              prev.map(p =>
                p.id === id ? (updatedProd || { ...p, currentStock: newStock, updatedAt: Date.now() }) : p
              )
            );
            if (updatedProd) {
              idbPutRecord(STORES.PRODUCTS, updatedProd).catch(() => {});
              enqueueOfflineOperation('PRODUCT', 'UPDATE', { ...updatedProd, stockDelta });
              processSyncQueue().catch(() => {});
            }
          }}
          onSwitchToOwner={
            (currentUser.role === 'OWNER' || currentUser.role === 'TESTER')
              ? () => setActiveWorkspace('OWNER')
              : undefined
          }
          onLogout={handleLogout}
        />
      ) : (
        <>
          {/* ============================================================== */}
          {/* MAIN APPLICATION CONTAINER (CLEAN WHITE DOMINANT INTERFACE)   */}
          {/* ============================================================== */}
          <main className="flex-1 flex justify-center p-0 sm:p-4 bg-slate-50 overflow-y-auto relative">
            <div
              className={`w-full bg-white sm:border sm:border-slate-200/80 sm:rounded-2xl flex flex-col relative transition-all min-h-screen sm:min-h-[85vh] z-10 overflow-hidden ${
                viewMode === 'mobile' ? 'max-w-md sm:shadow-lg' : 'max-w-2xl sm:shadow-lg'
              }`}
            >
              {/* Scrollable screen content */}
              <div className="flex-1 p-4 overflow-y-auto relative z-10">
                {currentScreen !== 'auth' && (
                  <SubscriptionBanner
                    subscription={subscription}
                    onOpenPricing={() => setCurrentScreen('pricing')}
                    onExportData={handleExportBackup}
                  />
                )}
                {renderScreenContent()}
              </div>

              {/* Barre de navigation inférieure épurée et intuitive */}
              {currentScreen !== 'auth' && (
                <div className="sticky bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-2 py-1.5 flex items-center justify-around shadow-xs">
                  {/* 1. Accueil */}
                  <button
                    onClick={() => setCurrentScreen('home')}
                    className={`flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-xl transition cursor-pointer ${
                      currentScreen === 'home' ? 'text-[#0B1730] font-bold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="Accueil"
                  >
                    <Home className={`w-5 h-5 ${currentScreen === 'home' ? 'text-[#0B1730] stroke-[2.5]' : 'text-slate-500'}`} />
                    <span className="text-[10px] tracking-tight">Accueil</span>
                  </button>

                  {/* 2. Stock */}
                  <button
                    onClick={() => {
                      setStockFilter('all');
                      setCurrentScreen('stocks');
                    }}
                    className={`flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-xl transition relative cursor-pointer ${
                      currentScreen === 'stocks' ? 'text-[#0B1730] font-bold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="Stocks & Produits"
                  >
                    <div className="relative">
                      <Package className={`w-5 h-5 ${currentScreen === 'stocks' ? 'text-[#0B1730] stroke-[2.5]' : 'text-slate-500'}`} />
                      {lowStockCount > 0 && (
                        <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500" />
                      )}
                    </div>
                    <span className="text-[10px] tracking-tight">Stock</span>
                  </button>

                  {/* 3. Bouton central Vente POS */}
                  <button
                    onClick={() => setCurrentScreen('pos')}
                    className="mx-1 px-4 py-2 bg-[#0B1730] hover:bg-[#14284d] text-white rounded-xl flex items-center gap-1.5 shadow-sm active:scale-95 transition cursor-pointer shrink-0"
                    title="Ouvrir la Caisse"
                  >
                    <Plus className="w-4 h-4 text-[#39D6D0] stroke-[3]" />
                    <span className="text-xs font-bold text-white">Vente</span>
                  </button>

                  {/* 4. Clients & Crédits */}
                  <button
                    onClick={() => setCurrentScreen('debts')}
                    className={`flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-xl transition cursor-pointer ${
                      currentScreen === 'debts' ? 'text-[#0B1730] font-bold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="Clients & Dettes"
                  >
                    <Users className={`w-5 h-5 ${currentScreen === 'debts' ? 'text-[#0B1730] stroke-[2.5]' : 'text-slate-500'}`} />
                    <span className="text-[10px] tracking-tight">Clients</span>
                  </button>

                  {/* 5. Menu */}
                  <button
                    onClick={() => setCurrentScreen('more')}
                    className={`flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-xl transition cursor-pointer ${
                      currentScreen === 'more' ? 'text-[#0B1730] font-bold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="Plus d'options"
                  >
                    <MoreHorizontal className={`w-5 h-5 ${currentScreen === 'more' ? 'text-[#0B1730] stroke-[2.5]' : 'text-slate-500'}`} />
                    <span className="text-[10px] tracking-tight">Menu</span>
                  </button>
                </div>
              )}
            </div>
          </main>

      {/* ============================================================== */}
      {/* THERMAL RECEIPT MODAL (80mm TICKET)                            */}
      {/* ============================================================== */}
      {completedSale && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 font-mono text-xs text-[#0B1730] shadow-xl border border-[#EAECF0]">
            <div className="text-center space-y-1 border-b border-dashed border-[#EAECF0] pb-3">
              <div className="flex justify-center mb-1">
                <FertyLogo size="sm" showSlogan={false} />
              </div>
              <h3 className="font-bold text-sm text-[#0B1730]">{settings.storeName}</h3>
              <p className="text-[11px] text-[#475467]">{currentBoutique.city} • Tél: {currentBoutique.phone}</p>
              <div className="text-[10px] text-[#475467] pt-1">
                Ticket #{completedSale.saleNumber} • {new Date(completedSale.createdAt).toLocaleString()}
              </div>
            </div>

            <div className="divide-y divide-dashed divide-[#EAECF0] py-1 text-xs">
              {completedSale.items.map((it, idx) => (
                <div key={idx} className="py-1 flex justify-between">
                  <span>{it.quantity}x {it.productName}</span>
                  <span className="font-bold">{formatFCFA(it.totalAmount)}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-[#EAECF0] pt-2 space-y-1 text-xs">
              <div className="flex justify-between font-black text-sm text-[#0B1730]">
                <span>TOTAL :</span>
                <span>{formatFCFA(completedSale.finalTotal)}</span>
              </div>
              <div className="flex justify-between text-[#475467]">
                <span>Règlement ({completedSale.paymentMethod}) :</span>
                <span>{formatFCFA(completedSale.amountPaid)}</span>
              </div>
              {completedSale.changeGiven > 0 && (
                <div className="flex justify-between text-[#218653] font-bold">
                  <span>Monnaie rendue :</span>
                  <span>{formatFCFA(completedSale.changeGiven)}</span>
                </div>
              )}
            </div>

            <div className="text-center text-[11px] text-[#475467] border-t border-dashed border-[#EAECF0] pt-2">
              <p>Merci pour votre visite !</p>
              <p className="text-[10px] text-[#0B79D0]">FERTY — Le commerce, en toute simplicité.</p>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setCompletedSale(null)}
                className="flex-1 py-2.5 bg-[#0B1730] text-white font-sans font-bold text-xs rounded-xl"
              >
                Fermer
              </button>
              <button
                onClick={() => {
                  window.print();
                  showToast('Reçu imprimé');
                }}
                className="px-4 py-2.5 bg-[#F5F7FA] hover:bg-slate-200 text-[#0B1730] border border-[#EAECF0] font-sans font-bold text-xs rounded-xl flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL : AJOUTER UN PRODUIT                                     */}
      {/* ============================================================== */}
      {showNewProductModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleCreateProduct} className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 text-xs shadow-xl border border-[#EAECF0]">
            <h3 className="font-bold text-sm text-[#0B1730]">Nouveau produit</h3>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Nom du produit</label>
              <input
                type="text"
                required
                value={newProductName}
                onChange={e => setNewProductName(e.target.value)}
                placeholder="Ex: Savon de ménage 400g"
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-semibold text-[#0B1730]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[#475467] font-semibold block mb-1">Prix de vente (FCFA)</label>
                <input
                  type="number"
                  required
                  value={newProductPrice}
                  onChange={e => setNewProductPrice(Number(e.target.value))}
                  className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-bold text-[#0B1730]"
                />
              </div>
              <div>
                <label className="text-[#475467] font-semibold block mb-1">Prix d'achat (FCFA)</label>
                <input
                  type="number"
                  required
                  value={newProductCost}
                  onChange={e => setNewProductCost(Number(e.target.value))}
                  className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-bold text-[#0B1730]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[#475467] font-semibold block mb-1">Stock initial</label>
                <input
                  type="number"
                  required
                  value={newProductStock}
                  onChange={e => setNewProductStock(Number(e.target.value))}
                  className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-semibold text-[#0B1730]"
                />
              </div>
              <div>
                <label className="text-[#475467] font-semibold block mb-1">Seuil d'alerte min.</label>
                <input
                  type="number"
                  required
                  value={newProductMinStock}
                  onChange={e => setNewProductMinStock(Number(e.target.value))}
                  className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-semibold text-[#0B1730]"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProductModal(false)}
                className="flex-1 py-2 bg-[#F5F7FA] text-[#475467] font-bold rounded-lg border border-[#EAECF0]"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 py-2 bg-[#39D6D0] hover:bg-[#2dc4be] text-[#0B1730] font-bold rounded-lg"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL : AJUSTER LE STOCK                                       */}
      {/* ============================================================== */}
      {productToAdjust && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 text-xs shadow-xl border border-[#EAECF0]">
            <h3 className="font-bold text-sm text-[#0B1730]">
              Ajuster le stock : {productToAdjust.name}
            </h3>
            <p className="text-[11px] text-[#475467]">
              Stock actuel : <strong className="font-mono text-[#0B1730]">{productToAdjust.currentStock} {productToAdjust.unit}s</strong>
            </p>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Quantité à ajouter (+ ou -)</label>
              <input
                type="number"
                value={adjustmentQty}
                onChange={e => setAdjustmentQty(Number(e.target.value))}
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-bold text-[#0B1730]"
              />
            </div>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Motif</label>
              <select
                value={adjustmentReason}
                onChange={e => setAdjustmentReason(e.target.value)}
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs"
              >
                <option value="Livraison fournisseur">Livraison fournisseur</option>
                <option value="Correction inventaire">Correction d'inventaire</option>
                <option value="Perte ou casse">Perte ou casse</option>
                <option value="Retour client">Retour client</option>
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setProductToAdjust(null)}
                className="flex-1 py-2 bg-[#F5F7FA] text-[#475467] font-bold rounded-lg border border-[#EAECF0]"
              >
                Annuler
              </button>
              <button
                onClick={handleStockAdjustment}
                className="flex-1 py-2 bg-[#0B1730] text-white font-bold rounded-lg"
              >
                Valider
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL : ENCAISSER UN REMBOURSEMENT CLIENT                      */}
      {/* ============================================================== */}
      {customerToRepay && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 text-xs shadow-xl border border-[#EAECF0]">
            <h3 className="font-bold text-sm text-[#0B1730]">
              Remboursement de dette
            </h3>
            <p className="text-[11px] text-[#475467]">
              Client : <strong className="text-[#0B1730]">{customerToRepay.name}</strong><br />
              Dette actuelle : <strong className="font-mono text-[#D64545]">{formatFCFA(customerToRepay.currentDebt)}</strong>
            </p>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Montant remboursé (FCFA)</label>
              <input
                type="number"
                value={repaymentAmount}
                onChange={e => setRepaymentAmount(Number(e.target.value))}
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-bold text-[#0B1730]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setCustomerToRepay(null)}
                className="flex-1 py-2 bg-[#F5F7FA] text-[#475467] font-bold rounded-lg border border-[#EAECF0]"
              >
                Annuler
              </button>
              <button
                onClick={handleCustomerRepayment}
                className="flex-1 py-2 bg-[#218653] text-white font-bold rounded-lg"
              >
                Confirmer l'encaissement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL : NOUVELLE DÉPENSE                                       */}
      {/* ============================================================== */}
      {showNewExpenseModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleCreateExpense} className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 text-xs shadow-xl border border-[#EAECF0]">
            <h3 className="font-bold text-sm text-[#0B1730]">Enregistrer une dépense</h3>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Description / Motif</label>
              <input
                type="text"
                required
                value={newExpenseDesc}
                onChange={e => setNewExpenseDesc(e.target.value)}
                placeholder="Ex: Taxi transport marchandises"
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-semibold text-[#0B1730]"
              />
            </div>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Montant (FCFA)</label>
              <input
                type="number"
                required
                value={newExpenseAmount}
                onChange={e => setNewExpenseAmount(Number(e.target.value))}
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-bold text-[#0B1730]"
              />
            </div>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Catégorie</label>
              <select
                value={newExpenseCategory}
                onChange={e => setNewExpenseCategory(e.target.value)}
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs"
              >
                <option value="Transport">Transport</option>
                <option value="Énergie & Électricité">Énergie & Électricité</option>
                <option value="Loyer boutique">Loyer boutique</option>
                <option value="Ration / Personnel">Ration / Personnel</option>
                <option value="Divers">Divers</option>
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewExpenseModal(false)}
                className="flex-1 py-2 bg-[#F5F7FA] text-[#475467] font-bold rounded-lg border border-[#EAECF0]"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 py-2 bg-[#D64545] text-white font-bold rounded-lg"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL : NOUVEAU CLIENT                                         */}
      {/* ============================================================== */}
      {showNewCustomerModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleCreateCustomer} className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 text-xs shadow-xl border border-[#EAECF0]">
            <h3 className="font-bold text-sm text-[#0B1730]">Nouveau client</h3>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Nom complet</label>
              <input
                type="text"
                required
                value={newCustomerName}
                onChange={e => setNewCustomerName(e.target.value)}
                placeholder="Ex: Papa Jean"
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-semibold text-[#0B1730]"
              />
            </div>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Téléphone</label>
              <input
                type="tel"
                value={newCustomerPhone}
                onChange={e => setNewCustomerPhone(e.target.value)}
                placeholder="+237 6XX XX XX XX"
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-semibold text-[#0B1730]"
              />
            </div>

            <div>
              <label className="text-[#475467] font-semibold block mb-1">Plafond de crédit autorisé (FCFA)</label>
              <input
                type="number"
                value={newCustomerCreditLimit}
                onChange={e => setNewCustomerCreditLimit(Number(e.target.value))}
                className="w-full p-2 border border-[#EAECF0] rounded-lg text-xs font-bold text-[#0B1730]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewCustomerModal(false)}
                className="flex-1 py-2 bg-[#F5F7FA] text-[#475467] font-bold rounded-lg border border-[#EAECF0]"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 py-2 bg-[#0B1730] text-white font-bold rounded-lg"
              >
                Créer client
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL : SÉLECTEUR DE CLIENT EN CAISSE                          */}
      {/* ============================================================== */}
      {showCustomerPicker && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 text-xs shadow-xl border border-[#EAECF0]">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#0B1730]">Sélectionner un client</h3>
              <button onClick={() => setShowCustomerPicker(false)} className="text-[#475467]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-[#F5F7FA]">
              <button
                onClick={() => {
                  setSelectedCustomer(null);
                  setShowCustomerPicker(false);
                }}
                className="w-full py-2.5 px-2 text-left hover:bg-[#F5F7FA] rounded-lg flex items-center justify-between"
              >
                <span className="font-semibold text-[#0B1730]">Client comptoir (Anonyme)</span>
                <span className="text-[10px] text-[#475467]">Par défaut</span>
              </button>

              {customers.map(c => (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedCustomer(c);
                    setShowCustomerPicker(false);
                  }}
                  className="w-full py-2.5 px-2 text-left hover:bg-[#F5F7FA] rounded-lg flex items-center justify-between"
                >
                  <div>
                    <span className="font-semibold text-[#0B1730] block">{c.name}</span>
                    <span className="text-[10px] text-[#475467]">{c.phone}</span>
                  </div>
                  {c.currentDebt > 0 && (
                    <span className="text-[10px] text-[#D64545] font-bold">Dette: {formatFCFA(c.currentDebt)}</span>
                  )}
                </button>
              ))}
            </div>

            <button
              onClick={() => {
                setShowCustomerPicker(false);
                setShowNewCustomerModal(true);
              }}
              className="w-full py-2 text-center text-xs font-bold text-[#0B79D0] bg-[#F5F7FA] hover:bg-slate-200 rounded-lg border border-[#EAECF0]"
            >
              + Créer un nouveau client
            </button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL : MOT DE PASSE OUBLIÉ                                    */}
      {/* ============================================================== */}
      {showForgotPinModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 text-xs shadow-xl border border-[#EAECF0]">
            <div className="flex items-center gap-2 text-[#0B1730]">
              <HelpCircle className="w-5 h-5 text-[#39D6D0]" />
              <h3 className="font-bold text-sm">Récupération d’accès</h3>
            </div>
            <p className="text-[#475467] text-xs leading-relaxed">
              Aucun code PIN de secours n'est stocké en clair dans l'application.
              Si vous êtes caissier, demandez au propriétaire de votre boutique de vous recréer un accès.
              Si vous êtes propriétaire, contactez l'administrateur FERTY avec votre numéro enregistré.
            </p>
            <button
              onClick={() => setShowForgotPinModal(false)}
              className="w-full py-2 bg-[#0B1730] text-white font-bold rounded-xl"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL : CHARTE GRAPHIQUE FERTY (PRODUIT OFFICIEL)              */}
      {/* ============================================================== */}
      {showDesignSystemModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-xl border border-[#EAECF0]">
            <div className="flex items-center justify-between border-b border-[#EAECF0] pb-3">
              <div>
                <h3 className="font-bold text-base text-[#0B1730]">Charte Graphique FERTY</h3>
                <p className="text-xs text-[#475467]">« Le commerce, en toute simplicité. »</p>
              </div>
              <button
                onClick={() => setShowDesignSystemModal(false)}
                className="p-1 rounded-lg hover:bg-[#F5F7FA] text-[#475467]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Official Logo Presentation */}
            <div className="p-4 bg-[#F5F7FA] rounded-xl border border-[#EAECF0] flex flex-col items-center justify-center">
              <FertyLogo size="lg" layout="vertical" showSlogan />
            </div>

            {/* Strict Color Palette */}
            <div>
              <span className="text-xs font-bold text-[#475467] uppercase block mb-2">Palette officielle</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-[#0B1730] text-white space-y-0.5">
                  <span className="font-bold block">Bleu nuit</span>
                  <span className="font-mono text-[10px] opacity-80">#0B1730</span>
                  <span className="text-[10px] text-[#39D6D0] block">Identité & titres</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[#39D6D0] text-[#0B1730] space-y-0.5">
                  <span className="font-black block">Turquoise</span>
                  <span className="font-mono text-[10px] font-bold">#39D6D0</span>
                  <span className="text-[10px] block">Actions principales</span>
                </div>
                <div className="p-2.5 rounded-lg bg-white border border-[#EAECF0] text-[#0B1730] space-y-0.5">
                  <span className="font-bold block">Blanc</span>
                  <span className="font-mono text-[10px] text-[#475467]">#FFFFFF</span>
                  <span className="text-[10px] text-[#475467] block">Fond dominant</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F5F7FA] border border-[#EAECF0] text-[#475467] space-y-0.5">
                  <span className="font-bold block">Gris très clair</span>
                  <span className="font-mono text-[10px]">#F5F7FA</span>
                  <span className="text-[10px] block">Fonds secondaires</span>
                </div>
              </div>
            </div>

            <div className="p-3 bg-[#F5F7FA] rounded-xl text-xs text-[#475467] space-y-1">
              <strong className="text-[#0B1730] block">Principes ergonomiques FERTY :</strong>
              <p>• Interface claire et sobre dominée par le blanc.</p>
              <p>• Le commerçant peut démarrer une vente immédiatement dès l'accueil.</p>
              <p>• Pas de dégradés agressifs ni de fonds noirs futuristes.</p>
            </div>

            <button
              onClick={() => setShowDesignSystemModal(false)}
              className="w-full py-2.5 bg-[#0B1730] text-white font-bold text-xs rounded-xl"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
      </>
      )}

      {/* Modal Guide et Partage pour Testeur Android */}
      <AndroidTesterModal
        isOpen={showAndroidModal}
        onClose={() => setShowAndroidModal(false)}
      />

      {/* ============================================================== */}
      {/* QUICK TOAST NOTIFICATION (SOBRE & DISCRET)                      */}
      {/* ============================================================== */}
      {toastMessage && (
        <div className="fixed bottom-16 sm:bottom-6 left-1/2 -translate-x-1/2 bg-[#0B1730] text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-lg z-50 flex items-center gap-2 border border-slate-700 animate-fadeIn">
          <Check className="w-3.5 h-3.5 text-[#39D6D0]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
