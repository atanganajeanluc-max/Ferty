# Ferty
Caisse, stocks et dettes pour commerces.

## Lancer
    npm ci
    npm run dev

## Mettre en ligne
1. Supabase : exécuter `migrations/001_supabase_schema_rls.sql` puis `002_restrict_financial_writes.sql`.
2. Render : New > Blueprint, choisir ce dépôt, remplir les variables (voir `.env.example`).
3. Vérifier `/api/health`.

Garder une seule instance : les sessions sont en mémoire.
