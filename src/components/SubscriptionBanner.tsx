import React, { useEffect, useState } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  Download,
  AlertTriangle,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { SubscriptionState, getDaysRemaining, isReadOnlyMode, FERTY_PLANS } from '../config/plans';
import { getSyncStats, subscribeToSyncUpdates, processSyncQueue, SyncStats } from '../services/offlineSyncService';

interface SubscriptionBannerProps {
  subscription: SubscriptionState;
  onOpenPricing: () => void;
  onExportData: () => void;
}

export const SubscriptionBanner: React.FC<SubscriptionBannerProps> = ({
  subscription,
  onOpenPricing,
  onExportData
}) => {
  const [syncStats, setSyncStats] = useState<SyncStats>(getSyncStats());
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribe = subscribeToSyncUpdates(setSyncStats);
    return () => unsubscribe();
  }, []);

  const daysRemaining = getDaysRemaining(subscription);
  const readOnly = isReadOnlyMode(subscription);
  const currentPlan = FERTY_PLANS[subscription.planId];

  const handleManualSync = async () => {
    if (isSyncing || !syncStats.isOnline) return;
    setIsSyncing(true);
    try {
      await processSyncQueue();
    } finally {
      setIsSyncing(false);
    }
  };

  if (readOnly) {
    return (
      <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 shadow-2xs">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="leading-snug">
            <strong>Mode consultation :</strong> Période d'accès terminée. Vos données sont 100% sécurisées.
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          <button
            onClick={onExportData}
            className="px-2.5 py-1 bg-white border border-amber-200 text-slate-800 rounded-lg text-[11px] font-semibold hover:bg-slate-50 transition cursor-pointer flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            <span>Exporter</span>
          </button>
          <button
            onClick={onOpenPricing}
            className="px-2.5 py-1 bg-[#0B1730] text-[#39D6D0] rounded-lg text-[11px] font-bold hover:bg-slate-900 transition cursor-pointer"
          >
            Réactiver
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-3 flex items-center justify-between text-xs px-3 py-1.5 rounded-xl bg-slate-50/80 border border-slate-200/70 text-slate-600">
      <div className="flex items-center gap-2 truncate">
        {syncStats.isOnline ? (
          <span className="flex items-center gap-1.5 text-emerald-700 font-semibold text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            <Wifi className="w-3 h-3 text-emerald-600" />
            <span>En ligne</span>
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-amber-800 font-semibold text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
            <WifiOff className="w-3 h-3 text-amber-600" />
            <span>Hors-ligne actif</span>
          </span>
        )}

        <span className="text-slate-300">·</span>

        {syncStats.pendingCount > 0 ? (
          <span className="text-amber-800 font-bold text-[11px]">
            {syncStats.pendingCount} vente(s) à synchroniser
          </span>
        ) : (
          <span className="text-slate-500 text-[11px] truncate">
            {subscription.status === 'TRIAL_ACTIVE'
              ? `Essai ${currentPlan.name} (${daysRemaining}j)`
              : `Offre ${currentPlan.name}`}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {syncStats.isOnline && syncStats.pendingCount > 0 && (
          <button
            onClick={handleManualSync}
            disabled={isSyncing}
            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        )}
        <button
          onClick={onOpenPricing}
          className="text-[11px] text-slate-600 hover:text-slate-900 font-medium underline cursor-pointer"
        >
          Offre
        </button>
      </div>
    </div>
  );
};
