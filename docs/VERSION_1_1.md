# Version 1.1.0 — 7 novembre 2026

## Ce qui change

- **Retrouver son compte :** demande de lien depuis la connexion, message discret qui ne révèle pas l’existence d’un compte, vérification du retour, nouveau mot de passe confirmé deux fois et conservation du parcours après rechargement. Un lien expiré n’affiche pas le formulaire de changement. Les mots de passe ne sont plus tronqués aux espaces de début/fin.
- **Cuisine en famille :** un proche autorisé peut proposer une recette avec ingrédients, quantités, cuisson et étapes. Le propriétaire la relit et peut l’adapter avant de la garder. Une idée de repas peut être associée à une recette privée puis ajoutée à une semaine du menu. Cette recette privée n’est pas révélée au proche.
- **Reprise après coupure :** si la copie personnelle est enregistrée mais que le retour au fil familial échoue, réessayer ne crée pas de doublon et ne remplace pas une copie déjà adaptée. Une suggestion marquée « lue » peut encore être acceptée.
- **Tâches récurrentes :** chaque journée garde ses propres coches de sous-tâches. Réorganiser les étapes conserve leurs coches. L’historique présente les occurrences par date, avec les journées plus anciennes accessibles progressivement.
- **Écran STM32 :** décodeur C pour le tableau de bord, la météo et les confirmations d’actions ; validation stricte des entrées, limites mémoire explicites, aucun `malloc`. Une tâche ponctuelle terminée un jour précédent reste correctement terminée dans la projection destinée à la carte.

## Mettre à jour une installation 1.0

1. Exporter les données utiles depuis Réglages. Conserver l’ancien dossier et ses archives.
2. Extraire la nouvelle archive complète dans un autre dossier. Servir le nouveau `dist/` à **la même adresse** pour retrouver le stockage local associé au navigateur. Une nouvelle adresse correspond à un autre espace ; utiliser l’export/import si nécessaire.
3. Recharger l’application et accepter la bannière de mise à jour. Mettre à jour chaque appareil avant de reprendre la synchronisation.
4. Si Supabase a déjà été configuré, sauvegarder le projet puis appliquer seulement les migrations **003, 004 et 005**, dans cet ordre. Ne pas rejouer `001` et `002`. Sur un projet neuf, appliquer les cinq fichiers dans l’ordre.
5. Ajouter l’URL exacte `https://VOTRE_SITE/?reset-password=1` aux redirections Auth autorisées, et vérifier le modèle d’e-mail/SMTP de récupération. Tester un lien réel avant de considérer cette fonction déployée.

La migration 003 étend les recettes du fil familial ; 004 accepte les dates des sous-tâches ; 005 corrige la projection des tâches pour l’API écran. Elles ne suppriment ni table ni donnée personnelle.

Les sauvegardes JSON version 1 restent lisibles. Pour les anciennes sous-tâches récurrentes, seule une coche globale était enregistrée : elle est rattachée au jour de dernière modification connu de la tâche, puis conservée explicitement à l’écriture suivante. Il n’est pas possible de reconstituer un historique qui n’avait pas été enregistré.

## Vérifications et limites

38 tests Vitest et 19 tests navigateur réussis. Le cœur de file C conserve ses 56 assertions réussies ; le nouveau décodeur passe 1 045 assertions et 1 000 mutations d’entrées sous AddressSanitizer, sans erreur détectée. Une réponse issue des migrations SQL est décodée par l’exécutable C. Ces contrôles ne remplacent ni un audit de sécurité complet ni des essais sur la carte.

Les comptes et e-mails des tests sont fictifs. Aucun compte réel n’a été créé, aucun e-mail envoyé, aucun site publié. SMTP, Supabase hébergé, Safari/iOS et le firmware ARM restent à vérifier sur les services et appareils réels.
