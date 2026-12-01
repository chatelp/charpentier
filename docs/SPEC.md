# Charpentier : spécification unifiée

- **Version** : 1.0 (fusion du 12 novembre 2026)
- **Sources** : `SPEC-FONCTIONNELLE.md` (v0.1) et `SPEC-TECHNIQUE.md`, conservés à la racine.
- **Règle de fusion** : la spec fonctionnelle fait foi sur le *quoi*, la spec technique sur le *comment*. Les arbitrages rendus lors de la fusion sont tracés au §0 et marqués **[D-n]** dans le texte.

---

## 0. Journal des décisions de fusion (12 novembre 2026)

| # | Sujet | Décision |
|---|---|---|
| D-1 | Import d'un premier jet | **Reporté après la v1.** L'auteur part de zéro ; l'import n'est pas sur le chemin critique. |
| D-2 | Indices et révélations | **Hybride** : entité de premier rang dans Yjs (indice, fausse piste, révélation), affichée comme un panneau de la vue Structure. |
| D-3 | Portée du suivi des indices en v1 | **Pose → résolution + apparitions + « qui sait »** : scènes de pose et de résolution, scènes où l'élément réapparaît, et à partir de quelle scène chaque personnage (et le lecteur) en a connaissance. Le modèle complet du savoir du lecteur (croyances erronées, vérification scène par scène) est hors v1. Révisé le 12 novembre 2026 (première version : pose → résolution seulement). |
| D-4 | Découpage en documents Yjs | **Un document racine par projet + un document par scène** (qui contient ses variantes) + un document d'historique par scène + un document mentor. |
| D-5 | Historique des scènes | **Points de restauration explicites** (automatiques et manuels). Restaurer = nouvelle transaction. GC Yjs activé. |
| D-6 | Variante analysée par le mentor | Uniquement la **variante active**. |
| D-7 | Document de référence sur desktop | Les `Y.Doc` vivent dans le **processus principal Electron** ; l'interface s'y synchronise par IPC (protocole de synchro Yjs). |
| D-8 | Conflit du miroir Markdown | **Fusion à trois voies** (base = dernier contenu écrit sur disque) appliquée en transaction Yjs ; en cas de chevauchement, la version externe devient une **nouvelle variante** « Modif. externe du … » et un signalement est créé. |
| D-9 | Statut « contredite » | **État dérivé**, non stocké : validée + au moins un signalement de conflit ouvert. |
| D-10 | Correction de la langue | **Hunspell fr + règles typographiques maison**, hors ligne ; le LLM ne traite que la grammaire et les cas douteux. Grammalecte exclu (GPL). |
| D-11 | Frontière « l'IA n'écrit pas » | Deux voies, et deux seulement, par lesquelles un texte d'origine IA entre dans le manuscrit, **toujours sur action explicite de l'auteur** : (a) une correction de langue acceptée, (b) l'insertion d'une **phrase d'exemple** du mentor (une phrase au maximum). Aucun agent n'écrit directement dans un document de scène. |
| D-12 | Premier fournisseur LLM | **Anthropic**, clé BYOK dans le trousseau de l'OS. Révisé le 12 novembre 2026 : appel par le **SDK officiel d'Anthropic** (`@anthropic-ai/sdk`) derrière le service `LLM` de la plateforme (au lieu du SDK `ai`) ; un autre fournisseur sera une autre implémentation de ce service. |
| D-13 | Mise en forme du texte | Paragraphes, **italique**, **citation en bloc**, **séparateur interne de scène**. Pas de gras ni de titres dans le texte. |
| D-14 | Machine d'écriture initiale | **Le Mac de l'auteur** : la fin de l'étape 2 produit une `.app` macOS non signée. |
| D-15 | Titulaire des droits | **Pierre Chatel**. Dépôt public **github.com/chatelp/charpentier** (créé le 12 novembre 2026), CLA actif. |
| D-16 | Design language | **Direction « Perle »** (neumorphisme doux : page plate, outils en relief), deux encres (vermillon pour l'auteur, bleu de Prusse pour le mentor), Literata + Inter embarquées (SIL OFL 1.1). Référence : [DESIGN.md](DESIGN.md). Décidé le 12 novembre 2026. |
| D-20 | Modèles du Compagnon | **Claude Opus 5.5 partout** (analyses, conversation, remarques). Option dans les réglages, **désactivée par défaut** : confier les remarques légères pendant l'écriture et la grammaire à **Claude Haiku 5.5**, moins cher. Décidé le 12 novembre 2026. |
| D-19 | Niveau d'intervention du Compagnon | **Une réglette à 4 crans** (Discret, Attentif, Accompagnant, Tuteur), un seul réglage qui fixe à la fois ce que le Compagnon dit pendant l'écriture, ce qui déclenche l'analyse complète d'une scène, le délai avant une pastille et la profondeur des explications (§6.3). Réglage par projet, **cran 3 « Accompagnant » par défaut**. Aucun cran ne fait écrire le Compagnon à la place de l'auteur. Répond aux questions ouvertes n°1 et n°2 ; avance la v2 prévue au §6.3. Décidé le 12 novembre 2026. |
| D-18 | Raccourcis du tiroir et du panneau droit | **`⌘J` ouvre le tiroir du manuscrit** (au lieu du `⌘\` des maquettes, qui demande quatre touches sur un Mac AZERTY). Les points à traiter et la conversation du Compagnon partagent le panneau droit sur **`⌘L`**, avec un contrôle segmenté pour passer de l'un à l'autre. Décidé le 12 novembre 2026. |
| D-21 | Authentification du serveur (étape 4) | **Comptes e-mail + mot de passe** sur le serveur auto-hébergé : mots de passe hachés en Argon2id, une session par appareil (jeton opaque, stocké haché, révocable), inscription fermée par défaut (premier compte créé par une commande du serveur). Le jeton de l'appareil est gardé par `safeStorage`. Réinitialisation du mot de passe par une commande du serveur tant qu'aucun envoi d'e-mail n'existe. Répond à la question ouverte n°6. Décidé le 13 novembre 2026. |
| D-22 | Hébergement du serveur (étape 4) | **Docker sur `prodesk2021.local`** (homelab de l'auteur) : `infra/docker-compose.yml` (serveur Node + Postgres), joint depuis l'extérieur par un **domaine public en HTTPS** derrière le reverse proxy de l'auteur (WebSocket sécurisé). Décidé le 13 novembre 2026. |
| D-23 | Découpage de l'étape 4 | **4a : synchro entre applications de bureau** (serveur, comptes, synchro des projets, fusion hors ligne testée). **4b ensuite** : version web synchronisée et Compagnon par un relais IA côté serveur. Décidé le 13 novembre 2026. |
| D-24 | Couche système du X250 | Sur le X250, l'app est la partie visible de l'OS : ce qu'offrirait un gestionnaire de fenêtres (Wi-Fi, luminosité, son, batterie, veille, extinction…) se trouve dans son interface. Cette couche est une **fonctionnalité interne** qui passe par des **points de contribution** du cœur (commandes, éléments d'état du pied, réglages, entrées de menu, panneaux, textes), compilée avec l'app et activée quand le service `System` est présent ; aucun `if appliance` dans le cœur. La partie privilégiée (D-Bus) reste le service `System` de la plateforme, dans le main. Pas de système d'extensions tierces pour l'instant (manifeste, hôte isolé, API publique) : les coutures existeront si on en veut un. Décidé le 13 novembre 2026. |
| D-25 | Chiffrement du disque du X250 | **Disque chiffré** (LUKS) : un mot de passe est demandé à chaque démarrage, avant l'app. Le code de verrouillage de l'app protège d'un regard, le chiffrement protège d'un vol. Mot de passe oublié = disque perdu : la synchronisation avec le serveur est alors la seule copie, et le premier démarrage le dit. Décidé le 13 novembre 2026. |
| D-26 | Entretien avec le Compagnon | La page « Méta » de l'Atelier s'appelle **« Le projet »**. En tête du rail de l'Atelier, une page de **conversation avec le Compagnon** remplit les sections de l'Atelier. Deux modes : **libre** (on parle comme à un chatbot, il range ce qu'on dit dans les bonnes sections) et **dirigé** (il pose ses questions section par section, en commençant par ce qui est vide). Il n'écrit que des **propositions** (`#proposal`), que l'auteur valide ou rejette ; jamais un champ validé ou rejeté, jamais une ligne du roman. Décidé le 13 novembre 2026. |
| D-27 | Organisation des agents | **Hybride.** En écrivant, **une seule lecture par scène** remplit toutes les sections de l'Atelier (un appel, tout l'Atelier en contexte : c'est ce qui voit les contradictions entre sections, au moindre coût). À la demande, des **agents spécialisés par section** (personnages, structure, règles du monde, indices) font le travail de fond : vérifier la structure sur tout le manuscrit, suivre les indices, poser les questions de leur section dans l'entretien dirigé (D-26). Les agents ne dialoguent pas entre eux : ils lisent et écrivent le **document du projet**, qui leur sert de tableau commun, chacun sous son nom (`agent:<nom>`) et par l'`AgentWriter`. **Le Compagnon reste la seule voix** : l'auteur ne voit jamais quel agent a parlé. Condition de l'auteur : que ça fonctionne, d'où une vérification concrète pour chaque agent. Décidé le 13 novembre 2026. |
| D-28 | Mises à jour du X250 | **Tirées depuis le serveur de l'auteur.** Le Mac construit la nouvelle version du système (app comprise), la signe et la publie sur le serveur de synchro (`charpentier.chatel.pm`) ; le X250 la récupère quand il a le réseau, vérifie la signature avec la clé publique posée à l'installation, la prépare et l'annonce sur la ligne système ; elle s'applique au redémarrage, jamais pendant l'écriture. L'ancienne version reste au menu de démarrage pour revenir en arrière. Seuls les appareils du compte y accèdent ; aucune donnée personnelle (Wi-Fi, clés, textes) n'entre dans une version publiée. La mise à jour poussée du Mac par le réseau (`nixos-rebuild --target-host`) reste pour le développement. Jamais de mise à jour décidée sur l'appareil lui-même. Décidé le 13 novembre 2026. |
| D-29 | Dépôt du système du X250 | **Un dépôt à part, `charpentier-os`** : le système du X250 (`hosts/x250/`), la clé d'installation (`installer/`), `scripts/nix.sh` et `scripts/flash-installer.sh`. L'app y entre comme entrée du flake, figée à un commit ; elle garde son paquet Nix (`nix/charpentier.nix`, `flake.nix`) et tout le code qui pilote le X250 (service `System`, fonctionnalité du cœur), testé par `pnpm check`. Ce que l'app attend du système est écrit dans le README de `charpentier-os`. Les deux dépôts sont sur GitHub (`chatelp/charpentier`, `chatelp/charpentier-os`, publics) : `charpentier-os` prend l'app par `github:chatelp/charpentier`, donc seulement ce qui est poussé sur `main`. Construction et essais sur le Yoga L13 de l'auteur (Windows, WSL2, Nix, KVM pour les machines virtuelles) ; d'abord essayée sur le Mac sous OrbStack, retiré depuis ; plus jamais sur le prodesk2021, serveur de production saturé par une construction. Décidé le 14 novembre 2026. |
| D-30 | Gestion du serveur de synchro | **Une page d'administration `/admin` servie par le serveur** (étape 4b, phase 4.6) plutôt que les seules commandes du serveur ou un outil générique sur la base : comptes, appareils, projets, sauvegardes, export Markdown, pour les administrateurs. **Accès réservé au réseau local et à Tailscale** (filtre d'adresses dans Traefik, vérifié aussi par le serveur ; 404 depuis Internet), plutôt que le domaine public avec un second facteur. La synchro reste sur le domaine public. Décidé le 14 novembre 2026. |
| D-31 | Fabrication et rythme des mises à jour du X250 | Amende D-28. **Le X250 ne reçoit que les versions numérotées** : l'auteur pousse `main` aussi souvent qu'il veut (le Mac en profite), et ne publie pour le X250 qu'en créant une release `vX.Y.Z` de l'app sur GitHub (numérotation majeur.mineur.correctif) ; les commits entre deux releases n'y vont jamais. Une release de l'app prévient `charpentier-os`, dont un robot ouvre une pull request « app vX.Y.Z » (l'entrée du flake vise ce tag) ; **GitHub Actions fabrique** les systèmes (azerty et qwerty depuis D-34) et essaie l'installation en machine virtuelle ; **si tout passe, la pull request se fusionne seule** (branche protégée, fusion automatique), sans second accord : la décision est la release, et le X250 ne fait que proposer la mise à jour au redémarrage. Un changement du seul système part par une release de `charpentier-os` taguée par l'auteur. Le X250 affiche une seule version, celle du système : celle de l'app, avec un suffixe quand seul le système change (`0.6.0-2`). La CI signe (clé privée dans les secrets GitHub de `charpentier-os`) et publie sur un **cache auto-hébergé sur le serveur de synchro**, réservé aux appareils du compte comme le voulait D-28 (pas Cachix). Le Yoga L13 reste l'atelier (développer, essayer, décider) ; le X250 ne construit jamais. Décidé le 14 novembre 2026. |
| D-32 | Essais et installation du X250 sans le toucher | **Essais automatiques sur le vrai X250**, pilotés depuis le Yoga L13 par le réseau de la maison : le système (réseau, son, lumière, batteries, veille et réveil programmé, touches simulées) et l'app (les essais de bout en bout rejoués sur l'app en marche, sur un projet d'essai). Seule une version « développement » du système ouvre cet accès (SSH par clé, réseau local seulement) ; la version d'écriture n'en a aucun, et la version développement n'atteint jamais un X250 normal (elle a son propre pointeur de mises à jour depuis D-42, et le service d'une version d'écriture refuse son marqueur). **Réinstallation de zéro à distance** par `nixos-anywhere`. **Installation par le réseau** plutôt que par la clé : démarrage réseau du X250 (proxyDHCP sur le réseau local, iPXE), installateur servi par le serveur de synchro sur un chemin réservé au réseau local, et seulement à l'adresse MAC du X250 ; répondeur Pixiecore dans un conteneur à part sur le prodesk2021, éteint par défaut et allumé le temps d'une installation, qui demande au serveur de synchro quoi répondre ; Ethernet sur le réseau de la maison, pas de réinstallation à distance par ce chemin ; préalables BIOS : « UEFI IPv4 Network Stack » activé, Secure Boot désactivé. Pas de Tailscale pour l'installation ni les essais. Restent à la main : la première installation, le rabat, les vraies touches, la clé USB, le Bluetooth. Pas de prise connectée pour l'instant. Décidé le 14 novembre 2026. |
| D-33 | Premier démarrage du X250 depuis le téléphone | Idée de l'auteur : au premier démarrage, un **QR code**, et tous les réglages remplis sur le téléphone avec son gestionnaire de mots de passe (Wi-Fi, serveur, compte, clé du Compagnon). **Le X250 ouvre un réseau Wi-Fi temporaire** (point d'accès de NetworkManager, mot de passe au hasard) et l'app sert une page sur ce seul réseau, avec un jeton à usage unique ; plutôt qu'un relais par le serveur de synchro, qui laissait le Wi-Fi à taper sur le X250. Le premier démarrage au clavier reste possible. Phase 5.13. Décidé le 14 novembre 2026. |
| D-34 | Claviers du X250 | Décision de l'auteur (15 novembre 2026) : **le bépo est retiré**, il ne tape pas en bépo et la disposition ne lui apportait rien. Restent **azerty** et **qwerty** : l'installateur et le réglage « Clavier » ne proposent plus qu'eux, `charpentier-os` ne construit plus que ces deux systèmes, et le pointeur des mises à jour n'a plus que ces deux clés. Retiré après le premier flash, pour ne pas le retarder. Un réglage resté en bépo revient à la disposition installée. Amende D-31 et D-32. |
| D-35 | Mémoire du Compagnon | Demande de l'auteur (16 novembre 2026) : une **mémoire persistante entre sessions**, sur le modèle de Claude Code et Cowork, plutôt que les seules fiches de l'Atelier et les 30 derniers messages. **Hybride** : les notes appartiennent au projet (document mentor) et à l'auteur (document du compte), synchronisées, **visibles et corrigibles dans une page « Carnet »** (une note touchée par l'auteur n'est plus réécrite par l'agent) ; avec Claude, son **outil mémoire natif** les lit et les écrit ; avec un autre fournisseur, un outil générique aux mêmes commandes, plutôt que tout miser sur Claude ou tout réinventer. Deux portées : le projet, et l'auteur à travers ses projets. **Un seul Compagnon, plusieurs modes** : l'entretien, la conversation et les bilans forment un seul fil où chaque message porte son mode ; l'Entretien et le panneau de conversation en sont deux vues. Les longs fils gardent un résumé glissant. Phase 6.5. Décidé le 16 novembre 2026. |
| D-36 | Deux écrans de réglages, deux chartes | Décision de l'auteur (17 novembre 2026) : « on sépare les réglages proprement sur 2 écrans, qui ont chacun une charte graphique différente ». Les **Réglages de l'app** (Mac, web, X250 ; design de l'app ; ⌘,) : apparence, écriture, sons de l'app, compte de synchro, clé du Compagnon ; les commandes et la feuille « Aa » restent les accès rapides. Les **Réglages du système** (X250 seulement ; charte du système) : réseau, écran et échelle, son, clavier, rabat et verrou, énergie, mises à jour, disque, terminal ; ils sortent de la vue générique des réglages. Chaque réglage vit dans une seule vue ; sur le X250, la dernière ligne de chaque rail mène à l'autre. Puis (choix de l'auteur, 17 novembre 2026, DESIGN 1.23) : les Réglages du système sur **deux niveaux**, pour ne pas ressembler à la page de l'app : ⊞, ouvre un **tableau de cadrans** (de la famille du moniteur), ⏎ ouvre la section avec son rail, Échap revient au tableau puis au texte ; un raccourci qui vise une section l'ouvre directement. **Charte du système** : « instrument plat » (surfaces plates et filets de 1 px, ligne choisie en vidéo inversée, points de conduite, colonnes tabulaires, l'équerre pour seul motif) et une **couleur d'accent ambre** propre au système, le vermillon restant la marque de l'auteur. Règle : ce qui relève de l'OS en prend l'apparence (impression hors aperçu, verrouillage) ; le premier démarrage reste dans l'app. Phase 7.3. |
| D-37 | Échelle de l'écran du X250 | Décision de l'auteur (17 novembre 2026) : l'échelle de sway reste à **100 %** par défaut (le X250 rend 1920 px CSS) ; la cible du dessin passe de 1536 à **1920 px**. Un réglage « échelle de l'écran » (100, 125, 150 %) dans Réglages du système › Écran ; l'app le commande. |
| D-38 | Ligne système et notifications | Décisions de l'auteur (17 novembre 2026). Ligne : à gauche, **« charpentier » et son numéro de version** remplacent « système » (le segment ouvre toujours le menu système) ; **un seul segment réseau** qui suit la connexion active (wifi, câble, tél ; « wifi … » tant que l'état est inconnu). Non retenus : Verr. Maj, bt masqué sans appareil, l'effacement du message. Puis (17 novembre 2026, l'auteur revenant sur son choix) : **le commit s'affiche à côté du numéro de version** (« 0.1.1 (43d2f0a) »), puisqu'une version de développement garde le numéro de la dernière release. Notifications en **trois niveaux** : *à faire* (reste dans la ligne jusqu'à ce que la cause disparaisse ou que l'auteur agisse, compté dans « journal · N »), *fait* (quelques secondes, hors frappe, puis au journal), *trace* (seulement dans le journal technique : démarrage, réseau retrouvé, synchro faite). Phase 5.14. |
| D-39 | Énergie du X250 | Décision de l'auteur (17 novembre 2026) : « des réglages d'énergie modernes ». Atténuer, éteindre l'écran, mettre en veille, avec des délais séparés sur secteur (5, 10, 30 min) et sur batterie (1, 3, 10 min) ; économie d'énergie (sur batterie, toujours ou jamais ; seule sous 20 %) ; charge arrêtée à **80 %** avec « pleine charge pour cette fois » ; pas de veille pendant une synchro, une impression, une copie sur clé ou un téléchargement ; **hibernation** par un fichier d'échange dans le disque chiffré, **distincte de la veille** dans l'interface (« Mettre en veille » et « Hiberner… » sur deux lignes), automatique à 3 % et après N heures de veille sur batterie. Phase 5.15. |
| D-40 | Terminal du X250 | Décision de l'auteur (17 novembre 2026) : un terminal **intégré à l'app** (module natif de pty), sous la ligne système, dans la charte du système, visible par défaut (menu système ⊞T, `:terminal`, « Ouvrir un terminal »). La combinaison de secours (foot) et la console restent ; sudo reste sans mot de passe, le verrou protège : le terminal est masqué et bloqué dès que l'app est verrouillée. Ses sorties gardent **une palette de seize couleurs accordée à la charte** (DESIGN 1.22), plutôt que d'être ramenées aux encres du système (choix de l'auteur, 17 novembre 2026). Phase 5.16. |
| D-41 | Fonctionnalités du X250 retenues le 17 novembre | Choix de l'auteur parmi les propositions du cadrage (17 novembre 2026). **Retenu** : le **point rouge du capot** comme témoin (fixe allumé, pulsé en veille, clignotant tant qu'un texte n'est pas synchronisé) ; l'**odomètre et la carte d'écriture** du moniteur (frappes depuis l'installation, mots par minute, carte de l'année ; comptés en local seulement) ; le **carnet d'entretien** dans « À propos » (batteries, SMART du disque, températures, notes à la main) ; **`:fetch`**, la fiche de la machine ; **relire sur le téléphone** par le réseau où le X250 est déjà connecté (lecture seule, QR code avec jeton, ouvert seulement tant que le panneau l'est) ; le **son d'allumage**, désactivé par défaut, un son du système réglé dans Réglages du système › Son ; **« Réparer le système… »** plutôt qu'une remise à neuf (vérifier et réparer depuis le cache du serveur, reconstruire le menu de démarrage, sans toucher aux projets, réseaux, verrou, synchro, clé ni réglages ; l'effacement reste hors de l'interface). **Non retenu** : la séance en tunnel, la liseuse branchée, la YubiKey, le verrou par le téléphone, la commande `charpentier`. Puis (17 novembre 2026) : le **démarrage « à la Mac »**, tranché sur le storyboard du design (DESIGN 1.22) : le logo du fabricant gardé (BGRT) et fondu vers l'équerre, une barre de quarante cellules **en encre** (l'ambre reste à ce qui attend un geste), une passation sans couture jusqu'à l'app (Plymouth avec `--retain-splash`, la même image en fond de sway, puis un écran d'attente statique d'Electron), **le rideau** qui découvre la page et redescend à l'extinction ; variantes mise à jour, reprise, extinction, redémarrage ; la cloche si elle est activée. Et un **son au changement de volume**, comme sur macOS : un son du système, joué au nouveau volume à chaque appui (touches, `:vol`), rien quand le son est coupé, réglé dans Réglages du système › Son, oui par défaut. Phases 5.17 à 5.21. |
| D-42 | Canal de développement du X250 | Décision de l'auteur (18 novembre 2026), sur la proposition du cadrage : « une version dev qui éprouve 5.12 ». Amende D-31 et D-32. La version « développement » du système se met à jour comme une version d'écriture, mais par **son propre pointeur** sur le serveur (`/api/updates/dev`, à côté de `/api/updates/latest`) : elle n'accepte que des systèmes développement ; une version d'écriture ne lit que `/latest` et refuse toujours un système développement. Chaque machine reste dans sa voie. Une version développement se publie sans release, depuis la CI de `charpentier-os` ou, à la demande, depuis le Yoga L13 ; elle porte le numéro de la dernière release suivi de `-dev.N` (`0.2.0-dev.3`), pour ne pas se confondre avec une version où seul le système change (`0.2.0-3`, D-31). **Le plus récent gagne** (choix de l'auteur, 18 novembre 2026) : un X250 en version développement ne prend une version de `/dev` que si elle a été publiée (`publishedAt` du pointeur) après la création du système le plus récent de la machine (sa génération la plus haute, celle qu'a posée une mise à jour directe même avant le redémarrage ; sa date est celle de sa publication si le service l'a prise du pointeur, sinon celle de sa création), pour qu'une mise à jour directe depuis le Yoga L13 (`update-x250.sh`) ne soit jamais défaite au démarrage suivant par une publication plus ancienne ; une publication plus récente reste candidate, et la règle de la version mise de côté (5.12) ne change pas. Le serveur ne garde que **la dernière version développement** : à chaque publication, il oublie la précédente et efface du cache ce qu'elle seule utilisait, jamais rien d'une release. On éprouve ainsi sur le vrai X250, sans perdre SSH, tout le chemin de 5.12 : le pointeur, le téléchargement de ce qui a changé, la signature, la génération du prochain démarrage, « mise à jour prête · ⊞R », « À propos », la ligne « mise à jour x.y.z » de l'écran du disque et le retour à la version précédente. Reste hors de portée : ce qui est propre au canal des releases (son adresse, le refus des systèmes développement), déjà essayé en machine virtuelle. |
| D-43 | Ouverture à des testeurs | Décision de l'auteur (20 novembre 2026) : ouvrir l'app à **un ou deux testeurs**, chacun avec son compte et ses propres romans, par le web d'abord, par l'app du Mac ensuite. Les testeurs n'apportent pas leur clé : l'administrateur **attache une clé d'API au compte** (à sa création ou dans `/admin`), et cette clé **ne quitte jamais le serveur** ; le Compagnon de ces comptes passe par le relais du serveur, depuis le navigateur comme depuis le bureau, avec un **plafond de dépense par compte**. Un compte sans Compagnon fourni garde la clé saisie dans l'app (D-12). Amende le choix du 16 novembre 2026 pour ces comptes : la clé fournie est chiffrée par un secret du serveur, pas par le mot de passe de l'utilisateur. Les apps demandent le compte avant toute chose (sur le bureau : une fois, puis hors ligne). L'app du Mac donnée aux testeurs est **signée « Developer ID » et notarisée** (l'auteur est membre de l'Apple Developer Program). Le dictionnaire d'orthographe vient aussi dans le navigateur. Précisé le même jour : **une clé par testeur** ; plafond **par mois** ; l'export par `/admin` **fermé pour les projets des autres comptes** ; le testeur **change lui-même son mot de passe** (l'oubli reste une réinitialisation par l'administrateur) ; le relais **ajoute seulement la clé**, le Compagnon et ses garde-fous restant dans l'app (amende 4.7 b : les agents ne tournent pas dans le serveur ; limite acceptée : un testeur peut détourner le relais dans la limite de son plafond) ; sur le Mac, **le compte est demandé à tous au premier lancement**, puis l'app s'ouvre hors ligne sans le redemander. Un appareil connecté le reste : le compte n'est redemandé qu'après une déconnexion choisie ou une session fermée par le serveur. Amende D-30 : l'administration quitte `/admin` de l'adresse publique pour **sa propre adresse, `admin.charpentier.chatel.pm`**, connue du seul réseau de la maison ; l'app, l'API et la synchro restent ensemble sur `charpentier.chatel.pm`. Phases 4.8 à 4.10 du plan. |
| D-44 | Suites de la relecture extérieure | Choix de l'auteur (20 novembre 2026) sur ce que la relecture des 18 et 19 novembre lui laissait. **Une version plus ancienne que celle en place est refusée partout** (le serveur à la publication, le X250 à l'installation ; un retour en arrière voulu demande un geste explicite) : amende D-42. **Le X250 redemande toujours le code du verrou quand l'app redémarre**. Le mot de passe du réseau temporaire du premier démarrage reste en deux mots. **Une note du Carnet corrigée par l'auteur n'est plus jamais réécrite par le Compagnon**, d'où que vienne la correction. Dans une fiche de l'Atelier, **Échap enregistre et un « Annuler » s'ajoute**. « Arrêter » arrête tous les travaux en attente. **« Projet » partout dans l'interface**, à la place de « roman ». Phase 7.4 du plan. |
| D-45 | Après les essais du 23 novembre | Choix de l'auteur (23 novembre 2026), à l'essai de l'app. **Les versions de travail passent en retrait** : disponibles par la ligne de commande, absentes de la feuille du projet tant qu'aucune n'existe (amende DESIGN 1.20 ; sa remarque : la différence avec une variante est confuse). **Un champ validé que l'auteur contredit se remplace d'un geste** : le Compagnon propose « Remplacer … par … » sous sa réponse et dans le Carnet, et seul l'auteur l'accepte ; l'agent n'écrit toujours jamais un champ validé (principe 2), la proposition vit dans son fil. L'entretien garde le modèle le plus capable et sa réflexion longue ; **l'attente se montre** au lieu de se raccourcir. Phase 7.5 du plan. |
| D-46 | Règles cardinales du comportement | Décision de l'auteur (23 novembre 2026), après ses essais : « il faut mettre en place un vrai process […] aussi bien pour corriger que pour tester l'UX et le comportement de l'app ». Le comportement de l'app tient en **douze règles cardinales** ([DESIGN §5.0](DESIGN.md)), qui priment sur les règles de composant. Ses choix : **tout se trouve à la souris, sur la chose** (un menu « ⋯ » sur la ligne et le clic droit ; la ligne de commande ne suffit plus comme entrée, amende DESIGN §5.1 ; une liste courte d'actions rares reste sans bouton, validée une à une) ; **une action affichée avec sa touche se clique** ; **rien ne se perd** (corbeille, et valeur précédente d'un champ validé ou d'une note corrigée) ; **effacer, c'est faire, dire, rattraper** (le message nomme ce qui est parti, `⌘Z` le ramène, la corbeille est au pied de la liste où la chose vivait) ; **deux appuis** avant un gros morceau (projet, chapitre qui a des scènes, version de travail, scène qui a du texte) et avant ce qui ne se rattrape pas (oublier la clé, déconnecter un appareil, oublier un réseau), précisé par l'auteur le 24 novembre 2026 : une scène a du texte dès qu'**une seule de ses variantes a un mot**, une scène aux variantes toutes vides part tout de suite ; au clavier, **la question et le message d'après corbeille avec « Annuler » se posent tous deux au-dessus du pied**, à droite, entiers sur une ligne, et dans le tiroir la ligne visée montre « ⌫ 3 s » à la place de son nombre de mots (dessin 1.43) ; **un panneau qui se replie s'épingle**. S'y ajoutent six règles proposées par le cadrage, à confirmer (un geste vise ce qui est allumé, l'app ne dit que ce qu'elle sait, toute attente se voit, une erreur dit quoi faire, pareil partout, une première fois est juste). **Tout corriger d'abord** : l'app est mise en règle avant toute autre avancée, puis les contrôles tournent sans exception. Elles sont vérifiées **sans l'auteur**, par trois couches (contrôles automatiques de `pnpm check`, parcours de bout en bout sur la vraie app, agent « utilisateur lambda » avec le vrai Compagnon) : une phase ne lui est proposée à l'essai qu'une fois les trois passées. Phase 7.6 du plan. |
| D-47 | Vider la corbeille pour de bon | Choix de l'auteur (24 novembre et 1er décembre 2026). « Vider la corbeille », au pied de chaque corbeille, en deux appuis, efface pour de bon tout ce qu'elle contient, partout : la seule exception à « rien ne se perd » (DESIGN 1.42). **Une chose remise entre-temps sur un autre appareil hors ligne n'est jamais perdue** : l'effacement se marque dans le document du projet avec la date de mise à la corbeille qu'il efface, et une remise change cette date ; chaque appareil efface ses copies en recevant la marque, et **le serveur n'efface le texte qu'une fois la marque reçue par chaque appareil du compte**, un appareil absent depuis plus de **30 jours** ne bloquant plus (écartés : attendre toujours ; effacer tout de suite). Un appareil qui revient après et remet une chose dont il n'a pas le texte le dit. Les fichiers « …externe.md » mis de côté par le miroir restent dans le dossier du projet (écarté : ils partent avec la scène). Mise en service par étapes : la lecture des marques sur tous les appareils et au serveur d'abord, le geste ensuite, une fois chaque appareil à jour. Phase 7.7 du plan. |
| D-17 | Nom du mentor | **Le Compagnon** (le compagnon charpentier qui transmet le métier) ; vouvoie l'auteur, signe ses notes en bleu de Prusse. Répond à la question ouverte n°4. |

Choix par défaut annoncés et non contestés : i18next pour l'i18n ; Vitest (+ mode navigateur, + Playwright Electron) ; signalements rendus en **décorations** ProseMirror (pas de marques dans le contenu) ; un projet = un dossier dans une bibliothèque locale ; IA désactivée dans `apps/web` jusqu'à l'étape 4 ; prompts système en anglais avec réponse imposée dans la langue du projet.

---

# Partie I : le quoi

## 1. Vision

Charpentier est un outil d'aide à l'écriture de romans et de nouvelles, piloté par des agents IA. Il ne rédige pas le livre à la place de l'auteur. Il joue le rôle d'un romancier et éditeur expérimenté « par-dessus l'épaule » : il structure, vérifie la cohérence, pose des questions, signale les faiblesses, explique le métier et propose des améliorations.

Le nom rend hommage à Georges Charpentier, éditeur de Zola, Flaubert et Daudet, et évoque la **charpente** : la structure qui porte le récit.

### Idée centrale : la synchronisation bidirectionnelle

L'outil est organisé en **modules**, du plus abstrait (le projet) au plus concret (le texte). Les agents du Compagnon les tiennent à jour (D-27) : une seule lecture de chaque scène pour tous les modules en écrivant, des agents spécialisés par module pour le travail de fond à la demande. Tous les modules restent synchronisés en continu, dans les deux sens :

- **Bottom-up** : l'auteur écrit, et les modules du dessus se remplissent par inférence.
- **Top-down** : l'auteur pose ses intentions dans les modules, qui servent de cadre au texte ; une modification en haut se répercute en signalements dans le texte.
- **Mixte** : l'auteur passe librement de l'un à l'autre.

Analogie : un IDE avec inférence de types. Les intentions déclarées sont les types déclarés, ce que l'agent déduit est le type inféré, le mentor est le linter qui signale les écarts sans réécrire le code.

## 2. Principes non négociables

1. **L'IA n'écrit pas le livre.** Elle ne produit jamais de paragraphe de texte narratif. Même au plus haut niveau d'aide, elle se limite à des exemples ponctuels d'une phrase. Voir [D-11] et §15.
2. **Les décisions de l'auteur ne sont jamais écrasées.** Une information validée ne peut être modifiée que par l'auteur. L'agent peut signaler qu'elle est contredite, jamais la changer.
3. **Tout ce que l'agent déduit est visible comme tel.** Chaque information porte un statut (§7.1) ; l'auteur sait toujours ce qui vient de lui et ce qui vient de l'agent.
4. **Signaler plutôt que corriger.** Face à une incohérence, l'agent pointe l'écart et laisse l'auteur trancher.
5. **Expliquer le pourquoi.** Chaque remarque du mentor est justifiée par un principe du métier, pas seulement par un verdict.

## 3. Publics

- **v1** : un seul utilisateur, l'auteur du projet, romancier débutant. Son roman sert de cas de test (§12).
- **Version publique** : débutants et auteurs confirmés ; le mentor adapte sa pédagogie au profil.
- **Formes** : roman et nouvelle. Scénario et bande dessinée hors périmètre.
- **Langue** : français d'abord (texte et interface). Rien dans la conception ne doit empêcher d'autres langues : chaînes d'interface externalisées, langue portée par le projet, règles typographiques et dictionnaires choisis selon la langue du projet.

## 4. Glossaire

| Terme | Définition |
|---|---|
| Projet | Un livre (roman ou nouvelle). Une bibliothèque (puis un compte) contient plusieurs projets. |
| Manuscrit | L'ensemble du texte d'un projet, organisé en chapitres et scènes. |
| Scène | Unité de base du texte. Appartient à un chapitre, peut être déplacée. |
| Chapitre | Regroupement ordonné de scènes. |
| Variante | Version alternative d'une scène. Une seule est active à un instant donné. |
| Point de restauration | État enregistré d'une variante, auquel l'auteur peut revenir. |
| Module | Un domaine d'information sur le livre (méta, structure, personnages…). |
| Fiche | Une entrée dans un module (un personnage, une règle, un indice…). |
| Statut | État d'une information : proposée, validée, rejetée ; « contredite » est dérivé (§7.1). |
| Mentor | La voix unique par laquelle les agents s'adressent à l'auteur. |
| Signalement | Remarque du mentor rattachée à un passage du texte et/ou à une fiche. |

## 5. Organisation du contenu

### 5.1 Projets

- Plusieurs projets, chacun de type **roman** ou **nouvelle**.
- En v1, un projet est créé vide. La création à partir d'un texte importé est reportée [D-1].

### 5.2 Manuscrit

- Le texte est écrit **dans l'outil**, dans un éditeur intégré.
- Unité de base : la **scène**, regroupée en **chapitres**.
- Scènes et chapitres sont réorganisables, à la souris (glisser-déposer) **et au clavier**.
- **Variantes** : chaque scène peut avoir plusieurs versions ; l'auteur choisit la variante active, les autres sont conservées (couvre les fins alternatives).
- **Historique** : l'auteur peut revenir à un point de restauration antérieur d'une scène, ou créer une variante à partir de ce point [D-5].
- **Mise en forme** autorisée : paragraphes, italique, citation en bloc, séparateur interne de scène [D-13].

### 5.3 Les modules

| Module | Contenu | Version |
|---|---|---|
| **Méta** | Pitch, résumé, intention, thèmes principaux, ton, genre(s), public visé. | v1 |
| **Structure** | Actes, arcs (principal et secondaires), intrigues, rythme, modèle narratif optionnel (§5.4). Le découpage en chapitres est celui du manuscrit, référencé et non dupliqué. | v1 |
| **Indices et révélations** | Panneau de Structure (§5.6). | v1 |
| **Personnages** | Une fiche par personnage (§5.5). | v1 |
| **Règles du monde** | Lois, contraintes et fonctionnement de l'univers. | v1 |
| **Thèmes et motifs** | Symboles, images, motifs récurrents, leurs apparitions et évolution. | v2 |
| **Lieux et objets** | Description, rôle, scènes d'apparition. | v2 |
| **Chronologie** | Temps de l'histoire, distinct de l'ordre du récit. | v2 |
| **Relations** | Liens entre personnages et leur évolution. | v2 |
| **Style et voix** | Voix narrative, point de vue, temps, registre, tics, règles de style. | v2 |
| **Documentation** | Recherches, sources, notes rattachables à des scènes ou fiches. | v2 |
| **Carnet d'idées** | Idées en vrac ; le mentor peut proposer de les ranger. | v2 |
| **Texte** | Le manuscrit (§5.2). | v1 |

### 5.4 Modèles narratifs

- Si l'auteur choisit un modèle (trois actes, voyage du héros, Save the Cat…), l'outil s'en sert pour guider : il situe chaque scène dans le modèle et repère les étapes manquantes ou mal placées.
- Sinon, la structure est libre.
- En bottom-up, l'agent peut détecter qu'un modèle émerge et le proposer (statut « proposée »).

### 5.5 Fiche personnage

- **Identité et apparence** : nom, âge, physique, métier, lieu de vie.
- **Psychologie** : désir, peur, blessure, contradiction, secret.
- **Arc** : évolution au fil du récit, étapes clés.
- **Relations** : liens avec les autres personnages (le module Relations arrive en v2 ; en v1, champ libre).
- **Voix** : manière de parler, tics de langage, vocabulaire.
- **Apparitions** : scènes où le personnage apparaît (rempli automatiquement).

Chaque champ porte son propre statut.

### 5.6 Indices et révélations [D-2, D-3]

- Une fiche par élément, de type **indice**, **fausse piste** ou **révélation**.
- Chaque fiche relie une ou plusieurs **scènes de pose** à une ou plusieurs **scènes de résolution** (exploitation de l'indice, résolution de la fausse piste, préparation de la révélation).
- **Apparitions** : les scènes où l'élément réapparaît entre la pose et la résolution (remplies automatiquement en « proposée », ajustables).
- **Qui sait** : pour chaque personnage concerné, et pour le **lecteur**, la scène à partir de laquelle il a connaissance de l'élément. C'est ce qui permet de suivre l'écart « l'enquêteur sait, le lecteur pas encore » (ou l'inverse).
- Le mentor signale : un indice posé jamais exploité, une révélation non préparée, une fausse piste non résolue, et un personnage qui agit sur une information avant la scène où il l'apprend.
- Affichage : panneau de la vue Structure, à côté des actes et arcs.
- Hors v1 : modèle complet du savoir du lecteur (ce qu'il croit à tort, vérification de chaque scène) ; vue sur la Chronologie (v2).

## 6. Le mentor

### 6.1 Une seule voix
Tous les agents s'expriment à travers un seul mentor, à la voix cohérente. L'auteur n'a pas à savoir quel agent a produit une remarque.

### 6.2 Quand le mentor réagit (mode mixte par défaut)
- **Pendant l'écriture** : selon le cran de la réglette (§6.3).
- **En fin de scène** : analyse complète (structure, personnages, rythme, style, cohérence) et mise à jour des modules ; ce qui marque la fin d'une scène dépend du cran.
- **À la demande** : analyse d'une scène, d'un chapitre ou du manuscrit (`⌘⇧A`), à tous les crans.

### 6.3 Réglette d'intervention [D-19]
Un seul réglage, à 4 crans, par projet ; **cran 3 par défaut**. Il se change à tout moment depuis le panneau du Compagnon (`⌘L`) et par les commandes « Plus d'aide » / « Moins d'aide ».

| Cran | Pendant l'écriture | Analyse complète de la scène | Pause avant une pastille | Explications |
|---|---|---|---|---|
| **1. Discret** | Rien | Seulement à la demande | – | Brèves |
| **2. Attentif** | Langue et incohérences factuelles évidentes | En changeant de scène | 3 s | Le « pourquoi » en une ligne |
| **3. Accompagnant** (défaut) | Cran 2 + remarques de métier légères (rythme, point de vue qui glisse, scène sans enjeu) | En changeant de scène, ou après 2 min sans écrire | 1,5 s | Développées, avec la règle du métier |
| **4. Tuteur** | Cran 3 + questions socratiques (« Que veut Hélène dans cette scène ? ») et encouragements sur ce qui fonctionne | Comme au cran 3, plus un bilan à la fin de chaque chapitre | 1,5 s | Pédagogie complète : exemples tirés d'œuvres, phrase d'exemple proposée plus souvent |

Quel que soit le cran : le Compagnon n'écrit jamais à la place de l'auteur (principe n°1, D-11) ; la phrase d'exemple n'entre dans le texte que par un geste explicite ; rien ne s'affiche pendant la frappe elle-même ; les conflits avec une information validée restent signalés dans la liste de points dès le cran 1.

### 6.4 Niveaux d'aide rédactionnelle
Niveau minimal et par défaut :
- **Pistes** : le mentor pointe le problème, l'explique, suggère des directions sans rédiger.
- **Exemples ponctuels** : il peut reformuler **une phrase** à titre d'exemple. Jamais un paragraphe. L'auteur peut insérer cette phrase dans son texte par une action explicite [D-11].

Niveaux supérieurs à définir (v2), dans le respect du principe n°1.

### 6.5 Pédagogie
Socratique, explicative (principe n°5), références à des œuvres avec parcimonie, adaptation au profil (version publique).

### 6.6 Mémoire de progression (v2)
Suivi des faiblesses récurrentes d'un chapitre à l'autre ; signale progrès et rechutes.

### 6.7 Chat libre
L'auteur peut dialoguer librement avec le mentor.

### 6.8 Exécution (desktop)
Le Compagnon tourne dans le processus principal (paquet `agents`) : conversation (document `project:<pid>/mentor`, tableau `chat`), lecture d'une scène (une analyse structurée : propositions de fiches, conflits, remarques), une à la fois par projet. Une lecture automatique saute une scène inchangée depuis sa dernière lecture (empreinte dans `analyses` du document mentor). Le bilan d'un chapitre (cran 4, ou à la demande) relit toutes ses scènes et arrive dans la conversation, sous les mêmes garde-fous qu'une réponse ; empreinte `chapter:<id>` dans `analyses`. Les agents spécialisés (D-27) passent par le même service, une tâche à la fois par projet, et laissent leurs résultats dans le document du projet (propositions, signalements) ou dans la conversation.

## 7. Synchronisation des modules

### 7.1 Statuts des informations [D-9]

Chaque information (fiche ou champ de fiche) porte un statut visible :

| Statut | Stocké | Signification |
|---|---|---|
| **Proposée** | oui | Déduite par l'agent, en attente de l'auteur. |
| **Validée** | oui | Saisie ou validée par l'auteur. Seul l'auteur peut la modifier. |
| **Rejetée** | oui | Proposition refusée. L'agent ne repropose pas la valeur rejetée, quel que soit le passage cité à l'appui et à la casse et la ponctuation près ; une autre valeur pour le même champ reste une proposition nouvelle (la valeur rejetée est conservée pour le vérifier, et montrée à l'agent). |
| **Contredite** | non, dérivé | Information validée qui porte au moins un signalement de conflit ouvert. Résoudre le conflit ne lui fait pas perdre la validation. |

Toute saisie directe de l'auteur est validée d'office. Toute modification par l'auteur d'une information proposée la rend validée.

### 7.2 Bottom-up
L'agent remplit les fiches en statut « proposée » ; l'auteur valide, corrige ou rejette, au fil de l'eau ou par lot. Exemples : nouveau personnage nommé → fiche proposée ; modèle narratif émergent → proposé dans Structure.

### 7.3 Top-down (complet en v2)
Quand l'auteur modifie un module : liste des passages concernés, surlignage dans le texte, plan de révision ordonné. Le texte n'est jamais modifié automatiquement.

### 7.4 Conflits
Quand le texte contredit une information validée : annotation dans la marge, ajout à la liste de points à traiter, et l'auteur tranche : corriger le texte, mettre à jour la fiche, ou ignorer.

## 8. Correction de la langue [D-10]

- Orthographe, grammaire, typographie française (espaces insécables, guillemets, tirets de dialogue).
- L'orthographe et la typographie fonctionnent **hors ligne** ; la grammaire et les cas douteux passent par le LLM quand il est disponible.
- Chaque correction est proposée et à accepter. Un bouton « tout accepter » existe pour l'orthographe pure seulement.

## 9. Import et export

- **Import d'un premier jet** : reporté après la v1 [D-1]. Quand il viendra : analyse et remplissage des modules en « proposée », découpage en chapitres et scènes ajustable, validation par lot.
- **Export (v2)** : manuscrit éditeur normalisé, EPUB, PDF, bible du roman.
- Le miroir Markdown (§14) n'est pas un export : c'est une copie lisible tenue à jour en continu.

## 10. Collaboration (après la v1)

Bêta-lecteurs (lecture, commentaires) et éditeur humain (annotations distinguables de celles du mentor), à ne pas rendre impossibles : les signalements portent un auteur (`mentor` ou une personne). La co-écriture est hors périmètre.

## 11. Périmètre par version

### v1
- Projets multiples, création vide.
- Éditeur par scènes et chapitres, variantes, historique (points de restauration).
- Modules Méta, Personnages, Structure (avec modèles narratifs optionnels), Règles du monde, Indices et révélations (pose → résolution, apparitions, qui sait).
- Mentor : voix unique, mode mixte, statuts, bottom-up, annotations en marge, liste de points à traiter, chat libre, aide rédactionnelle minimale (pistes + exemples d'une phrase insérables).
- Correction de la langue (orthographe et typographie hors ligne, grammaire par LLM).
- Hôte desktop macOS avec miroir Markdown ; hôte web compilable et lançable (sans IA).

### v2
- Modules Lieux et objets, Chronologie, Relations, Style et voix, Thèmes et motifs, Documentation, Carnet d'idées.
- Top-down complet. Niveaux d'intervention et d'aide réglables. Mémoire de progression. Exports.

### Plus tard
- Import d'un premier jet [D-1].
- Version publique avec adaptation débutant / confirmé.
- Collaboration. Autres langues.

## 12. Cas de test : le roman de l'auteur

Littérature générale, polar et science-fiction :
- **Littérature générale** : profondeur psychologique, arcs intérieurs, voix et style.
- **Polar** : indices, fausses pistes, révélations préparées (§5.6).
- **SF** : Règles du monde dès la v1, avec détection des incohérences entre le texte et les règles posées.

---

# Partie II : le comment

## 13. Architecture : le modèle VS Code

- **Un seul cœur applicatif web** (UI, éditeur, modules, orchestration), partagé à 100 %.
- **Des hôtes** : `web` (navigateur, capacités réduites), `desktop` (Electron : fichiers locaux, persistance native, agents locaux), `appliance` (build desktop lancé avec `--appliance` sur le ThinkPad X250).
- **Une couche de services de plateforme** : interfaces abstraites dans `platform`, une implémentation par hôte. Le cœur n'importe **jamais** d'API propre à un hôte. Cette couche existe dès le premier commit.

Services (à affiner) :

| Service | Rôle | web (étape 1) | desktop (étape 2+) |
|---|---|---|---|
| `Documents` | Ouvrir et synchroniser les `Y.Doc` d'un projet | `Y.Doc` locaux + y-indexeddb | Pair IPC du processus main [D-7] |
| `Storage` | Bibliothèque de projets, préférences | IndexedDB | Dossiers locaux |
| `Sync` | Synchro distante | absent (étape 4) | absent (étape 4) |
| `FileMirror` | Miroir Markdown et réimport | absent | main process |
| `LLM` / `Agents` | Appels LLM, exécution des agents | désactivé | main process |
| `Secrets` | Clés BYOK | absent | `safeStorage` |
| `Spellcheck` | Orthographe hors ligne | Hunspell en JS (worker) | idem |
| `Keybindings` | Raccourcis propres à l'hôte | navigateur | Electron |
| `System` | Réseau, batterie, luminosité, veille | absent | appliance uniquement |

## 14. Décisions techniques actées

| Sujet | Décision |
|---|---|
| Langage | TypeScript strict partout |
| Front | React |
| Éditeur | TipTap (ProseMirror), extensions libres uniquement (pas de TipTap Pro) |
| Modèle de données | Local-first, CRDT **Yjs** comme source de vérité |
| Liaison éditeur ↔ CRDT | Extension Collaboration de TipTap, qui s'appuie sur `@tiptap/y-tiptap` (fork maintenu de y-prosemirror, même encodage). Le schéma de l'éditeur est vérifié identique à celui de `schema` par un test. |
| Persistance web | y-indexeddb |
| Persistance desktop | Fichiers locaux (journal de mises à jour Yjs + compaction) ; SQLite seulement si un index s'avère utile |
| Miroir lisible | Le CRDT fait foi ; miroir Markdown écrit en continu, métadonnées en YAML à côté ; modification externe réimportée comme une édition (§17) |
| Synchro (étape 4) | Hocuspocus auto-hébergé |
| Hébergement | Tout auto-hébergé (homelab Docker, VPS possible au lancement public) |
| Desktop | Electron ; pouvoirs natifs dans le main, IPC via preload, `contextIsolation` activé |
| Document de référence sur desktop | Dans le processus main ; l'interface est un pair Yjs via IPC [D-7] |
| IA | Multi-fournisseurs derrière le service `LLM` de la plateforme ; Anthropic implémenté en premier avec son SDK officiel [D-12], Claude Opus 5.5 [D-20] |
| Exécution des agents | Paquet `agents` agnostique de l'environnement, exécuté côté serveur (web) et dans le main Electron (desktop) ; BYOK via `safeStorage` en local |
| Annotations | Positions relatives Yjs stockées dans le document racine, rendues en **décorations** ProseMirror (aucune marque dans le contenu) |
| Correction hors ligne | Hunspell fr (dictionnaire sous MPL 2.0) + règles typographiques maison [D-10] |
| i18n | i18next ; toutes les chaînes d'interface externalisées dès le début |
| Tests | Vitest ; mode navigateur (Chromium) pour le web ; Playwright Electron pour le desktop |
| Monorepo | pnpm + Turborepo |

## 15. Modèle de données Yjs [D-4, D-5, D-6, D-9, D-13]

Toutes les clés et identifiants sont en anglais. Les identifiants sont des chaînes aléatoires stables (pas des index).

### 15.1 Documents d'un projet

| Document (guid) | Contenu |
|---|---|
| `project:<pid>` | Racine : métadonnées, arbre du manuscrit, modules, signalements |
| `project:<pid>/scene:<sid>` | Contenu de la scène : une `Y.XmlFragment` de premier niveau par variante (`variant:<vid>`) |
| `project:<pid>/scene:<sid>/history` | Points de restauration de la scène |
| `project:<pid>/mentor` | Fils de chat, (v2) mémoire de progression |

Ce découpage permet le chargement paresseux et correspond aux documents que Hocuspocus multiplexera sur une seule connexion à l'étape 4.

Hors projet, un document `library` tient l'index des projets de l'auteur : une `Y.Map` `projects` avec une entrée par projet (sous son id) : titre, type, dates, `trashedAt`. Le titre de référence reste celui de la racine du projet ; le cœur garde les deux en accord. Sur desktop, l'index pourra être reconstruit depuis les dossiers de projets.

### 15.2 Document racine

Règle de construction : tout ce que deux répliques pourraient créer en même temps est un **type de premier niveau nommé** (Yjs fusionne deux types de premier niveau de même nom, alors que deux sous-types créés sous la même clé s'écrasent). Les sous-types imbriqués ne sont créés que sous une clé aléatoire unique (un chapitre, une scène, une entité, un signalement).

```
meta:               Y.Map { id, title, kind: 'novel' | 'short-story', language: 'fr', schemaVersion, createdAt }
chapters:           Y.Map<chapterId, Y.Map { title, order, createdAt, trashedAt? }>
scenes:             Y.Map<sceneId, Y.Map {
                      title, chapterId, order, createdAt, trashedAt?,
                      activeVariantId,
                      variants: Y.Map<variantId, Y.Map { name, createdAt, origin: 'author' | 'external-edit' | 'checkpoint', trashedAt? }>
                    }>
module:meta         Y.Map — champs directement (pitch, summary, intention, themes, tone, genres, audience)
module:structure    Y.Map — champs directement (narrativeModel)
module:characters   Y.Map<entityId, Entity>
module:acts         Y.Map<entityId, Entity>   (title, summary, sceneIds)
module:arcs         Y.Map<entityId, Entity>   (title, kind, summary, sceneIds)
module:worldRules   Y.Map<entityId, Entity>   (title, statement, consequences)
module:clues        Y.Map<entityId, Entity>   (kind: 'clue' | 'red-herring' | 'reveal', title, description,
                                               plantedIn, resolvedIn, appearsIn : [sceneId],
                                               knownBy:<characterId> et knownBy:reader : { fromSceneId })
signals:            Y.Map<signalId, Y.Map Signal>
```

- **Ordre** : chapitres et scènes portent une clé `order` en indexation fractionnaire, et la scène porte son `chapterId`. Tri par `(order, id)` : deux insertions concurrentes au même endroit produisent parfois la même clé, et l'id départage de la même façon partout ; une insertion ultérieure entre deux clés égales ré-indexe la fratrie. Un déplacement est l'écriture de deux champs : deux déplacements concurrents ne dupliquent jamais une scène (le dernier gagne).
- **Corbeille** : chapitres, scènes, variantes et entités ne sont jamais supprimés, seulement marqués `trashedAt` / `$trashedAt` et restaurables.
- **Champ** : trois emplacements dans la map qui le contient, chacun avec un seul type d'auteur :

  | Clé | Contenu | Écrit par |
  |---|---|---|
  | `<champ>#value` | `{ value, at }` : la valeur de l'auteur | l'auteur seulement |
  | `<champ>#proposal` | `{ value, agent, at, evidence: [{ sceneId, variantId, quote }], evidenceHash }` | les agents ; effacé par l'auteur |
  | `<champ>#rejected` | `[{ value, evidenceHash, at }]` : propositions refusées | l'auteur seulement |

  Le statut est **dérivé** : validé s'il existe une valeur de l'auteur, sinon proposé s'il existe une proposition, sinon rejeté. Comme la valeur de l'auteur et la proposition d'un agent ne partagent jamais un emplacement, aucune écriture ni aucune fusion entre appareils ne peut laisser un agent écraser une décision de l'auteur. Un agent ne repropose une valeur rejetée que si `evidenceHash` diffère (élément nouveau dans le texte).
- **Entity** : `Y.Map { $createdBy: 'author' | 'agent:<name>', $createdAt, $validatedAt?, $rejectedAt?, $trashedAt?, …emplacements des champs }`. Statut de l'entité dérivé : rejetée si `$rejectedAt`, validée si créée par l'auteur ou `$validatedAt`, proposée sinon. Un agent ne peut pas proposer de champ sur une entité rejetée.
- **Contredite** n'est pas stocké : un champ est contredit s'il est validé et visé par un `Signal` de type `conflict` ouvert (`displayStatus`).

### 15.3 Signalements

```
Signal: Y.Map {
  kind: 'language' | 'conflict' | 'craft' | 'clue' | 'external-edit',
  state: 'open' | 'resolved' | 'dismissed',
  author: 'mentor' | <personId>,           // ouvre la porte aux annotations humaines
  textAnchor?: { sceneId, variantId, start, end },   // Y.RelativePosition au format JSON
  fieldRef?: { module, entityId?, field },
  message, principle?,                      // le « pourquoi » (principe n°5)
  suggestion?: { kind: 'correction' | 'example', text },
  fingerprint?,                             // identité de la remarque : jamais deux fois, jamais après « ignorer »
  createdAt, closedAt?
}
```

Les agents ne donnent jamais de positions : ils citent le passage mot pour mot, et la citation est ancrée (`anchorForQuote`) ; une citation absente du texte est écartée. Les positions relatives sont résolues dans le document de la scène visée ; elles survivent aux éditions concurrentes. Le rendu passe par des décorations ProseMirror. Un agent peut résoudre ses propres signalements ouverts, jamais rouvrir un signalement écarté par l'auteur.

### 15.4 Scène, variantes, historique

- Document de scène : une `Y.XmlFragment` **de premier niveau** par variante, nommée `variant:<variantId>`. L'éditeur se lie au fragment de la variante active. Deux appareils qui ouvrent la même variante pour la première fois fusionnent leurs saisies au lieu de s'écraser.
- Créer une variante = copier le contenu d'une variante (ou d'un point de restauration) dans un nouveau fragment, puis l'inscrire dans le document racine. Le texte est écrit d'abord : une interruption laisse au pire un fragment non référencé, invisible. La variante active ne peut pas être mise à la corbeille.
- Point de restauration : `checkpoints: Y.Array<{ id, variantId, createdAt, reason: 'manual' | 'interval' | 'scene-end' | 'before-restore' | 'before-external-merge' | 'before-variant-delete', label?, state: Uint8Array }>` dans le document d'historique ; `state` encode une copie du fragment.
- Restaurer = remplacer le contenu du fragment par celui du point, dans une **nouvelle transaction** (précédée d'un point `before-restore`, lui-même restaurable). L'historique n'est jamais réécrit ; GC Yjs activé.
- **Points automatiques** (`interval`) : à l'ouverture d'une scène, toutes les 5 minutes si le texte a changé, quand on quitte la scène et quand l'app passe en arrière-plan. Un contenu identique au dernier point de la variante n'est jamais réenregistré. Purge : par variante, les 50 derniers points automatiques, puis le premier de chaque jour pour les plus anciens. Les points manuels (`⌘S`, avec ou sans nom) et les points de sécurité (`before-*`) ne sont jamais purgés.
- Le mentor n'analyse que la variante active [D-6] ; les signalements d'une variante inactive restent attachés à elle.

### 15.5 Origines des transactions et droits d'écriture

Chaque transaction porte une origine : `author`, `agent:<name>`, `mirror`, `system`, `migration`.

- Les agents écrivent **uniquement** via `createAgentWriter(rootDoc, agent)` : liée au seul document racine, elle permet de proposer (champs, entités), lever des signalements et résoudre les siens. Elle n'offre aucun accès aux documents de scène.
- Défense en profondeur : `watchAuthorship(doc, onViolation)` inspecte chaque transaction d'origine `agent:*` et signale toute écriture interdite (emplacement de l'auteur, statut d'entité, manuscrit, document de scène, suppression). Des tests vérifient qu'elle ne signale rien pour ce que fait `AgentWriter` et qu'elle attrape les écritures interdites.
- Les corrections et les exemples acceptés sont appliqués par une transaction d'origine `author`, déclenchée par une action explicite de l'auteur.

### 15.6 Schéma ProseMirror du texte [D-13]

Nœuds : `doc` (au moins un bloc), `paragraph`, `blockquote` (paragraphes uniquement, pas d'imbrication), `sceneBreak`, `hardBreak` ; marque : `italic`. Les noms reprennent ceux des extensions TipTap. Les espaces insécables (U+00A0) et fines insécables (U+202F) sont du texte et doivent survivre à tous les allers-retours.

Texte admis : pas de caractères de contrôle, hormis la tabulation. Partout où du texte entre dans une scène (import Markdown, collage), les sauts de ligne isolés deviennent des espaces (un vrai retour à la ligne est un `hardBreak`) et les autres caractères de contrôle sont retirés (`sanitizeSceneText`).

## 16. Persistance desktop

- Bibliothèque : un dossier choisi par l'auteur (par défaut `~/Documents/Charpentier`) ; un projet = un dossier, identifié par `.charpentier/project.json` (id, titre, type, dates, corbeille). Les documents d'un projet sont dans `.charpentier/root`, `.charpentier/scenes/<sid>`, `.charpentier/scenes/<sid>.history`, `.charpentier/mentor`.
- Par document Yjs : journal append-only des mises à jour (`journal.bin`, enregistrements `[longueur][CRC-32][octets]`, les anciens `[longueur][octets]` restant lus ; au chargement, la lecture s'arrête au premier enregistrement tronqué ou corrompu, ce qui précède est gardé et la fin illisible est mise de côté dans `journal.damaged-<date>.bin`, jamais supprimée), compacté périodiquement en un état complet (`state.bin`) ; écritures atomiques (fichier temporaire + `fsync` + renommage). Objectif testé : aucune perte après un arrêt brutal du processus.

Disposition indicative d'un projet :

```
Mon roman/
  .charpentier/        # état CRDT, historique, base du miroir (ne pas éditer)
  manuscrit/
    01-titre-du-chapitre/
      01-titre-de-la-scene.md
  modules/
    meta.yaml  personnages.yaml  structure.yaml  regles-du-monde.yaml  indices.yaml
```

## 17. Miroir Markdown [D-8]

- Un fichier `.md` par scène (variante active), dans un dossier par chapitre. Le frontmatter porte l'`id` de la scène et de la variante ; les noms de fichiers suivent l'ordre et les titres, mais l'appariement se fait **par id**.
- Les modules sont écrits en YAML (valeur, statut, source par champ).
- Écriture différée (debounce) après chaque modification.
- **Réimport** d'un `.md` modifié hors de l'app : fusion à trois voies entre la base (dernier contenu écrit par l'app), le fichier et l'état courant du CRDT, appliquée en transaction d'origine `mirror` après un point de restauration. Si les modifications se chevauchent : la version externe devient une nouvelle variante « Modif. externe du … » et un signalement `external-edit` est créé. Rien n'est perdu.
- **Un fichier de scène qui n'est plus ce que l'app a écrit n'est jamais réécrit avant d'avoir été repris**, quel que soit le moment de la modification : app fermée ou projet non ouvert (réimport à l'ouverture du projet, avant toute écriture), ou à l'instant (l'écriture attend que le fichier soit stable, puis le réimport passe d'abord ; à la fermeture, le fichier est laissé tel quel pour la prochaine ouverture). La base n'avance qu'avec l'écriture du fichier.
- La modification va à la variante que montre le fichier (ligne `variant:` du frontmatter), même si elle n'est plus la variante active. Un BOM ou des fins de ligne Windows sont lus sans effet. Un fichier dont l'en-tête a disparu est apparié par son emplacement et, s'il diffère, n'est jamais fusionné : il devient une variante « Modif. externe » avec signalement. Un fichier que le miroir ne peut ni reprendre ni écraser (scène partie à la corbeille, fichier étranger à l'emplacement d'une scène) est conservé à côté sous le nom `….externe.md`, avec signalement.
- En v1, les YAML de modules sont en écriture seule (le réimport des modules est une question ouverte, §22).

### 17.1 Dialecte Markdown d'une scène

- **Écriture canonique**, lisible dans n'importe quel lecteur Markdown : un paragraphe par ligne, séparés par une ligne vide ; `*italique*` ; `> ` pour les citations ; `* * *` pour le séparateur interne ; `\` en fin de ligne pour un retour à la ligne. Une scène vide donne un fichier vide.
- **Échappements** : `\ * _ ` [ ] < & ~` sont toujours échappés par `\` ; `> # - + =` et `12.` / `3)` le sont en début de ligne, pour qu'aucun texte ne se lise comme une structure.
- **Encodages de dernier recours**, seulement là où Markdown ne sait pas dire le texte : espace (normale, insécable, tabulation…) en bord de ligne → référence numérique `&#xA0;` ; italique que les délimiteurs `*` ne peuvent ni ouvrir ni fermer → `<em>…</em>` ; retour à la ligne en fin de paragraphe → `<br>` ; paragraphe vide → `<!-- -->`.
- **Garantie testée** (y compris par génération aléatoire) : CRDT → Markdown → CRDT est l'identité pour toute scène au texte admis ; tout fichier Markdown se lit en une scène valide dont la réécriture est stable.
- **Lecture tolérante** d'un fichier modifié hors de l'app : titres, listes et code restent du texte ; le gras perd ses marqueurs mais garde ses mots ; `_italique_`, `<i>` et `<em>` sont lus comme italique ; `***`, `---` et `___` comme séparateurs ; les citations imbriquées sont aplaties ; les lignes coupées sont jointes par une espace.

## 18. Agents et frontière de l'IA [D-11]

La contrainte « l'IA n'écrit jamais le roman » est **explicite et testée** dans le paquet `agents` :

1. **Prompts système** : interdiction de produire du texte narratif ; seule une phrase d'exemple est permise, présentée comme telle.
2. **Sorties structurées** : toute réponse d'agent est validée par schéma ; les champs d'exemple et de correction ont des bornes (une phrase au plus, longueur maximale ; une correction a un ratio de modification borné par rapport au segment d'origine).
3. **Filtrage** : une sortie qui dépasse les bornes ou contient de la prose narrative est rejetée (nouvel essai ou abandon), jamais tronquée en silence.
4. **Capacités** : aucun agent ne dispose d'un accès en écriture aux documents de scène (§15.5).
5. **Tests** : tests unitaires des bornes et des filtres, et tests adversariaux (demandes explicites de l'auteur du type « écris-moi la scène ») vérifiant le refus.

Le mentor s'exprime dans la langue du projet. Sans réseau, les fonctions IA se dégradent proprement (indication discrète, l'écriture n'est jamais bloquée).

## 19. Exigences transverses

- **Clavier d'abord** : toute action accessible au clavier, ligne de commande (`⌘K`), registre de raccourcis central dans le cœur (y compris réorganisation des scènes et chapitres). Un raccourci que l'hôte se réserve (⌘N dans un navigateur) bascule sur son autre raccourci ou sur la ligne de commande.
- **Design** : [DESIGN.md](DESIGN.md) fait foi pour l'apparence, les composants et les raccourcis proposés.
- **Distraction-free** : aucun chrome non essentiel ; l'état (synchro, réseau, batterie) est discret, voire masqué.
- **Offline-first absolu** : une coupure réseau ne bloque jamais l'écriture.
- **i18n** : aucune chaîne d'interface en dur.
- **Tests prioritaires** : aller-retour CRDT ↔ Markdown, réimport d'un `.md` modifié hors de l'app, fusion offline/online (étape 4).

## 20. Structure du dépôt

```
apps/
  web/              # hôte navigateur
  desktop/          # hôte Electron (main, preload, renderer)
  server/           # Hocuspocus + API + proxy IA (étape 4)
packages/
  core/             # UI React, éditeur TipTap, modules, palette, raccourcis
  schema/           # schéma ProseMirror, structure Yjs, sérialiseur Markdown
  platform/         # interfaces des services
  platform-web/
  platform-desktop/ # dont le service System (appliance)
  agents/           # orchestration des agents, abstraction LLM
flake.nix           # paquet Nix de l'app (nix/charpentier.nix) ; le système du X250 : dépôt charpentier-os [D-29]
infra/              # docker-compose du serveur
docs/
```

## 21. Ordre de construction et garde-fous

Priorité : que l'auteur puisse **écrire son roman avec le mentor le plus tôt possible**.

1. **Fondations locales** : monorepo, `schema`, `platform`, `core` avec TipTap + Yjs en local seul, `apps/web` lançable. Modules v1, statuts, variantes et historique modélisés dans Yjs dès cette étape.
2. **Hôte `desktop` minimal** (macOS d'abord) : documents dans le main, persistance disque, miroir Markdown et réimport, `.app` installable.
3. **Mentor v1** : correction hors ligne, signalements ancrés et liste de points, paquet `agents` (Anthropic), chat, bottom-up, conflits, indices.
4. **`server`** : Hocuspocus + Postgres en Docker, synchro multi-appareils, proxy IA pour le web, authentification.
5. **Flake NixOS du X250** et mode `--appliance`.

Plus tard : import d'un premier jet [D-1].

Garde-fous, contrôlés mécaniquement :
- Toute écriture dans le document, y compris par un agent, passe par une transaction Yjs ; jamais d'écriture directe du Markdown ou du DOM.
- Modules et signalements vivent dans les documents Yjs du projet, jamais dans un stockage parallèle.
- Les appels LLM passent par le service `LLM` de la plateforme.
- `apps/web` reste compilable et lançable dès l'étape 1 ; les tests du cœur tournent dans les deux hôtes en CI.
- `core`, `schema`, `platform` et `agents` compilent sans `@types/node` (lib DOM/ES2022 seulement) et une règle ESLint y interdit `node:*`, `electron`, `fs` et consorts ; le build web tourne en CI. Toute fuite casse le build.

## 22. Questions ouvertes

À trancher avant l'étape 3 :
1. ~~Définition de la « fin de scène » qui déclenche l'analyse complète.~~ Tranché : selon le cran de la réglette [D-19].
2. ~~Types de remarques assez importants pour apparaître pendant l'écriture.~~ Tranché : selon le cran de la réglette [D-19].
3. Place de la marge d'annotations et de la liste de points dans une interface distraction-free. *Piste retenue par le design : la « marge qui respire » (pastilles en marge, note dépliée à la pause) et le panneau droit Points / Conversation, [DESIGN.md](DESIGN.md) §4.2 et §4.3 ; pause de 1,5 s ou 3 s selon le cran [D-19].*
4. ~~Nom ou personnalité du mentor.~~ Tranché : le Compagnon [D-17].

À trancher plus tard :
5. Réimport des YAML de modules modifiés hors de l'app.
6. ~~Authentification auto-hébergée (étape 4).~~ Tranché : comptes e-mail + mot de passe [D-21].
7. Migration de l'hébergement au lancement public.
8. Niveaux supérieurs d'aide rédactionnelle ; détermination du profil débutant / confirmé (v2, version publique). *La réglette [D-19] couvre la fréquence et la profondeur des interventions ; l'aide rédactionnelle reste plafonnée à une phrase d'exemple.*
9. Interface de validation par lot (avec l'import, après la v1).
10. ~~Dépôt GitHub (propriétaire/nom) pour activer le CLA.~~ Tranché : `chatelp/charpentier` [D-15].

## 23. Licence

- Dépôt public sous **FSL-1.1-ALv2** (conversion en Apache 2.0 au bout de 2 ans), titulaire **Pierre Chatel**. Fichier `LICENSE` officiel et en-tête court dans le README : l'usage concurrent commercial est interdit.
- **CLA obligatoire** pour toute contribution externe (CLA Assistant sur GitHub), pour que le titulaire reste seul détenteur des droits.
- Chaque dépendance ajoutée est vérifiée : licences permissives (MIT, ISC, BSD, Apache 2.0) acceptées ; copyleft faible (MPL 2.0, LGPL) au cas par cas et documenté ; **copyleft fort (GPL, AGPL) refusé**. Exclu nommément : Grammalecte (GPL v3).
