import React, { useState } from 'react';
import { ManualPayment } from './ManualPayment';
import {
  Check,
  X,
  Sparkles,
  ShieldCheck,
  Smartphone,
  Lock,
  ArrowRight,
  Clock,
  Wifi,
  Download,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Zap,
  Building2,
  Users
} from 'lucide-react';
import {
  FERTY_PLANS,
  PlanId,
  SubscriptionState,
  TRIAL_PERIOD_DAYS
} from '../config/plans';
import {
  initiateMobileMoneyPayment,
  activateSubscriptionWithPayment,
  validateCameroonPhone
} from '../services/subscriptionService';

interface CommercialPricingPageProps {
  currentSubscription: SubscriptionState;
  onSubscriptionUpdated: (newSub: SubscriptionState) => void;
  onClose?: () => void;
  onExportData: () => void;
  onShowToast: (msg: string) => void;
}

export const CommercialPricingPage: React.FC<CommercialPricingPageProps> = ({
  currentSubscription,
  onSubscriptionUpdated,
  onClose,
  onExportData,
  onShowToast
}) => {
  const [selectedPlanForPayment, setSelectedPlanForPayment] = useState<PlanId | null>(null);
  const [operator, setOperator] = useState<'MTN_MOMO' | 'ORANGE_MONEY'>('MTN_MOMO');
  const [phoneNumber, setPhoneNumber] = useState<string>('677123456');
  const [explicitConsent, setExplicitConsent] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [paymentStep, setPaymentStep] = useState<'IDLE' | 'INITIATED' | 'SUCCESS'>('IDLE');
  const [activeTxRef, setActiveTxRef] = useState<string>('');
  const [paymentInstructions, setPaymentInstructions] = useState<string>('');

  const handleStartPayment = (planId: PlanId) => {
    setSelectedPlanForPayment(planId);
    setPaymentStep('IDLE');
  };

  return (
    <div className="space-y-6 pb-20 animate-fadeIn relative">
      {/* Header Banner */}
      <div className="text-center space-y-2 pt-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-[#0B79D0] text-[11px] font-black uppercase tracking-wider shadow-2xs">
          <Sparkles className="w-3.5 h-3.5 text-[#39D6D0]" />
          <span>Offre Commerciale FERTY Cameroun</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#0B1730] tracking-tight">
          La gestion de votre commerce, en toute sérénité
        </h1>
        <p className="text-xs sm:text-sm text-[#475467] max-w-xl mx-auto">
          Tarification mensuelle claire, sans engagement annuel. Tous les nouveaux clients bénéficient de <strong>14 jours d’essai gratuit</strong> avec accès complet.
        </p>

        {/* Free trial highlight banner */}
        <div className="inline-flex items-center gap-2 p-2 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 text-emerald-950 text-xs font-bold shadow-2xs mt-2">
          <Clock className="w-4 h-4 text-[#218653] shrink-0" />
          <span>Essai gratuit de 14 jours inclus • Aucune carte bancaire requise • Zéro prélèvement automatique</span>
        </div>
      </div>

      {/* Pricing Cards Grid (START, BUSINESS, PRO) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        {/* 1. FERTY START */}
        <div className={`rounded-2xl p-5 border-2 flex flex-col justify-between relative bg-white/95 backdrop-blur-xs transition shadow-2xs ${
          currentSubscription.planId === 'START' ? 'border-[#39D6D0] ring-2 ring-[#39D6D0]/20' : 'border-[#E9EDF2] hover:border-slate-300'
        }`}>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-lg text-[#0B1730]">FERTY START</h3>
                <p className="text-[11px] text-[#475467]">{FERTY_PLANS.START.tagline}</p>
              </div>
              {currentSubscription.planId === 'START' && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[10px] font-black border border-slate-300">
                  Actuel
                </span>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-baseline gap-1">
                <span className="font-mono font-black text-3xl text-[#0B1730]">3 000</span>
                <span className="text-xs font-extrabold text-[#475467]">FCFA / mois</span>
              </div>
              <span className="text-[10px] text-slate-500 font-medium">Facturation mensuelle sans engagement</span>
            </div>

            <div className="space-y-2 text-xs">
              <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">Inclus :</span>
              <ul className="space-y-2 text-[#0B1730]">
                {FERTY_PLANS.START.highlightBullets.map((b, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#218653] shrink-0 stroke-[3] mt-0.5" />
                    <span className="text-[11px] font-medium leading-tight">{b}</span>
                  </li>
                ))}
                <li className="flex items-start gap-2 text-slate-400 line-through">
                  <X className="w-4 h-4 text-slate-300 shrink-0 stroke-[2] mt-0.5" />
                  <span className="text-[11px] leading-tight">Gestion clients, dettes & crédits</span>
                </li>
                <li className="flex items-start gap-2 text-slate-400 line-through">
                  <X className="w-4 h-4 text-slate-300 shrink-0 stroke-[2] mt-0.5" />
                  <span className="text-[11px] leading-tight">Suivi des dépenses & clôtures caisse</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6">
            <button
              onClick={() => handleStartPayment('START')}
              className="w-full py-2.5 rounded-xl text-xs font-black transition active:scale-95 bg-slate-100 hover:bg-slate-200 text-[#0B1730] border border-slate-200 cursor-pointer shadow-2xs"
            >
              Choisir FERTY START
            </button>
          </div>
        </div>

        {/* 2. FERTY BUSINESS (POPULAR) */}
        <div className={`rounded-2xl p-5 border-2 flex flex-col justify-between relative bg-white/95 backdrop-blur-xs transition shadow-md ${
          currentSubscription.planId === 'BUSINESS' ? 'border-[#39D6D0] ring-4 ring-[#39D6D0]/20' : 'border-[#0B1730] hover:border-[#39D6D0]'
        }`}>
          {/* Popular Tag */}
          <div className="absolute -top-3 left-1/2 -translate-x-1/2">
            <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#0B1730] to-[#162a52] text-[#39D6D0] text-[10px] font-black uppercase tracking-wider border border-[#39D6D0]/40 shadow-xs flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#39D6D0]" />
              <span>Le plus populaire (90% des commerces)</span>
            </span>
          </div>

          <div className="space-y-4 pt-1">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-lg text-[#0B1730]">FERTY BUSINESS</h3>
                <p className="text-[11px] text-[#475467]">{FERTY_PLANS.BUSINESS.tagline}</p>
              </div>
              {currentSubscription.planId === 'BUSINESS' && (
                <span className="px-2 py-0.5 rounded-full bg-[#39D6D0] text-[#0B1730] text-[10px] font-black">
                  Actuel
                </span>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-baseline gap-1">
                <span className="font-mono font-black text-3xl text-[#0B1730]">7 500</span>
                <span className="text-xs font-extrabold text-[#475467]">FCFA / mois</span>
              </div>
              <span className="text-[10px] text-emerald-700 font-bold">1 boutique • jusqu’à 3 utilisateurs</span>
            </div>

            <div className="space-y-2 text-xs">
              <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">Tout START, plus :</span>
              <ul className="space-y-2 text-[#0B1730]">
                {FERTY_PLANS.BUSINESS.highlightBullets.map((b, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#218653] shrink-0 stroke-[3] mt-0.5" />
                    <span className="text-[11px] font-medium leading-tight">{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-6">
            <button
              onClick={() => handleStartPayment('BUSINESS')}
              className="w-full py-2.5 rounded-xl text-xs font-black transition active:scale-95 bg-gradient-to-r from-[#0B1730] to-[#182e56] hover:to-[#0B1730] text-white border border-slate-700 cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5 text-[#39D6D0]" />
              <span>Activer FERTY BUSINESS</span>
            </button>
          </div>
        </div>

        {/* 3. FERTY PRO */}
        <div className={`rounded-2xl p-5 border-2 flex flex-col justify-between relative bg-white/95 backdrop-blur-xs transition shadow-2xs ${
          currentSubscription.planId === 'PRO' ? 'border-[#39D6D0] ring-2 ring-[#39D6D0]/20' : 'border-[#E9EDF2] hover:border-slate-300'
        }`}>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-lg text-[#0B1730]">FERTY PRO</h3>
                <p className="text-[11px] text-[#475467]">{FERTY_PLANS.PRO.tagline}</p>
              </div>
              {currentSubscription.planId === 'PRO' && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[10px] font-black border border-slate-300">
                  Actuel
                </span>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-baseline gap-1">
                <span className="font-mono font-black text-3xl text-[#0B1730]">15 000</span>
                <span className="text-xs font-extrabold text-[#475467]">FCFA / mois</span>
              </div>
              <span className="text-[10px] text-blue-700 font-bold">Multi-boutiques & utilisateurs illimités</span>
            </div>

            <div className="space-y-2 text-xs">
              <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">Tout BUSINESS, plus :</span>
              <ul className="space-y-2 text-[#0B1730]">
                {FERTY_PLANS.PRO.highlightBullets.map((b, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#218653] shrink-0 stroke-[3] mt-0.5" />
                    <span className="text-[11px] font-medium leading-tight">{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-6">
            <button
              onClick={() => handleStartPayment('PRO')}
              className="w-full py-2.5 rounded-xl text-xs font-black transition active:scale-95 bg-slate-100 hover:bg-slate-200 text-[#0B1730] border border-slate-200 cursor-pointer shadow-2xs"
            >
              Choisir FERTY PRO
            </button>
          </div>
        </div>
      </div>

      {/* Engagement & Data Safety Charter */}
      <div className="p-4 rounded-2xl bg-white/90 backdrop-blur-xs border border-[#E9EDF2] shadow-2xs space-y-3">
        <h4 className="font-extrabold text-sm text-[#0B1730] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#218653]" />
          <span>La Charte de Confiance Commerciale FERTY</span>
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#475467]">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <strong className="text-[#0B1730] block">1. 100% Hors-Ligne Inclus</strong>
            <p className="text-[11px]">
              Toutes les offres fonctionnent sans connexion internet avec sauvegarde locale et synchronisation automatique dès retour du réseau.
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <strong className="text-[#0B1730] block">2. Zéro Blocage Brutal</strong>
            <p className="text-[11px]">
              À la fin de l'essai ou en cas d'expiration, vous conservez un accès complet en consultation et pouvez exporter toutes vos données.
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <strong className="text-[#0B1730] block">3. Consentement Explicite</strong>
            <p className="text-[11px]">
              Aucun prélèvement automatique n'a lieu sans votre accord exprès. Le paiement Mobile Money est validé sur votre propre téléphone.
            </p>
          </div>
        </div>
      </div>

      {selectedPlanForPayment && (
        <ManualPayment planId={selectedPlanForPayment} onClose={() => setSelectedPlanForPayment(null)} />
      )}
    </div>
  );
};
