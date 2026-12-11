# État de livraison — version 1.1.0, 7 novembre 2026

## Terminées et testées localement

- Application React/TypeScript compilée ; thèmes clair/sombre, sauge/lavande/terre, français, navigation mobile et mode petite énergie.
- Routines initiales et personnelles, édition/suppression, jours, horaires, coches/décoches et historique.
- Tâches, priorités, catégories, échéances, récurrences, sous-tâches par occurrence, vues jour/semaine et historique par date.
- Recettes, favoris, création/édition, ingrédients, étapes, suggestions selon le stock, planning libre et repas extérieurs.
- Courses issues des repas, regroupement, achats effectués, ajout au placard, quantités et dates limites.
- Carnet facultatif et suivi local facultatif des prises, sans conseil de posologie ; données exclues des partages.
- Import JSON validé et sauvegarde préalable, export privé optionnel, cinq copies locales maximum.
- Persistance après rechargement, y compris immédiatement après un clic et hors connexion.
- Manifest, icônes, service worker avec précache du build et proposition de mise à jour.
- API HTTP : validation, erreurs, limites de taille, conflits, absence de route privée accessible à l’écran.
- Fonctions PostgreSQL : permissions réelles, comptes isolés, invitations, propositions, révocation, validation des données, révisions, déduplication et jetons d’appareil limités.
- Recettes familiales structurées, relecture et ajout au carnet, idées de repas ajoutées au menu ; reprise après interruption sans doublon ni écrasement de la copie personnelle.
- Parcours de récupération du compte avec SDK réel, sessions fictives, lien expiré, confirmation et conservation exacte du mot de passe.
- Cœur C portable et décodeur de réponses compilés et testés sur Windows ; boucle réseau compilée en objet, sans liaison aux fonctions de la carte.

**Résultats exécutés : 38 tests Vitest et 19 tests Playwright réussis.** Le cœur C passe 56 assertions ; le décodeur passe 1 045 assertions et 1 000 mutations sous AddressSanitizer sans erreur détectée. La suite navigateur comprend les parcours fonctionnels, le hors ligne, PC 1440 × 1000, téléphone 430 × 932 et tablette 820 × 1180, l’aperçu 480 × 272 et le minuteur. Contrôles axe WCAG A/AA du tableau de bord clair/sombre, du formulaire de routine et de la récupération sur mobile : aucun problème détecté sur ces écrans précis ; cela ne constitue pas une certification complète d’accessibilité. Voir [les vérifications et leur portée](TESTS.md).

Les cinq parcours cloud utilisent le véritable client Supabase contre un adaptateur local : permissions PostgreSQL réelles, mais sessions d’authentification de test. Ils vérifient famille, recettes/repas, conflit de synchronisation et récupération du compte. Ils ne prouvent pas la livraison des e-mails ni le fonctionnement de Supabase hébergé. La fonction Edge et ses dépendances ont aussi passé `deno check` avec un fichier de verrouillage.

Les captures dans `docs/screenshots` proviennent de l’application exécutée, avec ses données initiales ou des comptes et recettes fictifs de test. Les profils de test sont temporaires et ne créent aucun compte chez un fournisseur.

## Codées, encore à valider sur les services réels

- Authentification Supabase, confirmation d’adresse, reconnexion de session et récupération par e-mail réel.
- Synchronisation automatique entre vrais comptes/appareils et fonctionnement avec les quotas du projet choisi.
- Interface famille connectée de bout en bout, invitations acceptées par deux vrais comptes et permissions reflétées dans les deux interfaces.
- Déploiement de la fonction Edge Deno, météo via l’endpoint embarqué, règles sur un projet Supabase hébergé.
- Installation PWA sur Safari iPhone/iPad et Windows réel. Les dimensions mobiles sont testées dans Chromium ; ce ne sont pas des essais physiques Safari/iOS.
- Demande de permission et livraison effective des notifications selon chaque appareil. Le mécanisme programmé fonctionne uniquement lorsque l’application est ouverte.

## Partiellement développées

- STM32 : cœur portable et décodeurs testés, vue TouchGFX écrite, interfaces réseau et TLS fournies. Projet Board Setup/CubeIDE, hooks BSP, journal flash réel, publication vers le modèle graphique, provisionnement et tests matériels restent nécessaires.
- Rappels : horaires et notifications au premier plan. Web Push application fermée non réalisé.
- Sauvegarde : locale et export JSON ; aucune sauvegarde cloud planifiée ni restauration complète du projet Supabase automatisée.
- Historique des habitudes : les coches sont conservées, mais les changements de fréquence ne sont pas versionnés dans le temps.

## Restant à faire

- Retrouver et auditer les anciens HTML/ZIP pour une éventuelle migration de leurs données.
- Créer/configurer les comptes et services gratuits, déployer en HTTPS et faire les essais interappareils réels.
- Gestion complète de suppression de compte, export intégral des données serveur et politique de rétention.
- Notifications Web Push et planification serveur après choix d’un hébergement et validation du budget.
- Reconnaissance photo des aliments : interface d’extension préparée, fonctionnalité non implémentée.
- Binaire STM32 compilé avec la chaîne ARM puis essais de longue durée sur carte.
- Pagination au-delà des 80 éléments de l’API écran et métriques de mémoire/temps réelles.

## Aucun effet externe implicite

Aucune publication, dépense, activation de facturation, invitation envoyée ou accès accordé à un tiers. L’application locale n’est accessible que sur le PC. Le jeton de carte et les codes d’invitation ne sont créés que par une action de l’utilisateur dans un compte cloud configuré.
