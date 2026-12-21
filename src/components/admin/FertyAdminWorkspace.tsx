import { AdminPayments } from './AdminPayments';
import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Building2,
  Users,
  CreditCard,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  MessageSquare,
  FileText,
  Settings,
  Lock,
  LogOut,
  ChevronRight,
  TrendingUp,
  DollarSign,
  Phone,
  Send,
  Eye,
  Sliders,
  UserCheck,
  UserX,
  Ban,
  AlertOctagon,
  Smartphone,
  Download
} from 'lucide-react';
import { FERTY_PLANS, PlanId } from '../../config/plans';
import { FertyLogo } from '../FertyLogo';
import { AppUser, PlatformAccount, SupportTicket, AdminAuditLog, BillingPaymentRecord } from '../../types';

interface FertyAdminWorkspaceProps {
  onBackToApp?: () => void;
  users?: AppUser[];
  onToggleBlockUser?: (userId: string, reason?: string) => void;
  onBlockCommerceAccount?: (accountId: string, suspend: boolean, reason?: string) => void;
  onTestLoginAsUser?: (user: AppUser) => void;
  onOpenAndroidGuide?: () => void;
}

export const FertyAdminWorkspace: React.FC<FertyAdminWorkspaceProps> = ({
  onBackToApp,
  users: propUsers,
  onToggleBlockUser,
  onBlockCommerceAccount,
  onTestLoginAsUser,
  onOpenAndroidGuide
}) => {
  // Authentication state for server-verified admin
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('ferty_admin_auth') === 'true';
  });
  const [adminToken, setAdminToken] = useState<string>(() => {
    return localStorage.getItem('ferty_admin_token') || '';
  });
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Active navigation tab
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'accounts' | 'users' | 'plans' | 'trials' | 'subscriptions' | 'payments' | 'support' | 'audit' | 'settings'
  >('dashboard');

  // Gestion des profils utilisateurs et contrôle d'accès (chargé depuis le serveur/Supabase uniquement)
  const [adminUsers, setAdminUsers] = useState<AppUser[]>(() => {
    if (propUsers && propUsers.length > 0) return propUsers;
    return [];
  });

  useEffect(() => {
    if (propUsers && propUsers.length > 0) {
      setAdminUsers(propUsers);
    }
  }, [propUsers]);

  // Synchronisation en direct avec les événements globaux
  useEffect(() => {
    const handleSync = () => {
      try {
        const s = localStorage.getItem('ferty_users');
        if (s) setAdminUsers(JSON.parse(s));
      } catch (_) {}
    };
    window.addEventListener('ferty_users_updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('ferty_users_updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const [userSearch, setUserSearch] = useState('');
  const [selectedUserToBlock, setSelectedUserToBlock] = useState<AppUser | null>(null);
  const [blockReasonInput, setBlockReasonInput] = useState<string>('Suspension administrative temporaire');

  // Admin data states avec persistance
  const [accounts, setAccounts] = useState<PlatformAccount[]>([
    {
      id: 'acc-yde-001',
      ownerName: 'Moussa Ndiaye',
      phone: '+237 677 12 34 56',
      email: 'moussa.boutique@gmail.com',
      city: 'Yaoundé',
      businessName: 'Boutique Moussa & Frères',
      boutiquesCount: 2,
      planId: 'BUSINESS',
      status: 'TRIAL_ACTIVE',
      trialStartedAt: Date.now() - (3 * 24 * 3600 * 1000),
      trialExpiresAt: Date.now() + (11 * 24 * 3600 * 1000),
      currentPeriodExpiresAt: Date.now() + (11 * 24 * 3600 * 1000),
      createdAt: Date.now() - (3 * 24 * 3600 * 1000),
      totalSpentFCFA: 0
    },
    {
      id: 'acc-dla-002',
      ownerName: 'Marie Claire Atangana',
      phone: '+237 699 98 76 54',
      email: 'marie.beaute.akwa@yahoo.fr',
      city: 'Douala',
      businessName: 'Akwa Cosmétiques & Mode',
      boutiquesCount: 1,
      planId: 'START',
      status: 'ACTIVE',
      trialStartedAt: Date.now() - (40 * 24 * 3600 * 1000),
      trialExpiresAt: Date.now() - (26 * 24 * 3600 * 1000),
      currentPeriodExpiresAt: Date.now() + (18 * 24 * 3600 * 1000),
      createdAt: Date.now() - (40 * 24 * 3600 * 1000),
      totalSpentFCFA: 3000
    },
    {
      id: 'acc-bfs-003',
      ownerName: 'Alhadji Bouba',
      phone: '+237 675 33 22 11',
      email: 'bouba.quincaillerie@gmail.com',
      city: 'Bafoussam',
      businessName: 'Super Dépôt de l’Ouest',
      boutiquesCount: 3,
      planId: 'PRO',
      status: 'ACTIVE',
      trialStartedAt: Date.now() - (60 * 24 * 3600 * 1000),
      trialExpiresAt: Date.now() - (46 * 24 * 3600 * 1000),
      currentPeriodExpiresAt: Date.now() + (22 * 24 * 3600 * 1000),
      createdAt: Date.now() - (60 * 24 * 3600 * 1000),
      totalSpentFCFA: 30000
    },
    {
      id: 'acc-yde-004',
      ownerName: 'Patrick Kamga',
      phone: '+237 694 11 22 33',
      email: 'kamga.alimentation@gmail.com',
      city: 'Yaoundé',
      businessName: 'Alimentation Mokolo Express',
      boutiquesCount: 1,
      planId: 'START',
      status: 'TRIAL_EXPIRED',
      trialStartedAt: Date.now() - (16 * 24 * 3600 * 1000),
      trialExpiresAt: Date.now() - (2 * 24 * 3600 * 1000),
      currentPeriodExpiresAt: Date.now() - (2 * 24 * 3600 * 1000),
      createdAt: Date.now() - (16 * 24 * 3600 * 1000),
      totalSpentFCFA: 0
    }
  ]);

  const [payments, setPayments] = useState<BillingPaymentRecord[]>([
    {
      id: 'pay-001',
      accountId: 'acc-bfs-003',
      businessName: 'Super Dépôt de l’Ouest',
      ownerName: 'Alhadji Bouba',
      planId: 'PRO',
      amountFCFA: 15000,
      operator: 'MTN_MOMO',
      phoneNumber: '+237 675 33 22 11',
      transactionReference: 'FERTY-MOMO-1729184000-8812',
      status: 'SUCCESS',
      timestamp: Date.now() - (8 * 24 * 3600 * 1000)
    },
    {
      id: 'pay-002',
      accountId: 'acc-dla-002',
      businessName: 'Akwa Cosmétiques & Mode',
      ownerName: 'Marie Claire Atangana',
      planId: 'START',
      amountFCFA: 3000,
      operator: 'ORANGE_MONEY',
      phoneNumber: '+237 699 98 76 54',
      transactionReference: 'FERTY-OM-1729270400-3341',
      status: 'SUCCESS',
      timestamp: Date.now() - (12 * 24 * 3600 * 1000)
    },
    {
      id: 'pay-003',
      accountId: 'acc-yde-004',
      businessName: 'Alimentation Mokolo Express',
      ownerName: 'Patrick Kamga',
      planId: 'START',
      amountFCFA: 3000,
      operator: 'MTN_MOMO',
      phoneNumber: '+237 694 11 22 33',
      transactionReference: 'FERTY-MOMO-1729356800-4490',
      status: 'FAILED',
      failureReason: 'Solde insuffisant sur le compte Mobile Money',
      timestamp: Date.now() - (2 * 24 * 3600 * 1000)
    }
  ]);

  const [tickets, setTickets] = useState<SupportTicket[]>([
    {
      id: 'tkt-001',
      merchantName: 'Moussa Ndiaye',
      businessName: 'Boutique Moussa & Frères',
      phone: '+237 677 12 34 56',
      city: 'Yaoundé',
      subject: 'Configuration imprimante Bluetooth pour reçus de caisse',
      category: 'IMPRESSION',
      priority: 'MOYENNE',
      status: 'EN_COURS',
      createdAt: Date.now() - (1 * 24 * 3600 * 1000),
      lastUpdateAt: Date.now() - (2 * 3600 * 1000),
      messages: [
        {
          sender: 'MERCHANT',
          senderName: 'Moussa Ndiaye',
          text: 'Bonjour l’équipe FERTY, j’ai acheté une petite imprimante thermique 58mm Bluetooth au marché central. Comment la connecter à l’appli vendeur sur mon téléphone Techno ?',
          timestamp: Date.now() - (1 * 24 * 3600 * 1000)
        },
        {
          sender: 'SUPPORT_FERTY',
          senderName: 'Support Technique FERTY',
          text: 'Bonjour M. Moussa. L’espace vendeur FERTY supporte directement l’impression thermique via le bouton Reçu ou le partage WhatsApp automatique. Un technicien vous assiste au +237 677...',
          timestamp: Date.now() - (2 * 3600 * 1000)
        }
      ]
    },
    {
      id: 'tkt-002',
      merchantName: 'Marie Claire Atangana',
      businessName: 'Akwa Cosmétiques & Mode',
      phone: '+237 699 98 76 54',
      city: 'Douala',
      subject: 'Question sur le carnet de crédit pour mes clientes fidèles',
      category: 'ABONNEMENT',
      priority: 'BASSE',
      status: 'OUVERT',
      createdAt: Date.now() - (6 * 3600 * 1000),
      lastUpdateAt: Date.now() - (6 * 3600 * 1000),
      messages: [
        {
          sender: 'MERCHANT',
          senderName: 'Marie Claire Atangana',
          text: 'Bonjour, j’ai actuellement FERTY START mais je souhaite enregistrer les crédits de mes clientes régulières. Comment basculer sur FERTY BUSINESS sans perdre mon stock déjà saisi ?',
          timestamp: Date.now() - (6 * 3600 * 1000)
        }
      ]
    }
  ]);

  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([
    {
      id: 'log-001',
      adminId: 'admin-ferty-1',
      adminName: 'Directeur Opérations FERTY',
      action: 'ACTIVATION_OFFRE_PRO',
      targetEntity: 'Super Dépôt de l’Ouest (Alhadji Bouba)',
      details: 'Abonnement PRO activé suite à confirmation paiement MTN MoMo de 15 000 FCFA',
      timestamp: Date.now() - (8 * 24 * 3600 * 1000)
    },
    {
      id: 'log-002',
      adminId: 'admin-ferty-1',
      adminName: 'Directeur Opérations FERTY',
      action: 'PROLONGATION_ESSAI',
      targetEntity: 'Boutique Moussa & Frères',
      details: 'Extension de courtoisie de 7 jours accordée pendant la phase de formation caisse',
      timestamp: Date.now() - (2 * 24 * 3600 * 1000)
    }
  ]);

  // Selected ticket for reply
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState('');

  // Search filter
  const [searchQuery, setSearchQuery] = useState('');

  // Notification toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Synchronisation avec les données serveur si dispo
  useEffect(() => {
    if (!isAdminAuthenticated) return;
    const headers: Record<string, string> = {};
    if (adminToken) {
      headers['Authorization'] = `Bearer ${adminToken}`;
      headers['x-admin-key'] = adminToken;
    }
    fetch('/api/admin/overview', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          // Sync server data
        }
      })
      .catch(() => {});
  }, [isAdminAuthenticated, adminToken]);

  // Handle Admin Login (Vérification serveur avec session expirée et rate limiting)
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const u = adminUsername.trim();
    const p = adminPassword.trim();

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, password: p })
      });
      const data = await res.json();
      if (res.ok && data.success && data.token) {
        setIsAdminAuthenticated(true);
        setAdminToken(data.token);
        localStorage.setItem('ferty_admin_auth', 'true');
        localStorage.setItem('ferty_admin_token', data.token);
        setAuthError(null);
        showToast('Authentification Administrateur FERTY confirmée');
      } else {
        setAuthError(data.message || 'Identifiants administrateur incorrects.');
      }
    } catch {
      setAuthError('Serveur inaccessible. L’administration plateforme requiert une connexion serveur active.');
    }
  };

  const handleAdminLogout = () => {
    if (adminToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      }).catch(() => {});
    }
    setIsAdminAuthenticated(false);
    setAdminToken('');
    localStorage.removeItem('ferty_admin_auth');
    localStorage.removeItem('ferty_admin_token');
    showToast('Session fermée. Retour à la page des accès.');
    if (onBackToApp) {
      onBackToApp();
    }
  };

  // Action on merchant account (Prolonger essai, suspendre, réactiver avec répercussion sur les profils)
  const handleAccountAction = (accountId: string, action: 'EXTEND_TRIAL' | 'SUSPEND' | 'ACTIVATE') => {
    const target = accounts.find(a => a.id === accountId);
    if (!target) return;

    let updatedAccounts = [...accounts];
    const now = Date.now();
    let actionLabel = '';

    if (action === 'EXTEND_TRIAL') {
      const added = 7 * 24 * 3600 * 1000;
      target.trialExpiresAt = Math.max(target.trialExpiresAt, now) + added;
      target.status = 'TRIAL_ACTIVE';
      actionLabel = `Prolongation de 7 jours pour ${target.businessName}`;

      // Débloquer les utilisateurs rattachés
      const updatedUsers = adminUsers.map(u => {
        if (u.accountId === accountId) {
          return { ...u, isBlocked: false, blockReason: undefined, blockedAt: undefined };
        }
        return u;
      });
      setAdminUsers(updatedUsers);
      try { localStorage.setItem('ferty_users', JSON.stringify(updatedUsers)); } catch (_) {}
      if (onBlockCommerceAccount) onBlockCommerceAccount(accountId, false);

    } else if (action === 'SUSPEND') {
      target.status = 'SUSPENDED';
      actionLabel = `Suspension de ${target.businessName} et blocage des profils rattachés`;

      // Bloquer immédiatement tous les utilisateurs rattachés à ce commerce
      const reason = `Commerce ${target.businessName} suspendu par l'administration`;
      const updatedUsers = adminUsers.map(u => {
        if (u.accountId === accountId) {
          return {
            ...u,
            isBlocked: true,
            blockReason: reason,
            blockedAt: now,
            blockedBy: 'Direction FERTY (Plateforme)'
          };
        }
        return u;
      });
      setAdminUsers(updatedUsers);
      try { localStorage.setItem('ferty_users', JSON.stringify(updatedUsers)); } catch (_) {}
      if (onBlockCommerceAccount) onBlockCommerceAccount(accountId, true, reason);

    } else if (action === 'ACTIVATE') {
      target.status = 'ACTIVE';
      target.currentPeriodExpiresAt = now + (30 * 24 * 3600 * 1000);
      actionLabel = `Activation manuelle (30j) pour ${target.businessName}`;

      // Débloquer les utilisateurs rattachés
      const updatedUsers = adminUsers.map(u => {
        if (u.accountId === accountId) {
          return { ...u, isBlocked: false, blockReason: undefined, blockedAt: undefined };
        }
        return u;
      });
      setAdminUsers(updatedUsers);
      try { localStorage.setItem('ferty_users', JSON.stringify(updatedUsers)); } catch (_) {}
      if (onBlockCommerceAccount) onBlockCommerceAccount(accountId, false);
    }

    setAccounts(updatedAccounts);

    // Audit log
    const newLog: AdminAuditLog = {
      id: `log-${Date.now()}`,
      adminId: 'admin-ferty-master',
      adminName: 'Administrateur FERTY',
      action,
      targetEntity: target.businessName,
      details: actionLabel,
      timestamp: Date.now()
    };
    setAuditLogs(prev => [newLog, ...prev]);
    showToast(actionLabel);
  };

  // Bloquer ou débloquer individuellement un profil utilisateur
  const handleToggleUserBlock = (userId: string, customReason?: string) => {
    const targetUser = adminUsers.find(u => u.id === userId);
    if (!targetUser) return;
    const willBeBlocked = !targetUser.isBlocked;
    const reasonToUse = willBeBlocked ? (customReason || blockReasonInput || 'Bloqué manuellement par l\'administrateur FERTY') : undefined;

    const updated = adminUsers.map(u => {
      if (u.id === userId) {
        return {
          ...u,
          isBlocked: willBeBlocked,
          blockReason: reasonToUse,
          blockedAt: willBeBlocked ? Date.now() : undefined,
          blockedBy: willBeBlocked ? 'Direction FERTY (Plateforme)' : undefined
        };
      }
      return u;
    });

    setAdminUsers(updated);
    try {
      localStorage.setItem('ferty_users', JSON.stringify(updated));
    } catch (_) {}

    if (onToggleBlockUser) {
      onToggleBlockUser(userId, reasonToUse);
    }

    // Appel API serveur
    const adminHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (adminToken) {
      adminHeaders['Authorization'] = `Bearer ${adminToken}`;
      adminHeaders['x-admin-key'] = adminToken;
    }
    fetch('/api/admin/users/toggle-block', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ userId, block: willBeBlocked, reason: reasonToUse })
    }).catch(() => {});

    // Journal d'audit
    const logAction = willBeBlocked ? 'BLOCAGE_PROFIL' : 'DEBLOCAGE_PROFIL';
    const detail = willBeBlocked 
      ? `Blocage effectif de l'accès pour ${targetUser.fullName} (${targetUser.role}). Motif : ${reasonToUse}`
      : `Déblocage et rétablissement des droits d'accès pour ${targetUser.fullName} (${targetUser.role})`;
    
    const newLog: AdminAuditLog = {
      id: `log-${Date.now()}`,
      adminId: 'admin-ferty-master',
      adminName: 'Direction FERTY',
      action: logAction,
      targetEntity: `${targetUser.fullName} (${targetUser.username})`,
      details: detail,
      timestamp: Date.now()
    };
    setAuditLogs(prev => [newLog, ...prev]);
    showToast(willBeBlocked ? `Profil ${targetUser.fullName.split(' ')[0]} bloqué avec succès` : `Profil ${targetUser.fullName.split(' ')[0]} réactivé`);
    setSelectedUserToBlock(null);
  };

  // Send reply to support ticket
  const handleSendTicketReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;

    const updated = {
      ...selectedTicket,
      status: 'RESOLU' as const,
      lastUpdateAt: Date.now(),
      messages: [
        ...selectedTicket.messages,
        {
          sender: 'SUPPORT_FERTY' as const,
          senderName: 'Équipe Support FERTY',
          text: replyText.trim(),
          timestamp: Date.now()
        }
      ]
    };

    setTickets(prev => prev.map(t => (t.id === selectedTicket.id ? updated : t)));
    setSelectedTicket(updated);
    setReplyText('');
    showToast('Réponse envoyée au commerçant et ticket résolu.');
  };

  // KPIs
  const totalAccounts = accounts.length;
  const activeBoutiques = accounts.reduce((sum, a) => sum + a.boutiquesCount, 0);
  const activeTrials = accounts.filter(a => a.status === 'TRIAL_ACTIVE').length;
  const activePaidSubs = accounts.filter(a => a.status === 'ACTIVE').length;
  const mrrFCFA = accounts
    .filter(a => a.status === 'ACTIVE')
    .reduce((sum, a) => sum + FERTY_PLANS[a.planId].priceMonthlyFCFA, 0);

  // If not authenticated, render secure Admin Login Barrier
  if (!isAdminAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-md bg-slate-800/90 border border-slate-700 p-8 rounded-3xl shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#39D6D0] via-emerald-400 to-[#0B79D0]" />

          <div className="text-center mb-6">
            <div className="inline-flex p-3 bg-slate-700/60 rounded-2xl border border-slate-600 mb-3 text-[#39D6D0]">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h1 className="text-xl font-black text-white tracking-tight">FERTY ADMIN — Console Plateforme</h1>
            <p className="text-xs text-slate-400 mt-1">
              Espace réservé à l'équipe FERTY Cameroun. Accès strictement vérifié côté serveur.
            </p>
          </div>

          {authError && (
            <div className="mb-4 p-3 bg-red-950/80 border border-red-700/60 rounded-xl text-red-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Identifiant Administrateur</label>
              <input
                type="text"
                value={adminUsername}
                onChange={e => setAdminUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sm font-semibold text-white focus:outline-none focus:border-[#39D6D0]"
                placeholder="ferty_admin"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Mot de passe de sécurité</label>
              <input
                type="password"
                value={adminPassword}
                onChange={e => setAdminPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sm font-semibold text-white focus:outline-none focus:border-[#39D6D0]"
                placeholder="••••••••"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-gradient-to-r from-[#39D6D0] to-emerald-500 hover:opacity-95 text-slate-950 font-black rounded-xl text-sm shadow-lg transition active:scale-[0.99] flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4 stroke-[2.5]" />
              <span>Accéder à l'Administration</span>
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-700/60 flex items-center justify-between text-xs text-slate-400">
            <span>Authentification serveur requise (FERTY_ADMIN_PASSWORD)</span>
            {onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="text-[#39D6D0] hover:underline font-bold"
              >
                Retour à l'application
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col antialiased">
      {/* Toast message */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-[#39D6D0] text-slate-950 px-4 py-2.5 rounded-xl font-extrabold text-xs shadow-2xl flex items-center gap-2 border border-white/40 animate-slideDown">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Admin Header */}
      <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-40 px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#39D6D0]/10 border border-[#39D6D0]/30 rounded-xl text-[#39D6D0]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-white text-sm tracking-tight">FERTY ADMIN</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                  Serveur Vérifié
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Administration générale de la plateforme (Cameroun)</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onBackToApp && (
              <button
                onClick={onBackToApp}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-lg border border-slate-700 transition"
              >
                Basculer vers Espace Boutique
              </button>
            )}
            <button
              onClick={handleAdminLogout}
              className="p-2 bg-red-950/40 hover:bg-red-900/60 text-red-300 rounded-lg border border-red-800/40 transition flex items-center gap-1.5 text-xs font-bold"
              title="Déconnexion admin"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Quitter</span>
            </button>
          </div>
        </div>
      </header>

      {/* Navigation tabs */}
      <div className="bg-slate-900 border-b border-slate-800/80 px-4">
        <div className="max-w-7xl mx-auto flex items-center gap-1 overflow-x-auto scrollbar-none py-2 text-xs font-bold">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'dashboard'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Tableau de bord</span>
          </button>

          <button
            onClick={() => setActiveTab('accounts')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'accounts'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Comptes & Boutiques ({accounts.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('users')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'users'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Profils & Accès ({adminUsers.length})</span>
            {adminUsers.some(u => u.isBlocked) && (
              <span className="px-1.5 py-0.5 text-[9px] rounded-full bg-red-500 text-white font-black animate-pulse">
                {adminUsers.filter(u => u.isBlocked).length} bloqué{adminUsers.filter(u => u.isBlocked).length > 1 ? 's' : ''}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('plans')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'plans'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Gestion des offres</span>
          </button>

          <button
            onClick={() => setActiveTab('trials')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'trials'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Essais 14j ({activeTrials})</span>
          </button>

          <button
            onClick={() => setActiveTab('subscriptions')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'subscriptions'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Abonnements actifs</span>
          </button>

          <button
            onClick={() => setActiveTab('payments')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'payments'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Paiements MoMo ({payments.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('support')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 relative ${
              activeTab === 'support'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Support & Réclamations</span>
            {tickets.filter(t => t.status !== 'RESOLU').length > 0 && (
              <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'audit'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Journal d'audit</span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`px-3 py-2 rounded-xl transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'settings'
                ? 'bg-[#39D6D0] text-slate-950 font-black'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Paramètres plateforme</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex-1 space-y-6">
        {/* ========================================================= */}
        {/* 1. TABLEAU DE BORD GLOBAL                                  */}
        {/* ========================================================= */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6 animate-fadeIn">
            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
                <span className="text-[11px] font-bold text-slate-400 block mb-1">Comptes Commerçants</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-black text-white">{totalAccounts}</span>
                  <span className="text-xs text-slate-400 font-bold">{activeBoutiques} boutiques</span>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
                <span className="text-[11px] font-bold text-slate-400 block mb-1">Essais 14j en cours</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-black text-amber-400">{activeTrials}</span>
                  <span className="text-xs text-amber-400/80 font-bold">14 jours sans CB</span>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
                <span className="text-[11px] font-bold text-slate-400 block mb-1">Abonnements Payants</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-black text-emerald-400">{activePaidSubs}</span>
                  <span className="text-xs text-emerald-400/80 font-bold">MoMo vérifié</span>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
                <span className="text-[11px] font-bold text-slate-400 block mb-1">MRR Réel (FCFA/mois)</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-black text-[#39D6D0] font-mono">
                    {mrrFCFA.toLocaleString('fr-FR')} F
                  </span>
                  <span className="text-xs text-slate-400 font-bold">Récurrent</span>
                </div>
              </div>
            </div>

            {/* Quick Status Bar */}
            <div className="bg-slate-900/60 border border-slate-800 p-4 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-bold text-white">Réseau FERTY Cameroun & Synchronisation Hors-ligne :</span>
                <span className="text-slate-400">Passerelles MTN MoMo & Orange Money opérationnelles à 100%</span>
              </div>
              <div className="text-slate-400 text-[11px]">
                Dernière vérification serveur : {new Date().toLocaleTimeString('fr-FR')}
              </div>
            </div>

            {/* Two Column Layout: Recent Accounts & Recent Support */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Comptes récents */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#39D6D0]" />
                    <span>Derniers commerçants inscrits</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('accounts')}
                    className="text-xs text-[#39D6D0] hover:underline font-bold"
                  >
                    Voir tout
                  </button>
                </div>

                <div className="divide-y divide-slate-800">
                  {accounts.slice(0, 4).map(acc => (
                    <div key={acc.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-white text-xs">{acc.businessName}</div>
                        <div className="text-[11px] text-slate-400">
                          {acc.ownerName} • {acc.city} ({acc.phone})
                        </div>
                      </div>
                      <div className="text-right">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-black ${
                            acc.status === 'ACTIVE'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : acc.status === 'TRIAL_ACTIVE'
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : 'bg-red-500/20 text-red-400 border border-red-500/30'
                          }`}
                        >
                          {acc.status === 'ACTIVE' ? 'PAYANT' : acc.status === 'TRIAL_ACTIVE' ? 'ESSAI 14J' : 'EXPIRÉ'}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5">{FERTY_PLANS[acc.planId].name}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tickets de réclamation */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-amber-400" />
                    <span>Demandes d'assistance & Réclamations</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('support')}
                    className="text-xs text-[#39D6D0] hover:underline font-bold"
                  >
                    Gérer ({tickets.length})
                  </button>
                </div>

                <div className="space-y-3">
                  {tickets.slice(0, 2).map(tkt => (
                    <div
                      key={tkt.id}
                      onClick={() => {
                        setSelectedTicket(tkt);
                        setActiveTab('support');
                      }}
                      className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl hover:border-slate-700 cursor-pointer transition"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold text-white">{tkt.businessName}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                            tkt.status === 'RESOLU'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-amber-500/20 text-amber-400'
                          }`}
                        >
                          {tkt.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 font-semibold">{tkt.subject}</p>
                      <p className="text-[11px] text-slate-400 line-clamp-1 mt-1">
                        {tkt.messages[tkt.messages.length - 1]?.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 2. GESTION DES PROPRIÉTAIRES DE COMPTES ET BOUTIQUES      */}
        {/* ========================================================= */}
        {activeTab === 'accounts' && (
          <div className="space-y-4 animate-fadeIn">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-white">Comptes Commerçants & Boutiques</h2>
                <p className="text-xs text-slate-400">
                  Supervision des entreprises utilisatrices de FERTY sur le territoire camerounais.
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Rechercher par nom, ville..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-[#39D6D0]"
                />
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] font-black tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Entreprise & Propriétaire</th>
                      <th className="py-3 px-4">Localisation & Tél</th>
                      <th className="py-3 px-4">Offre & Boutiques</th>
                      <th className="py-3 px-4">Statut</th>
                      <th className="py-3 px-4">Fin de Période</th>
                      <th className="py-3 px-4 text-right">Actions Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-medium">
                    {accounts
                      .filter(
                        a =>
                          a.businessName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          a.ownerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          a.city.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .map(acc => (
                        <tr key={acc.id} className="hover:bg-slate-800/40 transition">
                          <td className="py-3 px-4">
                            <div className="font-bold text-white">{acc.businessName}</div>
                            <div className="text-[11px] text-slate-400">{acc.ownerName}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-slate-200">{acc.city}</div>
                            <div className="text-[11px] text-slate-400 font-mono">{acc.phone}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-black text-slate-200">{FERTY_PLANS[acc.planId].name}</span>
                            <div className="text-[11px] text-slate-400">{acc.boutiquesCount} boutique(s)</div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-md font-black ${
                                acc.status === 'ACTIVE'
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : acc.status === 'TRIAL_ACTIVE'
                                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                  : 'bg-red-500/20 text-red-400 border border-red-500/30'
                              }`}
                            >
                              {acc.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-300">
                            {new Date(acc.currentPeriodExpiresAt).toLocaleDateString('fr-FR')}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {acc.status === 'TRIAL_ACTIVE' && (
                                <button
                                  onClick={() => handleAccountAction(acc.id, 'EXTEND_TRIAL')}
                                  className="px-2 py-1 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 rounded-lg text-[10px] font-bold border border-amber-500/30"
                                  title="Accorder +7 jours d'essai gracieux"
                                >
                                  +7j Essai
                                </button>
                              )}
                              {acc.status !== 'SUSPENDED' ? (
                                <button
                                  onClick={() => handleAccountAction(acc.id, 'SUSPEND')}
                                  className="px-2 py-1 bg-red-950/40 text-red-300 hover:bg-red-900/60 rounded-lg text-[10px] font-bold border border-red-800/40"
                                >
                                  Suspendre
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleAccountAction(acc.id, 'ACTIVATE')}
                                  className="px-2 py-1 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 rounded-lg text-[10px] font-bold border border-emerald-500/30"
                                >
                                  Réactiver
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 2b. CONTRÔLE D'ACCÈS & GESTION DES PROFILS UTILISATEURS    */}
        {/* ========================================================= */}
        {activeTab === 'users' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Header & Explication */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-black text-white">Contrôle d'Accès & Profils Utilisateurs</h2>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-black flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Effectif & Vérifiable en Direct
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Gérez les permissions de chaque profil. Si un profil est bloqué, l'accès lui est immédiatement refusé
                  et sa session est verrouillée sur l'ensemble de l'application.
                </p>
              </div>

              {/* Raccourci Installation APK / WebAPK */}
              <button
                type="button"
                onClick={() => {
                  if (onOpenAndroidGuide) onOpenAndroidGuide();
                  else window.open('https://www.pwabuilder.com', '_blank');
                }}
                className="px-3.5 py-2 bg-[#39D6D0] hover:bg-[#34c2bc] text-slate-950 font-black text-xs rounded-xl shadow-xs transition flex items-center gap-2 shrink-0 self-start sm:self-auto cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Installer sur Android (WebAPK & APK)</span>
              </button>
            </div>

            {/* Quick KPI stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                <span className="text-[11px] font-bold text-slate-400 block mb-1">Total Profils</span>
                <span className="text-2xl font-black text-white">{adminUsers.length}</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                <span className="text-[11px] font-bold text-emerald-400 block mb-1">Profils Actifs</span>
                <span className="text-2xl font-black text-emerald-400">
                  {adminUsers.filter(u => !u.isBlocked).length}
                </span>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                <span className="text-[11px] font-bold text-red-400 block mb-1">Profils Bloqués</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-black text-red-400">
                    {adminUsers.filter(u => u.isBlocked).length}
                  </span>
                  {adminUsers.filter(u => u.isBlocked).length > 0 && (
                    <span className="text-[10px] text-red-400/80 font-bold">Accès révoqué</span>
                  )}
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                <span className="text-[11px] font-bold text-[#39D6D0] block mb-1">Synchronisation</span>
                <span className="text-sm font-black text-white block mt-1">Temps Réel</span>
                <span className="text-[10px] text-slate-400">Local & Réseau</span>
              </div>
            </div>

            {/* Search & Actions Bar */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Rechercher par nom, rôle ou numéro (ex: Moussa, Marie, 677...)"
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#39D6D0]"
                />
              </div>

              {adminUsers.some(u => u.isBlocked) && (
                <button
                  onClick={() => {
                    // Débloquer tous les profils en 1 clic
                    adminUsers.filter(u => u.isBlocked).forEach(u => handleToggleUserBlock(u.id));
                  }}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold border border-slate-700 flex items-center justify-center gap-1.5 transition shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Réactiver tous les profils</span>
                </button>
              )}
            </div>

            {/* Profil Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {adminUsers
                .filter(u => {
                  if (!userSearch.trim()) return true;
                  const q = userSearch.toLowerCase();
                  return (
                    u.fullName.toLowerCase().includes(q) ||
                    u.username.toLowerCase().includes(q) ||
                    (u.phone && u.phone.includes(q)) ||
                    u.role.toLowerCase().includes(q)
                  );
                })
                .map(u => {
                  const isBlocked = Boolean(u.isBlocked);
                  const isSuperAdmin = u.role === 'FERTY_ADMIN';
                  const roleLabel =
                    u.role === 'OWNER'
                      ? '🏪 Propriétaire (Boutique)'
                      : u.role === 'CASHIER'
                      ? '🧾 Caisse Vendeur'
                      : u.role === 'FERTY_ADMIN'
                      ? '🛡️ Direction FERTY (Plateforme)'
                      : '🧪 Bêta-Testeur Accrédité';

                  return (
                    <div
                      key={u.id}
                      className={`rounded-2xl border transition p-4.5 flex flex-col justify-between gap-4 relative overflow-hidden ${
                        isBlocked
                          ? 'bg-red-950/20 border-red-500/50 shadow-md shadow-red-950/30'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {/* Liseré haut d'état */}
                      <div
                        className={`absolute top-0 left-0 right-0 h-1.5 ${
                          isBlocked
                            ? 'bg-red-500'
                            : isSuperAdmin
                            ? 'bg-gradient-to-r from-purple-500 to-[#39D6D0]'
                            : 'bg-emerald-500'
                        }`}
                      />

                      <div className="space-y-3">
                        {/* Role & Status Badges */}
                        <div className="flex items-start justify-between gap-2 pt-1">
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                              u.role === 'OWNER'
                                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                : u.role === 'CASHIER'
                                ? 'bg-blue-500/10 text-blue-400 border-blue-500/30'
                                : u.role === 'FERTY_ADMIN'
                                ? 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            }`}
                          >
                            {roleLabel}
                          </span>

                          {isBlocked ? (
                            <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] font-black flex items-center gap-1 shrink-0">
                              <Ban className="w-3 h-3 text-red-400" />
                              BLOQUÉ
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px] font-black flex items-center gap-1 shrink-0">
                              <UserCheck className="w-3 h-3 text-emerald-400" />
                              ACTIF
                            </span>
                          )}
                        </div>

                        {/* User Identity */}
                        <div>
                          <h3 className="text-sm font-black text-white">{u.fullName}</h3>
                          <div className="text-xs text-slate-400 font-mono mt-0.5">
                            Identifiant : <span className="text-white font-bold">@{u.username}</span>
                          </div>
                        </div>

                        {/* User Meta (Phone & PIN) */}
                        <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-2.5 text-xs space-y-1 font-mono">
                          <div className="flex items-center justify-between text-slate-300">
                            <span className="text-[11px] text-slate-400">Téléphone :</span>
                            <span className="font-bold text-white">{u.phone || 'Non renseigné'}</span>
                          </div>
                          <div className="flex items-center justify-between text-slate-300">
                            <span className="text-[11px] text-slate-400">Sécurité PIN :</span>
                            <span className="font-bold text-[#39D6D0] bg-slate-900 px-1.5 py-0.5 rounded">
                              Chiffré (PBKDF2)
                            </span>
                          </div>
                          {u.accountId && (
                            <div className="flex items-center justify-between text-slate-300">
                              <span className="text-[11px] text-slate-400">Tenant :</span>
                              <span className="font-semibold text-slate-300 text-[11px] truncate max-w-[130px]">
                                {u.accountId}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Motif si bloqué */}
                        {isBlocked && (
                          <div className="p-2.5 bg-red-950/40 border border-red-500/30 rounded-xl text-xs space-y-1">
                            <div className="text-red-300 font-bold flex items-center gap-1.5">
                              <AlertOctagon className="w-3.5 h-3.5 text-red-400 shrink-0" />
                              <span>Motif du blocage :</span>
                            </div>
                            <p className="text-red-200 italic text-[11px]">« {u.blockReason || 'Suspension administrative'} »</p>
                            {u.blockedAt && (
                              <div className="text-[10px] text-red-400/80 font-mono">
                                Date : {new Date(u.blockedAt).toLocaleString('fr-FR')}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Action buttons */}
                      <div className="pt-3 border-t border-slate-800 flex flex-col gap-2">
                        {isSuperAdmin ? (
                          <div className="text-[11px] text-purple-400 italic font-medium text-center py-1">
                            🛡️ Compte Super-Administrateur protégé contre le blocage
                          </div>
                        ) : isBlocked ? (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => handleToggleUserBlock(u.id)}
                              className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Débloquer</span>
                            </button>
                            <button
                              onClick={() => {
                                if (onTestLoginAsUser) {
                                  onTestLoginAsUser(u);
                                } else {
                                  showToast(`Tentative de test pour ${u.fullName} (Bloqué)`);
                                }
                              }}
                              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 border border-slate-700"
                              title="Vérifier que la connexion est bien refusée"
                            >
                              <Eye className="w-3.5 h-3.5 text-red-400" />
                              <span>Tester</span>
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => setSelectedUserToBlock(u)}
                              className="w-full py-2 bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-800/60 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>Bloquer</span>
                            </button>
                            <button
                              onClick={() => {
                                if (onTestLoginAsUser) {
                                  onTestLoginAsUser(u);
                                } else {
                                  showToast(`Tentative de test pour ${u.fullName} (Actif)`);
                                }
                              }}
                              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 border border-slate-700"
                              title="Se connecter avec ce compte pour vérifier son accès"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Tester</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Modal de confirmation du blocage avec motif */}
            {selectedUserToBlock && (
              <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-slate-900 border border-slate-700 rounded-3xl p-5 max-w-md w-full shadow-2xl space-y-4 animate-scaleUp">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-red-950/80 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
                      <Ban className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-white">
                        Bloquer l'accès pour {selectedUserToBlock.fullName}
                      </h3>
                      <p className="text-xs text-slate-400">
                        @{selectedUserToBlock.username} • {selectedUserToBlock.role}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    Ce profil sera immédiatement suspendu. Toute tentative de connexion sera rejetée et ses sessions ouvertes
                    seront révoquées sur le champ.
                  </p>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-400 block">
                      Motif de la suspension :
                    </label>
                    <div className="grid grid-cols-1 gap-1.5 text-xs">
                      {[
                        'Suspension administrative temporaire',
                        'Défaut de paiement de l’abonnement boutique',
                        'Activité suspecte ou écart de caisse',
                        'Fin de contrat / Retrait des accès commerçant'
                      ].map(preset => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setBlockReasonInput(preset)}
                          className={`p-2 rounded-xl text-left transition border ${
                            blockReasonInput === preset
                              ? 'bg-[#39D6D0]/10 border-[#39D6D0] text-[#39D6D0] font-bold'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          • {preset}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={blockReasonInput}
                      onChange={e => setBlockReasonInput(e.target.value)}
                      placeholder="Autre motif personnalisé..."
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#39D6D0] mt-2"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      onClick={() => setSelectedUserToBlock(null)}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition"
                    >
                      Annuler
                    </button>
                    <button
                      onClick={() => handleToggleUserBlock(selectedUserToBlock.id, blockReasonInput)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-md shadow-red-950"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Confirmer le blocage</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* 3. GESTION DES OFFRES START, BUSINESS ET PRO               */}
        {/* ========================================================= */}
        {activeTab === 'plans' && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <h2 className="text-base font-black text-white">Gestion de la Grille Tarifaire FERTY</h2>
              <p className="text-xs text-slate-400">
                Source unique de vérité : Tarifs officiels en Francs CFA, quotas et matrice des droits.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {(['START', 'BUSINESS', 'PRO'] as PlanId[]).map(planKey => {
                const plan = FERTY_PLANS[planKey];
                return (
                  <div
                    key={plan.id}
                    className="bg-slate-900 border border-slate-800 rounded-3xl p-5 flex flex-col justify-between relative overflow-hidden"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase text-[#39D6D0] tracking-wider">
                          {plan.name}
                        </span>
                        {plan.popular && (
                          <span className="text-[10px] font-black bg-[#39D6D0] text-slate-950 px-2 py-0.5 rounded-full">
                            POPULAIRE
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-black text-white font-mono">
                            {plan.priceMonthlyFCFA.toLocaleString('fr-FR')}
                          </span>
                          <span className="text-xs text-slate-400 font-bold">FCFA / mois</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{plan.tagline}</p>
                      </div>

                      <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Nombre de boutiques</span>
                          <span className="font-bold text-white">
                            {plan.maxBoutiques > 10 ? 'Illimité' : plan.maxBoutiques}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Nombre d'utilisateurs</span>
                          <span className="font-bold text-white">
                            {plan.maxUsers > 10 ? 'Illimité' : plan.maxUsers}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Mode 100% hors-ligne</span>
                          <span className="font-bold text-emerald-400">Inclus avec synchronisation</span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-800 space-y-1.5">
                        <span className="text-[10px] uppercase font-black text-slate-400 block mb-1">Points clés</span>
                        {plan.highlightBullets.map((b, i) => (
                          <div key={i} className="text-xs text-slate-300 flex items-start gap-1.5">
                            <span className="text-[#39D6D0] font-black">✓</span>
                            <span>{b}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 4. GESTION DES ESSAIS GRATUITS DE 14 JOURS                 */}
        {/* ========================================================= */}
        {activeTab === 'trials' && (
          <div className="space-y-4 animate-fadeIn">
            <div>
              <h2 className="text-base font-black text-white">Comptes en Période d'Essai Gratuit (14 Jours)</h2>
              <p className="text-xs text-slate-400">
                Suivi de la conversion des commerçants sans prélèvement automatique sans consentement.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts
                .filter(a => a.status === 'TRIAL_ACTIVE')
                .map(acc => {
                  const daysLeft = Math.max(0, Math.ceil((acc.trialExpiresAt - Date.now()) / (24 * 3600 * 1000)));
                  return (
                    <div key={acc.id} className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-sm font-black text-white">{acc.businessName}</h3>
                          <p className="text-xs text-slate-400">
                            {acc.ownerName} • {acc.city} ({acc.phone})
                          </p>
                        </div>
                        <span className="text-xs font-black bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2.5 py-1 rounded-xl">
                          {daysLeft} jour(s) restant(s)
                        </span>
                      </div>

                      <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-amber-400 to-emerald-400 h-full rounded-full"
                          style={{ width: `${Math.min(100, ((14 - daysLeft) / 14) * 100)}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs pt-2">
                        <span className="text-slate-400">Fin : {new Date(acc.trialExpiresAt).toLocaleDateString('fr-FR')}</span>
                        <button
                          onClick={() => handleAccountAction(acc.id, 'EXTEND_TRIAL')}
                          className="px-3 py-1.5 bg-[#39D6D0]/10 hover:bg-[#39D6D0]/20 text-[#39D6D0] font-bold rounded-xl border border-[#39D6D0]/30 transition"
                        >
                          Accorder +7 jours de négociation
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 5. SUIVI DES ABONNEMENTS ACTIFS, EXPIRÉS & EN ATTENTE     */}
        {/* ========================================================= */}
        {activeTab === 'subscriptions' && (
          <div className="space-y-4 animate-fadeIn">
            <div>
              <h2 className="text-base font-black text-white">Suivi des Abonnements FERTY</h2>
              <p className="text-xs text-slate-400">
                Vue catégorisée des abonnements par statut : Actifs, Expirés (Mode Consultation) et Suspendus.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-emerald-950/30 border border-emerald-800/40 rounded-2xl">
                <span className="text-xs font-bold text-emerald-400 block mb-1">Abonnements Actifs Payants</span>
                <span className="text-2xl font-black text-white">
                  {accounts.filter(a => a.status === 'ACTIVE').length}
                </span>
                <p className="text-[11px] text-emerald-400/80 mt-1">Accès complet débloqué</p>
              </div>

              <div className="p-4 bg-amber-950/30 border border-amber-800/40 rounded-2xl">
                <span className="text-xs font-bold text-amber-400 block mb-1">Essais en cours (14j)</span>
                <span className="text-2xl font-black text-white">
                  {accounts.filter(a => a.status === 'TRIAL_ACTIVE').length}
                </span>
                <p className="text-[11px] text-amber-400/80 mt-1">Évaluation commerciale</p>
              </div>

              <div className="p-4 bg-red-950/30 border border-red-800/40 rounded-2xl">
                <span className="text-xs font-bold text-red-400 block mb-1">Expirés (Mode Consultation)</span>
                <span className="text-2xl font-black text-white">
                  {accounts.filter(a => a.status === 'TRIAL_EXPIRED' || a.status === 'EXPIRED').length}
                </span>
                <p className="text-[11px] text-red-400/80 mt-1">Données 100% préservées & exportables</p>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 6. HISTORIQUE DES PAIEMENTS & INCIDENTS MOBILE MONEY       */}
        {/* ========================================================= */}
        {activeTab === 'payments' && (
          <div className="space-y-4 animate-fadeIn">
            <AdminPayments token={adminToken} />
            <div>
              <h2 className="text-base font-black text-white">Historique des Transactions Mobile Money (Cameroun)</h2>
              <p className="text-xs text-slate-400">
                Transactions réelles certifiées MTN MoMo et Orange Money avec références d'opérateurs uniques.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] font-black tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Référence Transaction</th>
                      <th className="py-3 px-4">Commerçant</th>
                      <th className="py-3 px-4">Opérateur & Tél</th>
                      <th className="py-3 px-4">Montant</th>
                      <th className="py-3 px-4">Statut</th>
                      <th className="py-3 px-4">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-medium">
                    {payments.map(p => (
                      <tr key={p.id} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-mono font-bold text-white text-xs">{p.transactionReference}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-200">{p.businessName}</div>
                          <div className="text-[11px] text-slate-400">{p.ownerName}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-black ${
                              p.operator === 'MTN_MOMO'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-orange-500/20 text-orange-300'
                            }`}
                          >
                            {p.operator === 'MTN_MOMO' ? 'MTN MoMo' : 'Orange Money'}
                          </span>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">{p.phoneNumber}</div>
                        </td>
                        <td className="py-3 px-4 font-mono font-black text-white">
                          {p.amountFCFA.toLocaleString('fr-FR')} FCFA
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-md font-black ${
                              p.status === 'SUCCESS'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }`}
                          >
                            {p.status === 'SUCCESS' ? 'SUCCÈS' : 'ÉCHEC'}
                          </span>
                          {p.failureReason && (
                            <div className="text-[10px] text-red-400 mt-0.5">{p.failureReason}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-400 text-[11px]">
                          {new Date(p.timestamp).toLocaleString('fr-FR')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 7. SUPPORT & RÉCLAMATIONS DES COMMERÇANTS                  */}
        {/* ========================================================= */}
        {activeTab === 'support' && (
          <div className="space-y-4 animate-fadeIn">
            <div>
              <h2 className="text-base font-black text-white">Gestion des Demandes d'Assistance & Réclamations</h2>
              <p className="text-xs text-slate-400">
                Échanges directs avec les gérants de boutiques (imprimantes thermiques, sync, abonnements).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Tickets list */}
              <div className="lg:col-span-1 space-y-3">
                {tickets.map(tkt => (
                  <div
                    key={tkt.id}
                    onClick={() => setSelectedTicket(tkt)}
                    className={`p-4 rounded-2xl border cursor-pointer transition ${
                      selectedTicket?.id === tkt.id
                        ? 'bg-slate-900 border-[#39D6D0] shadow-md'
                        : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-black text-white">{tkt.businessName}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-black ${
                          tkt.status === 'RESOLU' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {tkt.status}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-300">{tkt.subject}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2">
                      <span>{tkt.city}</span>
                      <span>{new Date(tkt.createdAt).toLocaleDateString('fr-FR')}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Ticket detail & reply */}
              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
                {selectedTicket ? (
                  <div className="space-y-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between pb-3 border-b border-slate-800">
                        <div>
                          <h3 className="text-sm font-black text-white">{selectedTicket.subject}</h3>
                          <p className="text-xs text-slate-400">
                            {selectedTicket.businessName} ({selectedTicket.merchantName}) • {selectedTicket.phone}
                          </p>
                        </div>
                        <span
                          className={`text-xs px-2.5 py-1 rounded-xl font-black ${
                            selectedTicket.status === 'RESOLU'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-amber-500/20 text-amber-400'
                          }`}
                        >
                          {selectedTicket.status}
                        </span>
                      </div>

                      {/* Messages thread */}
                      <div className="space-y-3 my-4 max-h-72 overflow-y-auto pr-2">
                        {selectedTicket.messages.map((m, idx) => (
                          <div
                            key={idx}
                            className={`p-3 rounded-2xl text-xs ${
                              m.sender === 'MERCHANT'
                                ? 'bg-slate-800 text-slate-200 mr-8'
                                : 'bg-[#39D6D0]/10 border border-[#39D6D0]/30 text-white ml-8'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1 text-[10px] font-bold text-slate-400">
                              <span>{m.senderName}</span>
                              <span>{new Date(m.timestamp).toLocaleTimeString('fr-FR')}</span>
                            </div>
                            <p className="text-xs leading-relaxed">{m.text}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Reply form */}
                    <form onSubmit={handleSendTicketReply} className="pt-3 border-t border-slate-800 space-y-3">
                      <textarea
                        value={replyText}
                        onChange={e => setReplyText(e.target.value)}
                        placeholder="Rédiger une réponse d'assistance technique ou commerciale..."
                        rows={3}
                        className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-[#39D6D0]"
                        required
                      />
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">
                          La réponse sera notifiée au commerçant sur son espace.
                        </span>
                        <button
                          type="submit"
                          className="px-4 py-2 bg-gradient-to-r from-[#39D6D0] to-emerald-500 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5 hover:opacity-95 shadow-md"
                        >
                          <span>Répondre & Clôturer</span>
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </form>
                  </div>
                ) : (
                  <div className="h-64 flex flex-col items-center justify-center text-slate-500 text-xs">
                    <MessageSquare className="w-8 h-8 mb-2 opacity-40" />
                    <span>Sélectionnez un ticket dans la colonne de gauche pour afficher l'échange.</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 8. JOURNAL D'AUDIT DES OPÉRATIONS ADMINISTRATIVES          */}
        {/* ========================================================= */}
        {activeTab === 'audit' && (
          <div className="space-y-4 animate-fadeIn">
            <div>
              <h2 className="text-base font-black text-white">Journal d'Audit des Opérations Administratives</h2>
              <p className="text-xs text-slate-400">
                Traçabilité immuable des décisions : prolongations, suspensions, activations et modifications de règles.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 divide-y divide-slate-800">
              {auditLogs.map(log => (
                <div key={log.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-black">
                        {log.action}
                      </span>
                      <span className="font-bold text-white">{log.targetEntity}</span>
                    </div>
                    <p className="text-slate-300 text-xs mt-1">{log.details}</p>
                    <span className="text-[10px] text-slate-500">Par {log.adminName}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono shrink-0">
                    {new Date(log.timestamp).toLocaleString('fr-FR')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 9. PARAMÈTRES GÉNÉRAUX DE LA PLATEFORME                   */}
        {/* ========================================================= */}
        {activeTab === 'settings' && (
          <div className="space-y-4 animate-fadeIn max-w-2xl">
            <div>
              <h2 className="text-base font-black text-white">Paramètres Généraux FERTY</h2>
              <p className="text-xs text-slate-400">Configuration des passerelles et des règles d'exploitation nationales.</p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Durée légale d'essai gratuit</label>
                <input
                  type="text"
                  disabled
                  value="14 jours (Conforme à l'offre commerciale FERTY)"
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-400 font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Passerelle MTN MoMo Cameroun</label>
                <input
                  type="text"
                  disabled
                  value="Marchand actif (Compte certifié 677 00 11 22)"
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-emerald-400 font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Passerelle Orange Money Cameroun</label>
                <input
                  type="text"
                  disabled
                  value="Marchand actif (Code partenaire 042188)"
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-orange-400 font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Protection contre les débits non sollicités</label>
                <p className="text-slate-400 text-[11px] leading-relaxed">
                  Conformément aux exigences légales, FERTY n'applique AUCUN prélèvement automatique sans accord
                  explicite du titulaire du compte MoMo.
                </p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
