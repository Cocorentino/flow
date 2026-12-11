# Architecture et sécurité

## Parcours d’une modification

1. Validation Zod et copie de récupération synchrone dans le stockage local.
2. Transaction IndexedDB : élément local + opération en attente, séparés par compte.
3. Synchronisation après modification, retour réseau, retour à l’application et toutes les 30 secondes. Un verrou du navigateur évite deux synchronisations simultanées entre onglets compatibles.
4. RPC `sync_push` : identité vérifiée, schéma de données vérifié, clé d’opération unique et comparaison de révision, le tout dans une transaction PostgreSQL.
5. En cas de succès, la révision est confirmée. Une modification effectuée pendant la requête reste en attente avec la nouvelle révision de base.
6. En cas de conflit, les deux versions sont conservées dans Réglages. L’utilisateur choisit celle à garder. Aucune préférence arbitraire basée sur l’horloge des appareils.
7. Lecture des données du compte par pages de 500, y compris les marqueurs de suppression.

Le journal avant écriture protège un clic suivi immédiatement d’un rechargement. Le stockage navigateur reste soumis à son quota et à l’effacement volontaire. Les copies locales ne constituent pas une sauvegarde externe.

## Base

| Table | Usage et autorisations |
|---|---|
| `flow_records` | Données du propriétaire, clé `(owner_id,id)`, type, contenu JSON validé, révision et suppression logique. SELECT autorisé seulement au propriétaire ; écritures uniquement par RPC. |
| `flow_receipts` | Résultats des opérations déjà appliquées. Aucun accès direct du client. |
| `payload_schemas` | Schémas serveur générés depuis Zod ; client sans accès direct. |
| `family_grants` | Propriétaire, proche, permissions, empreinte du code, expiration de l’invitation, révocation. |
| `family_items` | Uniquement les contenus explicitement partagés/proposés. Lecture selon la permission correspondante. |
| `flow_devices` | Empreinte SHA-256 du jeton limité, propriétaire, expiration, révocation et compteur de fréquence. |
| `device_receipts` | Opérations déjà appliquées par la carte ; anti-doublon durable. |

Toutes les tables activent RLS. Les droits directs sont révoqués, sauf la lecture de ses propres `flow_records`. Les fonctions privilégiées ont un `search_path` fixé. `EXECUTE PUBLIC` est révoqué pour chaque fonction du projet. Les fonctions destinées aux comptes requièrent `auth.uid()`. La carte ne possède jamais une clé d’administration.

Les schémas serveur appliquent types, champs obligatoires, tailles, plages numériques, énumérations et dates valides. `002_payload_schemas.sql` conserve le schéma initial ; `scripts/generate-schemas.ts` génère maintenant la migration 004 de la version 1.1 et `payload-schemas.json`. Après une nouvelle évolution en production, choisir un **nouveau numéro de migration**, sans réécrire celles déjà appliquées.

La récupération du compte suit les événements Auth du SDK : un paramètre d’URL seul ne donne aucun droit. Le marqueur de parcours conservé dans l’onglet est lié à l’utilisateur et limité à deux heures ; la modification du mot de passe exige toujours une session acceptée par Supabase. Le mot de passe n’est pas copié dans le stockage applicatif.

Les recettes partagées sont validées côté SQL avec le schéma des recettes. L’acceptation crée une copie personnelle identifiée par `family:<id>` ; une reprise après interruption ne remplace pas une copie déjà enregistrée. Les statuts familiaux et la file locale sont deux opérations distinctes : si le réseau tombe entre les deux, l’utilisateur peut réessayer l’acceptation.

## Confidentialité

- `health` est refusé par le serveur, absent de la file de synchronisation et absent de l’API carte.
- `wellbeing` peut être synchronisé dans le compte privé, mais n’est jamais projeté dans les accès famille ou carte.
- Les proches ne lisent ni les tables personnelles ni une copie globale du tableau de bord.
- Le bilan familial est un texte volontairement partagé ; aucune extraction de données médicales ou d’humeur.
- La vue carte expose une liste autorisée de champs de routines, tâches, repas et courses, ainsi que les titres des dernières suggestions familiales.
- Les clés publiques Supabase ne sont pas des secrets. La sécurité repose sur les règles serveur et les sessions authentifiées.
- Les exports, caches et copies locales ne sont pas chiffrés de bout en bout. Les administrateurs du projet Supabase peuvent accéder aux données hébergées. Utiliser uniquement des appareils et un compte administrateur de confiance.

## Limites assumées

- Synchronisation par interrogation périodique, pas abonnement temps réel.
- Conflit au niveau d’un élément entier ; pas fusion automatique de deux champs du même élément.
- Historique des habitudes calculé avec leur fréquence actuelle ; modifier une fréquence peut modifier la présentation des jours antérieurs. Les coches elles-mêmes sont conservées.
- Les sous-tâches récurrentes portent des dates de réalisation. Les anciennes coches globales utilisent le jour de dernière modification connu comme date de reprise ; aucun historique antérieur n’est inventé.
- L’inventaire ne diminue pas automatiquement après un repas : ajustement manuel pour éviter de prétendre connaître les portions réellement utilisées.
- Regroupement des ingrédients après normalisation des accents/casse, à unité identique. Pas de conversion « tomate »/« tomates », kg/g ou synonymes métier implicites.
- Les achats générés gardent leurs contributions de repas pour éviter de réajouter les mêmes produits. Les listes automatiques non achetées se recalculent lors de la prochaine génération.
- Les invitations sont des codes privés à usage unique, non liés à une adresse e-mail précise. La personne qui possède le code peut l’accepter avec son compte : les transmettre uniquement au destinataire prévu.
- L’espace famille requiert le réseau ; les contenus ne sont pas conservés comme une copie hors ligne partagée.
- Le tableau de bord carte est plafonné à 80 éléments et 24 Kio de JSON. Au-delà, adapter la pagination avant usage.
- La reconnaissance photo possède uniquement une interface d’extension (`photo-import.ts`), sans fournisseur, caméra, envoi d’image ou bouton prétendant la rendre disponible.

## Sources techniques

- [RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Authentification des fonctions Edge](https://supabase.com/docs/guides/functions/auth)
- [Web Push Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)
- [API météo Open-Meteo](https://open-meteo.com/en/docs)
