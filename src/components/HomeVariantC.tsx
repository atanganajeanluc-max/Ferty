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
  Sparkles,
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
 * VARIANTE C — FERTY PRO SIGNATURE (Direction Recommandée)
 * Caractéristiques :
 * - Fond blanc cassé (#F7F8FA) et cartes blanches pures (#FFFFFF)
 * - Titres bleu nuit (#0B1730)
 * - Turquoise (#39D6D0) pour les actions principales
 * - Filigrane géométrique exclusif inspiré du tissage africain contemporain et de la lettre F
 * - Palette équilibrée d'icônes avec accents discrets
 * - Cartes élégantes, bordures discrètes (#E9EDF2) avec micro-liseré signature
 * - Personnalité distinctive, chaleureuse et fintech sans clichés
 */
export const HomeVariantC: React.FC<HomeVariantProps> = ({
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
        <div className="flex items-center gap-1.5 font-bold text-[#0B1730]">
          <span className="w-2 h-2 rounded-full bg-[#39D6D0]" />
          <span>Variante C — Signature FERTY</span>
        </div>
        <span className="text-[10px] font-semibold text-[#0B1730] bg-[#39D6D0]/20 text-teal-900 px-2 py-0.5 rounded-full border border-[#39D6D0]/40">
          Direction privilégiée
        </span>
      </div>

      {/* A. EN-TÊTE SIGNATURE AVEC FILIGRANE TISSAGE DISCRET */}
      <div className="relative bg-white border border-[#E9EDF2] rounded-2xl p-4 shadow-xs overflow-hidden">
        {/* Filigrane discret inspiré du tissage africain */}
        <FertyWatermark variant="signature-weave" opacity={0.035} />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FertyLogo size="sm" showSlogan={false} />
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-extrabold text-[#0B1730] tracking-tight">
                  Bonjour !
                </h1>
                <span className="text-[10px] font-semibold text-[#39D6D0] bg-[#0B1730] px-2 py-0.5 rounded-md">
                  PRO
                </span>
              </div>
              <p className="text-xs text-[#475467] font-medium mt-0.5">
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
              className="relative p-2 rounded-xl text-[#0B1730] bg-[#F7F8FA] hover:bg-slate-100 border border-[#E9EDF2] transition"
              title={lowStockCount > 0 ? `${lowStockCount} articles en stock faible` : 'Stocks normaux'}
              aria-label="Alertes stock"
            >
              <Bell className="w-4 h-4 text-[#0B1730]" />
              {lowStockCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 bg-[#D9822B] text-white text-[9px] font-black rounded-full flex items-center justify-center shadow-xs">
                  {lowStockCount}
                </span>
              )}
            </button>

            {/* Ville / Boutique */}
            <span className="text-[11px] font-semibold text-[#0B1730] bg-[#F7F8FA] border border-[#E9EDF2] px-2.5 py-1.5 rounded-xl flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#39D6D0]" />
              <span className="truncate max-w-[85px]">{currentBoutique.city}</span>
            </span>
          </div>
        </div>
      </div>

      {/* B. ACTION PRINCIPALE : + NOUVELLE VENTE SIGNATURE */}
      <div>
        <button
          onClick={onStartSale}
          className="group relative w-full h-14 bg-[#39D6D0] hover:bg-[#2dc4be] text-[#0B1730] font-black text-base rounded-2xl flex items-center justify-center gap-2.5 shadow-sm shadow-[#39D6D0]/25 transition active:scale-[0.99] border border-[#39D6D0] overflow-hidden"
        >
          {/* Accent filigrane discret sur le bouton */}
          <div className="w-7 h-7 rounded-full bg-[#0B1730] text-[#39D6D0] flex items-center justify-center group-hover:scale-105 transition-transform">
            <Plus className="w-4 h-4 stroke-[3]" />
          </div>
          <span className="tracking-tight">+ Nouvelle vente</span>
          <ArrowRight className="w-4 h-4 opacity-70 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>

      {/* C. RÉSUMÉ DE LA JOURNÉE : CARTE « VENTES DU JOUR » AVEC FILIGRANE ET RELIEF RAFFINÉ */}
      <div className="relative bg-white border border-[#E9EDF2] rounded-2xl p-4.5 shadow-xs overflow-hidden space-y-3">
        {/* Filigrane discret géométrie africaine */}
        <FertyWatermark variant="signature-weave" opacity={0.03} />

        <div className="relative z-10">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#39D6D0]" />
              <span className="text-xs font-bold text-[#475467] uppercase tracking-wider">
                Ventes du jour
              </span>
            </div>
            <span className="text-xs font-bold text-[#218653] bg-emerald-50 border border-emerald-200/60 px-2.5 py-0.5 rounded-full">
              {todaySalesCount > 0
                ? `${todaySalesCount} vente${todaySalesCount > 1 ? 's' : ''}`
                : '0 vente'}
            </span>
          </div>

          {todaySalesCount === 0 ? (
            <div className="py-3 text-center text-[#475467] text-xs">
              <p className="font-bold text-[#0B1730]">Aucune vente pour le moment</p>
              <p className="text-[11px] mt-0.5">Appuyez sur « + Nouvelle vente » pour enregistrer votre premier encaissement.</p>
            </div>
          ) : (
            <div>
              <div className="text-3xl font-black font-mono tracking-tight text-[#0B1730]">
                {formatFCFA(todaySalesTotal)}
              </div>
              <div className="flex items-center justify-between text-xs text-[#475467] pt-3 border-t border-[#E9EDF2] mt-3 font-medium">
                <span>Encaissé : <strong className="text-[#0B1730] font-mono font-bold">{formatFCFA(todayCashCollected)}</strong></span>
                {todaySalesTotal - todayCashCollected > 0 && (
                  <span className="text-[#D9822B] font-semibold bg-amber-50/70 border border-amber-200/60 px-2 py-0.5 rounded">
                    Reste dû : {formatFCFA(todaySalesTotal - todayCashCollected)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* D. RACCOURCIS FONCTIONNELS SIGNATURE (ÉLÉGANTS AVEC TOUCHES HARMONIEUSES) */}
      <div className="grid grid-cols-4 gap-2.5">
        {/* 1. Produits */}
        <button
          onClick={() => {
            onFilterStocks('all');
            onNavigate('stocks');
          }}
          className="bg-white border border-[#E9EDF2] hover:border-[#0B79D0]/50 p-3 rounded-2xl flex flex-col items-center text-center gap-1.5 transition active:scale-[0.98] shadow-xs group"
        >
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0B79D0] flex items-center justify-center group-hover:scale-105 transition-transform">
            <Package className="w-5 h-5 text-[#0B79D0]" />
          </div>
          <span className="text-xs font-bold text-[#0B1730]">Produits</span>
        </button>

        {/* 2. Stock */}
        <button
          onClick={() => {
            onFilterStocks('low');
            onNavigate('stocks');
          }}
          className="bg-white border border-[#E9EDF2] hover:border-[#D9822B]/50 p-3 rounded-2xl flex flex-col items-center text-center gap-1.5 transition active:scale-[0.98] shadow-xs relative group"
        >
          {lowStockCount > 0 && (
            <span className="absolute top-2 right-2 min-w-[15px] h-[15px] px-1 bg-[#D9822B] text-white text-[9px] font-black rounded-full flex items-center justify-center">
              {lowStockCount}
            </span>
          )}
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-[#D9822B] flex items-center justify-center group-hover:scale-105 transition-transform">
            <AlertTriangle className="w-5 h-5 text-[#D9822B]" />
          </div>
          <span className="text-xs font-bold text-[#0B1730]">Stock</span>
        </button>

        {/* 3. Clients */}
        <button
          onClick={() => onNavigate('debts')}
          className="bg-white border border-[#E9EDF2] hover:border-[#6366F1]/50 p-3 rounded-2xl flex flex-col items-center text-center gap-1.5 transition active:scale-[0.98] shadow-xs group"
        >
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center group-hover:scale-105 transition-transform">
            <Users className="w-5 h-5 text-[#6366F1]" />
          </div>
          <span className="text-xs font-bold text-[#0B1730]">Clients</span>
        </button>

        {/* 4. Historique */}
        <button
          onClick={() => onNavigate('sales')}
          className="bg-white border border-[#E9EDF2] hover:border-[#218653]/50 p-3 rounded-2xl flex flex-col items-center text-center gap-1.5 transition active:scale-[0.98] shadow-xs group"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#218653] flex items-center justify-center group-hover:scale-105 transition-transform">
            <Clock className="w-5 h-5 text-[#218653]" />
          </div>
          <span className="text-xs font-bold text-[#0B1730]">Historique</span>
        </button>
      </div>

      {/* E. DERNIÈRES VENTES AVEC RAFFINEMENT TYPOGRAPHIQUE */}
      <div className="relative bg-white border border-[#E9EDF2] rounded-2xl p-4 shadow-xs overflow-hidden space-y-3">
        <FertyWatermark variant="signature-weave" opacity={0.02} />

        <div className="relative z-10 flex items-center justify-between">
          <h3 className="font-bold text-xs text-[#0B1730]">Dernières ventes</h3>
          <button
            onClick={() => onNavigate('sales')}
            className="text-xs text-[#0B79D0] font-semibold hover:underline flex items-center gap-0.5"
          >
            <span>Voir tout</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {sales.length === 0 ? (
          <p className="relative z-10 text-xs text-[#475467] py-2">Aucune transaction enregistrée.</p>
        ) : (
          <div className="relative z-10 divide-y divide-[#E9EDF2]">
            {sales.slice(0, 4).map(s => (
              <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-[#0B1730] block">
                    {s.customerName || 'Client Comptoir'}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[11px] text-[#475467]">
                      {new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="text-[10px] text-[#475467] bg-[#F7F8FA] border border-[#E9EDF2] px-1.5 py-0.2 rounded font-medium">
                      {s.paymentMethod}
                    </span>
                  </div>
                </div>
                <span className="font-mono font-bold text-sm text-[#218653]">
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
