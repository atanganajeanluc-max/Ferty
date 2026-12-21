import React, { useState } from 'react';
import { FERTY_PLANS, PlanId } from '../config/plans';

const env = (import.meta as any).env || {};
const NUMBERS = { MTN_MOMO: env.VITE_FERTY_MOMO_NUMBER, ORANGE_MONEY: env.VITE_FERTY_OM_NUMBER };

export function ManualPayment({ planId, onClose }: { planId: PlanId; onClose: () => void }) {
  const [operator, setOperator] = useState<'MTN_MOMO' | 'ORANGE_MONEY'>('MTN_MOMO');
  const [phone, setPhone] = useState('');
  const [reference, setReference] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const plan = FERTY_PLANS[planId];
  const number = NUMBERS[operator];
  const field = 'w-full border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900';

  const submit = async () => {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/payments/declare', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('ferty_auth_token') || ''}`
        },
        body: JSON.stringify({ planId, operator, reference, phone })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setDone(true);
      setMessage(res.ok ? 'Référence envoyée. Après validation, reconnectez-vous.' : data.error || 'Envoi impossible.');
    } catch {
      setMessage('Pas de connexion. Réessayez avec internet.');
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-slate-900">
        <h3 className="font-black text-lg">{plan.name} : {plan.priceMonthlyFCFA} FCFA / mois</h3>
        <select className={field} value={operator} onChange={(e) => setOperator(e.target.value as any)}>
          <option value="MTN_MOMO">MTN MoMo</option>
          <option value="ORANGE_MONEY">Orange Money</option>
        </select>
        <p className="text-sm">
          {number ? <>1. Envoyez le montant au <strong>{number}</strong>. 2. Saisissez la référence reçue par SMS.</>
            : 'Numéro de paiement non configuré. Contactez FERTY avant de payer.'}
        </p>
        <input className={field} placeholder="Votre numéro" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <input className={field} placeholder="Référence de la transaction" value={reference} onChange={(e) => setReference(e.target.value)} />
        {message && <p className="text-sm font-bold">{message}</p>}
        {!done && (
          <button type="button" disabled={busy || !number || !phone.trim() || !reference.trim()} onClick={submit}
            className="w-full py-2.5 bg-[#0B1730] text-white rounded-xl font-black disabled:opacity-40">
            Envoyer ma référence
          </button>
        )}
        <button type="button" onClick={onClose} className="w-full py-2 text-sm underline">Fermer</button>
      </div>
    </div>
  );
}
