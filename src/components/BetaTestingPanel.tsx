import React, { useState, useEffect } from 'react';
import {
  FlaskConical,
  Wifi,
  WifiOff,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Clock,
  Sparkles,
  Download,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Building,
  Users,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import {
  SubscriptionState,
  FERTY_PLANS,
  PlanId,
  getDaysRemaining,
  isReadOnlyMode
} from '../config/plans';
import {
  applyBetaTestPreset,
  BetaPreset
} from '../services/subscriptionService';
import {
  getSyncStats,
  subscribeToSyncUpdates,
  setSimulatedOffline,
  isNetworkSimulatedOffline,
  processSyncQueue,
  SyncStats
} from '../services/offlineSyncService';

interface BetaTestingPanelProps {
  subscription: SubscriptionState;
  onSubscriptionChange: (sub: SubscriptionState) => void;
  onOpenPricing: () => void;
  onExportData: () => void;
  onResetDemoData: () => void;
}

export const BetaTestingPanel: React.FC<BetaTestingPanelProps> = ({
  subscription,
  onSubscriptionChange,
  onOpenPricing,
  onExportData,
  onResetDemoData
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [syncStats, setSyncStats] = useState<SyncStats>(getSyncStats());
  const [isSimOffline, setIsSimOffline] = useState<boolean>(isNetworkSimulatedOffline());
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  useEffect(() => {
    const unsub = subscribeToSyncUpdates(setSyncStats);
    return () => unsub();
  }, []);

  const currentPlan = FERTY_PLANS[subscription.planId];
  const daysRemaining = getDaysRemaining(subscription);
  const readOnly = isReadOnlyMode(subscription);

  const handleApplyPreset = (preset: BetaPreset) => {
    const updated = applyBetaTestPreset(subscription, preset);
    onSubscriptionChange(updated);
  };

  const handleToggleOffline = () => {
    const nextState = !isSimOffline;
    setIsSimOffline(nextState);
    setSimulatedOffline(nextState);
  };

  const handleManualSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      await processSyncQueue();
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="bg-[#0B1730] text-white border-b border-slate-700 text-xs z-30 transition-all select-none">
      {/* Top Banner Bar */}
      <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 font-black text-[#39D6D0]">
            <FlaskConical className="w-4 h-4 text-[#39D6D0] stroke-[2.5]" />
            <span className="tracking-wide">FERTY BÊTA v1.0.0</span>
          </div>

          <span className="text-slate-400">•</span>

          {/* Current Package Chip */}
          <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-[#218653] text-white flex items-center gap-1">
            <span>{currentPlan.name}</span>
            <span className="opacity-80">({currentPlan.priceMonthlyFCFA.toLocaleString('fr-FR')} F/m)</span>
          </span>

          {/* Status Chip */}
          {readOnly ? (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40 flex items-center gap-1">
              <ShieldAlert className="w-3 h-3 text-amber-400" />
              <span>Expiré (Consultation)</span>
            </span>
          ) : subscription.status === 'TRIAL_ACTIVE' ? (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-500/20 text-cyan-300 border border-cyan-400/30 flex items-center gap-1">
              <Clock className="w-3 h-3 text-cyan-300" />
              <span>Essai {daysRemaining}j</span>
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-300" />
              <span>Actif ({daysRemaining}j)</span>
            </span>
          )}

          {/* Network Chip */}
          {syncStats.isOnline ? (
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-emerald-400 font-semibold">
              <Wifi className="w-3 h-3" />
              <span>En ligne</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10px] text-amber-400 font-bold bg-amber-900/40 px-1.5 py-0.5 rounded">
              <WifiOff className="w-3 h-3 text-amber-400" />
              <span>Hors-ligne ({syncStats.pendingCount} en attente)</span>
            </span>
          )}
        </div>

        {/* Action Toggle Button */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/20 text-[#39D6D0] border border-[#39D6D0]/30 transition cursor-pointer"
          >
            <span>{isOpen ? 'Fermer console' : 'Console Bêta-Test'}</span>
            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expanded Beta Test Controls Drawer */}
      {isOpen && (
        <div className="p-3 bg-gradient-to-b from-[#0F1E3D] to-[#0B1730] border-t border-slate-700/80 space-y-3 animate-fadeIn">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-slate-200">
            {/* Column 1: Switch Commercial Package */}
            <div className="bg-slate-800/60 p-2.5 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-[11px] font-bold text-[#39D6D0] uppercase tracking-wider flex items-center gap-1">
                <CreditCard className="w-3.5 h-3.5" />
                <span>1. Tester une Offre Commerciale</span>
              </div>
              <p className="text-[10px] text-slate-400">
                Basculez entre les 3 formules sans altérer les données de la boutique :
              </p>
              <div className="flex flex-col gap-1.5">
                <button
                  onClick={() => handleApplyPreset('START_TRIAL_14D')}
                  className={`text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold transition border cursor-pointer ${
                    subscription.planId === 'START'
                      ? 'bg-[#218653] text-white border-emerald-400'
                      : 'bg-white/5 hover:bg-white/10 text-slate-200 border-slate-700'
                  }`}
                >
                  <div className="font-bold flex items-center justify-between">
                    <span>FERTY START</span>
                    <span className="text-[10px]">3 000 F/m</span>
                  </div>
                  <div className="text-[9px] text-slate-300 opacity-90 mt-0.5">
                    1 boutique, 1 caissier, POS & Stock (Clients bloqués)
                  </div>
                </button>

                <button
                  onClick={() => handleApplyPreset('BUSINESS_TRIAL_14D')}
                  className={`text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold transition border cursor-pointer ${
                    subscription.planId === 'BUSINESS'
                      ? 'bg-[#218653] text-white border-emerald-400'
                      : 'bg-white/5 hover:bg-white/10 text-slate-200 border-slate-700'
                  }`}
                >
                  <div className="font-bold flex items-center justify-between">
                    <span>FERTY BUSINESS</span>
                    <span className="text-[10px]">7 500 F/m</span>
                  </div>
                  <div className="text-[9px] text-slate-300 opacity-90 mt-0.5">
                    1 boutique, 3 utilisateurs, Clients, Dettes & Dépenses
                  </div>
                </button>

                <button
                  onClick={() => handleApplyPreset('PRO_TRIAL_14D')}
                  className={`text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold transition border cursor-pointer ${
                    subscription.planId === 'PRO'
                      ? 'bg-[#218653] text-white border-emerald-400'
                      : 'bg-white/5 hover:bg-white/10 text-slate-200 border-slate-700'
                  }`}
                >
                  <div className="font-bold flex items-center justify-between">
                    <span>FERTY PRO</span>
                    <span className="text-[10px]">15 000 F/m</span>
                  </div>
                  <div className="text-[9px] text-slate-300 opacity-90 mt-0.5">
                    Multi-boutiques, rôles avancés, rapports consolidés
                  </div>
                </button>
              </div>
            </div>

            {/* Column 2: Test Lifecycle & Expiration */}
            <div className="bg-slate-800/60 p-2.5 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>2. Cycle d'Essai & Consultation</span>
              </div>
              <p className="text-[10px] text-slate-400">
                Vérifiez le non-blocage brutal et l'accès garanti aux données :
              </p>
              <div className="flex flex-col gap-1.5">
                <button
                  onClick={() => handleApplyPreset(
                    subscription.planId === 'PRO'
                      ? 'PRO_TRIAL_14D'
                      : subscription.planId === 'BUSINESS'
                      ? 'BUSINESS_TRIAL_14D'
                      : 'START_TRIAL_14D'
                  )}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white/5 hover:bg-white/10 border border-slate-700 text-left transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span>Essai Actif (14j complets)</span>
                    <CheckCircle2 className="w-3 h-3 text-cyan-300" />
                  </div>
                  <div className="text-[9px] text-slate-400 mt-0.5">Toutes opérations ouvertes selon le package</div>
                </button>

                <button
                  onClick={() => handleApplyPreset('TRIAL_1D_LEFT')}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-200 text-left transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span>Fin d'Essai Imminente (1 jour)</span>
                    <Clock className="w-3 h-3 text-amber-300" />
                  </div>
                  <div className="text-[9px] text-slate-400 mt-0.5">Alerte discrète invitant au renouvellement</div>
                </button>

                <button
                  onClick={() => handleApplyPreset('EXPIRED_READONLY')}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 text-left transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span>Expiré • Mode Consultation</span>
                    <ShieldAlert className="w-3 h-3 text-rose-400" />
                  </div>
                  <div className="text-[9px] text-slate-300 mt-0.5">
                    Historique & export 100% disponibles, nouvelles ventes bloquées avec bienveillance
                  </div>
                </button>

                <button
                  onClick={() => handleApplyPreset(
                    subscription.planId === 'PRO'
                      ? 'PRO_PAID'
                      : subscription.planId === 'BUSINESS'
                      ? 'BUSINESS_PAID'
                      : 'START_PAID'
                  )}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-left transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span>Abonnement Payé (30 jours)</span>
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  </div>
                  <div className="text-[9px] text-slate-400 mt-0.5">Statut officiel validé par Mobile Money</div>
                </button>
              </div>
            </div>

            {/* Column 3: Offline Sync Engine Testing */}
            <div className="bg-slate-800/60 p-2.5 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-[11px] font-bold text-teal-300 uppercase tracking-wider flex items-center gap-1">
                <Wifi className="w-3.5 h-3.5" />
                <span>3. Mode Hors-Ligne & Idempotence</span>
              </div>
              <p className="text-[10px] text-slate-400">
                Simulez les coupures de courant et micro-coupures réseau au Cameroun :
              </p>
              
              <div className="p-2 rounded-lg bg-black/30 border border-slate-700/80 text-[11px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">État réseau :</span>
                  <span className={syncStats.isOnline ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                    {syncStats.isOnline ? 'Connecté' : 'Coupé (Hors-ligne)'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Opérations en attente :</span>
                  <span className="font-mono font-bold text-white bg-slate-700 px-1.5 py-0.2 rounded">
                    {syncStats.pendingCount}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <button
                  onClick={handleToggleOffline}
                  className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    isSimOffline
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-amber-600 hover:bg-amber-500 text-white'
                  }`}
                >
                  {isSimOffline ? (
                    <>
                      <Wifi className="w-3.5 h-3.5" />
                      <span>Rétablir le réseau (Reconnexion)</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3.5 h-3.5" />
                      <span>Simuler coupure réseau</span>
                    </>
                  )}
                </button>

                <button
                  onClick={handleManualSync}
                  disabled={isSyncing || !syncStats.isOnline}
                  className="w-full py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Synchronisation...' : 'Traiter la file locale'}</span>
                </button>
              </div>
            </div>

            {/* Column 4: Quick Shortcuts & Data Export */}
            <div className="bg-slate-800/60 p-2.5 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>4. Paiement & Données</span>
              </div>
              <p className="text-[10px] text-slate-400">
                Actions directes de souscription, réversibilité et remise à zéro :
              </p>

              <div className="flex flex-col gap-1.5">
                <button
                  onClick={onOpenPricing}
                  className="w-full py-2 px-2.5 rounded-lg text-xs font-black bg-gradient-to-r from-[#39D6D0] to-[#25b5af] hover:from-[#4be5df] text-[#0B1730] transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Page Offres & Tarifs</span>
                  <ExternalLink className="w-3 h-3" />
                </button>

                <button
                  onClick={onExportData}
                  className="w-full py-1.5 px-2.5 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/20 text-slate-200 border border-slate-700 transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Tester l'export JSON garanti</span>
                </button>

                <button
                  onClick={onResetDemoData}
                  className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-semibold text-rose-300 hover:bg-rose-500/10 border border-rose-500/30 transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 text-rose-400" />
                  <span>Réinitialiser la Sandbox Bêta</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between text-[10px] text-slate-400">
            <span>
              💡 <strong>Conseil Bêta :</strong> En mode consultation, testez la vente en caisse : elle sera refusée avec un message amical, tandis que la consultation et l'export restent 100% opérationnels.
            </span>
            <button
              onClick={() => setIsOpen(false)}
              className="text-[#39D6D0] hover:underline cursor-pointer"
            >
              Réduire la console ▲
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
