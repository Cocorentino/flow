# Prochaines étapes

## Priorité confirmée : une première version utilisable au quotidien

Corentin souhaite d’abord faire fonctionner les bases prévues, puis les améliorer après usage. Conserver le périmètre actuel : routines, tâches, recettes, menu et courses. La prochaine étape est leur utilisation avec les mêmes données sur PC, iPhone et iPad, puis le partage familial et la carte selon leurs dépendances. Les nouveaux modules, la reconnaissance photo et les raffinements visuels attendront.

L’installation de Supabase dans Codex est confirmée au 7 novembre ; la connexion au compte et l’accès aux projets ne sont pas encore confirmés. Corentin effectue la création de son organisation. Une capture après cette étape montre une page introuvable : vérifier le tableau de bord avant de recréer quoi que ce soit. Une fois la connexion disponible, vérifier ses projets et les limites du compte, préparer un projet dédié sans activer de facturation, appliquer les migrations et tester la connexion réelle. La configuration technique est à prendre en charge par l’agent ; aucune clé privée n’est à demander dans le chat. Ne jamais utiliser une base existante sans vérifier son usage.

Critères pour valider cette première mise en service :
- Une routine cochée et une tâche terminée sur PC se retrouvent sur le téléphone et la tablette.
- Les repas choisis génèrent une liste de courses cohérente, retrouvée sur les autres appareils.
- Les modifications hors connexion sont conservées puis synchronisées au retour du réseau.
- L’application s’installe sur les appareils réels ; connexion, déconnexion et récupération du compte fonctionnent.
- Une sauvegarde exportée peut être restaurée ; les données privées restent hors des partages.

## Pour utiliser maintenant

1. Ouvrir `Demarrer-Maribor-Flow.cmd` ou <http://127.0.0.1:4173> si le serveur est déjà actif.
2. Essayer les routines, choisir quelques repas puis générer les courses.
3. Ajuster les thèmes et les modules facultatifs dans Réglages.
4. Exporter une sauvegarde après avoir saisi des informations utiles.

## Interventions indispensables pour aller plus loin

- **Anciennes versions :** retrouver les deux fichiers HTML/ZIP cités. Ils n’étaient pas disponibles ici ; aucune migration fiable ne peut être faite sans eux.
- **Cloud :** ajouter et connecter Supabase dans Codex avec son propre compte. L’agent peut ensuite préparer le projet et la configuration selon les capacités disponibles. Si la création du compte est nécessaire, Corentin effectue lui-même cette connexion. Suivre `docs/DEPLOIEMENT.md` ; aucune clé d’administration dans le chat ou le code frontend.
- **Publication :** choisir un compte d’hébergement gratuit puis publier seulement `dist/`, après configuration du cloud. Aucun site n’a été publié automatiquement.
- **Famille :** créer le compte du proche et décider des permissions ; transmettre le code d’invitation en privé. Aucun accès n’est accordé par défaut.
- **iPhone/iPad :** ouvrir la future adresse HTTPS dans Safari et installer la PWA, puis valider le mode avion et les rappels.
- **Carte :** disposer de la STM32H750B-DK, du câble, de l’alimentation et des outils ST pour générer le Board Setup et tester les ports. Voir `firmware/README.md`.

## Suite technique recommandée

1. Essai cloud de bout en bout avec deux comptes et deux appareils ; conserver les preuves des tests de révocation.
2. Valider la récupération de mot de passe avec un véritable e-mail ; ajouter les opérations de suppression/export intégral de compte.
3. Intégrer les callbacks TouchGFX, la publication des structures décodées, les ports Ethernet/horloge/entropie et le journal flash atomique. Le parseur borné est maintenant fourni et testé sur PC.
4. Compiler ARM, vérifier le placement mémoire, tester les coupures et les conflits réels.
5. Mettre en place les rappels application fermée seulement après avoir validé le service et les limites gratuites.
6. Versionner les changements de fréquence des habitudes. Les sous-tâches par occurrence sont disponibles depuis la version 1.1.
7. Tester les grandes listes et ajouter la pagination de l’API embarquée avant de dépasser 80 éléments.

Les tâches réalisables sans compte ni matériel ont été poursuivies pendant la session. Les éléments ci-dessus ne sont pas présentés comme déjà terminés.
