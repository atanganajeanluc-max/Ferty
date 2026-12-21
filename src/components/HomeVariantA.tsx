import React from 'react';
import {
  Plus,
  Package,
  Users,
  Clock,
  AlertTriangle,
  ChevronRight,
  Bell,
  Building2,
  ArrowRight
} from 'lucide-react';
import { Boutique, AppUser, Sale } from '../types';
import { FertyLogo } from './FertyLogo';
import { FertyWatermark } from './FertyWatermark';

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

/**
 * VARIANTE A — FERTY PRO ÉLÉGANCE
 * Caractéristiques :
 * - Fond blanc cassé (#F7F8FA)
 * - Titres bleu nuit (#0B1730)
 * - Cartes blanches avec séparations très discrètes (#E9EDF2)
 * - Filigrane géométrique calme et minimaliste
 * - Turquoise réservé aux actions importantes
 * - Ambiance premium, épurée et sereine
 */
export const HomeVariantA: React.FC<HomeVariantProps> = ({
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
  return (
    <div className="space-y-4 pb-28 animate-fadeIn bg-[#F7F8FA] -m-4 p-4 min-h-full">
      {/* Badge indicateur de variante */}
      <div className="flex items-center justify-between text-[11px] text-[#475467] pb-1 border-b border-[#E9EDF2]">
        <span className="font-semibold text-[#0B1730]">Variante A — Élégance</span>
        <span>Minimalisme & pureté</span>
      </div>

      {/* A. EN-TÊTE SOBRE & ÉLÉGANT */}
      <div className="relative bg-white border border-[#E9EDF2] rounded-2xl p-4 shadow-xs overflow-hidden">
        <FertyWatermark variant="elegance-geo" opacity={0.03} />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FertyLogo size="sm" showSlogan={false} />
            <div>
              <h1 className="text-base font-bold text-[#0B1730] tracking-tight">
                Bonjour !
              </h1>
              <p className="text-xs text-[#475467] font-medium">
                Prêt à vendre ?
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Cloche d'alerte stock */}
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
              className="relative p-2 rounded-xl text-[#0B1730] hover:bg-[#F7F8FA] border border-[#E9EDF2] transition"
              title={lowStockCount > 0 ? `${lowStockCount} articles en stock faible` : 'Stocks normaux'}
              aria-label="Alertes stock"
            >
              <Bell className="w-4 h-4 text-[#0B1730]" />
              {lowStockCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 bg-[#D9822B] text-white text-[9px] font-black rounded-full flex items-center justify-center">
                  {lowStockCount}
                </span>
              )}
            </button>

            {/* Ville / Boutique */}
            <span className="text-[11px] font-semibold text-[#475467] bg-[#F7F8FA] border border-[#E9EDF2] px-2.5 py-1.5 rounded-xl flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#39D6D0]" />
              <span className="truncate max-w-[90px]">{currentBoutique.city}</span>
            </span>
          </div>
        </div>
      </div>

      {/* B. ACTION PRINCIPALE : + NOUVELLE VENTE */}
      <div>
        <button
          onClick={onStartSale}
          className="w-full h-13 bg-[#39D6D0] hover:bg-[#2dc4be] text-[#0B1730] font-bold text-sm rounded-2xl flex items-center justify-center gap-2 shadow-xs transition active:scale-[0.99] border border-[#39D6D0]/80"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>+ Nouvelle vente</span>
          <ArrowRight className="w-4 h-4 ml-1 opacity-70" />
        </button>
      </div>

      {/* C. RÉSUMÉ DE LA JOURNÉE : CARTE « AUJOURD'HUI » */}
      <div className="relative bg-white border border-[#E9EDF2] rounded-2xl p-4.5 shadow-xs overflow-hidden space-y-3">
        <FertyWatermark variant="elegance-geo" opacity={0.025} />

        <div className="relative z-10">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#475467] uppercase tracking-wider">
              Aujourd'hui
            </span>
            <span className="text-xs font-semibold text-[#0B1730] bg-[#F7F8FA] border border-[#E9EDF2] px-2.5 py-0.5 rounded-full">
              {todaySalesCount > 0
                ? `${todaySalesCount} vente${todaySalesCount > 1 ? 's' : ''}`
                : '0 vente'}
            </span>
          </div>

          {todaySalesCount === 0 ? (
            <div className="py-3 text-center text-[#475467] text-xs">
              <p className="font-semibold text-[#0B1730]">Aucune vente pour le moment</p>
              <p className="text-[11px] mt-0.5">Appuyez sur « + Nouvelle vente » pour enregistrer votre premier encaissement.</p>
            </div>
          ) : (
            <div>
              <div className="text-3xl font-extrabold font-mono tracking-tight text-[#0B1730]">
                {formatFCFA(todaySalesTotal)}
              </div>
              <div className="flex items-center justify-between text-xs text-[#475467] pt-3 border-t border-[#E9EDF2] mt-3 font-medium">
                <span>Encaissé : <strong className="text-[#0B1730] font-mono">{formatFCFA(todayCashCollected)}</strong></span>
                {todaySalesTotal - todayCashCollected > 0 && (
                  <span className="text-[#D9822B] font-semibold">Crédit : {formatFCFA(todaySalesTotal - todayCashCollected)}</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* D. RACCOURCIS FONCTIONNELS (MINIMALISTES & CALMES) */}
      <div className="grid grid-cols-4 gap-2.5">
        {/* 1. Produits */}
        <button
          onClick={() => {
            onFilterStocks('all');
            onNavigate('stocks');
          }}
          className="bg-white border border-[#E9EDF2] hover:border-[#0B1730]/40 p-3 rounded-2xl flex flex-col items-center text-center gap-1.5 transition active:scale-[0.98] shadow-xs"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F7F8FA] text-[#0B1730] flex items-center justify-center">
            <Package className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold text-[#0B1730]">Produits</span>
        </button>

        {/* 2. Stock */}
        <button
          onClick={() => {
            onFilterStocks('low');
            onNavigate('stocks');
          }}
          className="bg-white border border-[#E9EDF2] hover:border-[#D9822B] p-3 rounded-2xl flex flex-col items-center text-center gap-1.5 transition active:scale-[0.98] shadow-xs relative"
        >
          {lowStockCount > 0 && (
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#D9822B]" />
          )}
          <div className="w-10 h-10 rounded-xl bg-[#F7F8FA] text-[#D9822B] flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold text-[#0B1730]">Stock</span>
        </button>

        {/* 3. Clients */}
        <button
          onClick={() => onNavigate('debts')}
          className="bg-white border border-[#E9EDF2] hover:border-[#0B1730]/40 p-3 rounded-2xl flex flex-col items-center text-center gap-1.5 transition active:scale-[0.98] shadow-xs"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F7F8FA] text-[#0B1730] flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold text-[#0B1730]">Clients</span>
        </button>

        {/* 4. Historique */}
        <button
          onClick={() => onNavigate('sales')}
          className="bg-white border border-[#E9EDF2] hover:border-[#0B1730]/40 p-3 rounded-2xl flex flex-col items-center text-center gap-1.5 transition active:scale-[0.98] shadow-xs"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F7F8FA] text-[#0B1730] flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold text-[#0B1730]">Historique</span>
        </button>
      </div>

      {/* E. DERNIÈRES VENTES */}
      <div className="bg-white border border-[#E9EDF2] rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-xs text-[#0B1730]">Dernières ventes</h3>
          <button
            onClick={() => onNavigate('sales')}
            className="text-xs text-[#475467] hover:text-[#0B1730] font-semibold flex items-center gap-0.5"
          >
            <span>Voir tout</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {sales.length === 0 ? (
          <p className="text-xs text-[#475467] py-2">Aucune transaction enregistrée.</p>
        ) : (
          <div className="divide-y divide-[#E9EDF2]">
            {sales.slice(0, 4).map(s => (
              <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-[#0B1730] block">
                    {s.customerName || 'Client Comptoir'}
                  </span>
                  <span className="text-[11px] text-[#475467]">
                    {new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {s.paymentMethod}
                  </span>
                </div>
                <span className="font-mono font-bold text-[#0B1730]">
                  +{formatFCFA(s.finalTotal)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
