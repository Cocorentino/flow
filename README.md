# Flow

**Your life. Your rhythm.**

Flow est une PWA personnelle en français, pensée pour rester entièrement utilisable sans Internet et se
synchroniser automatiquement dès qu’une connexion revient.

Application : <https://cocorentino.github.io/flow/>

## Ce que Flow réunit

- Aujourd’hui : progression, petite énergie et minuteur de cinq minutes.
- Routines : habitudes personnalisables, horaires, historique et aperçu hebdomadaire.
- Repas : recettes, favoris, placard et menu flexible.
- Courses : génération depuis le menu, regroupement, inventaire et dates limites.
- Tâches : priorités, répétitions et sous-tâches quotidiennes indépendantes.
- Pour moi : humeur, carnet, activités et traitement facultatif conservé uniquement en local.
- Famille : invitations privées et permissions précises pour les suggestions.
- Réglages : thèmes, rappels, import/export, sauvegardes, récupération de compte et écran STM32.

## Offline-first et synchronisation

Chaque modification est d’abord écrite dans IndexedDB. Pour un compte connecté, une opération durable est
placée dans la file d’attente locale puis ajoutée à `flow_sync_events` dès que le réseau est disponible.

- Le journal cloud est immuable : le navigateur peut lire et ajouter, jamais modifier ni supprimer.
- RLS limite chaque requête à `auth.uid()` ; aucune donnée d’un autre compte n’est lisible.
- Les identifiants d’événements rendent les reprises idempotentes après une coupure.
- Une horloge logique et un départage déterministe font converger les appareils.
- Supabase Realtime déclenche une reprise immédiate ; une vérification périodique reste active en secours.
- Les données de traitement (`health`) ne quittent jamais l’appareil.

Le stockage local historique `maribor-flow-v1` est volontairement conservé pour ne perdre aucune donnée lors
du renommage. Les exports Flow continuent aussi d’accepter les sauvegardes de l’ancienne marque.

## Développement

Prérequis : Node.js 24 et pnpm 11.25.0.

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Vérifications complètes :

```powershell
pnpm test
pnpm build:cloud
pnpm test:e2e
pnpm check:edge
```

## Déploiement

La branche `main` est déployée par GitHub Actions sur GitHub Pages. La configuration frontend contient
uniquement l’URL Supabase et une clé `publishable`, conçues pour être publiques ; les autorisations réelles
sont appliquées par les grants PostgreSQL et les politiques RLS.

Les migrations sont dans `supabase/migrations`. La fonction Edge `device` utilise un jeton distinct, limité,
révocable et vérifié par l’application elle-même ; aucune clé d’administration n’est intégrée au client.

## Organisation

| Dossier                       | Contenu                                                    |
| ----------------------------- | ---------------------------------------------------------- |
| `src/domain`                  | Modèles validés, dates, routines, repas et sauvegardes     |
| `src/data`                    | IndexedDB, file d’attente et adaptateur Supabase           |
| `src/pages`, `src/components` | Interface React responsive et accessible                   |
| `supabase/migrations`         | RLS, journal événementiel, famille et projection STM32     |
| `supabase/functions/device`   | Adaptateur Edge pour l’écran de bureau                     |
| `api/device.ts`               | Validation HTTP de l’API STM32                             |
| `firmware`                    | Cœur C portable, TouchGFX et tests                         |
| `tests`                       | Tests métier, PostgreSQL, navigateur, PWA et accessibilité |
| `docs`                        | Architecture détaillée et intégration matérielle           |

## Confidentialité

Le mode local ne nécessite aucun compte. Les exports JSON ne sont pas chiffrés : ils doivent être conservés
dans un emplacement privé. Un compte connecté garde également un cache hors ligne distinct sur chaque
appareil.
