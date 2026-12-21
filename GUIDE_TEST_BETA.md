# FERTY BÊTA v1.2.0 — Guide des 3 Espaces et du Mode Hors Connexion

Bienvenue dans la version **Bêta de FERTY**, application de gestion commerciale adaptée aux commerces et PME du Cameroun.

---

## 💾 1. Points de Sauvegarde Réalisés
Deux points de sauvegarde intégrale ont été conservés à la racine du projet :
1. `/.backup/pre_interfaces_and_offline_fix/` (Point de sauvegarde avant refonte des 3 espaces)
2. `/.backup/ferty_beta_v1_snapshot/` (Snapshot initial de la version Bêta)

---

## 🎯 2. Les Trois Espaces Dédiés FERTY

Un bandeau sélecteur persistent en haut de l'écran permet de basculer instantanément entre les trois espaces reliés à la même architecture de données :

### 👑 1. FERTY ADMIN (Administration Générale de la Plateforme)
*Réservé à l'équipe FERTY Cameroun avec authentification vérifiée côté serveur (`/api/admin/*`).*
- **Tableau de bord global** : Nombre de commerçants inscrits, boutiques actives (Yaoundé, Douala, Bafoussam), essais 14j en cours, abonnements payants et Chiffre d'Affaires Mensuel Récurrent (MRR en FCFA calculé depuis les abonnements réels).
- **Gestion des propriétaires & boutiques** : Supervision des comptes, fiches commerçants, villes, coordonnées téléphoniques camerounaises (+237), actions de suspension et d'activation.
- **Gestion de la grille tarifaire** : START (3 000 FCFA), BUSINESS (7 500 FCFA), PRO (15 000 FCFA).
- **Gestion des essais 14 jours** : Suivi des décomptes et bouton d'action pour accorder +7 jours de prolongation commerciale gracieuse.
- **Suivi des abonnements** : Répartition Actifs, Expirés (Mode Consultation) et Suspendus.
- **Historique Mobile Money** : Suivi des paiements MTN MoMo et Orange Money avec références de transaction uniques (ex: `FERTY-MOMO-1729...`).
- **Support & Réclamations** : Gestion des tickets d'assistance (ex: imprimantes Bluetooth thermique 58mm au Marché Central, bascule d'offre, formation caisse) avec fil de discussion et formulaire de réponse.
- **Journal d'audit** : Traçabilité immuable des opérations administratives.
- **Paramètres plateforme** : Codes marchands MoMo, mentions légales et non-prélèvement automatique.

### 🏪 2. FERTY BUSINESS OWNER (Espace Propriétaire de Boutique)
*Conçu pour le gérant ou propriétaire qui pilote son commerce et gère son abonnement.*
- **Connexion & profil** avec numéro Cameroun (+237) et code PIN secret.
- **Tableau de bord commercial** : Ventes du jour, marge brute estimée, panier moyen, alertes de rupture.
- **Catalogue & Stocks** : Prix d'achat confidentiel, prix de vente public, prix de gros, valorisation du stock.
- **Historique des ventes** : Visualisation claire de chaque commande avec badge de synchronisation certifié (`✓ Synchronisé Cloud` ou `⏳ Enregistré localement`).
- **Clients & Carnet de Dettes** (inclus BUSINESS & PRO) : Encaissement à crédit, plafonds et règlements partiels.
- **Fournisseurs & Achats** (inclus BUSINESS & PRO).
- **Dépenses journalières & Clôture de caisse**.
- **Gestion des Employés & Rôles selon quotas** :
  - *FERTY START* : 1 utilisateur max (le propriétaire).
  - *FERTY BUSINESS* : Jusqu'à 3 utilisateurs (Propriétaire, Caissier, Gérant/Magasinier).
  - *FERTY PRO* : Utilisateurs illimités.
- **Gestion Multi-boutiques** :
  - *START & BUSINESS* : 1 boutique.
  - *FERTY PRO* : Multi-boutiques illimité (Yaoundé, Douala, Bafoussam, Garoua...).
- **Abonnement & Factures** : Suivi de l'essai 14j, renouvellement MoMo, téléchargement des reçus.

### 📱 3. FERTY SELLER (Espace Caisse Mobile Android Vendeur)
*Ergonomie pensée et optimisée pour smartphone Android (zéro latence, boutons tactiles larges).*
- **Page d'accueil simple** : Chiffre du jour du vendeur connecté, nombre de tickets, alerte de synchronisation.
- **Caisse rapide POS** : Recherche instantanée, filtres par catégorie, panier tactile fluide (+ / -), sélection rapide du mode de règlement (Espèces avec calcul automatique du rendu de monnaie, MTN MoMo, Orange Money, Crédit).
- **Enregistrement physique immédiat** : Message de confirmation local clair et rassurant.
- **Reçu thermique & Partage WhatsApp** : Impression de ticket ou envoi direct sur WhatsApp du client.
- **Stock en rayon autorisé** : Le caissier consulte les disponibilités sans avoir accès au prix d'achat ni à la marge secrète du patron.
- **Entrées / Sorties de stock protégées** : Réservées aux rôles Gérant et Magasinier (interdit au simple caissier ou consultation seule).
- **Historique personnel du vendeur** : Consultation des tickets encaissés par le vendeur sur son poste.
- **Indicateur réseau & sync live** : Badge 🟢 En ligne ou 🟡 Hors-ligne avec nombre de ventes locales en attente.

---

## 🛠️ 3. Résolution du Problème Hors Connexion (PARTIE E)

### Cause Réelle Identifiée :
Auparavant, la commande dépendait d'un effet React asynchrone pour être écrite dans le stockage, et l'absence de réseau ou les erreurs de requête distante `/api/sync/batch` empêchaient de confirmer physiquement l'enregistrement au vendeur, créant l'illusion d'un échec ou d'une perte de commande.

### Stratégie et Garanties Implémentées :
1. **Validation locale autonome (`orderStorageService.ts`)** :
   La validation d'une vente est 100% découplée de tout ping ou appel distant vers le serveur.
2. **Écriture synchrone physique vérifiée (Write-Then-Verify)** :
   La vente est écrite immédiatement dans `ferty_sales` via `localStorage.setItem()`, suivie d'un contrôle de relecture physique immédiat avant d'autoriser la fermeture du panier.
3. **Statut de synchronisation univoque sur chaque vente** :
   Chaque commande dispose désormais de :
   - Un identifiant idempotent unique `sale-[timestamp]-[random]`
   - Un numéro séquentiel `VNT-[date]-[suffix]`
   - Une référence à la boutique `boutiqueId`
   - Un statut de synchronisation certifié : `LOCAL_SAVED` (hors-ligne), `PENDING`, ou `SYNCED`
   - Un horodatage de confirmation physique `localConfirmedAt`
4. **Idempotence & Anti-doublons** :
   Enfilement dans `ferty_sync_queue`. Au retour du réseau, le serveur déduplique automatiquement sans gonfler le chiffre d'affaires.
5. **Découplage stricte Réseau vs Expiration** :
   L'absence d'Internet n'efface jamais les commandes locales, et l'expiration d'un abonnement n'entraîne aucun blocage brutal : l'accès en consultation et l'export JSON restent garantis.

---

## 🧪 4. Exécution des Tests Automatisés
La suite de tests automatisés valide l'ensemble des 8 dimensions du système :
```bash
npm test
```
**Résultat : 61 tests exécutés avec succès, 0 échec.**
