import React from 'react';
import { Check, Sparkles, ShoppingBag, Eye, ArrowRight, ShieldCheck } from 'lucide-react';

interface VariantsComparatorProps {
  activeVariant: 'A' | 'B' | 'C';
  onSelectVariant: (v: 'A' | 'B' | 'C') => void;
  onClose?: () => void;
}

export const VariantsComparator: React.FC<VariantsComparatorProps> = ({
  activeVariant,
  onSelectVariant,
  onClose
}) => {
  return (
    <div className="space-y-6 pb-24 animate-fadeIn">
      {/* En-tête explicatif */}
      <div className="bg-white border border-[#E9EDF2] rounded-2xl p-5 shadow-xs text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B1730] text-[#39D6D0] text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>FERTY PRO — Exploration UI/UX</span>
        </div>
        <h2 className="text-lg font-black text-[#0B1730] tracking-tight">
          Comparateur des 3 Propositions Visuelles
        </h2>
        <p className="text-xs text-[#475467] max-w-lg mx-auto">
          Pour trouver le juste équilibre entre élégance, simplicité, identité africaine subtile et efficacité commerciale.
          Sélectionnez une variante pour la tester en situation réelle dans l'application.
        </p>
      </div>

      {/* Grille des 3 variantes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* VARIANTE A : ÉLÉGANCE */}
        <div
          onClick={() => onSelectVariant('A')}
          className={`cursor-pointer rounded-2xl p-5 border-2 transition-all flex flex-col justify-between ${
            activeVariant === 'A'
              ? 'bg-[#F7F8FA] border-[#0B1730] shadow-md ring-2 ring-[#0B1730]/10'
              : 'bg-white border-[#E9EDF2] hover:border-slate-300 shadow-xs'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#475467] uppercase tracking-wider">Variante A</span>
              {activeVariant === 'A' && (
                <span className="flex items-center gap-1 text-[11px] font-bold text-white bg-[#0B1730] px-2 py-0.5 rounded-full">
                  <Check className="w-3 h-3" /> Active
                </span>
              )}
            </div>

            <h3 className="text-base font-black text-[#0B1730]">
              FERTY PRO ÉLÉGANCE
            </h3>

            <p className="text-xs text-[#475467] leading-relaxed">
              Minimalisme épuré, calme et premium. Fond blanc cassé doux, séparations discrètes et turquoise réservé strictement aux actions d'encaissement.
            </p>

            {/* Fiche technique */}
            <div className="space-y-1.5 pt-2 border-t border-[#E9EDF2] text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#475467]">Fond :</span>
                <span className="font-semibold text-[#0B1730]">Blanc cassé (#F7F8FA)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475467]">Filigrane :</span>
                <span className="font-semibold text-[#0B1730]">Géométrie calme (3%)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475467]">Icônes :</span>
                <span className="font-semibold text-[#0B1730]">Monochromes sobres</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475467]">Ton :</span>
                <span className="font-semibold text-[#0B1730]">Serein, épuré, discret</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className={`w-full mt-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition ${
              activeVariant === 'A'
                ? 'bg-[#0B1730] text-white'
                : 'bg-[#F7F8FA] text-[#0B1730] hover:bg-slate-200'
            }`}
          >
            {activeVariant === 'A' ? 'Variante actuellement affichée' : 'Activer la Variante A'}
          </button>
        </div>

        {/* VARIANTE B : COMMERCE (CHOISIE PAR L'UTILISATEUR) */}
        <div
          onClick={() => onSelectVariant('B')}
          className={`cursor-pointer rounded-2xl p-5 border-2 transition-all flex flex-col justify-between relative overflow-hidden ${
            activeVariant === 'B'
              ? 'bg-gradient-to-b from-white via-white to-emerald-50/30 border-[#218653] shadow-md ring-2 ring-[#218653]/20'
              : 'bg-white border-[#E9EDF2] hover:border-slate-300 shadow-xs'
          }`}
        >
          {/* Liseré lumineux */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#39D6D0] via-[#218653] to-[#0B79D0]" />

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#218653] uppercase tracking-wider">Variante B</span>
              <span className="flex items-center gap-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#218653] to-teal-700 px-2 py-0.5 rounded-full shadow-2xs">
                <Check className="w-3 h-3" /> Choix Validé
              </span>
            </div>

            <h3 className="text-base font-black text-[#0B1730]">
              FERTY PRO COMMERCE (CHIC & FILIGRANE)
            </h3>

            <p className="text-xs text-[#475467] leading-relaxed">
              La formule préférée : chaleureuse et marchande, enrichie d'images en filigrane (boutique, pièces, tissage africain) et de touches lumineuses en dégradé pour un rendu chic et anti-terne.
            </p>

            {/* Fiche technique */}
            <div className="space-y-1.5 pt-2 border-t border-[#E9EDF2] text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#475467]">Fond & Filigrane :</span>
                <span className="font-semibold text-[#0B1730]">Blanc + Filigrane commerce & tissage</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475467]">Touches lumineuses :</span>
                <span className="font-semibold text-[#218653]">Auras turquoise & émeraude chic</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475467]">Bouton vente :</span>
                <span className="font-semibold text-[#0B1730]">Turquoise tactile & reflet biseauté</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475467]">Icônes :</span>
                <span className="font-semibold text-[#0B1730]">Colorées par fonction (Bleu/Orange/Violet/Vert)</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="w-full mt-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition bg-gradient-to-r from-[#218653] to-teal-700 text-white shadow-xs"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Variante active choisie</span>
          </button>
        </div>

        {/* VARIANTE C : SIGNATURE (DIRECTION RECOMMANDÉE) */}
        <div
          onClick={() => onSelectVariant('C')}
          className={`cursor-pointer rounded-2xl p-5 border-2 transition-all flex flex-col justify-between relative overflow-hidden ${
            activeVariant === 'C'
              ? 'bg-[#F7F8FA] border-[#39D6D0] shadow-md ring-2 ring-[#39D6D0]/20'
              : 'bg-white border-[#39D6D0]/60 hover:border-[#39D6D0] shadow-xs'
          }`}
        >
          {/* Ruban Privilégiée */}
          <div className="absolute top-0 right-0 bg-[#39D6D0] text-[#0B1730] font-black text-[9px] uppercase px-3 py-1 rounded-bl-xl tracking-wider">
            Recommandée
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0B1730] uppercase tracking-wider">Variante C</span>
              {activeVariant === 'C' && (
                <span className="flex items-center gap-1 text-[11px] font-bold text-[#0B1730] bg-[#39D6D0] px-2 py-0.5 rounded-full">
                  <Check className="w-3 h-3" /> Active
                </span>
              )}
            </div>

            <h3 className="text-base font-black text-[#0B1730] flex items-center gap-1.5">
              <span>FERTY PRO SIGNATURE</span>
            </h3>

            <p className="text-xs text-[#475467] leading-relaxed">
              La direction idéale : équilibre parfait entre pureté moderne et tissage africain subtil (3.5% opacité). Cartes blanches élégantes et bouton central « + » turquoise.
            </p>

            {/* Fiche technique */}
            <div className="space-y-1.5 pt-2 border-t border-[#E9EDF2] text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#475467]">Fond & Surfaces :</span>
                <span className="font-semibold text-[#0B1730]">Blanc cassé + Cartes blanches</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475467]">Filigrane :</span>
                <span className="font-semibold text-[#0B1730]">Tissage africain & F (3.5%)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475467]">Palette :</span>
                <span className="font-semibold text-[#0B1730]">Bleu nuit, Turquoise, accents nobles</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475467]">Ton :</span>
                <span className="font-semibold text-[#0B1730]">Fintech moderne & identité forte</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className={`w-full mt-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition ${
              activeVariant === 'C'
                ? 'bg-[#39D6D0] text-[#0B1730]'
                : 'bg-[#0B1730] text-white hover:bg-slate-800'
            }`}
          >
            {activeVariant === 'C' ? 'Variante actuellement affichée' : 'Activer la Variante C (Recommandée)'}
          </button>
        </div>
      </div>

      {/* Tableau comparatif récapitulatif */}
      <div className="bg-white border border-[#E9EDF2] rounded-2xl p-5 shadow-xs overflow-x-auto">
        <h4 className="text-xs font-bold text-[#0B1730] uppercase tracking-wider mb-3">
          Tableau comparatif des 3 propositions
        </h4>
        <table className="w-full text-xs text-left divide-y divide-[#E9EDF2]">
          <thead>
            <tr className="text-[#475467] font-semibold">
              <th className="py-2 pr-4">Critère</th>
              <th className="py-2 px-3">Variante A (Élégance)</th>
              <th className="py-2 px-3">Variante B (Commerce)</th>
              <th className="py-2 pl-3 text-[#0B1730] font-bold">Variante C (Signature)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9EDF2] text-[#475467]">
            <tr>
              <td className="py-2.5 pr-4 font-semibold text-[#0B1730]">Fond principal</td>
              <td className="py-2.5 px-3">Blanc cassé (#F7F8FA)</td>
              <td className="py-2.5 px-3">Blanc franc (#FFFFFF)</td>
              <td className="py-2.5 pl-3 font-semibold text-[#0B1730]">Blanc cassé (#F7F8FA)</td>
            </tr>
            <tr>
              <td className="py-2.5 pr-4 font-semibold text-[#0B1730]">Fonds de cartes</td>
              <td className="py-2.5 px-3">Blanches pures</td>
              <td className="py-2.5 px-3">Pastels doux différenciés</td>
              <td className="py-2.5 pl-3 font-semibold text-[#0B1730]">Blanches + micro-relief</td>
            </tr>
            <tr>
              <td className="py-2.5 pr-4 font-semibold text-[#0B1730]">Filigrane décoratif</td>
              <td className="py-2.5 px-3">Grille géométrique 3%</td>
              <td className="py-2.5 px-3">Aucun (épuré)</td>
              <td className="py-2.5 pl-3 font-semibold text-[#0B1730]">Tissage africain & F (3.5%)</td>
            </tr>
            <tr>
              <td className="py-2.5 pr-4 font-semibold text-[#0B1730]">Icônes raccourcis</td>
              <td className="py-2.5 px-3">Monochromes calmes</td>
              <td className="py-2.5 px-3">Colorées vives par domaine</td>
              <td className="py-2.5 pl-3 font-semibold text-[#0B1730]">Palette harmonieuse & soignée</td>
            </tr>
            <tr>
              <td className="py-2.5 pr-4 font-semibold text-[#0B1730]">Usage du turquoise</td>
              <td className="py-2.5 px-3">Très restreint</td>
              <td className="py-2.5 px-3">Grand bouton vente vive</td>
              <td className="py-2.5 pl-3 font-semibold text-[#0B1730]">Bouton vente + Bouton central « + »</td>
            </tr>
            <tr>
              <td className="py-2.5 pr-4 font-semibold text-[#0B1730]">Profil commerçant</td>
              <td className="py-2.5 px-3">Boutique haut de gamme, prêt-à-porter</td>
              <td className="py-2.5 px-3">Épicerie, quincaillerie, marché</td>
              <td className="py-2.5 pl-3 font-semibold text-[#0B1730]">Universel, moderne & valorisant</td>
            </tr>
          </tbody>
        </table>
      </div>

      {onClose && (
        <div className="text-center">
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-[#0B1730] text-white font-bold text-xs rounded-xl shadow-xs"
          >
            Retour à l'application avec la Variante {activeVariant}
          </button>
        </div>
      )}
    </div>
  );
};
