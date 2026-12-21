export type PlanId = 'START' | 'BUSINESS' | 'PRO';

export type SubscriptionStatus =
  | 'TRIAL_ACTIVE'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'EXPIRED'
  | 'CANCELLED';

export const TRIAL_PERIOD_DAYS = 14;
export const TRIAL_PERIOD_MS = TRIAL_PERIOD_DAYS * 24 * 60 * 60 * 1000;

export interface PlanFeatureConfig {
  offlineModeWithSync: boolean;
  posCashRegister: boolean;
  customerManagement: boolean;
  creditAndDebts: boolean;
  expensesTracking: boolean;
  supplierManagement?: boolean;
  multiBoutiques: boolean;
  rolesAndPermissions: boolean;
  consolidatedReports: boolean;
  exportData: boolean;
}

export interface PlanConfig {
  id: PlanId;
  name: string;
  tagline: string;
  priceMonthlyFCFA: number;
  maxUsers: number;
  maxBoutiques: number;
  popular?: boolean;
  highlightBullets?: string[];
  features: PlanFeatureConfig;
}

export const FERTY_PLANS: Record<PlanId, PlanConfig> = {
  START: {
    id: 'START',
    name: 'FERTY START',
    tagline: 'Pour commerçant solo et petite boutique de quartier',
    priceMonthlyFCFA: 3000,
    maxUsers: 1,
    maxBoutiques: 1,
    popular: false,
    highlightBullets: [
      '1 boutique & 1 utilisateur',
      'Caisse POS & Gestion de stock',
      'Mode hors connexion 100% fonctionnel'
    ],
    features: {
      offlineModeWithSync: true,
      posCashRegister: true,
      customerManagement: false,
      creditAndDebts: false,
      expensesTracking: false,
      supplierManagement: false,
      multiBoutiques: false,
      rolesAndPermissions: false,
      consolidatedReports: false,
      exportData: true
    }
  },
  BUSINESS: {
    id: 'BUSINESS',
    name: 'FERTY BUSINESS',
    tagline: 'Pour boutique structurée avec vendeurs et carnet de dettes',
    priceMonthlyFCFA: 7500,
    maxUsers: 3,
    maxBoutiques: 1,
    popular: true,
    highlightBullets: [
      'Jusqu’à 3 utilisateurs',
      'Carnet de dettes & suivi clients',
      'Gestion des dépenses & trésorerie'
    ],
    features: {
      offlineModeWithSync: true,
      posCashRegister: true,
      customerManagement: true,
      creditAndDebts: true,
      expensesTracking: true,
      supplierManagement: true,
      multiBoutiques: false,
      rolesAndPermissions: false,
      consolidatedReports: false,
      exportData: true
    }
  },
  PRO: {
    id: 'PRO',
    name: 'FERTY PRO',
    tagline: 'Pour chaîne de magasins, grossistes et multi-établissements',
    priceMonthlyFCFA: 15000,
    maxUsers: 9999,
    maxBoutiques: 9999,
    popular: false,
    highlightBullets: [
      'Multi-boutiques illimité',
      'Nombre d’utilisateurs illimité',
      'Rapports consolidés & permissions'
    ],
    features: {
      offlineModeWithSync: true,
      posCashRegister: true,
      customerManagement: true,
      creditAndDebts: true,
      expensesTracking: true,
      supplierManagement: true,
      multiBoutiques: true,
      rolesAndPermissions: true,
      consolidatedReports: true,
      exportData: true
    }
  }
};

export interface SubscriptionState {
  planId: PlanId;
  status: SubscriptionStatus;
  startedAt: number;
  trialExpiresAt: number;
  currentPeriodExpiresAt: number;
  explicitAutoRenewConsent: boolean;
  lastPaymentReference?: string;
  lastPaymentOperator?: string;
}

export function createInitialSubscription(): SubscriptionState {
  const now = Date.now();
  return {
    planId: 'START',
    status: 'TRIAL_ACTIVE',
    startedAt: now,
    trialExpiresAt: now + TRIAL_PERIOD_MS,
    currentPeriodExpiresAt: now + TRIAL_PERIOD_MS,
    explicitAutoRenewConsent: false
  };
}

export function getDaysRemaining(subscription: SubscriptionState): number {
  const now = Date.now();
  const target = subscription.status === 'TRIAL_ACTIVE'
    ? subscription.trialExpiresAt
    : subscription.currentPeriodExpiresAt;
  if (!target || target <= now) return 0;
  return Math.ceil((target - now) / (24 * 60 * 60 * 1000));
}

export function isReadOnlyMode(subscription: SubscriptionState): boolean {
  if (subscription.status === 'ACTIVE') {
    return Date.now() > subscription.currentPeriodExpiresAt;
  }
  if (subscription.status === 'TRIAL_ACTIVE') {
    return Date.now() > subscription.trialExpiresAt;
  }
  return true;
}

export function hasFeaturePermission(
  subscription: SubscriptionState,
  feature: keyof PlanFeatureConfig
): { allowed: boolean; reason?: string } {
  const plan = FERTY_PLANS[subscription.planId];
  if (!plan) return { allowed: false, reason: 'Plan invalide.' };

  if (feature === 'exportData') {
    return { allowed: true };
  }

  if (isReadOnlyMode(subscription)) {
    return {
      allowed: false,
      reason: 'Abonnement expiré. Votre compte est en mode consultation (lecture seule).'
    };
  }

  if (plan.features[feature]) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: `La fonctionnalité demandée n'est pas incluse dans votre offre ${plan.name}. Passez à une offre supérieure.`
  };
}
