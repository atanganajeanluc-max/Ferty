import React, { useEffect, useState } from 'react';

export function AdminPayments({ token }: { token: string }) {
  const [list, setList] = useState<any[]>([]);
  const [message, setMessage] = useState('');
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  const load = async () => {
    const res = await fetch('/api/admin/payments/pending', { headers }).catch(() => null);
    if (!res?.ok) return setMessage('Liste indisponible. Reconnectez-vous.');
    setList((await res.json()).payments);
  };
  useEffect(() => { load(); }, [token]);

  const act = async (p: any, action: 'verify' | 'reject') => {
    if (!window.confirm(action === 'verify' ? 'Argent bien reçu sur votre compte ?' : 'Rejeter ce paiement ?')) return;
    const res = await fetch(`/api/admin/payments/${encodeURIComponent(p.transaction_reference)}/${action}`, {
      method: 'POST', headers,
      body: JSON.stringify({ tenantId: p.tenant_id, planId: p.plan_id, phoneNumber: p.phone_number })
    }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setMessage(res?.ok ? 'Fait.' : data?.error || 'Échec.');
    load();
  };

  return (
    <div className="space-y-2 text-sm text-white">
      <h2 className="font-black">Paiements à valider ({list.length})</h2>
      {message && <p>{message}</p>}
      {list.map((p) => (
        <div key={p.id} className="border border-slate-700 rounded-xl p-3">
          <p>{p.transaction_reference} · {p.operator} · {p.phone_number}</p>
          <p>{p.plan_id} · {p.amount_fcfa} FCFA · {p.tenant_id}</p>
          <button type="button" className="mr-4 font-bold text-emerald-400" onClick={() => act(p, 'verify')}>Valider</button>
          <button type="button" className="font-bold text-red-400" onClick={() => act(p, 'reject')}>Rejeter</button>
        </div>
      ))}
    </div>
  );
}
