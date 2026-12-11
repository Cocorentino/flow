# Journal de progression

## 6 novembre 2026 — lancement
- Cahier des charges lu intégralement.
- `sources/` est vide. Recherche des anciennes versions dans le projet, les pièces jointes Codex, Téléchargements, Documents et Bureau : aucun fichier Maribor trouvé. Aucune ancienne application inspectée ou migrée.
- Nouvelle base isolée dans `maribor-flow/`, aucun fichier existant supprimé.
- Décision : React/TypeScript/Vite, stockage IndexedDB, Supabase optionnel (Postgres + authentification + règles serveur). Aucun service créé, facturation activée ou partage effectué.
- Priorité : application locale réellement utilisable, puis synchronisation testable, permissions, API embarquée et documentation des limites matérielles.

## Implémentation et premières vérifications
- Application React fonctionnelle : routines, tâches récurrentes, sous-tâches, recettes et favoris, planning flexible, courses agrégées, inventaire, carnet, suivi local du traitement, thèmes et mode petite énergie.
- IndexedDB par compte, journal local avant écriture pour survivre aux rechargements immédiats, file d’attente durable, gestion explicite des deux versions d’un conflit.
- Supabase : migrations exécutées dans PostgreSQL embarqué PGlite ; validation serveur, règles RLS, invitations privées à usage unique, permissions, révocation, propositions et courses partagées.
- API écran : jetons limités et révocables, déduplication des commandes, conflits et limites de taille/fréquence, météo avec cache.
- 26 tests de logique/serveur passés à ce stade. Les tests ont détecté puis permis de corriger une évaluation SQL de date et une ambiguïté de variable.
- 12 parcours navigateur et contrôles d’accessibilité passent. Corrections : rechargement initial du service worker, durabilité lors d’un rechargement juste après un clic, contrastes des textes.
- Formats inspectés : PC 1440 px, téléphone 430 px, tablette 820 px ; captures dans docs/screenshots.
- Cœur C compilé avec MSVC sous Windows, première série de 51 assertions passée. Contrôles supplémentaires du débordement de l’horloge ajoutés ensuite.
- TouchGFX et adaptateur mbedTLS écrits, non compilés sur la cible. Logiciels STM32 et carte non disponibles dans cette session.

## 7 novembre 2026 — reprise et finalisation
- Lanceur Windows testé : réutilisation du serveur existant et démarrage indépendant du serveur statique avec en-têtes de sécurité. Le remplacement du serveur initial avait été bloqué par le contrôle automatique ; aucune tentative d’arrêt supplémentaire n’a été faite.
- Achat et ajout au placard atomiques, génération de courses en transaction et récupération des lots après interruption.
- Minuteur conservé lors de la navigation, de la pause et du rechargement dans le même onglet.
- Deux parcours supplémentaires à travers le véritable SDK Supabase, un adaptateur HTTP de test et PostgreSQL : proposition/acceptation/révocation familiale et conflit entre deux navigateurs après une coupure.
- 34 tests Vitest et 15 tests Playwright réussis ; 56 assertions C réussies. Vérification Deno de la fonction Edge réussie, dépendances verrouillées.
- Version locale servie sans dépendance à Vite par le lanceur ; aucun service externe créé ou publié.
- Contrôle axe étendu au tableau de bord sombre : deux textes du minuteur manquaient de contraste. Fond corrigé, contrôle réussi.
- Ajout du rapport de vérification et d’un script de livraison excluant les dépendances installées, les journaux et les configurations privées.

## 7 novembre 2026 — version 1.1 après poursuite
- Récupération de compte : demande de lien, retour Auth capturé avant le montage de l’interface, refus des liens expirés, confirmation du nouveau mot de passe, reprise au rechargement. Les espaces d’un mot de passe sont conservés.
- Recettes structurées proposées par la famille, relecture et adaptation avant copie, idées de repas associées au menu. Reprise d’une acceptation interrompue sans doublon ni écrasement de la copie personnelle.
- Sous-tâches récurrentes par date, stabilité lors d’une réorganisation et historique des occurrences ; compatibilité avec les anciennes sauvegardes conservée.
- Migrations additives 003 à 005 : validation des recettes partagées, schémas des sous-tâches et correction de l’état des tâches ponctuelles terminées les jours précédents dans l’API écran.
- Décodeurs C JSON/dashboard/météo/confirmation, branchés dans la boucle réseau. Limites explicites, UTF-8 strict, pas d’allocation dynamique. 1 045 assertions et 1 000 mutations passées sous AddressSanitizer ; réponse PostgreSQL réelle de 12 éléments décodée.
- 38 tests Vitest et 19 parcours Playwright réussis, dont récupération sur mobile et proposition de recette sur mobile. Aucune erreur axe sur les écrans contrôlés. Les 56 assertions de la file C restent réussies ; boucle réseau compilée en objet sur PC.
- Les essais utilisent des comptes fictifs. Aucun e-mail réel, publication, service payant ou accès donné à un tiers. La validation SMTP/cloud réel et les essais ARM/carte restent nécessaires.

## 7 novembre 2026 — priorité à la première mise en service
- Corentin confirme vouloir les bases réellement utilisables avant les améliorations. Prochaine étape : routines, tâches, repas et courses synchronisés sur ses appareils, puis les dépendances famille et carte.
- Ajout d’une validation des paramètres publics avant compilation : configuration partielle, URL de production non sécurisée, clés secrètes/service_role/de session et variables VITE_ inattendues refusées sans afficher leurs valeurs. Les fichiers .env.* sont exclus de Git sauf .env.example.
- Commandes check:deployment et build:cloud ajoutées. Compilation locale réussie ; refus attendu du contrôle cloud tant que la configuration manque. Aucun service n’est créé par ces commandes.
- 44 tests Vitest réussis. Les 19 parcours Playwright ont été relancés : rapport du 7 novembre à 15:07 et test-results/.last-run.json confirment un résultat passed, sans test échoué. La session de terminal n’était plus disponible lors de la reprise ; le résultat a été vérifié dans ces fichiers.
- Archives 1.1.0 conservées telles quelles ; ces ajouts de préparation sont dans le dossier de travail et les guides, pas dans les archives précédentes.
- Supabase trouvé et proposé, installation ensuite confirmée. Aucun outil authentifié de projet encore disponible. L’utilisateur crée son organisation Personal/Free ; une page 404 est ensuite signalée. Reprendre au tableau de bord pour vérifier l’existence de l’organisation avant de réessayer. Aucun projet cloud ni publication confirmé à ce stade.
