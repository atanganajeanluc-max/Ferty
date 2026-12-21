# 🚀 FERTY POS — GUIDE OFFICIEL DES TESTS EN SITUATION RÉELLE (VERSION DÉFINITIVE)

Ce guide est destiné aux commerçants, gérants et équipes de test terrain pour valider l'application **FERTY POS** dans des conditions réelles de vente au Cameroun (boutiques, quincailleries, alimentations générales, dépôts, supérettes).

---

## 📱 1. Lien Officiel & Installation sur Smartphone

- **Lien direct universel :**  
  👉 **`https://ais-pre-onhsoa6f6hvznsvmymdr5y-114942385371.europe-west2.run.app`**

### Installation en 2 clics sur Android (Recommandé) :
1. Ouvrez ce lien dans **Google Chrome** sur le smartphone Android du commerçant ou du caissier.
2. Une bannière s'affiche en haut : appuyez sur **« Installer l'application FERTY POS »**  
   *(Ou appuyez sur les 3 points verticaux ⋮ en haut à droite > **« Installer l'application »**)*.
3. L'application **FERTY POS** s'installe sur l'écran d'accueil avec son icône officielle Bleu Nuit & Turquoise.
4. Elle s'ouvre en **plein écran**, sans barre de navigateur, avec un fonctionnement garanti même sans réseau.

---

## 👥 2. Profils & Identifiants pour le Test

L'application est pré-configurée avec 4 rôles opérationnels :

| Rôle | Téléphone / ID | Code PIN | Ce que le profil permet de tester |
| :--- | :--- | :--- | :--- |
| **🏪 Propriétaire** *(Owner)* | `677123456` | `1234` | Vue 360°, marge bénéficiaire, carnet de crédits/dettes, valorisation du stock, clôture de journée |
| **📱 Caissier / Vendeur** | `699876543` | `0000` | Caisse rapide tactile, encaissement, rendu de monnaie, tickets WhatsApp (prix d'achat masqués) |
| **📦 Gérant de Stock** | `655443322` | `4321` | Réceptions de marchandise, alertes de rupture, ajustements de stock |
| **👑 Administrateur FERTY** | `690000000` | `9999` | Supervision des commerces, validation des abonnements Mobile Money |

*Note : Les identifiants peuvent également être sélectionnés en 1 clic depuis l'écran de connexion.*

---

## 📋 3. Protocole de Test en Situation Réelle (7 Étapes)

### Étape 1 : Personnaliser la boutique de test
- Connectez-vous avec le profil **Propriétaire** (`677123456`).
- Allez dans **Menu > Réglages** :
  - Définissez le **Nom de la boutique** (ex: *Quincaillerie Centrale Mokolo*).
  - Définissez l'adresse et le numéro de téléphone pour l'en-tête des tickets de caisse.

### Étape 2 : Vérifier les produits et les prix
- Allez dans **Stocks** :
  - Ajustez les prix ou ajoutez 2 ou 3 articles réels de la boutique avec le bouton **+ Nouveau produit** (Nom, Catégorie, Prix d'achat confidentiel, Prix de vente public, Prix de gros).
  - Notez la valorisation automatique du stock en FCFA.

### Étape 3 : Encaisser une première vente en espèces
- Allez dans **Caisse / Vendre** :
  - Ajoutez 2 articles au panier (ou augmentez les quantités avec `+`).
  - Cliquez sur **Valider la vente**.
  - Choisissez le mode **Espèces**, saisissez le montant donné par le client (ex: *10 000 FCFA*).
  - Vérifiez le calcul automatique du rendu de monnaie.
  - Validez : la vente est enregistrée et le stock est décrémenté instantanément.

### Étape 4 : Tester les paiements Mobile Money & WhatsApp
- Effectuez une vente avec règlement par **MTN MoMo** ou **Orange Money**.
- Sur l'écran de confirmation :
  - Cliquez sur **Partager sur WhatsApp** pour envoyer le ticket formaté au client avec le détail des articles et le montant en FCFA.

### Étape 5 : Enregistrer une vente à crédit (Carnet de Dettes)
- Ajoutez un article au panier.
- Sélectionnez un client (ou créez-en un nouveau : nom et téléphone).
- Choisissez le mode de paiement **Crédit / Dette**.
- Validez la vente :
  - Allez dans l'onglet **Clients & Crédits** : vérifiez que la dette du client est immédiatement actualisée.
  - Testez un encaissement d'acompte (règlement partiel de la dette).

### Étape 6 : LE CRASH-TEST HORS CONNEXION (Essentiel sur le terrain)
- **Activez le Mode Avion** sur le smartphone (coupez Wi-Fi et 4G).
- Notez que l'application reste totalement ouverte et active.
- Réalisez 2 ventes consécutives :
  - Elles sont validées sans aucun message d'erreur.
  - Les tickets portent le badge `⏳ Enregistré localement`.
- **Désactivez le Mode Avion** (reconnexion au réseau) :
  - L'application synchronise automatiquement les ventes en arrière-plan sans créer de doublon.

### Étape 7 : Clôture de la journée & Bilan
- Allez dans **Bilan / Rapports** :
  - Vérifiez le **Chiffre d'affaires du jour**.
  - Contrôlez la répartition des encaissements : Espèces, Mobile Money, Crédits accordés.
  - Vérifiez l'export Excel / CSV pour la comptabilité du commerçant.

---

## 🛡️ 4. Points Forts Validés pour la Version Définitive

1. **Zéro blocage brutal :** Même en cas de coupure de réseau prolongée, toutes les ventes sont sécurisées dans la mémoire physique du smartphone.
2. **Confidentialité totale des marges :** Les caissiers et vendeurs ne voient jamais le prix d'achat ni le bénéfice net du propriétaire.
3. **Format FCFA adapté :** Montants clairs, séparateurs de milliers, rendu de monnaie fluide.
4. **Sauvegarde & Restauration :** Exportation des données en 1 clic au format JSON/CSV pour ne jamais perdre ses données.
