import React from 'react';
import {
  Plus,
  Package,
  Users,
  Clock,
  AlertTriangle,
  ChevronRight,
  Bell,
  ArrowRight,
  TrendingUp,
  CreditCard,
  ShoppingBag,
  BarChart3,
  CheckCircle2
} from 'lucide-react';
import { Boutique, AppUser, Sale } from '../types';
import { FertyLogo } from './FertyLogo';

interface HomeVariantProps {
  currentBoutique: Boutique;
  currentUser: AppUser;
  todaySalesCount: number;
  todaySalesTotal: number;
  todayCashCollected: number;
  sales: Sale[];
  lowStockCount: number;
  onStartSale: () => void;
  onNavigate: (screen: string) => void;
  onFilterStocks: (filter: 'all' | 'low') => void;
  formatFCFA: (n: number) => string;
  onShowToast: (msg: string) => void;
}

export const HomeVariantB: React.FC<HomeVariantProps> = ({
  currentBoutique,
  todaySalesCount,
  todaySalesTotal,
  todayCashCollected,
  sales,
  lowStockCount,
  onStartSale,
  onNavigate,
  onFilterStocks,
  formatFCFA,
  onShowToast
}) => {
  const creditGivenToday = Math.max(0, todaySalesTotal - todayCashCollected);

  return (
    <div className="space-y-4 pb-24 animate-fadeIn">
      {/* 1. En-tête épuré et accueillant */}
      <div className="flex items-center justify-between bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0B1730] text-[#39D6D0] flex items-center justify-center font-black text-sm shrink-0 shadow-xs">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-slate-900 tracking-tight">
                {currentBoutique.name}
              </h1>
              <span className="text-[11px] text-slate-500 font-medium">
                ({currentBoutique.city})
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
        </div>

        {/* Bouton alertes de stock discret */}
        <button
          onClick={() => {
            onFilterStocks('low');
            onNavigate('stocks');
            onShowToast(
              lowStockCount > 0
                ? `${lowStockCount} article(s) sous le seuil d'alerte`
                : 'Tous les stocks sont à niveau.'
            );
          }}
          className={`relative p-2.5 rounded-xl border transition ${
            lowStockCount > 0
              ? 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
          }`}
          title={lowStockCount > 0 ? `${lowStockCount} article(s) à réapprovisionner` : 'Stocks normaux'}
          aria-label="Alertes stock"
        >
          <Bell className="w-4 h-4" />
          {lowStockCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-amber-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-xs">
              {lowStockCount}
            </span>
          )}
        </button>
      </div>

      {/* 2. Action principale évidente : + Nouvelle vente */}
      <button
        onClick={onStartSale}
        className="w-full h-14 bg-[#0B1730] hover:bg-[#14284d] text-white font-black text-base rounded-2xl flex items-center justify-between px-5 shadow-sm transition active:scale-[0.99] border border-slate-800 cursor-pointer group"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#39D6D0] text-[#0B1730] flex items-center justify-center font-black shadow-xs">
            <Plus className="w-5 h-5 stroke-[3]" />
          </div>
          <span className="tracking-tight text-white font-bold">Nouvelle Vente</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-[#39D6D0] font-semibold">
          <span>Ouvrir la caisse</span>
          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </div>
      </button>

      {/* 3. Résumé de la journée : carte claire et épurée */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4.5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0B79D0]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Ventes d'aujourd'hui
            </h2>
          </div>
          <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
            {todaySalesCount} vente{todaySalesCount > 1 ? 's' : ''}
          </span>
        </div>

        {todaySalesCount === 0 ? (
          <div className="py-4 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
            <p className="font-semibold text-slate-800 text-xs">Aucune vente enregistrée pour l'instant</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Appuyez sur « Nouvelle Vente » pour démarrer la journée.
            </p>
          </div>
        ) : (
          <div>
            <div className="text-3xl font-black font-mono tracking-tight text-slate-900">
              {formatFCFA(todaySalesTotal)}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 mt-3 border-t border-slate-100 text-xs">
              <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-2.5">
                <span className="text-emerald-800 text-[11px] font-medium block">Espèces encaissées</span>
                <span className="text-emerald-950 font-mono font-bold text-sm block mt-0.5">
                  {formatFCFA(todayCashCollected)}
                </span>
              </div>

              <div className="bg-amber-50/70 border border-amber-100 rounded-xl p-2.5">
                <span className="text-amber-800 text-[11px] font-medium block">Ventes à crédit</span>
                <span className="text-amber-950 font-mono font-bold text-sm block mt-0.5">
                  {formatFCFA(creditGivenToday)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. Raccourcis indispensables : 4 blocs simples et intuitifs */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 px-1">
          Accès rapide
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Caisse */}
          <button
            onClick={() => onNavigate('pos')}
            className="bg-white hover:bg-slate-50 border border-slate-200/80 p-3.5 rounded-xl flex flex-col items-start gap-2 transition active:scale-[0.98] shadow-2xs text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-900 block">Caisse POS</span>
              <span className="text-[11px] text-slate-500">Encaisser un client</span>
            </div>
          </button>

          {/* Stocks */}
          <button
            onClick={() => {
              onFilterStocks('all');
              onNavigate('stocks');
            }}
            className="bg-white hover:bg-slate-50 border border-slate-200/80 p-3.5 rounded-xl flex flex-col items-start gap-2 transition active:scale-[0.98] shadow-2xs text-left cursor-pointer relative"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-900 block">Articles & Stock</span>
              <span className="text-[11px] text-slate-500">
                {lowStockCount > 0 ? `${lowStockCount} en rupture` : 'Gérer le catalogue'}
              </span>
            </div>
            {lowStockCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-500" />
            )}
          </button>

          {/* Clients & Crédits */}
          <button
            onClick={() => onNavigate('debts')}
            className="bg-white hover:bg-slate-50 border border-slate-200/80 p-3.5 rounded-xl flex flex-col items-start gap-2 transition active:scale-[0.98] shadow-2xs text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-800 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-900 block">Clients & Dettes</span>
              <span className="text-[11px] text-slate-500">Carnet de crédits</span>
            </div>
          </button>

          {/* Bilan */}
          <button
            onClick={() => onNavigate('reports')}
            className="bg-white hover:bg-slate-50 border border-slate-200/80 p-3.5 rounded-xl flex flex-col items-start gap-2 transition active:scale-[0.98] shadow-2xs text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-900 block">Bilan Journalier</span>
              <span className="text-[11px] text-slate-500">Clôture & rapports</span>
            </div>
          </button>
        </div>
      </div>

      {/* 5. Dernières transactions simplifiées */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Dernières ventes
            </h3>
          </div>
          <button
            onClick={() => onNavigate('sales')}
            className="text-xs text-[#0B79D0] font-semibold hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            <span>Historique complet</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {sales.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-3">
            Aucune vente récente à afficher.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {sales.slice(0, 4).map(s => (
              <div key={s.id} className="py-2.5 flex items-center justify-between text-xs hover:bg-slate-50/60 px-1 rounded-lg transition">
                <div>
                  <span className="font-semibold text-slate-900 block">
                    {s.customerName || 'Client Comptoir'}
                  </span>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                    <span>
                      {new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span>·</span>
                    <span>
                      {s.paymentMethod === 'MOMO'
                        ? 'MTN MoMo'
                        : s.paymentMethod === 'ORANGE_MONEY'
                        ? 'Orange Money'
                        : s.paymentMethod === 'CREDIT'
                        ? 'Crédit'
                        : 'Espèces'}
                    </span>
                  </div>
                </div>
                <span className="font-mono font-bold text-sm text-slate-900">
                  {formatFCFA(s.finalTotal)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
