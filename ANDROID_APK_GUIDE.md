# GUIDE DE TÉLÉCHARGEMENT & INSTALLATION DE L'APK FERTY (.apk)

Ce document détaille comment télécharger immédiatement le fichier **`.apk`** officiel de l'application **FERTY** et l'installer sur n'importe quel smartphone ou tablette Android.

---

## 🚀 1. Téléchargement Direct en 1 Clic (Recommandé & Immédiat)

Le fichier d'installation binaire Android est directement disponible sur votre application sans aucun intermédiaire ni formulaire :

👉 **Lien direct de téléchargement APK :**
```
https://ais-pre-onhsoa6f6hvznsvmymdr5y-114942385371.europe-west2.run.app/ferty.apk
```

### ✅ Ce que règle cette mise à jour de l'APK :
1. **Contraste des textes 100% lisible :** Résolution du bug où les textes apparaissaient en blanc sur fond blanc sur les smartphones en mode sombre (nom des clients, catalogue, prix, fournisseurs et paramètres sont maintenant en noir/bleu nuit haute lisibilité).
2. **Caisse POS optimisée sur mobile :** Les articles s'affichent désormais en pleine largeur avec sélecteur d'onglets ergonomique (*Articles* / *Mon Panier*), supprimant définitivement le problème des noms coupés lettre par lettre.
3. **Barre de navigation Android protégée :** Ajout des marges de sécurité système (`navigationBarsPadding`) pour que les boutons d'accueil Android ne masquent plus les onglets de l'application.

---

## 🛠️ 2. Résolution complète du manifest pour PWABuilder

Si vous préférez générer votre propre package signé via PWABuilder :
- **Captures d'écran mobile & desktop intégrées** (`form_factor: narrow` et `form_factor: wide`) éliminant l'avertissement de format d'écran.
- **Description officielle et ID PWA** validés à 100% sans nécessiter d'édition manuelle.
- **En-têtes CORS et Content-Type standardisés** (`application/manifest+json; charset=utf-8`).

---

## 3. Comment installer le fichier .apk sur le téléphone de votre ami

1. **Transférer le fichier** `ferty.apk` sur le smartphone Android :
   - Via WhatsApp (envoi en pièce jointe document),
   - Via Telegram,
   - Par câble USB, Bluetooth ou Google Drive.
2. **Ouvrir le fichier** sur le smartphone Android.
3. Si Android affiche :
   > *« Pour votre sécurité, votre téléphone n'est pas autorisé à installer des applications inconnues depuis cette source »*
   - Appuyer sur **Paramètres**.
   - Activer **« Autoriser cette source »**.
   - Revenir en arrière et appuyer sur **« Installer »**.
4. L'application FERTY s'installe et l'icône apparaît parmi toutes les applications Android.

---

## 4. Alternative encore plus rapide : La WebAPK native sans fichier

Si vous souhaitez éviter à votre ami de devoir télécharger un fichier `.apk` et d'autoriser les sources inconnues dans les paramètres de son téléphone :

1. Envoyez-lui simplement le lien :  
   `https://ais-pre-onhsoa6f6hvznsvmymdr5y-114942385371.europe-west2.run.app`
2. Il l'ouvre dans **Google Chrome** sur son smartphone.
3. Chrome affiche automatiquement la bannière : **« Installer l'application »** (ou via le menu ⋮ > **« Installer l'application »**).
4. **Android génère alors lui-même une vraie WebAPK native** enregistrée dans le système sans avertissement de sécurité, avec toutes les capacités hors connexion et le stockage sécurisé.
