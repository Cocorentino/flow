# API de l’écran

Base : `https://VOTRE_PROJET.supabase.co/functions/v1/device`

En-tête obligatoire sur **toutes** les routes : `Authorization: Bearer <jeton mf_…>`. Créer le jeton depuis Réglages → Mon écran de bureau après connexion. Il est affiché une fois, stocké sous forme d’empreinte côté serveur, expire après 90 jours et se révoque depuis le même écran. Limite : 5 appareils actifs par compte et 60 requêtes/minute par appareil.

| Méthode et route | Résultat |
|---|---|
| `GET /dashboard` | Date de Maribor, heure serveur, routines/coches du jour, repas de la semaine, courses, tâches, cinq suggestions récentes |
| `GET /weather` | Température, code météo, heure de mesure et source Open-Meteo ; `stale` ou `unavailable` en cas d’échec |
| `POST /actions` | Une commande validée et atomique, corps JSON de 4096 octets maximum |

Le tableau de bord contient des enregistrements `{id,kind,data,revision}`. Il ne contient ni carnet, ni traitement, ni notes privées, ni liste complète d’ingrédients. Le payload est borné à 24 Kio ; prévoir une réception de 32 Kio avec marge réseau. Le champ `limit:80` indique le plafond de cette première version.

## Commandes

Chaque action requiert un `opId` UUID v4 généré **une fois**, conservé dans la file durable et réutilisé à chaque tentative. Une réponse perdue après application ne doit jamais provoquer la génération d’un nouvel identifiant.

```json
{
  "action": "routine.set",
  "id": "starter-habit-0",
  "revision": 1,
  "checkRevision": 0,
  "date": "2026-11-06",
  "done": true,
  "opId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
}
```

La date est un exemple, à remplacer par `dashboard.date`. `checkRevision` vient de la routine dans le tableau de bord. Une coche modifiée par un autre appareil provoque un conflit. La date expirée provoque un refus, évitant d’appliquer une action d’hier à aujourd’hui.

| Action | Champs supplémentaires |
|---|---|
| `routine.set` | `id`, `revision`, `checkRevision`, `date`, `done` |
| `shopping.set` | `id`, `revision`, `done` |
| `meal.select` | `id`, `revision` ; marque ce repas comme cuisiné/pris aujourd’hui |
| `task.complete` | `id`, `revision` ; termine l’occurrence du jour |
| `task.create` | `title` entre 1 et 160 caractères ; catégorie Studio, priorité douce |
| `suggestion.read` | `id` UUID ; marque comme lue, ne valide pas une suggestion à votre place |

Les menus Routines, Repas, Courses et Tâches filtrent le snapshot de `/dashboard`. Il n’existe pas d’API permettant d’envoyer un objet arbitraire au nom du propriétaire.

## Réponses

- 200 : réponse JSON valide, `ok:true` pour une mutation. Persister le retrait de la commande de la file avant d’annoncer la réussite.
- 400 : commande invalide ou date périmée ; demander une revue, ne pas boucler à l’infini.
- 401/403 : accès manquant, expiré ou révoqué ; arrêter les tentatives jusqu’au réappairage.
- 409 : conflit ; actualiser le snapshot et demander de confirmer une nouvelle action. Conserver l’ancienne jusqu’à une décision explicite.
- 413 : taille excessive ; aucune mutation.
- 429/503 ou panne réseau : conserver l’opération et réessayer avec temporisation exponentielle de 1 à 60 secondes.

Les erreurs HTTP ne renvoient ni trace SQL, ni clé, ni contenu privé. Le service worker web ne met jamais ces réponses en cache.

## Vérifications exécutées

Gestionnaire HTTP testé pour l’authentification sur toutes les routes, la validation, la taille des flux même sans Content-Length, les conflits et la limitation de fréquence. Les opérations SQL ont été exécutées dans PGlite avec des rôles distincts, notamment refus des appels directs, révocation et répétition d’une commande sans doublon.

Le décodeur C livré dans `firmware/core/flow_snapshot.c` a lu une réponse produite par les migrations SQL dans les tests PC. Les confirmations `ok:true`, les conflits, la météo et le tableau de bord sont décodés avec des limites explicites. La migration 005 conserve l’état terminé d’une tâche ponctuelle réalisée un jour précédent.

À vérifier encore : déploiement Deno/Supabase réel, certificat de l’endpoint, performances et comportement TLS de la carte, intégration des décodeurs et du modèle partagé dans le BSP final.
