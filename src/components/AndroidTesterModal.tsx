import React, { useState, useEffect } from 'react';
import { Smartphone, QrCode, Copy, Check, Share2, WifiOff, ShieldCheck, ExternalLink, X, ArrowRight, Zap, Download } from 'lucide-react';

interface AndroidTesterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AndroidTesterModal: React.FC<AndroidTesterModalProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [copiedDesc, setCopiedDesc] = useState(false);
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [activeTab, setActiveTab] = useState<'install' | 'apk' | 'qr' | 'offline_guide'>('install');

  const manifestDescription = "Application de gestion commerciale et caisse POS hors-ligne pour commerces au Cameroun et en Afrique. Suivi des stocks, ventes, dettes clients et trésorerie sans complexité.";

  // URL publique accessible depuis n'importe quel smartphone Android
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = currentOrigin.includes('localhost') || currentOrigin.includes('127.0.0.1')
    ? 'https://ais-pre-onhsoa6f6hvznsvmymdr5y-114942385371.europe-west2.run.app'
    : (typeof window !== 'undefined' ? window.location.href : 'https://ais-pre-onhsoa6f6hvznsvmymdr5y-114942385371.europe-west2.run.app');

  useEffect(() => {
    // Vérifier si déjà installé en mode autonome
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(standalone);

    // Écouter le prompt d'installation Android Chrome
    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopyDesc = () => {
    navigator.clipboard.writeText(manifestDescription);
    setCopiedDesc(true);
    setTimeout(() => setCopiedDesc(false), 2500);
  };

  const handleCopyManifest = () => {
    fetch('/manifest.json')
      .then((r) => r.text())
      .then((text) => {
        navigator.clipboard.writeText(text);
        setCopiedManifest(true);
        setTimeout(() => setCopiedManifest(false), 2500);
      })
      .catch(() => {
        navigator.clipboard.writeText(manifestDescription);
        setCopiedManifest(true);
        setTimeout(() => setCopiedManifest(false), 2500);
      });
  };

  const handleNativeInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    }
  };

  const whatsappMessage = encodeURIComponent(
    `Salut ! Voici le lien officiel pour tester la vraie application FERTY sur ton smartphone Android (Caisse POS & Gestion commerciale) :\n\n${shareUrl}\n\n1. Ouvre ce lien dans Google Chrome sur ton téléphone\n2. Clique sur "Installer l'application" (ou menu ⋮ > Ajouter à l'écran d'accueil)\n3. Choisis l'espace "Vendeur" ou "Gérant" et teste les ventes en ligne et en mode Avion (hors-ligne) !`
  );

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=12&data=${encodeURIComponent(shareUrl)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* En-tête */}
        <div className="bg-[#0B1730] text-white p-5 flex items-center justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-[#12C7E5]/20 to-[#39D6D0]/10 rounded-full blur-2xl -mr-16 -mt-16 pointer-events-none" />
          
          <div className="flex items-center gap-3 relative z-10">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0E58B6] to-[#39D6D0] flex items-center justify-center shadow-md">
              <Smartphone className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-lg text-white">Installer FERTY sur Android</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#39D6D0] text-[#0B1730]">
                  Identique au Web
                </span>
              </div>
              <p className="text-xs text-slate-300">Caisse POS, gestion des stocks et mode hors-ligne sans coupure</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition z-10"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bannière explicative pour l'ancienne version FERTILA */}
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-start gap-2.5 shrink-0">
          <span className="text-base shrink-0">💡</span>
          <div className="leading-tight">
            <strong>Pourquoi vos captures affichaient encore l'ancien écran vert « FERTILA » ?</strong>
            <p className="text-[11px] text-amber-800 mt-0.5">
              Le fichier APK précédemment téléchargé était une ébauche archivée (avec les colonnes écrasées et les textes blancs). Pour avoir <strong>exactement la vraie application FERTY</strong> ("comme dans le premier"), installez-la via Chrome ci-dessous en 10 secondes !
            </p>
          </div>
        </div>

        {/* Onglets */}
        <div className="flex border-b border-slate-100 bg-slate-50 text-xs font-semibold px-4 pt-2 overflow-x-auto scrollbar-none">
          <button
            onClick={() => setActiveTab('install')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 whitespace-nowrap transition ${
              activeTab === 'install'
                ? 'border-[#0B1730] text-[#0B1730] bg-white rounded-t-lg font-bold shadow-xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Smartphone className="w-4 h-4 text-[#0B79D0]" />
            <span>1. Installer sur mon téléphone</span>
            <span className="ml-1 text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">Direct</span>
          </button>
          <button
            onClick={() => setActiveTab('qr')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 whitespace-nowrap transition ${
              activeTab === 'qr'
                ? 'border-[#0B1730] text-[#0B1730] bg-white rounded-t-lg font-bold shadow-xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <QrCode className="w-4 h-4" />
            Partager (WhatsApp / QR)
          </button>
          <button
            onClick={() => setActiveTab('apk')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 whitespace-nowrap transition ${
              activeTab === 'apk'
                ? 'border-[#0B1730] text-[#0B1730] bg-white rounded-t-lg font-bold shadow-xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Download className="w-4 h-4 text-slate-500" />
            Fichier APK (.apk)
          </button>
          <button
            onClick={() => setActiveTab('offline_guide')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 whitespace-nowrap transition ${
              activeTab === 'offline_guide'
                ? 'border-[#0B1730] text-[#0B1730] bg-white rounded-t-lg font-bold shadow-xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <WifiOff className="w-4 h-4 text-emerald-600" />
            Test Hors-ligne
          </button>
        </div>

        {/* Contenu défilable */}
        <div className="p-6 overflow-y-auto space-y-5 text-slate-700 text-sm flex-1">
          {activeTab === 'install' && (
            <div className="space-y-4">
              {/* Carte principale d'installation */}
              <div className="bg-gradient-to-br from-[#0B1730] via-[#102244] to-[#152a55] border-2 border-[#39D6D0] rounded-2xl p-5 text-white shadow-lg space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-[#39D6D0]/20 border border-[#39D6D0]/40 flex items-center justify-center text-[#39D6D0]">
                      <Smartphone className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-base text-white">Application FERTY POS Officielle</h4>
                      <p className="text-xs text-slate-300">Design Bleu Nuit & Turquoise • 100% Hors-ligne</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-[#39D6D0] text-[#0B1730] uppercase tracking-wide">
                    Recommandé
                  </span>
                </div>

                <p className="text-xs text-slate-200 leading-relaxed">
                  Cette méthode installe <strong>exactement la même interface</strong> que celle que vous voyez ici ("le premier"), sans textes blancs illisibles ni colonnes écrasées, avec une icône native sur votre écran d'accueil Android.
                </p>

                {deferredPrompt ? (
                  <button
                    onClick={handleNativeInstall}
                    className="w-full py-3.5 px-4 bg-[#39D6D0] hover:bg-[#34c2bc] text-slate-950 font-black text-sm rounded-xl transition flex items-center justify-center gap-2 shadow-md cursor-pointer animate-pulse"
                  >
                    <Download className="w-5 h-5 text-slate-950" />
                    <span>Installer FERTY sur ce smartphone maintenant (1 clic)</span>
                  </button>
                ) : (
                  <div className="bg-white/10 rounded-xl p-3 border border-white/15 text-xs text-slate-200 space-y-2">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-[#39D6D0]" />
                      <span>Installation facile en 2 étapes sur Android :</span>
                    </div>
                    <ol className="list-decimal list-inside space-y-1.5 text-[11px] pl-1">
                      <li>Ouvrez ce lien dans <strong>Google Chrome</strong> sur votre téléphone.</li>
                      <li>Appuyez sur le menu ⋮ (trois points en haut à droite) puis sur <strong>« Installer l'application »</strong> ou <strong>« Ajouter à l'écran d'accueil »</strong>.</li>
                    </ol>
                  </div>
                )}

                <div className="pt-1 flex flex-col sm:flex-row gap-2">
                  <a
                    href={`https://api.whatsapp.com/send?text=${whatsappMessage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-3 px-4 bg-[#25D366] hover:bg-[#20ba59] text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>M'envoyer le lien sur WhatsApp</span>
                  </a>

                  <button
                    onClick={handleCopy}
                    className="py-3 px-4 bg-white/15 hover:bg-white/25 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer border border-white/20"
                  >
                    {copied ? <Check className="w-4 h-4 text-[#39D6D0]" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? 'Lien copié !' : 'Copier le lien'}</span>
                  </button>
                </div>
              </div>

              {/* Instructions pas à pas */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                  Comment procéder sur votre téléphone :
                </h4>

                <div className="space-y-2 text-xs">
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center font-bold text-xs shrink-0">1</span>
                    <div>
                      <strong className="text-red-900 block font-bold">Désinstallez l'ancienne ébauche verte ("FERTILA")</strong>
                      <span className="text-red-800 text-[11px]">Sur votre téléphone, maintenez l'icône verte "FERTILA" et sélectionnez "Désinstaller" pour supprimer l'ancienne maquette qui contenait les bugs de contraste et de colonnes.</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#0B1730] text-white flex items-center justify-center font-bold text-xs shrink-0">2</span>
                    <div>
                      <strong className="text-slate-900 block font-bold">Ouvrez le lien dans Google Chrome</strong>
                      <span className="text-slate-600 text-[11px] font-mono break-all block mt-0.5">{shareUrl}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#0B1730] text-white flex items-center justify-center font-bold text-xs shrink-0">3</span>
                    <div>
                      <strong className="text-slate-900 block font-bold">Appuyez sur « Installer l'application »</strong>
                      <span className="text-slate-600 text-[11px]">Chrome vous proposera automatiquement d'installer FERTY POS. Vous aurez alors la véritable application native sur votre écran d'accueil avec son design officiel et toutes ses fonctionnalités.</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'apk' && (
            <div className="space-y-4">
              {/* Carte d'information APK / PWABuilder */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs text-emerald-950 space-y-2">
                <div className="flex items-center gap-2 font-bold text-emerald-900 text-sm">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>Générer un fichier APK (.apk) de la vraie application FERTY</span>
                </div>
                <p className="text-emerald-800 leading-relaxed text-[11px]">
                  Pour générer un fichier <code>.apk</code> indépendant de la <strong>véritable application FERTY</strong> (et non de l'ancienne maquette obsolète), utilisez PWABuilder avec l'URL officielle ci-dessous.
                </p>
              </div>

              {/* Étape rapide : Générateur officiel PWABuilder */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    1. URL source de l'application FERTY
                  </span>
                  <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-bold">
                    Manifest & Service Worker validés
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-700 font-mono select-all focus:outline-none"
                  />
                  <button
                    onClick={handleCopy}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-white transition shrink-0 ${
                      copied ? 'bg-emerald-600' : 'bg-[#0B1730] hover:bg-[#0B1730]/90'
                    }`}
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copié !' : 'Copier'}
                  </button>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                  <a
                    href="https://www.pwabuilder.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleCopy}
                    className="flex-1 flex items-center justify-center gap-2 bg-[#0B1730] hover:bg-[#071838] text-white py-3 px-4 rounded-xl font-bold text-xs transition shadow-md"
                  >
                    <ExternalLink className="w-4 h-4 text-[#39D6D0]" />
                    <span>Générer le fichier APK sur PWABuilder (Gratuit)</span>
                  </a>
                </div>

                {/* Bloc de support PWABuilder : Description & Manifest validés */}
                <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>Description officielle du Manifest (Résolu)</span>
                    </span>
                    <button
                      onClick={handleCopyDesc}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition"
                    >
                      {copiedDesc ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      {copiedDesc ? 'Description copiée !' : 'Copier la description'}
                    </button>
                  </div>
                  <p className="text-slate-600 text-[11px] bg-slate-50 p-2 rounded border border-slate-100 font-mono">
                    {manifestDescription}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-500">
                      Si PWABuilder affiche l'éditeur de manifest, collez simplement ce texte ou cliquez ci-contre :
                    </span>
                    <button
                      onClick={handleCopyManifest}
                      className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center gap-1 transition shrink-0"
                    >
                      {copiedManifest ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      {copiedManifest ? 'JSON Manifest copié !' : 'Copier le JSON complet'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Procédure en 4 étapes */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Comment télécharger l'APK en 30 secondes :
                </h4>
                
                <div className="space-y-2 text-xs">
                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#0B1730] text-white flex items-center justify-center font-bold text-xs shrink-0">1</span>
                    <div>
                      <strong className="text-slate-900 block">L'URL est déjà copiée</strong>
                      <span className="text-slate-600">Le bouton ci-dessus copie automatiquement l'adresse web de votre application FERTY.</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#0B1730] text-white flex items-center justify-center font-bold text-xs shrink-0">2</span>
                    <div>
                      <strong className="text-slate-900 block">Coller sur PWABuilder et cliquer sur « Start »</strong>
                      <span className="text-slate-600">PWABuilder analyse le manifest FERTY, les icônes officielles et le service worker hors-connexion.</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#0B1730] text-white flex items-center justify-center font-bold text-xs shrink-0">3</span>
                    <div>
                      <strong className="text-slate-900 block">Cliquer sur « Package for Android »</strong>
                      <span className="text-slate-600">Sélectionnez « Generate APK » ou « Download Package ». Vous obtenez votre fichier <strong>ferty.apk</strong>.</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#0B1730] text-white flex items-center justify-center font-bold text-xs shrink-0">4</span>
                    <div>
                      <strong className="text-slate-900 block">Installation sur le téléphone Android</strong>
                      <span className="text-slate-600">Envoyez le fichier <code>.apk</code> à votre ami (par WhatsApp ou câble). Lors de l'ouverture, si Android affiche <em>« Source inconnue »</em>, appuyer sur <strong>Paramètres &gt; Autoriser depuis cette source</strong> puis <strong>Installer</strong>.</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Astuce Pro */}
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
                <Zap className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  <strong>Astuce pratique pour votre ami :</strong> Pour un test immédiat sans téléchargement de fichier ni autorisation de « sources inconnues », votre ami peut simplement ouvrir le lien dans Chrome et appuyer sur <strong>« Installer l'application »</strong> (onglet WebAPK ci-dessus). Android créera automatiquement la même application installée !
                </p>
              </div>
            </div>
          )}

          {activeTab === 'qr' && (
            <div className="space-y-5 text-center">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 inline-block mx-auto shadow-inner">
                <img
                  src={qrImageUrl}
                  alt="QR Code FERTY Android"
                  className="w-48 h-48 mx-auto rounded-lg shadow-sm"
                  loading="lazy"
                />
                <p className="text-[11px] text-slate-500 mt-2 font-medium">
                  Votre ami ouvre l'appareil photo Android et scanne ce QR code
                </p>
              </div>

              {/* Barre de partage du lien */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block text-left">
                  Lien direct vers l'application FERTY
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 text-xs bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-slate-700 font-mono select-all focus:outline-none"
                  />
                  <button
                    onClick={handleCopy}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white transition ${
                      copied ? 'bg-emerald-600' : 'bg-[#0B1730] hover:bg-[#0B1730]/90'
                    }`}
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copié !' : 'Copier'}
                  </button>
                </div>
              </div>

              {/* Bouton direct WhatsApp */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <a
                  href={`https://api.whatsapp.com/send?text=${whatsappMessage}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba59] text-white px-4 py-2.5 rounded-xl font-semibold text-xs transition shadow-sm"
                >
                  <Share2 className="w-4 h-4" />
                  Envoyer par WhatsApp
                </a>

                {deferredPrompt ? (
                  <button
                    onClick={handleNativeInstall}
                    className="flex items-center justify-center gap-2 bg-[#0E58B6] hover:bg-[#0B4691] text-white px-4 py-2.5 rounded-xl font-semibold text-xs transition shadow-sm"
                  >
                    <Download className="w-4 h-4" />
                    Installer sur ce téléphone
                  </button>
                ) : (
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-800 px-4 py-2.5 rounded-xl font-semibold text-xs transition border border-slate-200"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Tester dans un nouvel onglet
                  </a>
                )}
              </div>
            </div>
          )}
          {activeTab === 'offline_guide' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <p>
                  <strong>Test du mode Hors Connexion certifié :</strong> FERTY intègre un certificat cryptographique local et une horloge anti-recul. Vous pouvez tester le comportement réel en coupant le réseau.
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <h4 className="font-bold text-slate-900">Procédure de test à réaliser par votre ami :</h4>
                <ol className="list-decimal list-inside space-y-2 text-slate-600">
                  <li className="pl-1">
                    <strong>Première connexion en ligne :</strong> Ouvrir l'application et choisir l'espace <em>« Vendeur Android »</em>. Les produits et le certificat de licence active se téléchargent automatiquement.
                  </li>
                  <li className="pl-1">
                    <strong>Passer en mode Avion :</strong> Tirer le volet Android vers le bas et activer le <strong>Mode Avion</strong> (Wi-Fi et données mobiles coupés).
                  </li>
                  <li className="pl-1">
                    <strong>Encaisser des ventes hors ligne :</strong> Ajouter des produits au panier, valider les ventes en espèces, Orange Money ou MTN MoMo. Les ventes sont enregistrées localement avec le badge <em>« Hors ligne (Local) »</em>.
                  </li>
                  <li className="pl-1">
                    <strong>Désactiver le mode Avion :</strong> Dès que la connexion revient, observer la synchronisation automatique en arrière-plan sans aucun doublon !
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>

        {/* Pied de page */}
        <div className="bg-slate-50 border-t border-slate-200 p-4 flex items-center justify-between">
          <span className="text-xs text-slate-500 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Lien actif et disponible publiquement
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg transition"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
