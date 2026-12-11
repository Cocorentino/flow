# Vérifications de la livraison

Résultats exécutés sur le PC Windows pendant la session du 6 au 7 novembre 2026. Aucun compte ni appareil personnel n’a été utilisé pour les données de test.

| Vérification | Résultat | Portée |
|---|---|---|
| TypeScript et build Vite | Réussis | Application web compilée et précache généré |
| Vitest | 38 tests réussis, 4 fichiers | Métier, données, reprise après interruption, conflits, API HTTP et règles PostgreSQL |
| Playwright / Chromium | 19 tests réussis | Parcours utilisateur, sous-tâches par jour, stockage, hors ligne, partage familial, récupération et conflits |
| axe WCAG A/AA | Aucun problème détecté sur les écrans contrôlés | Tableau de bord clair/sombre, formulaire d’habitude et récupération sur mobile ; pas une certification globale |
| C portable / MSVC | 56 assertions réussies, compilation `/W4 /WX` | File persistante, reprise, déduplication, erreurs, temporisation et débordement d’horloge |
| Décodeur C / MSVC et AddressSanitizer | 1 045 assertions réussies et 1 000 mutations exécutées sans erreur mémoire détectée | JSON strict, UTF-8, bornes, tableaux, météo, accusés de réception ; chaque préfixe tronqué d’un snapshot est aussi testé |
| Contrat SQL → C | Réussi, réponse de 12 éléments décodée | La fixture est générée par `tests/server.test.ts` depuis les migrations de production |
| Boucle réseau C | Compilation objet `/W4 /WX` réussie | Vérification de compilation PC ; fonctions matérielles non liées, boucle non exécutée sur carte |
| Deno | Vérification réussie | Types et résolution des dépendances de la fonction Edge, verrouillage fourni |
| Lanceur Windows | Démarrage et réutilisation vérifiés | Serveur limité à `127.0.0.1`, version compilée disponible sans Vite |

## Ce que les tests navigateur couvrent

- Création, édition, suppression et persistance des habitudes.
- Tâches, sous-tâches et historique ; recettes personnelles et favoris.
- Menu flexible, génération des courses, achats et inventaire.
- Carnet et traitement facultatifs ; exclusion des données privées dans l’export par défaut, puis import validé.
- Rechargement sans réseau après mise en cache et enregistrement hors ligne.
- Navigation complète sans débordement aux formats 1440 × 1000, 430 × 932 et 820 × 1180, captures claires/sombres.
- Aperçu interactif de l’écran 480 × 272 ; conservation du minuteur en changeant d’écran.
- Deux comptes : proposition de tâche, acceptation et révocation.
- Deux navigateurs du même compte : modifications hors ligne et choix explicite lors d’un conflit.
- Recette proposée depuis une interface mobile, relecture, interruption après copie personnelle, reprise sans doublon, puis repas et ingrédients dans les courses.
- Récupération du compte : demande générique, lien expiré refusé, retour valide, rechargement, confirmation, conservation des espaces du mot de passe et reconnexion.
- Sous-tâches cochées à deux dates différentes, réorganisation des lignes et historique indépendant de chaque occurrence.

Les cinq essais de `cloud.spec.ts` utilisent le véritable client Supabase et les migrations SQL de production exécutées dans PGlite, avec rôles PostgreSQL et règles RLS. Un adaptateur HTTP local remplace le service hébergé et fournit des sessions fictives. L’envoi des e-mails, la confirmation d’adresse et Supabase hébergé ne sont donc pas validés par ces essais.

## Reproduire

Avec Node.js 24 et pnpm 11.25.0 :

```powershell
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm build
pnpm test
pnpm test:e2e
pnpm check:edge
powershell -ExecutionPolicy Bypass -File scripts/test-firmware.ps1
powershell -ExecutionPolicy Bypass -File scripts/test-decoder-asan.ps1
```

Playwright démarre le serveur autonome avec ses en-têtes, ou réutilise celui déjà disponible. `FLOW_TEST_URL` peut choisir un autre port local. Les essais cloud emploient temporairement les ports 54329 et 54330. Les scripts C nécessitent Visual Studio Build Tools 2019, et le dernier nécessite son composant AddressSanitizer ; l’alternative CMake est décrite dans le README.

Le build contient des avertissements de commentaires d’optimisation dans Zod et un segment cloud vide lorsque le cloud n’est pas configuré. Ils n’empêchent pas la compilation. Le code Supabase est présent dans un build configuré ; il est exercé dans les essais d’intégration locaux.

## Limites

Pas de tests physiques sur iPhone, iPad ou STM32. Les formats mobiles ont été exécutés dans Chromium, pas dans Safari. TouchGFX et les adaptateurs BSP/TLS ne sont pas compilés contre les outils ST. Aucun site public ni service Supabase n’a été déployé. Les détails figurent dans `ETAT_LIVRAISON.md` et `../firmware/README.md`.
