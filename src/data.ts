import { Boutique, Customer, Product, StoreSettings, Supplier, Sale, Expense } from './types';

export const BRAND_COLORS = {
  navy: '#0B1730',          // Bleu nuit : identité de marque, titres et textes importants
  turquoise: '#39D6D0',     // Turquoise : actions principales et éléments actifs
  white: '#FFFFFF',         // Blanc : fond principal
  offWhite: '#F7F8FA',      // Blanc cassé : fonds raffinés & surfaces douces
  lightGray: '#E9EDF2',     // Gris clair : séparations & bordures très discrètes
  darkGray: '#475467',      // Gris foncé : textes secondaires
  green: '#218653',         // Vert : confirmations et ventes réussies
  orange: '#D9822B',        // Orange : alertes et stocks faibles
  blueSecondary: '#0B79D0', // Bleu secondaire : produits et informations
  purpleAccent: '#6366F1',  // Violet discret : catégories et enrichissements
  red: '#D64545',           // Rouge : erreurs et actions destructrices
  border: '#E9EDF2'         // Bordures subtiles FERTY Pro
};

// Aucune donnée ou compte de démonstration n'est pré-chargé en production.
// Les données proviennent de Supabase (PostgreSQL + RLS) après connexion.
export const INITIAL_BOUTIQUES: Boutique[] = [];
export const INITIAL_CUSTOMERS: Customer[] = [];
export const INITIAL_SUPPLIERS: Supplier[] = [];
export const INITIAL_PRODUCTS: Product[] = [];
export const INITIAL_SALES: Sale[] = [];
export const INITIAL_EXPENSES: Expense[] = [];

export const INITIAL_SETTINGS: StoreSettings = {
  storeName: 'Ma Boutique FERTY',
  slogan: 'Le commerce, en toute simplicité.',
  city: 'Yaoundé, Cameroun',
  phone: '',
  taxRatePercent: 0.0,
  currency: 'FCFA',
  receiptHeader: 'FERTY COMMERCE\nMerci de votre confiance',
  receiptFooter: 'Merci pour votre visite !\nFERTY — Le commerce, en toute simplicité.'
};

export function formatFCFA(amount: number): string {
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0
  }).format(amount) + ' FCFA';
}
