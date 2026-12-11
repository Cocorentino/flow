# STM32H750B-DK : base embarquée et intégration restante

## Ce qui est livré

- `core/flow_client.c/.h` : file de 16 commandes, UUID stables, instantané avec CRC, reprise après redémarrage, temporisation exponentielle, blocage après révocation et résolution explicite des conflits.
- `tests/test_flow.c` : **56 assertions exécutées**, compilation MSVC `/W4 /WX` sous Windows. Tests de coupure, réponse perdue, erreur de stockage, file pleine, caractères JSON, corruption du journal et débordement du compteur 32 bits.
- `core/flow_json.c/.h`, `core/flow_snapshot.c/.h` : décodeurs bornés, sans allocation dynamique, du tableau de bord, de la météo et des confirmations. Validation des types, identifiants, dates, révisions, nombres et UTF-8 ; rejet des clés dupliquées, données tronquées et racines incorrectes.
- `tests/test_snapshot.c` : **1 045 assertions et 1 000 mutations d’entrées** exécutées sous MSVC et AddressSanitizer sans erreur détectée. Une réponse issue des fonctions PostgreSQL réelles est incluse dans `tests/fixtures/dashboard.json` ; elle contient des données fictives de test, sans jeton.
- `touchgfx/FlowScreen.cpp/.hpp` : classe `Screen` 480 × 272, six onglets, trois lignes tactiles paginées et mécanisme de callback. Les textes sont alimentés par le modèle ; aucune donnée personnelle compilée en dur.
- `ports/flow_network_task.c` : boucle réseau séparée de l’affichage, interrogation périodique, envoi de la file, validation des réponses et publication de structures décodées. Compilation objet PC réussie ; liaison matérielle et exécution FreeRTOS non réalisées.
- `ports/flow_https_mbedtls.c` : adaptateur TLS mbedTLS 2.x, certificat et nom d’hôte vérifiés, RNG fourni par la carte, requêtes bornées, délais et décodage HTTP. Code d’intégration **non compilé ni testé sur STM32**.
- `config/flow_config.example.h` : exemple de configuration sans secret.
- `CMakeLists.txt` : projet du cœur portable et tests PC.

**Il n’y a pas encore de projet CubeIDE généré, de fichier `.ioc` validé, de bootloader, de binaire `.elf/.hex` ou de firmware prêt à flasher.** La carte n’était pas accessible et CubeIDE/TouchGFX n’ont pas été trouvés dans les emplacements consultés. Les fichiers livrés doivent être intégrés dans le Board Setup officiel, qui fournit les broches, mémoires, BSP et fichiers générés dépendant des versions ST.

## Références officielles

- [Fiche STM32H750B-DK](https://www.st.com/resource/en/data_brief/stm32h750b-dk.pdf) : STM32H750 avec 128 Ko de flash interne, 1 Mo de RAM, écran tactile 4,3 pouces, Ethernet, mémoires externes.
- [STM32CubeH7, dépôt ST](https://github.com/STMicroelectronics/STM32CubeH7) : HAL, BSP et exemples ; les sous-modules sont nécessaires pour une copie complète.
- [TouchGFX : démarrer depuis un Board Setup](https://support.touchgfx.com/docs/development/development-introduction).
- [Catalogue STM32CubeH7](https://www.st.com/en/embedded-software/stm32cubeh7.html).

## Procédure de construction

1. Installer STM32CubeIDE, STM32CubeMX, STM32CubeProgrammer et TouchGFX Designer depuis ST. Relever les versions dans le projet.
2. Dans TouchGFX Designer, sélectionner explicitement **STM32H750B-DK**, créer le Board Setup et faire fonctionner son exemple graphique **avant** d’ajouter le réseau. Conserver ce projet intact comme référence.
3. Vérifier l’initialisation de la SDRAM, de la QSPI en mode mémoire, du LTDC, de DMA2D et du tactile. Utiliser le chargeur externe correspondant exactement à la carte dans CubeProgrammer.
4. Ajouter les sources `core/` au projet. Les tester à nouveau avec le compilateur ARM. Ne pas dépasser les 128 Ko internes : conserver le démarrage et le placement en mémoire externe prévus par le Board Setup, sans annoncer artificiellement une flash interne de 1 Mo dans le linker.
5. Intégrer `FlowScreen`. Créer dans TouchGFX deux textes wildcard correspondant aux polices du corps et des onglets. Inclure les glyphes français, chiffres et ponctuation ; passer leurs `TypedText` au constructeur. Le Board Setup conserve la gestion des framebuffers.
6. Implémenter l’interface `maribor::Actions` : changement d’onglet, pagination et actions de ligne. Les callbacks envoient des messages vers la tâche réseau ; ils ne lancent jamais une négociation TLS dans le thread graphique.
7. Adapter les fonctions `board_*` ci-dessous, compiler avec le projet CubeIDE, puis relier le modèle graphique à un snapshot reçu et validé.

## Fonctions matérielles à implémenter

| Fonction / ressource | Travail restant |
|---|---|
| Horloge monotone et attente | `HAL_GetTick` / FreeRTOS, délais non bloquants pour l’UI |
| Lien Ethernet, DHCP et DNS | Configuration RMII/PHY de cette carte, lwIP et détection des pertes de lien |
| `board_tcp_connect_with_timeout` | Connexion TCP non bloquante, délais DNS/connect finis et compatibilité `net_sockets` avec lwIP |
| `board_secure_random` | RNG matériel HAL, tests d’erreurs et alimentation en entropie de mbedTLS ; aucun RNG déterministe de test |
| Horloge RTC réelle | Date valide avant TLS, synchronisation SNTP et conservation ; ne jamais désactiver les contrôles de certificat pour contourner un problème d’heure |
| Configuration mbedTLS | Branche/API correspondant au middleware ST choisi ; portage nécessaire si mbedTLS 3.x, sources d’heure/entropie, sockets et tailles de buffers |
| `board_root_ca_pem` | Autorité racine de l’endpoint réel, stockée en flash et mise à jour lors des changements de chaîne |
| `board_device_token` | Provisionnement local, stockage privé ; aucune clé cloud d’administration |
| `persist` | Journal atomique durable : deux slots flash versionnés avec CRC et compteur, ou fichier temporaire FatFs avec synchronisation et bascule ; tester la coupure pendant chaque phase |
| `board_publish_dashboard` / `board_publish_weather` | Copier les structures validées dans un modèle protégé, ou basculer des buffers dédiés ; ne jamais conserver un pointeur sur les buffers temporaires réutilisés |
| Modèle TouchGFX / diagnostics | Filtrer les éléments par type et champ `active`, paginer, convertir les titres UTF-8 avec `Unicode::fromUTF8`, afficher les erreurs sans le jeton |

Le décodeur HTTP proposé est volontairement strict et peut refuser certaines variantes légales d’en-têtes/chunks. Il faut le confronter aux réponses réelles de l’hébergeur. Le décodeur JSON est fourni et branché dans la boucle réseau ; la publication vers le modèle et les fonctions BSP restent nécessaires.

## Contrat des décodeurs

Appeler `flow_decode_dashboard`, `flow_decode_weather` ou `flow_decode_ack` avec la longueur exacte du corps HTTP. Placer `flow_json` et `flow_dashboard` en mémoire statique ou dans une zone RAM choisie, jamais sur une petite pile FreeRTOS. Décoder dans un buffer temporaire et publier uniquement si le résultat est `true`. Aucun pointeur vers le JSON HTTP n’est conservé après décodage.

Le parseur applique une grammaire JSON stricte fondée sur [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259), avec des restrictions explicites : 32 Kio d’entrée, 4 096 jetons, profondeur 12, 32 membres par objet, noms de propriétés de 64 octets maximum. Le dashboard est limité à 24 Kio, 80 éléments et 5 suggestions. Les entiers de révision doivent tenir dans `uint32_t`. Les nombres décodés sont bornés en longueur et en exposant, sans appel à `strtod` ni dépendance à la locale.

Les noms d’affichage dépassant 320 octets UTF-8 sont raccourcis à une frontière Unicode, avec `text_truncated=true`. Les identifiants ne sont jamais tronqués. Les surrogates isolés, encodages UTF-8 invalides et clés JSON dupliquées (même avec échappement Unicode) sont rejetés. `ok:true` doit être un booléen réel ; un conflit, un champ d’erreur ou une réponse incomplète ne peut pas vider la file.

Le champ `active` indique les routines du jour, les tâches restant à faire, les repas prévus pour la semaine et les courses non achetées. Les enregistrements `check` sont rapprochés des habitudes avec contrôle de révision. La météo distingue donnée disponible, ancienne (`stale`) et indisponible ; elle ne sert pas à contourner la validation RTC/TLS.

## Mémoire et réseau

Un framebuffer RGB565 480 × 272 occupe 261 120 octets (255 Kio) ; deux buffers occupent 510 Kio. Les placer en SDRAM externe selon le Board Setup, avec les configurations MPU/cache appropriées. La fiche indique 128 Mbits de SDRAM (16 Mo) et deux mémoires QSPI de 512 Mbits. Leur présence ne dispense pas d’initialiser les contrôleurs et de valider les timings.

Prévoir et mesurer séparément : pile graphique, pile de la tâche réseau, buffers TLS, buffers HTTP, heap lwIP et buffers DMA. Le cœur peut utiliser environ 11 Kio de pile pour une copie de journal ; l’adaptateur dispose aussi d’un buffer HTTP statique d’environ 36 Kio et la tâche réseau d’un buffer de réponse de 32 Kio. Ce sont des réservations à intégrer au budget, pas une mesure de consommation finale.

Sur la compilation PC x64, `sizeof(flow_json)` vaut 32 792 octets et `sizeof(flow_dashboard)` 54 400 octets. Le modèle publié nécessite son propre buffer ou une stratégie de double buffer. Ces tailles doivent être vérifiées avec le compilateur ARM et ajoutées au budget ; elles ne représentent pas la consommation totale du firmware.

Les descripteurs et buffers Ethernet doivent être en RAM accessible au DMA, correctement alignés, avec une stratégie de cohérence D-cache/MPU. Ne pas placer arbitrairement ces buffers en DTCM. Configurer et mesurer les tailles TLS dans le port retenu ; ne pas réduire les buffers jusqu’à casser une chaîne de certificats.

Fréquence prévue : dashboard toutes les 30 secondes, météo toutes les 15 minutes, envoi immédiat des commandes puis reprise de 1 à 60 secondes. La carte reste autonome du PC après déploiement de l’API, provisionnement et alimentation indépendante.

## Relier la carte au compte

1. Terminer le déploiement du web et de la fonction Edge, puis valider `/dashboard` avec un client HTTPS de test.
2. Dans Réglages, créer un accès écran. Copier le jeton dans le mécanisme de provisionnement privé de la carte. Ne pas l’ajouter dans Git.
3. Configurer le nom DNS Supabase réel et sa chaîne de confiance, puis établir une heure valide.
4. Lire le dashboard, faire une coche, vérifier la révision côté web. Couper Ethernet pendant l’action, rétablir le lien, vérifier qu’elle n’est appliquée qu’une fois.
5. Tester les modifications concurrentes web/carte, la révocation et l’expiration du jeton. Les erreurs ne doivent ni vider la file ni autoriser une action hors permission.
6. Tester un redémarrage pendant l’écriture du journal, une file pleine, une date dépassée, un certificat invalide, une réponse de taille excessive et plusieurs jours de fonctionnement.

## Validation à ne pas confondre

| Élément | Validation réalisée |
|---|---|
| Algorithme C portable | Compilé et exécuté sur Windows, 56 assertions |
| Décodeurs C | 1 045 assertions, 1 000 mutations, AddressSanitizer ; réponse SQL réelle décodée sur PC |
| Gestionnaire HTTP TypeScript et opérations SQL | Tests automatiques exécutés sur PC |
| Aperçu web 480 × 272 | Parcours navigateur et capture exécutés |
| Classe TouchGFX | Écrite, non compilée avec le SDK ST |
| Boucle réseau | Compilée en objet sur PC, décodage branché ; hooks BSP et publication à relier |
| Adaptateur lwIP / mbedTLS | Écrit partiellement, non compilé avec le middleware ST |
| Flash, Ethernet, TLS, tactile et alimentation autonomes | Non testés sur matériel |
