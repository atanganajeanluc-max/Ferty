/**
 * FERTY - Tests de Sécurité Étape 1 : Authentification, Multi-Boutiques & Mode Hors-Ligne
 *
 * Vérifie :
 * 1. Refus strict de connexion hors-ligne avant toute première connexion en ligne sur l'appareil.
 * 2. Aucun PIN en clair stocké localement après enrôlement PBKDF2-SHA256 (100 000 itérations).
 * 3. Vérification hors-ligne réussie avec le bon PIN, rejetée avec un mauvais PIN, révoquée si compte bloqué.
 * 4. Isolation stricte du cache local entre deux boutiques/tenants sur le même appareil.
 * 5. Absence totale de comptes ou PIN de démonstration dans userAuthStore et data.ts.
 * 6. Contrôles HTTP réels sur server.ts (/api/auth/login, /api/auth/me, /api/users/employees, /api/boutiques).
 */

import http from 'http';
import app, { isCorsOriginAllowed, parseExactOrigin } from '../server';
import {
  enrollDeviceOfflineCredential,
  verifyDeviceOfflineLogin,
  revokeDeviceOfflineCredential,
  switchDeviceTenantCache
} from '../src/services/offlineDeviceAuthService';
import {
  loadUsersFromStore,
  hasActiveDemoAccounts
} from '../src/services/userAuthStore';
import {
  INITIAL_BOUTIQUES,
  INITIAL_CUSTOMERS,
  INITIAL_EXPENSES,
  INITIAL_PRODUCTS,
  INITIAL_SALES,
  INITIAL_SUPPLIERS
} from '../src/data';
import { AppUser } from '../src/types';

let passed = 0;
let failed = 0;

function assert(cond: boolean, desc: string) {
  if (cond) {
    console.log(`  ✓ PASS: ${desc}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${desc}`);
    failed++;
  }
}

// Simuler localStorage dans Node pour tester la logique exacte du navigateur
const memoryMap = new Map<string, string>();
const mockStorage: Storage = {
  get length() {
    return memoryMap.size;
  },
  clear() {
    memoryMap.clear();
  },
  getItem(key: string) {
    return memoryMap.has(key) ? memoryMap.get(key)! : null;
  },
  key(index: number) {
    return Array.from(memoryMap.keys())[index] ?? null;
  },
  removeItem(key: string) {
    memoryMap.delete(key);
  },
  setItem(key: string, value: string) {
    memoryMap.set(key, String(value));
  }
};
(globalThis as any).localStorage = mockStorage;

async function httpRequest(
  baseUrl: string,
  method: string,
  urlPath: string,
  body?: any,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: any }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch (_) {}
  return { status: res.status, json };
}

async function runTests() {
  console.log('================================================================');
  console.log('FERTY ÉTAPE 1 - TESTS AUTHENTIFICATION, ISOLATION & HORS-LIGNE');
  console.log('================================================================\n');

  // BLOC 1 : Zéro données ou comptes de démo
  console.log('--- BLOC 1 : Suppression des données et comptes de démonstration ---');
  const storedUsers = loadUsersFromStore();
  assert(Array.isArray(storedUsers) && storedUsers.length === 0, '1. loadUsersFromStore() retourne [] sans créer de fichier ou compte démo');
  assert(hasActiveDemoAccounts(storedUsers) === false, '2. Aucun compte de démonstration actif au démarrage');
  assert(
    INITIAL_BOUTIQUES.length === 0 &&
      INITIAL_PRODUCTS.length === 0 &&
      INITIAL_CUSTOMERS.length === 0 &&
      INITIAL_SALES.length === 0 &&
      INITIAL_EXPENSES.length === 0 &&
      INITIAL_SUPPLIERS.length === 0,
    '3. src/data.ts ne contient plus aucune donnée commerciale de démonstration'
  );

  // BLOC 2 : Mode hors-ligne refusé avant première connexion en ligne
  console.log('\n--- BLOC 2 : Verrou hors-ligne avant première connexion en ligne ---');
  mockStorage.clear();
  const coldOffline = await verifyDeviceOfflineLogin('proprio_douala', '4829');
  assert(
    coldOffline.ok === false && coldOffline.reason === 'NO_ONLINE_ENROLLMENT',
    '4. Connexion hors-ligne refusée sur un appareil vierge sans connexion en ligne préalable'
  );

  // BLOC 3 : Enrôlement après connexion en ligne (aucun PIN en clair)
  console.log('\n--- BLOC 3 : Enrôlement PBKDF2-SHA256 sans stockage du PIN en clair ---');
  const chosenPin = '839412';
  const ownerBoutiqueA: AppUser = {
    id: 'usr-a-001',
    username: 'koffi_owner',
    fullName: 'Koffi Mbarga',
    role: 'GERANT',
    phone: '+237 677 88 99 00',
    email: 'koffi@commerce-a.cm',
    boutiqueIds: ['btk-a-1'],
    accountId: 'tenant-a',
    isBlocked: false
  };

  await enrollDeviceOfflineCredential(ownerBoutiqueA, chosenPin);
  const rawEnrolledStorage = mockStorage.getItem('ferty_device_enrolled_users') || '';
  assert(rawEnrolledStorage.length > 0, '5. Empreinte d’appareil enregistrée après connexion en ligne');
  assert(!rawEnrolledStorage.includes(chosenPin), '6. Le PIN choisi n’est JAMAIS stocké en clair dans localStorage');
  assert(rawEnrolledStorage.includes('verifierHex') && rawEnrolledStorage.includes('saltHex'), '7. Vérificateur PBKDF2 salé présent');

  const offlineByUsername = await verifyDeviceOfflineLogin('koffi_owner', chosenPin);
  assert(offlineByUsername.ok === true && offlineByUsername.user.id === 'usr-a-001', '8. Déverrouillage hors-ligne réussi par identifiant avec le bon PIN');

  const offlineByPhone = await verifyDeviceOfflineLogin('677889900', chosenPin);
  assert(offlineByPhone.ok === true && offlineByPhone.tenantId === 'tenant-a', '9. Déverrouillage hors-ligne réussi par numéro de téléphone camerounais');

  const offlineWrongPin = await verifyDeviceOfflineLogin('koffi_owner', '1234');
  assert(offlineWrongPin.ok === false && offlineWrongPin.reason === 'INVALID_PIN', '10. Mauvais PIN rejeté hors-ligne');

  const offlineUnknownUser = await verifyDeviceOfflineLogin('inconnu_b', chosenPin);
  assert(offlineUnknownUser.ok === false && offlineUnknownUser.reason === 'NOT_ENROLLED', '11. Utilisateur non connecté en ligne sur cet appareil rejeté');

  // BLOC 4 : Isolation stricte entre deux boutiques sur le même appareil
  console.log('\n--- BLOC 4 : Isolation du cache local entre deux boutiques ---');
  switchDeviceTenantCache('tenant-a');
  mockStorage.setItem('ferty_products', JSON.stringify([{ id: 'prod-a', name: 'Savon Boutique A' }]));
  mockStorage.setItem('ferty_sales', JSON.stringify([{ id: 'sale-a', finalTotal: 5000 }]));
  mockStorage.setItem('ferty_customers', JSON.stringify([{ id: 'cust-a', name: 'Client A' }]));

  const switched = switchDeviceTenantCache('tenant-b');
  assert(switched === true, '12. Changement de boutique/tenant détecté');
  assert(
    mockStorage.getItem('ferty_products') === null &&
      mockStorage.getItem('ferty_sales') === null &&
      mockStorage.getItem('ferty_customers') === null,
    '13. Données locales de la boutique A intégralement purgées lors du passage à la boutique B'
  );

  // Révocation immédiate si compte bloqué côté serveur
  revokeDeviceOfflineCredential('usr-a-001');
  const revokedOffline = await verifyDeviceOfflineLogin('koffi_owner', chosenPin);
  assert(revokedOffline.ok === false, '14. Compte révoqué/bloqué ne peut plus se connecter hors-ligne');

  // BLOC 5 : Contrôles HTTP réels sur server.ts
  console.log('\n--- BLOC 5 : Contrôles HTTP réels sur les routes d’authentification server.ts ---');
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const adminDemoLogin = await httpRequest(baseUrl, 'POST', '/api/auth/login', {
      identifier: 'ferty_admin',
      pin: 'admin2026'
    });
    assert(adminDemoLogin.status === 401, '15. Le mot de passe codé en dur admin2026 est catégoriquement rejeté (401)');

    const adminPortalDemo = await httpRequest(baseUrl, 'POST', '/api/admin/login', {
      username: 'ferty_admin',
      password: 'admin2026'
    });
    assert(adminPortalDemo.status === 401, '16. /api/admin/login rejette admin2026 (401)');

    const unauthMe = await httpRequest(baseUrl, 'GET', '/api/auth/me');
    assert(unauthMe.status === 401, '17. /api/auth/me exige un jeton Bearer valide (401)');

    const unauthEmp = await httpRequest(baseUrl, 'POST', '/api/users/employees', {
      fullName: 'Test Caissier',
      username: 'caisse_test',
      pin: '4829'
    });
    assert(unauthEmp.status === 401, '18. /api/users/employees interdit sans authentification propriétaire (401)');

    const unauthBtk = await httpRequest(baseUrl, 'POST', '/api/boutiques', {
      name: 'Boutique Piratée'
    });
    assert(unauthBtk.status === 401, '19. /api/boutiques interdit sans authentification propriétaire (401)');

    const devOrigin = 'https://ais-dev-onhsoa6f6hvznsvmymdr5y-114942385371.europe-west2.run.app';
    const corsDevRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: devOrigin }
    });
    assert(
      corsDevRes.status === 200 && corsDevRes.headers.get('access-control-allow-origin') === devOrigin,
      '20. CORS autorise exactement l’origine AI Studio dev (ais-dev-...)'
    );

    const realSocketRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: `http://127.0.0.1:${address.port}` }
    });
    assert(
      realSocketRes.status === 200 &&
        realSocketRes.headers.get('access-control-allow-origin') === `http://127.0.0.1:${address.port}`,
      '21. CORS autorise la même origine réelle liée au port TCP effectif du serveur'
    );

    const spoofedRes = await fetch(`${baseUrl}/api/health`, {
      headers: {
        Origin: 'https://spoofed.example.cm',
        'X-Forwarded-Host': 'spoofed.example.cm',
        Host: 'spoofed.example.cm'
      }
    });
    assert(
      spoofedRes.status === 200 && spoofedRes.headers.get('access-control-allow-origin') === null,
      '22. CORS ignore les en-têtes falsifiables (Host / X-Forwarded-Host) et rejette une origine usurpée'
    );

    const lookalikeFertyRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil-ferty.run.app' }
    });
    assert(
      lookalikeFertyRes.status === 200 &&
        lookalikeFertyRes.headers.get('access-control-allow-origin') === null &&
        parseExactOrigin('https://*.run.app') === null &&
        isCorsOriginAllowed('https://anything-ferty.com') === false &&
        isCorsOriginAllowed('https://other-app.run.app') === false,
      '23. CORS rejette tout joker (*.run.app) et tout domaine contenant seulement "ferty" ou "run.app"'
    );

    const blockedPaths = [
      '/FERTY_CODE_SOURCE_COMPLET.txt',
      '/ferty-source-code.zip',
      '/audit',
      '/ferty.apk'
    ];
    const blockedResults = await Promise.all(
      blockedPaths.map(async p => {
        const res = await fetch(`${baseUrl}${p}`);
        const text = await res.text();
        return { path: p, status: res.status, text, disp: res.headers.get('content-disposition') };
      })
    );
    assert(
      blockedResults.every(r => r.status === 404 && r.text.includes('404') && !r.disp),
      '24. Tous les chemins /FERTY_CODE_SOURCE_COMPLET.txt, /ferty-source-code.zip, /audit et /ferty.apk renvoient 404 Introuvable'
    );

    const healthRes = await httpRequest(baseUrl, 'GET', '/api/health');
    const healthChecks = healthRes.json?.checks;
    const expectedSecretKeys = [
      'SUPABASE_URL',
      'VITE_SUPABASE_URL',
      'SUPABASE_ANON_KEY',
      'VITE_SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'DATABASE_URL',
      'ALLOWED_ORIGINS',
      'FERTY_ADMIN_PASSWORD',
      'MOMO_WEBHOOK_SECRET',
      'FERTY_ED25519_PRIVATE_KEY'
    ];
    const allSecretValuesOuiNon =
      healthChecks &&
      healthChecks.secrets &&
      expectedSecretKeys.every(
        k => healthChecks.secrets[k] === 'oui' || healthChecks.secrets[k] === 'non'
      );
    assert(
      healthRes.status === 200 &&
        healthRes.json?.status === 'healthy' &&
        Boolean(allSecretValuesOuiNon) &&
        (healthChecks?.clePubliqueEd25519CorrespondCryptoKeys === 'oui' ||
          healthChecks?.clePubliqueEd25519CorrespondCryptoKeys === 'non'),
      '25. /api/health expose uniquement des contrôles oui/non pour les 10 secrets et la comparaison de clé publique Ed25519'
    );
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }

  console.log('\n================================================================');
  console.log(`RÉSULTAT ÉTAPE 1 : ${passed} RÉUSSIS, ${failed} ÉCHECS`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Erreur fatale suite auth_offline_device:', err);
  process.exit(1);
});
