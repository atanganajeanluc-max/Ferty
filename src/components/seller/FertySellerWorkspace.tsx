import React, { useState, useMemo, useEffect } from 'react';
import {
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  Check,
  Wifi,
  WifiOff,
  Clock,
  Printer,
  Share2,
  ArrowRight,
  Package,
  Layers,
  History,
  AlertCircle,
  CheckCircle2,
  Lock,
  User,
  LogOut,
  Building2,
  RefreshCw,
  QrCode,
  Tag,
  ArrowDownRight,
  ArrowUpRight,
  Users,
  X
} from 'lucide-react';
import { AppUser, Boutique, CartItem, Product, Sale, Customer, StoreSettings, UserRole } from '../../types';
import { SubscriptionState, hasFeaturePermission, isReadOnlyMode } from '../../config/plans';
import { formatFCFA } from '../../data';
import { FertyLogo } from '../FertyLogo';
import {
  recordConfirmedLocalSale,
  getStoredSales
} from '../../services/orderStorageService';
import {
  getSyncStats,
  subscribeToSyncUpdates,
  setSimulatedOffline,
  isSimulatedOffline,
  processSyncQueue
} from '../../services/offlineSyncService';

interface FertySellerWorkspaceProps {
  currentBoutique: Boutique;
  currentUser: AppUser;
  products: Product[];
  customers: Customer[];
  settings: StoreSettings;
  subscription: SubscriptionState;
  onSaleCompleted?: (newSale: Sale, updatedProducts?: Product[], updatedCustomer?: Customer | null) => void;
  onStockAdjusted?: (productId: string, newStock: number) => void;
  onSwitchToOwner?: () => void;
  onLogout?: () => void;
}

export const FertySellerWorkspace: React.FC<FertySellerWorkspaceProps> = ({
  currentBoutique,
  currentUser,
  products,
  customers,
  settings,
  subscription,
  onSaleCompleted,
  onStockAdjusted,
  onSwitchToOwner,
  onLogout
}) => {
  // Navigation active pour le vendeur : arrive directement sur la Caisse POS
  const [sellerScreen, setSellerScreen] = useState<'home' | 'pos' | 'stock' | 'history'>('pos');

  // Panier de vente
  const [cart, setCart] = useState<CartItem[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('TOUS');

  // Mode de paiement
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'MOMO' | 'ORANGE_MONEY' | 'CREDIT'>('CASH');
  const [amountTendered, setAmountTendered] = useState<number>(0);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showCustomerPicker, setShowCustomerPicker] = useState<boolean>(false);

  // État de modal de reçu après vente
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  // Mouvement de stock rapide (réservé Gérant et Magasinier)
  const [selectedStockProduct, setSelectedStockProduct] = useState<Product | null>(null);
  const [stockMovementType, setStockMovementType] = useState<'ENTREE' | 'SORTIE'>('ENTREE');
  const [stockMovementQty, setStockMovementQty] = useState<number>(1);
  const [stockMovementReason, setStockMovementReason] = useState<string>('Réassort boutique');

  // Toast de confirmation
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // État de synchronisation réseau en temps réel
  const [syncStats, setSyncStats] = useState(getSyncStats());
  const [isOfflineSimulated, setIsOfflineSimulated] = useState(isSimulatedOffline());

  // Ventes locales
  const [localSales, setLocalSales] = useState<Sale[]>(getStoredSales);

  useEffect(() => {
    const unsubscribe = subscribeToSyncUpdates(stats => {
      setSyncStats(stats);
      setIsOfflineSimulated(isSimulatedOffline());
      setLocalSales(getStoredSales());
    });
    return unsubscribe;
  }, []);

  // Filtre des produits pour la boutique active du vendeur
  const availableProducts = useMemo(() => {
    return products.filter(p => p.boutiqueId === currentBoutique.id && !p.isArchived);
  }, [products, currentBoutique.id]);

  // Catégories disponibles
  const categories = useMemo(() => {
    const set = new Set<string>();
    availableProducts.forEach(p => {
      if (p.category) set.add(p.category);
    });
    return ['TOUS', ...Array.from(set)];
  }, [availableProducts]);

  // Produits filtrés par recherche et catégorie
  const filteredProducts = useMemo(() => {
    return availableProducts.filter(p => {
      const matchCat = selectedCategory === 'TOUS' || p.category === selectedCategory;
      const matchSearch =
        p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
        p.barcode.toLowerCase().includes(productSearch.toLowerCase()) ||
        p.sku.toLowerCase().includes(productSearch.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [availableProducts, selectedCategory, productSearch]);

  // Ventes du vendeur actuel
  const mySales = useMemo(() => {
    const cashierFirstName = currentUser.fullName.split(' ')[0].toLowerCase();
    return localSales.filter(
      s =>
        s.boutiqueId === currentBoutique.id &&
        (s.cashierName.toLowerCase().includes(cashierFirstName) || s.cashierName === currentUser.username)
    );
  }, [localSales, currentBoutique.id, currentUser]);

  // Total des ventes du jour du vendeur
  const myTodaySalesTotal = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return mySales
      .filter(s => s.status === 'COMPLETED' && s.createdAt >= todayStart.getTime())
      .reduce((sum, s) => sum + s.finalTotal, 0);
  }, [mySales]);

  // Calculs Panier
  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.lineTotal, 0);
  }, [cart]);

  const cartFinalTotal = cartSubtotal; // Sans remise pour la caisse rapide vendeur
  const changeGiven = Math.max(0, amountTendered - cartFinalTotal);

  // Permissions vendeur selon rôle strict
  const canManageStock = currentUser.role === 'OWNER' || currentUser.role === 'ADMIN' || currentUser.role === 'GERANT' || currentUser.role === 'MAGASINIER';
  const isViewOnly = currentUser.role === 'VIEW_ONLY';

  // Ajouter au panier
  const addToCart = (product: Product, isWholesale: boolean = false) => {
    if (isViewOnly) {
      showToast('Compte en mode consultation seule : encaissement non autorisé.');
      return;
    }
    const unitPrice = isWholesale && product.wholesalePrice > 0 ? product.wholesalePrice : product.sellingPrice;
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id && item.isWholesale === isWholesale);
      if (existing) {
        return prev.map(item =>
          item.product.id === product.id && item.isWholesale === isWholesale
            ? { ...item, quantity: item.quantity + 1, lineTotal: (item.quantity + 1) * unitPrice }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          isWholesale,
          unitPrice,
          lineTotal: unitPrice
        }
      ];
    });
  };

  const updateQuantity = (index: number, delta: number) => {
    setCart(prev => {
      const target = prev[index];
      if (!target) return prev;
      const newQty = target.quantity + delta;
      if (newQty <= 0) {
        return prev.filter((_, i) => i !== index);
      }
      const updated = [...prev];
      updated[index] = {
        ...target,
        quantity: newQty,
        lineTotal: newQty * target.unitPrice
      };
      return updated;
    });
  };

  const clearCart = () => {
    setCart([]);
    setAmountTendered(0);
    setPaymentMethod('CASH');
    setSelectedCustomer(null);
  };

  // VALIDATION & ENCAISSEMENT GARANTI HORS-LIGNE
  const handleValidateSale = () => {
    if (cart.length === 0) return;

    if (isReadOnlyMode(subscription)) {
      showToast('Votre boutique est en mode consultation (abonnement à renouveler).');
      return;
    }

    if (paymentMethod === 'CREDIT') {
      const creditPerm = hasFeaturePermission(subscription, 'creditAndDebts');
      if (!creditPerm.allowed) {
        showToast(creditPerm.reason || 'Les ventes à crédit requièrent FERTY BUSINESS.');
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
      cartDiscountAmount: 0,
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
      // Met à jour les ventes locales
      setLocalSales(getStoredSales());
      setCompletedSale(result.sale);
      clearCart();
      if (onSaleCompleted) {
        onSaleCompleted(result.sale, result.updatedProducts, result.updatedCustomer);
      }
      processSyncQueue().catch(() => {});
      showToast(result.message);
    } else {
      showToast(`Échec : ${result.error || 'Erreur lors de la validation'}`);
    }
  };

  // Enregistrement d'un mouvement de stock (Gérant/Magasinier)
  const handleApplyStockMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStockProduct || stockMovementQty <= 0) return;

    const delta = stockMovementType === 'ENTREE' ? stockMovementQty : -stockMovementQty;
    const newStock = Math.max(0, selectedStockProduct.currentStock + delta);

    if (onStockAdjusted) {
      onStockAdjusted(selectedStockProduct.id, newStock);
    }

    showToast(`Stock de ${selectedStockProduct.name} mis à jour : ${newStock} ${selectedStockProduct.unit}`);
    setSelectedStockProduct(null);
    setStockMovementQty(1);
  };

  // Partage WhatsApp du ticket
  const handleShareWhatsAppReceipt = (sale: Sale) => {
    const lines = [
      `*${settings.storeName.toUpperCase()}*`,
      `${currentBoutique.name} - ${currentBoutique.city}`,
      `Ticket N° : ${sale.saleNumber}`,
      `Date : ${new Date(sale.createdAt).toLocaleString('fr-FR')}`,
      `Caissier : ${sale.cashierName}`,
      `--------------------------------`,
      ...sale.items.map(
        i => `${i.quantity}x ${i.productName} = ${formatFCFA(i.totalAmount)}`
      ),
      `--------------------------------`,
      `*TOTAL NET : ${formatFCFA(sale.finalTotal)}*`,
      `Règlement : ${sale.paymentMethod}`,
      `--------------------------------`,
      `${settings.receiptFooter || 'Merci pour votre visite !'}`
    ];
    const text = encodeURIComponent(lines.join('\n'));
    const url = `https://wa.me/?text=${text}`;
    window.open(url, '_blank');
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0B1730] flex flex-col font-sans pb-20 select-none">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-3 left-3 right-3 z-50 bg-[#0B1730] text-white p-3.5 rounded-2xl shadow-2xl text-xs font-black border border-white/20 flex items-center gap-2.5 animate-slideDown">
          <CheckCircle2 className="w-4 h-4 text-[#39D6D0] shrink-0" />
          <span className="flex-1 leading-snug">{toastMessage}</span>
        </div>
      )}

      {/* TOP HEADER VENDEUR (OPTIMISÉ MOBILE ANDROID) */}
      <header className="bg-[#0B1730] text-white px-3.5 py-3 sticky top-0 z-30 shadow-md">
        <div className="flex items-center justify-between gap-2">
          {/* Vendeur & Boutique */}
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#39D6D0] to-[#218653] text-[#0B1730] flex items-center justify-center font-black text-sm shadow-xs">
              {currentUser.fullName.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-black text-sm text-white tracking-tight">
                  {currentUser.fullName.split(' ')[0]}
                </span>
                <span className="text-[10px] bg-white/10 text-slate-300 font-bold px-1.5 py-0.2 rounded">
                  {currentUser.role}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate max-w-[170px]">
                {currentBoutique.name}
              </div>
            </div>
          </div>

          {/* Statut Réseau & Sync Badge */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                const nextState = !isOfflineSimulated;
                setSimulatedOffline(nextState);
                setIsOfflineSimulated(nextState);
                showToast(
                  nextState
                    ? '⚠️ Mode hors-ligne activé pour test'
                    : '🌐 Connexion rétablie — Synchronisation en cours'
                );
              }}
              className={`px-2 py-1 rounded-xl text-[10px] font-black flex items-center gap-1 transition ${
                syncStats.isOnline && !isOfflineSimulated
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              }`}
              title="Cliquer pour simuler coupure / rétablissement réseau"
            >
              {syncStats.isOnline && !isOfflineSimulated ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>En ligne</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3 text-amber-400" />
                  <span>Hors-ligne ({syncStats.pendingCount})</span>
                </>
              )}
            </button>

            {onSwitchToOwner && (currentUser.role === 'OWNER' || currentUser.role === 'TESTER' || currentUser.role === 'ADMIN') && (
              <button
                onClick={onSwitchToOwner}
                className="p-1.5 bg-white/10 hover:bg-white/20 text-slate-200 rounded-lg text-xs"
                title="Espace Propriétaire"
              >
                <Building2 className="w-4 h-4" />
              </button>
            )}

            {onLogout && (
              <button
                onClick={onLogout}
                className="p-1.5 bg-red-950/40 text-red-300 rounded-lg text-xs"
                title="Déconnexion"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* CONTENU PRINCIPAL SELON ÉCRAN */}
      <main className="flex-1 p-3 max-w-md mx-auto w-full">
        {/* ========================================================= */}
        {/* 1. ACCUEIL DU VENDEUR (DASHBOARD DU JOUR)                 */}
        {/* ========================================================= */}
        {sellerScreen === 'home' && (
          <div className="space-y-4 animate-fadeIn">
            {/* Bannière de Bienvenue */}
            <div className="bg-gradient-to-br from-[#0B1730] to-[#14284d] text-white p-4 rounded-3xl shadow-xs space-y-3 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-[#39D6D0] font-bold block uppercase tracking-wider">
                    Espace Vendeur FERTY
                  </span>
                  <h1 className="text-lg font-black text-white mt-0.5">
                    Bonjour, {currentUser.fullName.split(' ')[0]} 👋
                  </h1>
                </div>
                <div className="p-2.5 bg-white/10 rounded-2xl">
                  <ShoppingCart className="w-6 h-6 text-[#39D6D0]" />
                </div>
              </div>

              {/* Chiffre du jour du vendeur */}
              <div className="pt-2 border-t border-white/10 flex items-baseline justify-between">
                <div>
                  <span className="text-[11px] text-slate-300 block">Mes ventes encaissées aujourd'hui</span>
                  <span className="text-2xl font-black text-[#39D6D0] font-mono">
                    {formatFCFA(myTodaySalesTotal)}
                  </span>
                </div>
                <span className="text-xs text-slate-300 font-bold">
                  {mySales.length} ticket(s)
                </span>
              </div>
            </div>

            {/* Bouton d'action principal : NOUVELLE VENTE */}
            <button
              onClick={() => setSellerScreen('pos')}
              className="w-full py-4 bg-gradient-to-r from-[#39D6D0] to-[#25b5af] text-[#0B1730] font-black text-base rounded-2xl shadow-lg transition active:scale-[0.98] flex items-center justify-center gap-2 border border-white/40"
            >
              <ShoppingCart className="w-5 h-5 stroke-[2.5]" />
              <span>COMMENCER UNE VENTE (CAISSE)</span>
              <ArrowRight className="w-5 h-5 stroke-[2.5]" />
            </button>

            {/* Notification Hors-ligne si des ventes sont en attente */}
            {syncStats.pendingCount > 0 && (
              <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-2xl text-xs space-y-2">
                <div className="flex items-center gap-2 text-amber-900 font-bold">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{syncStats.pendingCount} vente(s) enregistrée(s) localement en attente</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Vos ventes sont 100% sécurisées sur la mémoire de ce téléphone. Elles seront transmises
                  au serveur FERTY dès le retour du réseau 3G/4G.
                </p>
                {syncStats.isOnline && !isOfflineSimulated && (
                  <button
                    onClick={() => {
                      processSyncQueue().then(r => {
                        showToast(`Synchronisation : ${r.syncedCount} ventes envoyées au serveur.`);
                      });
                    }}
                    className="px-3 py-1.5 bg-amber-600 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Synchroniser maintenant</span>
                  </button>
                )}
              </div>
            )}

            {/* Grille des raccourcis vendeur */}
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setSellerScreen('stock')}
                className="p-4 bg-white border border-[#E9EDF2] rounded-2xl text-left hover:border-[#39D6D0] transition shadow-2xs space-y-1.5"
              >
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#0B79D0] flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
                <div className="font-extrabold text-xs text-[#0B1730]">Consulter Stock</div>
                <p className="text-[11px] text-[#475467]">{availableProducts.length} articles en rayon</p>
              </button>

              <button
                onClick={() => setSellerScreen('history')}
                className="p-4 bg-white border border-[#E9EDF2] rounded-2xl text-left hover:border-[#39D6D0] transition shadow-2xs space-y-1.5"
              >
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#218653] flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div className="font-extrabold text-xs text-[#0B1730]">Mes Ventes</div>
                <p className="text-[11px] text-[#475467]">{mySales.length} tickets validés</p>
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 2. ÉCRAN DE VENTE RAPIDE / CAISSE POS TACTILE             */}
        {/* ========================================================= */}
        {sellerScreen === 'pos' && (
          <div className="space-y-3 animate-fadeIn">
            {/* Barre de recherche et filtres de catégorie */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[#475467] absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Rechercher produit par nom..."
                  value={productSearch}
                  onChange={e => setProductSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-white border border-[#E9EDF2] rounded-xl text-xs font-semibold focus:outline-none focus:border-[#39D6D0] shadow-2xs"
                />
              </div>

              {/* Catégories scrollables */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
                {categories.map(cat => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-black shrink-0 transition ${
                      selectedCategory === cat
                        ? 'bg-[#0B1730] text-[#39D6D0]'
                        : 'bg-white text-[#475467] border border-[#E9EDF2]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Grille de sélection tactile des articles */}
            <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
              {filteredProducts.map(p => {
                const inCart = cart.find(i => i.product.id === p.id);
                return (
                  <div
                    key={p.id}
                    onClick={() => addToCart(p, false)}
                    className={`p-2.5 bg-white border rounded-2xl cursor-pointer transition shadow-2xs relative active:scale-95 ${
                      inCart ? 'border-[#39D6D0] bg-[#39D6D0]/5 ring-1 ring-[#39D6D0]' : 'border-[#E9EDF2]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div className="font-extrabold text-xs text-[#0B1730] line-clamp-1">{p.name}</div>
                      {inCart && (
                        <span className="w-5 h-5 rounded-full bg-[#39D6D0] text-[#0B1730] font-black text-[10px] flex items-center justify-center shrink-0">
                          {inCart.quantity}
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between mt-1.5">
                      <span className="font-mono font-black text-xs text-[#218653]">
                        {formatFCFA(p.sellingPrice)}
                      </span>
                      <span className="text-[10px] text-[#475467]">Stock: {p.currentStock}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Panier actuel */}
            <div className="bg-white border border-[#E9EDF2] rounded-2xl p-3 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#E9EDF2]">
                <span className="text-xs font-black text-[#0B1730] flex items-center gap-1.5">
                  <ShoppingCart className="w-3.5 h-3.5 text-[#39D6D0]" />
                  <span>Panier en cours ({cart.reduce((s, i) => s + i.quantity, 0)})</span>
                </span>
                {cart.length > 0 && (
                  <button onClick={clearCart} className="text-[10px] font-bold text-red-600 hover:underline">
                    Vider
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="py-4 text-center text-xs text-[#475467]">
                  Touchez un produit ci-dessus pour l'ajouter au panier.
                </div>
              ) : (
                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {cart.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex-1 truncate">
                        <div className="font-bold text-[#0B1730] truncate">{item.product.name}</div>
                        <div className="text-[10px] text-[#475467]">
                          {formatFCFA(item.unitPrice)} x {item.quantity}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => updateQuantity(idx, -1)}
                          className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center font-black text-xs">{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(idx, 1)}
                          className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="font-mono font-black text-xs text-[#0B1730] w-16 text-right">
                        {formatFCFA(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Mode de règlement rapide */}
              {cart.length > 0 && (
                <div className="pt-2 border-t border-[#E9EDF2] space-y-2">
                  {/* Sélection client */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCustomerPicker(true)}
                      className={`flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-xl border transition ${
                        paymentMethod === 'CREDIT' && !selectedCustomer
                          ? 'bg-red-50 border-red-300 text-red-700'
                          : 'bg-[#F7F8FA] border-[#E9EDF2] text-[#0B1730]'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>{selectedCustomer ? selectedCustomer.name : 'Client comptoir (Anonyme)'}</span>
                    </button>
                    {selectedCustomer && (
                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(null)}
                        className="text-[10px] font-bold text-[#475467] hover:underline"
                      >
                        Retirer
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1 text-[11px] font-bold">
                    <button
                      onClick={() => setPaymentMethod('CASH')}
                      className={`py-1.5 rounded-xl border text-center transition ${
                        paymentMethod === 'CASH'
                          ? 'bg-[#0B1730] text-[#39D6D0] border-[#0B1730]'
                          : 'bg-white text-[#475467] border-[#E9EDF2]'
                      }`}
                    >
                      Espèces
                    </button>
                    <button
                      onClick={() => setPaymentMethod('MOMO')}
                      className={`py-1.5 rounded-xl border text-center transition ${
                        paymentMethod === 'MOMO'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-[#475467] border-[#E9EDF2]'
                      }`}
                    >
                      MTN MoMo
                    </button>
                    <button
                      onClick={() => setPaymentMethod('ORANGE_MONEY')}
                      className={`py-1.5 rounded-xl border text-center transition ${
                        paymentMethod === 'ORANGE_MONEY'
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-white text-[#475467] border-[#E9EDF2]'
                      }`}
                    >
                      Orange
                    </button>
                    <button
                      onClick={() => {
                        setPaymentMethod('CREDIT');
                        if (!selectedCustomer) setShowCustomerPicker(true);
                      }}
                      className={`py-1.5 rounded-xl border text-center transition ${
                        paymentMethod === 'CREDIT'
                          ? 'bg-[#D64545] text-white border-[#D64545]'
                          : 'bg-white text-[#475467] border-[#E9EDF2]'
                      }`}
                    >
                      Crédit
                    </button>
                  </div>

                  {paymentMethod === 'CREDIT' && !selectedCustomer && (
                    <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
                      Client enregistré obligatoire pour une vente à crédit.
                    </div>
                  )}

                  {/* Saisie montant remis pour espèces */}
                  {paymentMethod === 'CASH' && (
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-[11px] text-[#475467]">Montant remis client :</span>
                      <input
                        type="number"
                        value={amountTendered || ''}
                        onChange={e => setAmountTendered(Number(e.target.value))}
                        placeholder={cartFinalTotal.toString()}
                        className="w-24 px-2 py-1 text-right font-mono font-bold bg-[#F7F8FA] border border-[#E9EDF2] rounded-lg text-xs"
                      />
                    </div>
                  )}

                  {changeGiven > 0 && paymentMethod === 'CASH' && (
                    <div className="flex items-center justify-between text-xs bg-emerald-50 text-emerald-900 p-2 rounded-xl font-bold">
                      <span>Monnaie à rendre :</span>
                      <span className="font-mono font-black text-emerald-700">{formatFCFA(changeGiven)}</span>
                    </div>
                  )}

                  {/* Total & Bouton Valider */}
                  <div className="flex items-center justify-between pt-2">
                    <div>
                      <span className="text-[10px] text-[#475467] block">Total net</span>
                      <span className="font-mono font-black text-lg text-[#0B1730]">
                        {formatFCFA(cartFinalTotal)}
                      </span>
                    </div>

                    <button
                      onClick={handleValidateSale}
                      className="px-6 py-3 bg-gradient-to-r from-[#39D6D0] to-[#25b5af] hover:opacity-95 text-[#0B1730] font-black text-xs rounded-xl shadow-md transition active:scale-95 flex items-center gap-1.5 border border-white/40"
                    >
                      <span>VALIDER LA VENTE</span>
                      <Check className="w-4 h-4 stroke-[3]" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 3. CONSULTATION & MOUVEMENT DE STOCK AUTORISÉ             */}
        {/* ========================================================= */}
        {sellerScreen === 'stock' && (
          <div className="space-y-3 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-[#0B1730]">Stock autorisé en rayon</h2>
                <p className="text-[11px] text-[#475467]">
                  {availableProducts.length} articles disponibles dans votre boutique
                </p>
              </div>
              <span className="text-[10px] bg-slate-200 text-slate-700 font-bold px-2 py-0.5 rounded">
                Prix d'achat confidentiel
              </span>
            </div>

            {/* Modal de mouvement de stock si Gérant ou Magasinier */}
            {selectedStockProduct && canManageStock && (
              <form
                onSubmit={handleApplyStockMovement}
                className="bg-white border-2 border-[#39D6D0] p-4 rounded-2xl shadow-lg space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-xs text-[#0B1730]">
                    Ajuster stock : {selectedStockProduct.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedStockProduct(null)}
                    className="text-xs font-bold text-slate-400"
                  >
                    Fermer
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setStockMovementType('ENTREE')}
                    className={`p-2 rounded-xl border text-center ${
                      stockMovementType === 'ENTREE'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    + Entrée (Réassort)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockMovementType('SORTIE')}
                    className={`p-2 rounded-xl border text-center ${
                      stockMovementType === 'SORTIE'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    - Sortie (Casse/Perte)
                  </button>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Quantité :</label>
                  <input
                    type="number"
                    min="1"
                    value={stockMovementQty}
                    onChange={e => setStockMovementQty(Number(e.target.value))}
                    className="w-full p-2 bg-[#F7F8FA] border border-slate-200 rounded-xl text-xs font-bold"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#0B1730] text-[#39D6D0] font-black text-xs rounded-xl shadow-xs"
                >
                  Confirmer le mouvement de stock
                </button>
              </form>
            )}

            {/* Liste des articles */}
            <div className="space-y-2">
              {availableProducts.map(p => (
                <div
                  key={p.id}
                  className="p-3 bg-white border border-[#E9EDF2] rounded-2xl shadow-2xs flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-extrabold text-xs text-[#0B1730]">{p.name}</div>
                    <div className="text-[10px] text-[#475467]">
                      {p.category} • Prix vente : {formatFCFA(p.sellingPrice)}
                    </div>
                  </div>

                  <div className="text-right flex items-center gap-2">
                    <div>
                      <span
                        className={`text-xs font-mono font-black ${
                          p.currentStock <= p.minStockQuantity ? 'text-amber-600' : 'text-[#218653]'
                        }`}
                      >
                        {p.currentStock} {p.unit}
                      </span>
                      {p.currentStock <= p.minStockQuantity && (
                        <span className="block text-[9px] text-amber-600 font-bold">Alerte bas</span>
                      )}
                    </div>

                    {canManageStock && (
                      <button
                        onClick={() => setSelectedStockProduct(p)}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold"
                      >
                        Mouvement
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 4. HISTORIQUE PERSONNEL DES VENTES DU VENDEUR             */}
        {/* ========================================================= */}
        {sellerScreen === 'history' && (
          <div className="space-y-3 animate-fadeIn">
            <div>
              <h2 className="text-sm font-black text-[#0B1730]">Mes ventes récentes</h2>
              <p className="text-[11px] text-[#475467]">
                Historique des tickets validés sur ce poste par {currentUser.fullName.split(' ')[0]}
              </p>
            </div>

            {mySales.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#475467] bg-white rounded-2xl border border-[#E9EDF2]">
                Aucune vente enregistrée pour le moment.
              </div>
            ) : (
              <div className="space-y-2">
                {mySales.map(s => (
                  <div
                    key={s.id}
                    onClick={() => setCompletedSale(s)}
                    className="p-3 bg-white border border-[#E9EDF2] rounded-2xl shadow-2xs hover:border-[#39D6D0] cursor-pointer transition flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-xs text-[#0B1730]">{s.saleNumber}</span>
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${
                            s.syncStatus === 'SYNCED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {s.syncStatus === 'SYNCED' ? 'Synchronisé' : 'Local'}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#475467] mt-0.5">
                        {new Date(s.createdAt).toLocaleTimeString('fr-FR')} • {s.items.length} article(s) •{' '}
                        {s.paymentMethod}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="font-mono font-black text-xs text-[#0B1730]">
                        {formatFCFA(s.finalTotal)}
                      </span>
                      <span className="block text-[10px] text-[#39D6D0] font-bold">Voir reçu</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL DU REÇU APRÈS VENTE (AVEC IMPRESSION ET WHATSAPP) */}
      {completedSale && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-slate-200">
            {/* Header Ticket */}
            <div className="text-center pb-3 border-b border-dashed border-slate-300">
              <h3 className="font-black text-sm text-[#0B1730]">{settings.storeName}</h3>
              <p className="text-[11px] text-[#475467]">{currentBoutique.city}</p>
              <div className="mt-2 inline-block bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full text-xs font-black">
                ✓ VENTE ENREGISTRÉE AVEC SUCCÈS
              </div>
            </div>

            {/* Détails du ticket */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#475467]">
                <span>N° Ticket :</span>
                <span className="font-mono font-bold text-[#0B1730]">{completedSale.saleNumber}</span>
              </div>
              <div className="flex justify-between text-[#475467]">
                <span>Date :</span>
                <span className="font-bold text-[#0B1730]">
                  {new Date(completedSale.createdAt).toLocaleString('fr-FR')}
                </span>
              </div>
              <div className="flex justify-between text-[#475467]">
                <span>Mode :</span>
                <span className="font-bold text-[#0B1730]">{completedSale.paymentMethod}</span>
              </div>
              <div className="flex justify-between text-[#475467]">
                <span>Statut stockage :</span>
                <span className="font-bold text-emerald-600">
                  {completedSale.syncStatus === 'SYNCED' ? 'Cloud synchronisé' : 'Stocké localement (Sécurisé)'}
                </span>
              </div>
            </div>

            {/* Articles */}
            <div className="pt-2 border-t border-dashed border-slate-300 space-y-1 text-xs">
              {completedSale.items.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span className="truncate pr-2">
                    {it.quantity}x {it.productName}
                  </span>
                  <span className="font-mono font-bold shrink-0">{formatFCFA(it.totalAmount)}</span>
                </div>
              ))}
            </div>

            {/* Total */}
            <div className="pt-2 border-t-2 border-slate-800 space-y-1">
              <div className="flex justify-between items-baseline font-black text-sm">
                <span>TOTAL NET :</span>
                <span className="font-mono text-base text-[#0B1730]">{formatFCFA(completedSale.finalTotal)}</span>
              </div>
              {Boolean(completedSale.balanceDue && completedSale.balanceDue > 0) && (
                <div className="flex justify-between items-baseline text-xs font-bold text-[#D64545]">
                  <span>Crédit ajouté ({completedSale.customerName || 'Client'}) :</span>
                  <span className="font-mono">{formatFCFA(completedSale.balanceDue || 0)}</span>
                </div>
              )}
            </div>

            {/* Actions Reçu */}
            <div className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2">
              <button
                onClick={() => handleShareWhatsAppReceipt(completedSale)}
                className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>

              <button
                onClick={() => window.print()}
                className="py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimer</span>
              </button>
            </div>

            <button
              onClick={() => setCompletedSale(null)}
              className="w-full py-2 text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              Fermer le ticket
            </button>
          </div>
        </div>
      )}

      {/* MODAL SÉLECTION CLIENT POUR VENTE OU CRÉDIT */}
      {showCustomerPicker && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-sm w-full p-4 space-y-3 shadow-2xl border border-slate-200 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-sm text-[#0B1730]">Choisir un client</h3>
              <button
                type="button"
                onClick={() => setShowCustomerPicker(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {customers.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#475467]">
                Aucun client enregistré dans cette boutique. Créez un client depuis l’espace Propriétaire.
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto pr-1">
                {customers.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCustomer(c);
                      setShowCustomerPicker(false);
                    }}
                    className="w-full text-left p-3 rounded-2xl border border-[#E9EDF2] hover:border-[#39D6D0] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#0B1730]">{c.name}</div>
                      <div className="text-[10px] text-[#475467]">{c.phone}</div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-[#475467] block">Dette</span>
                      <span className="font-mono font-bold text-[#D64545]">{formatFCFA(c.currentDebt)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BOTTOM TAB BAR MOBILE (FIXÉ EN BAS D'ÉCRAN ANDROID) */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-[#E9EDF2] z-40 py-1.5 px-3 shadow-lg max-w-md mx-auto">
        <div className="grid grid-cols-4 gap-1 text-center">
          <button
            onClick={() => setSellerScreen('home')}
            className={`py-1.5 flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition ${
              sellerScreen === 'home' ? 'text-[#39D6D0] font-black' : 'text-[#475467]'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Accueil</span>
          </button>

          <button
            onClick={() => setSellerScreen('pos')}
            className={`py-1.5 flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition relative ${
              sellerScreen === 'pos' ? 'text-[#39D6D0] font-black' : 'text-[#475467]'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Caisse</span>
            {cart.length > 0 && (
              <span className="absolute top-0 right-5 w-4 h-4 bg-[#39D6D0] text-[#0B1730] rounded-full text-[9px] font-black flex items-center justify-center">
                {cart.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setSellerScreen('stock')}
            className={`py-1.5 flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition ${
              sellerScreen === 'stock' ? 'text-[#39D6D0] font-black' : 'text-[#475467]'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Stock</span>
          </button>

          <button
            onClick={() => setSellerScreen('history')}
            className={`py-1.5 flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition ${
              sellerScreen === 'history' ? 'text-[#39D6D0] font-black' : 'text-[#475467]'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Mes Ventes</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
