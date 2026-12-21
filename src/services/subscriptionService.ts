/**
 * FERTY - Service Commercial d'Abonnement et Paiement Mobile Money Cameroun
 */

import {
  PlanId,
  SubscriptionState,
  FERTY_PLANS,
  createInitialSubscription
} from '../config/plans';

const SUBSCRIPTION_STORAGE_KEY = 'ferty_subscription_state';

function getStorageSafe(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch (_) {}
  try {
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) return (globalThis as any).localStorage;
  } catch (_) {}
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch (_) {}
  return null;
}

export interface CameroonPhoneValidation {
  valid: boolean;
  operator?: 'MTN' | 'ORANGE';
  normalized?: string;
  error?: string;
}

export function validateCameroonPhone(phone: string): CameroonPhoneValidation {
  if (!phone) return { valid: false, error: 'Numéro de téléphone requis.' };

  const cleaned = phone.replace(/[\s\-\(\)\.]/g, '');
  let localNumber = cleaned;

  if (localNumber.startsWith('+237')) {
    localNumber = localNumber.slice(4);
  } else if (localNumber.startsWith('237')) {
    localNumber = localNumber.slice(3);
  } else if (localNumber.startsWith('00237')) {
    localNumber = localNumber.slice(5);
  }

  if (localNumber.length !== 9) {
    return {
      valid: false,
      error: 'Un numéro camerounais doit comporter 9 chiffres (ex: 677 12 34 56).'
    };
  }

  if (!localNumber.startsWith('6')) {
    return {
      valid: false,
      error: 'Les numéros mobiles au Cameroun débutent obligatoirement par 6.'
    };
  }

  const prefix = localNumber.slice(0, 3);
  const mtnPrefixes = ['670','671','672','673','674','675','676','677','678','679','650','651','652','653','654','680','681','682','683'];
  const isMtn = mtnPrefixes.includes(prefix);

  const formatted = `+237 ${localNumber.slice(0, 3)} ${localNumber.slice(3, 5)} ${localNumber.slice(5, 7)} ${localNumber.slice(7, 9)}`;

  return {
    valid: true,
    operator: isMtn ? 'MTN' : 'ORANGE',
    normalized: formatted
  };
}

export interface InitiatePaymentRequest {
  planId: PlanId;
  operator: 'MTN_MOMO' | 'ORANGE_MONEY';
  phoneNumber: string;
  monthsCount: number;
  explicitAutoRenewConsent: boolean;
}

export interface InitiatePaymentResponse {
  success: boolean;
  transactionReference: string;
  amountFCFA: number;
  status: 'PENDING_USSD' | 'FAILED';
  phoneNumber: string;
  operator: string;
  message: string;
  instructions?: string;
}

export function initiateMobileMoneyPayment(req: InitiatePaymentRequest): InitiatePaymentResponse {
  const plan = FERTY_PLANS[req.planId];
  if (!plan) {
    return {
      success: false,
      transactionReference: '',
      amountFCFA: 0,
      status: 'FAILED',
      phoneNumber: req.phoneNumber,
      operator: req.operator,
      message: 'Offre FERTY invalide.'
    };
  }

  const phoneCheck = validateCameroonPhone(req.phoneNumber);
  if (!phoneCheck.valid) {
    return {
      success: false,
      transactionReference: '',
      amountFCFA: 0,
      status: 'FAILED',
      phoneNumber: req.phoneNumber,
      operator: req.operator,
      message: phoneCheck.error || 'Numéro invalide.'
    };
  }

  const amountFCFA = plan.priceMonthlyFCFA * (req.monthsCount || 1);
  const ref = `TX-CM-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  return {
    success: true,
    transactionReference: ref,
    amountFCFA,
    status: 'PENDING_USSD',
    phoneNumber: phoneCheck.normalized || req.phoneNumber,
    operator: req.operator,
    message: `Veuillez composer votre code secret sur votre téléphone pour valider le paiement de ${amountFCFA.toLocaleString('fr-FR')} FCFA.`
  };
}

export function activateSubscriptionWithPayment(
  currentSubscription: SubscriptionState,
  planId: PlanId,
  txRef: string,
  operator: string,
  phoneNumber: string,
  monthsCount: number = 1,
  explicitAutoRenewConsent: boolean = false
): SubscriptionState {
  const now = Date.now();
  const durationMs = monthsCount * 30 * 24 * 60 * 60 * 1000;
  const baseTime = currentSubscription.status === 'ACTIVE' && currentSubscription.currentPeriodExpiresAt > now
    ? currentSubscription.currentPeriodExpiresAt
    : now;

  const nextState: SubscriptionState = {
    planId,
    status: 'ACTIVE',
    startedAt: currentSubscription.startedAt || now,
    trialExpiresAt: currentSubscription.trialExpiresAt,
    currentPeriodExpiresAt: baseTime + durationMs,
    explicitAutoRenewConsent,
    lastPaymentReference: txRef,
    lastPaymentOperator: operator
  };

  saveSubscription(nextState);
  return nextState;
}

export function changeSubscriptionPlan(
  currentSubscription: SubscriptionState,
  newPlanId: PlanId
): SubscriptionState {
  const nextState: SubscriptionState = {
    ...currentSubscription,
    planId: newPlanId
  };
  saveSubscription(nextState);
  return nextState;
}

export function saveSubscription(state: SubscriptionState): void {
  const storage = getStorageSafe();
  if (storage) {
    try {
      storage.setItem(SUBSCRIPTION_STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }
}

export function getStoredSubscription(): SubscriptionState {
  const storage = getStorageSafe();
  if (storage) {
    try {
      const raw = storage.getItem(SUBSCRIPTION_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
  }
  const initial = createInitialSubscription();
  saveSubscription(initial);
  return initial;
}

export const loadSubscription = getStoredSubscription;

export type BetaPreset =
  | 'START_TRIAL_14D'
  | 'BUSINESS_TRIAL_14D'
  | 'PRO_TRIAL_14D'
  | 'TRIAL_1D_LEFT'
  | 'EXPIRED_READONLY'
  | 'START_PAID'
  | 'BUSINESS_PAID'
  | 'PRO_PAID';

export function applyBetaTestPreset(
  currentSubscription: SubscriptionState,
  preset: BetaPreset
): SubscriptionState {
  const now = Date.now();
  let updated: SubscriptionState;

  switch (preset) {
    case 'START_TRIAL_14D':
      updated = {
        ...currentSubscription,
        planId: 'START',
        status: 'TRIAL_ACTIVE',
        startedAt: now,
        trialExpiresAt: now + 14 * 24 * 3600 * 1000,
        currentPeriodExpiresAt: now + 14 * 24 * 3600 * 1000
      };
      break;
    case 'BUSINESS_TRIAL_14D':
      updated = {
        ...currentSubscription,
        planId: 'BUSINESS',
        status: 'TRIAL_ACTIVE',
        startedAt: now,
        trialExpiresAt: now + 14 * 24 * 3600 * 1000,
        currentPeriodExpiresAt: now + 14 * 24 * 3600 * 1000
      };
      break;
    case 'PRO_TRIAL_14D':
      updated = {
        ...currentSubscription,
        planId: 'PRO',
        status: 'TRIAL_ACTIVE',
        startedAt: now,
        trialExpiresAt: now + 14 * 24 * 3600 * 1000,
        currentPeriodExpiresAt: now + 14 * 24 * 3600 * 1000
      };
      break;
    case 'TRIAL_1D_LEFT':
      updated = {
        ...currentSubscription,
        status: 'TRIAL_ACTIVE',
        trialExpiresAt: now + 24 * 3600 * 1000,
        currentPeriodExpiresAt: now + 24 * 3600 * 1000
      };
      break;
    case 'EXPIRED_READONLY':
      updated = {
        ...currentSubscription,
        status: 'EXPIRED',
        trialExpiresAt: now - 3600 * 1000,
        currentPeriodExpiresAt: now - 3600 * 1000
      };
      break;
    case 'START_PAID':
      updated = {
        ...currentSubscription,
        planId: 'START',
        status: 'ACTIVE',
        currentPeriodExpiresAt: now + 30 * 24 * 3600 * 1000
      };
      break;
    case 'BUSINESS_PAID':
      updated = {
        ...currentSubscription,
        planId: 'BUSINESS',
        status: 'ACTIVE',
        currentPeriodExpiresAt: now + 30 * 24 * 3600 * 1000
      };
      break;
    case 'PRO_PAID':
      updated = {
        ...currentSubscription,
        planId: 'PRO',
        status: 'ACTIVE',
        currentPeriodExpiresAt: now + 30 * 24 * 3600 * 1000
      };
      break;
    default:
      updated = { ...currentSubscription };
  }

  saveSubscription(updated);
  return updated;
}
