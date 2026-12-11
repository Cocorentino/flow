# Installation et déploiement

## 1. Choix d’hébergement

Les offres suivantes ont été consultées le 6 novembre 2026. Les quotas peuvent évoluer : les vérifier avant d’activer un service.

| Solution | Évaluation pour Maribor Flow |
|---|---|
| Supabase Free | Choisie pour Postgres, Auth, règles par utilisateur et fonctions Edge. Offre affichée : 500 Mo de base, 5 Go de trafic sortant, 50 000 utilisateurs actifs mensuels, deux projets actifs. Mise en pause après une semaine d’inactivité ; pas de sauvegarde quotidienne garantie par le plan gratuit. [Tarifs](https://supabase.com/pricing) |
| Firebase Spark | Auth et Firestore adaptés à une application personnelle ; Firestore fournit notamment 50 000 lectures et 20 000 écritures quotidiennes gratuites. L’API serveur personnalisée via Cloud Functions nécessite le plan Blaze avec facturation activée. Cela complique la contrainte de ne pas activer de paiement. [Offres](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans), [tarifs par produit](https://firebase.google.com/pricing) |
| Cloudflare Pages | Recommandé pour les fichiers statiques : HTTPS et sous-domaine fourni, sans acheter de domaine. Le plan gratuit autorise notamment 500 builds mensuels et 20 000 fichiers par site. Vérifier les limites applicables au compte. [Limites officielles](https://developers.cloudflare.com/pages/platform/limits/) |
| Mode local actuel | Aucun compte cloud nécessaire ; pas de synchronisation interappareils ni de partage famille. |

La météo utilise Open-Meteo, avec attribution dans l’application : accès gratuit non commercial, quotas affichés de 600 appels/minute et 10 000/jour. Le cache de quinze minutes réduit les requêtes. [Conditions et quotas](https://open-meteo.com/en/pricing).

La gratuité n’est pas une garantie de disponibilité ou de sauvegarde. Aucun plan payant n’a été activé. Un budget Supabase Pro, un fournisseur SMTP, un domaine ou d’autres services doivent faire l’objet d’une décision séparée.

## 2. Préparer un projet Supabase dédié

1. Créer soi-même un projet **Free**, idéalement dans une région européenne. Conserver son mot de passe de base dans un gestionnaire de mots de passe.
2. Dans le SQL Editor, exécuter les cinq fichiers de `supabase/migrations/` dans l’ordre numérique **001 à 005**. Les deux premiers sont destinés à un projet neuf, pas à une base existante contenant des objets homonymes. Pour une installation Maribor Flow 1.0 existante, suivre [la mise à jour 1.1](VERSION_1_1.md) et appliquer uniquement 003 à 005 après sauvegarde.
3. Dans Authentication, activer l’authentification e-mail/mot de passe et la confirmation des adresses. Régler un mot de passe minimum de 12 caractères, comme le formulaire. Configurer l’URL du site et les URL de redirection autorisées, dont `https://VOTRE_SITE/?reset-password=1` pour la récupération. Le lien reçu doit retourner sur cette adresse avec la session de récupération fournie par Supabase. [Parcours officiel](https://supabase.com/docs/guides/auth/passwords).
4. Le serveur SMTP de démonstration Supabase n’envoie qu’aux adresses autorisées de l’équipe et est fortement limité. Pour un vrai compte familial, configurer un SMTP approprié ou créer explicitement les comptes de test depuis la console. Ne pas ajouter votre mère à l’équipe administratrice du projet pour contourner cette limite. [Documentation SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
5. Copier `.env.example` vers `.env.local`. Renseigner uniquement l’URL publique du projet et sa clé publique `anon` ou publishable compatible. **Aucune clé `service_role`, secret JWT, mot de passe SQL ou clé SMTP dans une variable `VITE_`.**

```dotenv
VITE_SUPABASE_URL=https://VOTRE_PROJET.supabase.co
VITE_SUPABASE_ANON_KEY=VOTRE_CLE_PUBLIQUE
```

6. Exécuter `pnpm check:deployment`, puis recompiler avec `pnpm build:cloud`. Cette commande refuse une configuration absente ou incomplète, une adresse de production non HTTPS, une clé secrète ou de session et les variables `VITE_` non prévues. Elle n’affiche pas les valeurs refusées. Le contrôle porte sur le format de la configuration, pas sur la validité cryptographique de la clé ni sur la disponibilité du service. Les variables Vite sont intégrées au build : modifier le fichier sans recompiler ne configure pas un build existant. `pnpm build` reste disponible pour une version locale sans configuration cloud et applique aussi la validation si des paramètres sont présents.
7. Ouvrir Réglages, créer le compte, confirmer l’adresse si nécessaire, puis se connecter. Le compte dispose initialement d’un espace distinct ; le bouton **Copier les données du mode local vers ce compte** importe explicitement les données utiles. Le traitement est exclu de cette copie.
8. Vérifier une routine sur un deuxième navigateur/appareil, y compris après une coupure réseau et un conflit volontaire. Cette vérification avec Supabase réel reste à réaliser.

Le client appelle des fonctions SQL avec le jeton du compte ; les règles restent appliquées côté serveur. Les tables privées ne sont jamais lisibles par les autres comptes.

## 3. Héberger l’application en HTTPS

1. Construire l’application avec `pnpm build:cloud` après configuration du cloud. Le refus de cette commande tant que Supabase n’est pas configuré est attendu : il évite de publier par erreur une version sans synchronisation.
2. Créer un projet Pages et transférer **le contenu de `dist/` uniquement**, ou connecter un dépôt privé après revue. Ne pas publier le dossier complet, les sauvegardes, les captures contenant vos données ou des fichiers de configuration privés.
3. Avec l’intégration Git : commande de build `pnpm build:cloud`, dossier de sortie `dist`, Node.js 24, mêmes variables publiques dans la configuration du build.
4. Les en-têtes de sécurité sont dans `public/_headers`, recopiés dans `dist/`. Sur un autre hébergeur, traduire ces règles dans sa configuration ; `_headers` n’est pas un standard universel.
5. Ajouter l’URL HTTPS finale aux URL autorisées de Supabase. Sur un domaine Supabase personnalisé, adapter aussi la directive `connect-src`.
6. Vérifier manifest, icônes, service worker, mode avion, connexion, déconnexion et restauration d’un export.

**iPhone/iPad :** Safari → Partager → Sur l’écran d’accueil. **Windows :** icône d’installation dans Edge/Chrome. `localhost` fonctionne sur le PC ; une simple adresse LAN HTTP n’est pas suffisante pour installer correctement la PWA sur l’iPhone. Utiliser l’hébergement HTTPS pour plusieurs appareils.

Les nouvelles versions sont précachées sans remplacer immédiatement l’application ouverte. Une bannière propose l’activation ; les anciennes ressources sont nettoyées à l’activation du nouveau service worker.

Les clés publiques acceptées sont les clés `sb_publishable_…` et les anciens JWT dont le rôle est `anon`. Les clés secrètes et `service_role` sont réservées au serveur. Références vérifiées le 7 novembre 2026 : [types de clés Supabase](https://supabase.com/docs/guides/getting-started/api-keys) et [variables exposées par Vite](https://vite.dev/guide/env-and-mode). Les fichiers `.env.*` sont exclus de Git, à l’exception du modèle `.env.example`.

## 4. Espace famille

1. Chaque personne utilise son propre compte.
2. Dans Famille → Mes partages, créer une invitation et choisir les permissions. Copier le code et le transmettre **manuellement et en privé**.
3. Le proche ouvre Famille → Je suis un proche et accepte le code. Il expire après sept jours s’il n’est pas utilisé ; l’accès accepté reste actif jusqu’à révocation.
4. Les suggestions de tâches et de courses n’entrent dans l’espace personnel qu’après acceptation. Pour une recette, utiliser **Relire et garder la recette**, adapter si nécessaire puis enregistrer. Pour une idée de repas, utiliser **Ajouter au menu**, choisir la semaine et éventuellement une recette de son carnet. Les quantités de cette recette alimentent ensuite la génération des courses. Sans recette associée, aucun ingrédient n’est inventé.
5. « Voir un bilan » autorise uniquement les bilans volontairement rédigés dans ce fil ; aucun accès automatique aux routines, au carnet ou au traitement.
6. Modifier les permissions ou révoquer un accès depuis Mes partages. Une révocation empêche les lectures futures ; elle ne peut pas effacer une information déjà lue ou copiée par la personne.

## 5. API de la carte

Avec le CLI Supabase installé et connecté à votre propre compte :

```text
supabase link --project-ref VOTRE_PROJET
supabase functions deploy device --no-verify-jwt
```

L’option est intentionnelle : le jeton de la carte n’est pas un JWT utilisateur. **Chaque route** valide son jeton limité et révocable via `device_request`. La fonction SQL est exécutable uniquement par `service_role`, conservé dans l’environnement serveur de la fonction Edge. Voir `supabase/config.toml`.

La résolution des dépendances et la vérification TypeScript de la fonction ont été exécutées avec Deno 2.9.6 ; `deno.lock` fixe les dépendances. Le déploiement Edge et les appels à Supabase hébergé n’ont pas été exécutés. Le gestionnaire HTTP, les fonctions SQL et cinq parcours d’intégration avec l’interface ont été testés localement. Ne pas confondre ces tests avec une validation complète en production.

## 6. Sauvegarder et maintenir

- Export JSON régulier ; santé et carnet exclus de l’export par défaut, inclusion volontaire possible.
- Cinq copies locales conservées, dont une avant chaque import. Télécharger une copie pour la restaurer par Importer.
- Les reçus d’opérations sont conservés pour éviter les doublons. Surveiller leur volume, la taille de la base et les quotas. Ne pas les purger sans définir une durée maximale de rejeu et une stratégie de retour des appareils restés hors ligne.
- La récupération est disponible depuis **Mot de passe oublié ?**. Le parcours a été testé avec le SDK et des sessions fictives ; valider l’envoi SMTP, les redirections et la modification effective sur un compte réel. La suppression complète de compte reste à administrer dans Supabase.
- Aucun Web Push serveur n’est configuré : les rappels se déclenchent uniquement dans l’application ouverte. Les alarmes système restent nécessaires pour un rappel important application fermée.
