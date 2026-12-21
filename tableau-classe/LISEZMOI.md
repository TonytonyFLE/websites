# Tableau de classe Didac (v1.1, 27.11.2026)

Site statique (HTML/CSS/JS, aucune installation), FR/DE, aux couleurs de la charte Didac.
En ligne : https://tonytonyfle.github.io/websites/tableau-classe/

## Fichiers
- `index.html` : la page
- `app.css` : mise en page (palette Didac, Atkinson Hyperlegible Next)
- `app.js` : pages, widgets, classes, sauvegarde
- `prof.js` : espace prof chiffré (agenda, absences, notes, checklist)
- `i18n.js` : tous les textes FR et DE
- `icones.js` : icônes Streamline Core Flat recolorées Didac
- `assets/` : logo blanc (bandeau), logo noir (PDF), favicon « d »

## Architecture et données
- Pas de serveur : tout tourne dans le navigateur (GitHub Pages).
- Pages, outils et listes de classe : `localStorage` du navigateur (prénoms seulement).
- Espace prof : mot de passe → PBKDF2-SHA256 (310 000 itérations) → AES-GCM 256.
  Seul le coffre chiffré est stocké. Verrouillage auto après 20 min.
  Mot de passe oublié = données perdues (pas de récupération).
- Changer d'ordinateur : Classes ou Réglages → « Sauvegarder (fichier) », puis « Restaurer » sur l'autre poste.
- Export PDF du texte : impression du navigateur → « Enregistrer en PDF » (A4, logo, adresse Didac).
- Notes : échelle suisse, note = points / max × 5 + 1, arrondi 0,5 / 0,25 / 0,1, moyenne pondérée, export CSV.

## Pistes v2
Synchronisation entre ordinateurs (nécessite un backend hébergé en Suisse/UE et l'accord de Didac),
widget symboles de travail, horaire des pauses.

## v1.1 (retours de Tony, 27.11.2026)
Minuteur « Allégé » (cercle + temps, clic = démarrer/pause), noms déplaçables entre groupes,
dés D4/D6/D8/D10/D12/D20 + pièce, évènements planifiés dans Espace prof › Agenda (non chiffrés)
et repris par le compte à rebours, planning avec icônes Didac en mode checklist ou liste,
widget Sticker (icônes Didac), formes dans le dessin (ligne, flèche, rectangle, cercle, triangle, étoile, remplissage, annuler),
bouton « ← Retour au tableau » dans le bandeau quand l'espace prof est ouvert.

## v1.2 (27.11.2026) : emploi du temps et documents
- Espace prof › Emploi du temps : grille vide lundi–vendredi, lignes = créneaux Didac Bern
  (08:40–09:20 … 16:40–17:20, pause de midi 12:35–13:30), modifiables via « Horaires ».
  Chaque case : matière, classe, salle, couleur, page du tableau liée → « Ouvrir la page » / « Leçon du … ».
- Agenda : « Remplir la semaine depuis l'emploi du temps », page liée par leçon, bandeau « Documents importants ».
- Espace prof › Documents : PDF importés par chaque prof (dates importantes, vacances, plans de semestre par matière,
  horaires, autres), chiffrés AES-256 dans IndexedDB, jamais publiés sur le site. Inclus (chiffrés) dans la sauvegarde.
- Évènements : import d'un fichier JSON ({ "events": [{ "title", "date": "AAAA-MM-JJTHH:MM", "note" }] }).
  Le fichier des dates Didac 2026/27 est gardé hors du site, dans le dossier privé tableau-classe-prive/.

## v1.3 (27.11.2026) : horaire auto
Widget « Horaire auto » (facultatif) : enchaîne cours → pause → cours selon l'heure réelle, à partir de
« Mon emploi du temps » (ou de tous les créneaux Didac), surface bleue pendant les pauses, son au changement.

## v1.4 (27.11.2026) : agenda connecté, import CSV, documents Didac
- Agenda : couleur par leçon, surlignage (jaune, bleu, vert, orange, rose) et gras dans objectifs/devoirs/remarques,
  tâches par leçon (à cocher) → envoyées comme planning sur une page (existante ou nouvelle),
  « Mes tâches » avec échéance → page, recherche dans tout l'agenda (sans accents, résultats surlignés).
- Réglages › Importer depuis un fichier CSV : classes, leçons, évènements, emploi du temps, tâches, notes, checklist.
  Modèle CSV téléchargeable (séparateur « ; », UTF-8) et consigne IA prête à copier pour chaque type.
- Espace prof › Documents › Didac-Dokumente (fichiers publics du site, dossier docs/) : Datenschutz-Merkblatt (DE),
  modèles Word couleur FR et DE. Source du Merkblatt : tableau-classe-docs/make.py.
- Police Atkinson Hyperlegible Next hébergée sur le site (fonts/, licence OFL) : aucun appel à un service tiers.
- Poids au chargement : ~300 Ko (≈ 120 Ko compressés), 9 requêtes, ~0,5 s sur une connexion 10 Mbit/s.

## v1.5 (27.11.2026) : catalogue des pages, liste libre, flashcards
- Bouton ▦ (nombre de pages) à gauche des onglets : catalogue de toutes les pages, recherche par nom, date ou contenu
  (textes, plannings), tri (récentes, nom, ordre), ★ = épinglée dans la barre, dupliquer, supprimer.
  La barre affiche les pages épinglées + les 3 dernières ouvertes + la page active. Les 8 premières pages sont épinglées d'office.
- Tirage au sort : source « Liste libre » (un élément par ligne), sans répétition possible.
- Widget Flashcards : une carte par ligne « recto ; verso » (aussi tabulation, « = » ou « - »), mode recto seul ou recto-verso,
  mélanger, commencer par le verso, « Je sais » retire la carte de la série, flèches et espace au clavier.

## v1.6 (27.11.2026) : nouveaux outils, modèles de pages, rappel de sauvegarde
- Consignes de travail (volume, forme sociale, activité, icônes Didac ; clic sur une tuile = suivante).
- Feu tricolore (Didac Rot / Gelb / Grün, texte facultatif par couleur).
- Devoirs : reprend les devoirs de l'agenda (de la dernière leçon passée aux suivantes), par classe ou toutes.
  Copie non chiffrée des textes de devoirs seulement (S.homework, fenêtre −21 / +60 jours), mise à jour à chaque enregistrement de l'agenda.
- Sondage : Oui / ? / Non, Oui / Non ou A B C D, l'enseignant·e clique pour compter les mains levées, masquer, −1, remettre.
- Modèles de pages : 5 modèles Didac (Input + macro-tâche, Travail en groupes, Début de cours, Vocabulaire, Test),
  « Enregistrer comme modèle » dans le menu de la page active, « Mes modèles » (positions relatives à l'écran).
  Accès : catalogue ▦ › « Partir d'un modèle », ou page vide.
- Rappel de sauvegarde : après 14 jours sans sauvegarde (ou jamais), bandeau « Sauvegarder maintenant / Plus tard » (7 jours).
- Poids : ~360 Ko (≈ 140 Ko compressés), 9 requêtes, ~0,5 s à 10 Mbit/s.

## v1.7 (27.11.2026) : barre d'outils masquable
Bouton « Masquer » à gauche de la barre du bas : le tableau prend toute la hauteur ; un bouton discret « Outils »
en bas à droite la fait revenir. Le choix est mémorisé.
À chaque publication, augmenter le numéro « ?v=… » des fichiers CSS/JS dans index.html, sinon les navigateurs gardent l'ancienne version en cache.

## v1.7.4 (27.11.2026) : cours uniques dans l'emploi du temps
Case « Cours unique : seulement le …, ne se répète pas » dans une case de l'emploi du temps : enregistré pour cette date
seulement (D.timetable.once, clé « AAAA-MM-JJ|créneau »), remplace le cours hebdomadaire ce jour-là, étiquette « Unique »,
repris par l'Horaire auto et « Remplir la semaine ».

## v1.8 (27.11.2026) : anglais et italien
Sélecteur FR | DE | EN | IT. Textes EN dans i18n-en.js, IT dans i18n-it.js, chargés seulement quand la langue est choisie
(le poids du site ne change pas pour FR/DE). Claims officiels : « Your year. Your next step ahead. » / « Il tuo anno. Un passo avanti. ».
Dates au format en-GB / it-CH. Import CSV : colonnes, modèles et valeurs (jours, couleurs, sections) aussi en EN et IT.

## v1.8.1 (27.11.2026) : horaire auto « Créneaux choisis »
Troisième mode de l'Horaire auto : on clique sur les créneaux Didac voulus (sans remplir l'emploi du temps),
pauses calculées automatiquement, fonctionne tous les jours. Choix gardé dans le widget (state.picked).

## v1.9.0 (27.11.2026)
- Pages dans un volet à gauche, masquable (bouton « Pages » en haut à gauche ou «) : épinglées ★ puis autres pages (récentes d'abord), filtre rapide, + page, catalogue. Le choix est mémorisé. Sur téléphone, le volet s'ouvre par-dessus le tableau.
- Langue déplacée en bas du volet : le bandeau du haut ne garde que logo, claim, Classes, Espace prof, Plein écran.
- Dé : points visibles avec plusieurs dés (marge intérieure proportionnelle), taille selon le nombre ; pièce : texte centré.

## v1.10.0 (27.11.2026) : accueil + cours
- Le site s'ouvre sur une page d'accueil : Espace prof, Classes, langue, et la grille « Mes cours ».
- Cours = ensemble de pages (S.courses : nom, couleur Didac, classe liée facultative ; page.course).
  Les anciennes pages sans cours vont dans « Mes pages » (cours auto, renommable).
- Volet de gauche : sélecteur du cours + pages de ce cours seulement ; le filtre montre aussi les résultats des autres cours.
- Réglages de page : choix du cours (déplacer), Monter / Descendre dans le cours. Supprimer un cours supprime ses pages (confirmation).
- Correctif : confirmBox répondait « non » toute seule après un autre dialogue (supprimer / vider une page depuis le menu de page).

## v1.10.1 (28.11.2026)
- Volet des pages en superposition (fixed, par-dessus le tableau) : le tableau garde toute sa largeur, les outils ne bougent plus.
  Fermé à l'ouverture du site ; se referme en cliquant ailleurs ou en choisissant une page. .board isolé (isolation) pour rester sous le volet.

## v1.11.0 (28.11.2026) : tableaux dans l'outil Texte
- Bouton tableau (lignes, colonnes, 1re ligne en en-tête). Curseur dans un tableau : + / − ligne, + / − colonne, en-tête, supprimer.
  Tab = case suivante (nouvelle ligne à la fin), Maj+Tab = case précédente.
- Coller un tableau de Word / Excel / Google Sheets / page web : structure gardée (fusion colspan/rowspan, gras), le reste nettoyé.
  Texte avec tabulations → tableau. Autre texte collé : toujours en texte brut.
- Les tableaux passent dans l'export PDF.

## v1.11.1 (28.11.2026) : correctif positions des outils
- Bug v1.10 : au démarrage, la page courante était affichée pendant que le tableau était caché par l'accueil (taille 0),
  et clampBox enregistrait tous les outils en 180×120 en haut à gauche. clampBox ne fait plus rien si le tableau est caché.
- Les positions enregistrées ne sont plus jamais modifiées par la taille de l'écran (fit() = affichage seulement) :
  seuls un déplacement ou un redimensionnement à la main les changent.
- Réglages de page : « Ranger les outils » (grille qui remplit le tableau) pour réparer vite une page.

## v1.12.0 (28.11.2026) : Mes listes, dictaphone, plan de classe, jeu de l'oie
- Mes listes (S.lists {id,name,text}) : flashcards → « Enregistrer dans Mes listes » ; liste partagée entre outils (renommer, supprimer = copie gardée).
- Dictaphone (rec) : MediaRecorder, clips dans IndexedDB « didac-audio » (local, pas dans la sauvegarde JSON), réécoute, téléchargement, suppression.
- Plan de classe (seats) : par classe (state.plans[classId] : rows, cols, off, seat) ; clic élève puis place (échange), au hasard, vider,
  « Modifier la salle » = retirer/remettre des places ; absents barrés ; banc des élèves non placés.
- Jeu de l'oie (goose) : 12-80 cases en serpentin, 1-2 dés, 1-8 équipes nommées, cartes tirées de Mes listes (réponse cachée, Juste = 1 ★),
  cases spéciales +2 / −3 / rejoue, scoreboard, classement final. Dé via crypto.getRandomValues.

## v1.12.1 (28.11.2026) : import CSV des flashcards
- Flashcards : « Importer un CSV » (col. 1 recto, col. 2 verso, colonnes suivantes ajoutées au verso ; ; , ou tabulation ;
  UTF-8 ou Windows-1252 ; ligne d'en-tête reconnue et ignorée) → nouvelle liste dans Mes listes (nom = nom du fichier). « Modèle CSV » à télécharger.

## v1.13.0 (28.11.2026) : Intégrer + Exercices
- Intégrer (embed) : lien ou code <iframe> (https) ; YouTube → youtube-nocookie, Vimeo, Google Slides/Docs/Drive → embed/preview,
  LearningApps ; iframe sandbox ; « Ouvrir dans un onglet » si le site refuse l'intégration.
- Exercice (exo) : texte lacunaire (*mot*, *a/b* alternatives, banque de mots), associations (paires « a ; b » ou Mes listes),
  remettre dans l'ordre (lignes, ou mots d'une phrase) ; Vérifier (vert/orange), score + temps, solution, import CSV.

## v1.14.0 (28.11.2026) : partage sans serveur + QCM
- Partager (volet des pages / réglages de page) : pages choisies → paquet JSON {app:'didac-share', from:'prof'|'eleve', title, ro, pages, lists}
  compressé (deflate-raw, base64url) dans #share=… (le # n'est jamais envoyé au serveur) ou fichier .didac. Lien > 8000 car. → fichier conseillé.
- Réception : dialogue (nom du groupe) → nouveau cours (bleu, course.shared). Lecture seule = body.ro (pas de barre d'outils, outils fixes, texte non éditable).
  Exercices partagés par le prof verrouillés (st.locked : pas d'édition ni de solution).
- Élève : « Renvoyer au prof » → même mécanisme (from:'eleve') → chez le prof, cours orange « Rendu ». Accueil : « Ouvrir un fichier reçu ».
- Sécurité : tout contenu reçu est nettoyé (cleanState : nombres forcés, chaînes libres seulement pour les champs affichés échappés ;
  cleanRich pour le texte ; images data:image seulement ; embed recalculé ; plan de classe et dictaphone jamais partagés).
- Exercice : type QCM (blocs séparés par une ligne vide, *bonne réponse, plusieurs * = plusieurs réponses ; CSV question;juste;fausses…).

## v1.15.0 (29.11.2026) : favoris + « Tous les outils »
- Barre du bas = favoris (S.favTools, défaut : horloge, minuteur, tirage, groupes, flashcards, exercice, texte, image) + « Tous les outils ».
- Panneau par familles (Temps, Gestion de classe, Activités, Contenus), recherche (Entrée = ajoute le 1er), ★ pour les favoris, « Favoris par défaut ».
- Survol des outils : contour Rot au lieu du fond gris.

## v1.16.0 (29.11.2026) : création visuelle des exercices
- Exercice : bascule « Visuel / Texte brut » (st.raw). Le texte brut et le CSV restent disponibles.
- Un texte par type (st.texts[kind]) : changer de type ne perd plus le contenu.
- Lacunaire : 1. coller le texte, 2. cliquer les mots (= trou, re-clic = annuler), surligner plusieurs mots = un seul trou.
- Ordre : « Une phrase » (coller la phrase, puis ✂ / + entre les mots pour couper / coller les blocs, stockés avec « | ») ou « Des étapes » (une case par étape).
- Associations : tableau Gauche / Droite. QCM façon Kahoot : question, nombre de réponses (2 à 6), cases colorées, case à cocher = réponse juste
  (st.qcm garde les cases vides ; st.text = texte * reste la source du jeu).

## v1.17.0 (29.11.2026) : activités façon LearningApps
- Outil Exercice : galerie « Choisis le type d’activité » (11 types) à la création et via le bouton du type. Cadre plus grand (900×600) + bouton « Agrandir » (def.big, wd.max, affichage seulement).
- Nouveaux types : Compléter un tableau (table), Memory (memory), Regroupement (group), Grille de correspondance (matrix), Quiz à réponse écrite (quiz, carte par carte),
  Mots croisés (cross, grille générée par crossLayout), Pendu (hangman, accents ignorés pour les lettres, 7 erreurs).
- Chaque type a son éditeur visuel (veStepKey), son format texte brut et son import CSV. Associations / memory / quiz / pendu / mots croisés acceptent « Mes listes ».
- « Exemple CSV » : fichier modèle par type (en-tête dans la langue de l’interface), à remplir dans Excel ou par une IA. L’import ignore l’en-tête.
- Lacunaire : apostrophe = fin de mot (j’ | ai) ; surligner une partie d’un mot crée un trou précis (m*ang*é).
- Partage : les réponses des élèves (play.vals) gardent les espaces ; st.texts / v_* / qcm ne sont pas partagés.

## v1.18.0 (29.11.2026) : couleur de chaque outil
- Pastille dans l'en-tête de chaque outil → palette (blanc, Rot, gelb, orange, blau, grün, pink). wd.color colore l'en-tête et un cadre de 5 px ;
  l'intérieur reste blanc (contraste). Titre blanc sur Rot, noir sur les autres. Gardé dans le partage (couleur validée par WCOLS).

## v1.19.0 (29.11.2026) : jeu de l'oie configurable + cours de démonstration
- Jeu de l'oie : « Types de cases » (st.types : intitulé, couleur, effet card/fwd/back/again/skip, liste, nombre de cases), répartis régulièrement (cellMap).
  Une pioche par type (st.decks). Légende au-dessus du plateau ; la carte affiche le type (ex. Präteritum). Anciens jeux : specials → 3 types par défaut.
- Accueil : bouton « Cours de démonstration » (addDemoCourse) : 5 pages modèles avec horloge + minuteur + consigne :
  DE Gänsespiel Präteritum/Perfekt (2 listes de 24 verbes), FR adjectifs avant/après le nom (regroupement, QCM, pendu),
  DE Satzbau Verb Position 2 (ordre en blocs, grille Dativ/Akkusativ, associations), EN irregular verbs (memory, quiz, lacunaire),
  N&T mitose (ordre des étapes, mots croisés, tableau).

## v1.19.1 (29.11.2026) : jeu de l'oie, catégories de questions / cases bonus séparées
- Réglages en deux blocs : « Catégories de questions » (couleur + liste de flashcards chacune) et « Cases bonus » avec case à cocher (st.bonus) pour les activer ou non.

## v1.19.2 (29.11.2026) : plateau sans cases blanches, démo Mitose en allemand
- Jeu de l'oie : option « Pas de cases blanches » (st.fill) : bonus répartis, toutes les autres cases = questions, catégories en alternance (nombre « auto »). Activée dans la démo.
- Démo : page « NT · Die Phasen der Mitose » entièrement en allemand. Mots croisés : ä/ö/ü → AE/OE/UE.

## v1.20.0 (29.11.2026) : mind map, liste de classe, 7 pages modèles de plus
- Outil « Mind map » (mind) : sujet au centre, branches colorées (couleur par branche), Tab = branche, Entrée = idée voisine, double-clic = écrire / ajouter, glisser = déplacer, Suppr = effacer, export PNG.
- Outil « Liste de classe » (roster) : toute la classe en colonnes ; mode Présences (même absences que le tirage) ou Cases à cocher avec intitulé (ex. Hausaufgabe abgegeben).
- Démo : + Mathe (Prozent/Proportionalität), Lerntechniken, VKB Steuern, Gesundheit und Glück (Anti-Stress), Goethe B1, Klasse · Aktivität vorbereiten, Klasse · Admin.
  Une « Demo-Klasse » fictive (16 prénoms, class.demo) est créée une seule fois pour les pages classe.

## v1.21.0 (29.11.2026)
- Exercices : case « Correction visible » (éditeur) et « Les élèves peuvent voir la correction » (partage). Décochée : ni « Vérifier » ni solution, le quiz enregistre les réponses sans les noter. Au retour chez le prof, la correction redevient disponible.
- Version neutre sans branding générée par /mnt/project-files/tableau-classe-neutre/_build.py, publiée dans websites/tableau-de-classe/.

## v1.22.0 (29.11.2026)
- Accueil : carte « Premiers pas » (FR/DE/EN/IT), 8 étapes dans l’ordre (classes, mot de passe, sauvegarde, emploi du temps, agenda, cours, partage, quotidien), cochées automatiquement quand c’est détectable, sinon à la main ; masquable (S.guide).
- Cours de démonstration marqué demo: true.

## v1.23.0 (29.11.2026)
- Chaque page retient la taille d’écran de sa mise en page (p.ref, fixée au premier affichage). Sur un écran plus grand ou plus petit (télé, projecteur, barre latérale ouverte), la page entière est agrandie/réduite par zoom CSS (--z sur .board, .board > .w { zoom }) sans toucher aux positions. Déplacements convertis en unités de page (/ZS). Réglages de la page : case « Agrandir ou réduire selon l’écran » (p.noScale) et bouton « Taille normale sur cet écran » (p.ref = écran actuel). ref transmis au partage et aux modèles.

## v1.23.1 (29.11.2026)
- Mind map : boutons renommés « Sous-idée » (Tab) et « Idée au même niveau » (Entrée) ; le second est désactivé quand le sujet central est choisi.

## v1.24.0 (29.11.2026)
- Mind map : bouton « Nouveau noyau » (plusieurs sujets centraux, placés là où il y a le plus de place) ; un noyau peut être supprimé s’il en reste un autre.

## v1.25.0 (29.11.2026)
- Accueil : bouton « Pages de base » (Admin, Préparer une activité, Début de cours, Input + macro-tâche, Test en option) créées dans les cours choisis, avec la classe du cours ; pas de doublon si la page existe déjà.

## v1.26.0 (29.11.2026)
- Réordonner : glisser les cartes de cours sur l’accueil et les pages épinglées dans le volet (souris : tout l’élément ; tactile : poignée ⠿ ; clavier : Alt + flèches). Une page non épinglée déposée parmi les épinglées est épinglée.

## v1.27.0 (29.11.2026)
- Nouvel outil « PDF » (Contenu) : choisir ou glisser un PDF, affiché par la visionneuse du navigateur, bouton « Ouvrir dans un onglet », « Agrandir ». Le fichier reste sur cet ordinateur (IndexedDB, même base que le dictaphone) : pas dans la sauvegarde ni dans les partages (le nom est gardé, le destinataire rechoisit le fichier).

## v1.28.0 (30.11.2026)
- Outils en verre dépoli (bouton « Verre » à côté des fonds, par page ; gardé dans les modèles et les partages). Textes gris assombris sur le verre pour le contraste ; repli opaque si le navigateur ne gère pas backdrop-filter.
- Deux fonds dégradés : « aurore » (rouge-rose-orange) et « lagune » (bleu-vert).

## v1.28.1 (30.11.2026)
- Plusieurs onglets : chaque onglet reprend ce que l’autre enregistre (événement storage), au lieu de réécrire ses anciennes données à la fermeture. Mise à jour différée si on écrit dans un champ ou si une boîte de dialogue est ouverte. Espace prof : le coffre déverrouillé est relu dans l’autre onglet (reverrouillage si le mot de passe a changé).

## v1.29.0 (30.11.2026)
- Verre v2 : beaucoup plus transparent, reflet en diagonale, bord lumineux. Réglage adaptatif par outil (glassTune) : on mesure le fond sous chaque outil (clarté + détails, canvas réduit, image en cover) et on règle --ga (opacité 0.08–0.52), --gb (flou 3–15 px), --gl (éclaircissement). Halo clair derrière les textes posés sur le verre.

## v1.29.1 (30.11.2026)
- Petits outils : chiffres (minuteur, horaire auto, chrono, horloge) dimensionnés selon la largeur et le nombre de caractères (--nch, setDigits) ; anneau masqué sous 340 px ; outils bas : réglages secondaires masqués (minuteur, horaire auto, sondage) ; liste de classe : noms toujours visibles (min 96 px) ; corps des outils défilant au lieu de couper (sauf dessin, carte mentale, intégration, PDF, image). Pause de l’horaire auto translucide en mode verre. Test t59 (tous les outils en petit).

## v1.30.0 (01.12.2026)
- Code couleur des outils (validé par Tony) : temps rose (horloge, minuteur, chrono, countdown, horaire auto), admin vert (liste, tirage, groupes, plan de classe, devoirs, planning), exercices jaune (exercice, flashcards, jeu de l’oie, dés, sondage), théorie bleu (texte, mind map, image, PDF, intégrer), consignes orange (consignes, feu, dictaphone, calculatrice, dessin). CAT_COLOR / withCatColor : appliqué aux nouveaux outils, modèles, pages de base et cours de démo. Réglages de la page › « Appliquer le code couleur » (couleurs seulement).

## v1.31.0 (01.12.2026)
- Liens courts de cours : …/tableau-classe/?cours=nom ouvre cours/nom.didac (dossier « cours » du site, public) comme un partage normal. Nom : minuscules, chiffres, - ou _. Premier cours : fre-negation (Dossier 12). Le dossier cours/ n’est pas copié dans la version neutre.

## v1.31.1 (01.12.2026)
- Mise à jour automatique : au chargement et au retour sur l’onglet, relecture d’index.html sans cache ; si la version a changé, rechargement unique via ?u=version (jamais pendant une saisie, une boîte de dialogue ou l’espace prof ouvert). Cause : l’iPhone de Tony affichait l’ancienne version et ignorait ?cours=.

## v1.31.2 (01.12.2026)
- Ouvrir un partage : nom du groupe marqué « facultatif » ; la touche Entrée (« OK » du clavier iPhone) ouvre aussi le cours. Sans nom, le cours prend le titre du partage.

## v1.32.0 (01.12.2026)
- Mode élève : ?cours=nom (ou un lien de partage du prof) ouvre le cours SEUL dans l’onglet (sessionStorage « student-course ») : pas d’accueil, d’espace prof, de classes, de barre d’outils, d’autres cours, de menu de page ; on ne peut ni fermer ni redimensionner les outils. Rechargement : reste en mode élève. Lien rouvert plus tard : la même copie se rouvre (c.shared.src), réponses gardées. Import prof : ?cours=nom&prof=1.

## v1.32.1 (01.12.2026)
- Mode élève : barre de navigation en bas « ‹ Précédente · Page 3 / 7 · Suivante › » (updStuNav), dans l’ordre des pages du cours.

## v1.32.2 (01.12.2026)
- Barre « ‹ Zurück · Seite n / N · Weiter › » aussi pour le prof (plus petite, au-dessus de la barre d’outils, semi-transparente), dès que le cours a 2 pages ou plus ; cachée sur l’accueil et dans l’espace prof.

## v1.32.3 (01.12.2026)
- Mode élève verrouillé : l’interface prof est cachée dès le chargement d’un lien élève ; le cours est ouvert avant la question du nom (studentReceive) ; fermer la fenêtre du nom (clic à côté, Échap) laisse l’élève dans le cours. Retour arrière / rechargement : reste en mode élève.

## v1.33.0 (1.12.2026) : page élève séparée
- Nouvelle adresse pour les élèves : `eleve/?cours=nom` (ex. …/tableau-classe/eleve/?cours=fre-negation). Cette page ne charge pas prof.js, n'a ni accueil, ni classes, ni espace prof, et garde ses propres données (`didac-eleve-v1`) : même dans le navigateur du prof, elle ne voit rien des données du prof.
- Rechargement : rouvre le cours de l'onglet (ou le dernier cours reçu). Sans cours : un mot « Ouvre le lien de ton cours » + choix de langue.
- Les anciens liens `?cours=nom` et les liens Partager du prof redirigent vers `eleve/`. Les renvois d'élèves pointent vers la page prof. Import prof : `?cours=nom&prof=1` sur la page principale.

## v1.33.1 (1.12.2026) : Groupes, ordre dans le groupe
- Numéros 1., 2., … ; glisser un nom à une autre place (ou dans un autre groupe, à la place voulue) ; flèches ↑ ↓ (au survol, toujours visibles sur tablette) ; bouton ⤨ pour mélanger l’ordre d’un groupe. Pour organiser un ordre de passage.

## v1.33.2 (1.12.2026) : Groupes, largeur des colonnes
- Poignée au bord droit de chaque groupe : glisser pour élargir/rétrécir toutes les colonnes (state.colW, gardé). Double-clic : ajuste au nom le plus long. Avec une largeur réglée, les noms restent sur une ligne.

## v1.34.0 (2.12.2026) : mise en page téléphone
- Chaque outil peut avoir une 2e disposition wd.m {x,y,w,h} dans une colonne de 390 px qui défile. Sans disposition enregistrée : outils empilés automatiquement (ordre haut→bas, gauche→droite).
- Bouton « Téléphone » dans la barre d’outils : aperçu (cadre de téléphone) ; déplacer/redimensionner y modifie seulement la disposition téléphone. « Disposition auto » la remet à zéro.
- Mêmes outils dans les deux vues : ajouter en aperçu téléphone ajoute aussi à la page ordinateur (placement habituel), et inversement (en bas de la colonne téléphone).
- Sur un vrai téléphone (tableau < 600 px de large), la disposition téléphone s’applique toute seule. Gardée dans les partages et liens de cours.

## v1.34.1 (2.12.2026) : fond regroupé
- Barre d’outils : un seul bouton rond « Fond » (couleur actuelle) ouvre une petite fenêtre avec les couleurs, les dégradés et Image. Verre et Téléphone restent à côté.

## v1.34.2 (2.12.2026) : minuteur, flèches par chiffre
- Au survol du minuteur, petite flèche ▲ au-dessus et ▼ au-dessous de chaque chiffre : dizaine de minutes ±10 min, minutes ±1 min, dizaine de secondes ±10 s, secondes ±1 s (aussi pendant que le minuteur tourne). Toujours visibles (atténuées) sur écran tactile. Clic sur un chiffre : comme avant (régler / démarrer en vue allégée).

## v1.34.3 (2.12.2026) : défilement en vue téléphone
- Le tableau remettait toujours son défilement à 0 (sécurité contre les sauts au focus) : désactivé en mode téléphone, la colonne défile enfin.
- Vrai téléphone : le doigt sur la barre de titre fait défiler au lieu de déplacer l’outil (déplacement seulement dans l’aperçu Téléphone).
- Minuteur : chiffres toujours sur une ligne (ne passent plus à la ligne avec les flèches).

## v1.34.4 (2.12.2026) : téléphone, bouton ⤢ et carte mentale
- Vue téléphone (prof) : bouton ⤢ dans la barre de titre de chaque outil. Activé : contour pointillé, l’outil se déplace au doigt par sa barre de titre et une grande poignée noire ⤢ (46 px) en bas à droite le redimensionne. Un toucher ailleurs le désactive. Sans ⤢, le doigt fait défiler. Caché pour les élèves.
- Carte mentale en vue téléphone : la carte garde les proportions de la page ordinateur et est réduite d’un bloc (zoom) au lieu d’être écrasée en largeur ; hauteur auto adaptée.

## v1.34.5 (2.12.2026) : téléphone, les outils s’écartent
- Disposition téléphone : redimensionner décale d’autant tous les outils en dessous (vers le bas en agrandissant, vers le haut en réduisant, écarts gardés). Déplacer un outil pousse vers le bas ceux qu’il recouvrirait. Calculé en direct pendant le geste, à partir des positions du début du geste.

## v1.35.0 (2.12.2026) : images dans les flashcards
- Flashcards › Modifier : section « Images » (une ligne par carte) : + Image ouvre une recherche par mot (recto prérempli) dans ARASAAC (pictos, langue du site, CC BY-NC-SA, à faire valider par Didac) ou Openverse (photos libres, mature=false). Grille d’aperçus, clic = choisi. « Photo de l’appareil… » : copie réduite 320 px JPEG.
- Format : liste l.imgs ou outil st.imgs = [{k: recto, src, by, lic, link, from: arasaac|openverse|photo}]. Banques = LIEN (https://static.arasaac.org/pictograms/ID/ID_300.png ou https://api.openverse.org/v1/images/UUID/thumb/), photo = data:image/jpeg. Nettoyé à la réception (cleanImgs : seuls ces deux types de liens et data:image < 160 Ko).
- Révision : image sur la face du recto, auteur · licence en petit ; bouton « Images » pour afficher/masquer (st.showImg). Image injoignable (hors ligne) : simplement cachée.
- Partage : images gardées (listes et outils).
- Seul le mot recherché part vers ARASAAC / Openverse ; l’affichage charge les images depuis ces sites.

## v1.35.1 (2.12.2026) : bouton Images en haut
- Flashcards › Modifier : bouton « Images (n/m) » dans la barre du haut (à côté d’Importer un CSV), visible même quand l’outil est petit. Il ouvre une fenêtre avec une ligne par carte (recto · verso) ; après le choix d’une image, retour à cette fenêtre (« Retour » dans la recherche).

## v1.35.2 (2.12.2026) : images, langues ARASAAC + Openverse
- ARASAAC : choix de la langue du mot (Toutes par défaut = FR+DE+IT+EN en parallèle, sans doublons ; ou une seule).
- Openverse : page_size=20 (l’accès sans clé refuse plus de 20 → « recherche impossible »). Le message d’erreur montre maintenant le code.

## v1.35.3 (2.12.2026) : flashcards, image côté réponse + retourner toutes les cartes
- Image affichée par défaut sur la face RÉPONSE (st.imgSide 'a'), au choix sur la question ('q') ou masquée : bouton « Images : avec la réponse / avec la question / masquées » (clic = suivant).
- Bouton « ⇄ Commencer par le verso / par le recto » dans la barre de révision (st.reverse, déjà dans Modifier mais peu visible).

## v1.36.0 (2.12.2026)
- Calculatrice : nouvelle calculatrice scientifique (la même que dans les dossiers de maths) : sin/cos/tan et inverses, log, ln, puissances, racine, n!, π, e, %, ANS, DEG/RAD, S⇔D (fraction), saisie au clavier.
- Historique des derniers calculs (30) : cliquer une ligne remet le calcul dans la saisie ; × efface l’historique. Large : historique à droite ; étroit : en dessous.
- Vue allégée : pavé simple 4 colonnes. Textes en FR/DE/EN/IT.
- Réutilisable ailleurs : DidacApp.mountCalc(boîte, état, enregistrer) et DidacApp.SciCalc.

## v1.36.1 (2.12.2026)
- Page élève : espace créatif de l’élève (pour Mon cahier). DidacApp.openSpace({id, name}) ouvre (ou crée) le cours « own-id » : barre d’outils limitée (texte, carte mentale, dessin, image, sticker, flashcards, exercice, minuteur, chronomètre, dé, calculatrice, tirage au sort), l’élève ajoute, renomme, déplace et supprime ses pages. Pas de classes, groupes, plan de classe, présences, devoirs ni espace prof.
- Le mode tient au rechargement (sessionStorage student-space). DidacApp.ownSpaces(), DidacApp.leaveSpace(), DidacApp.space, événement window « didac-space ».

## v1.36.2 (2.12.2026)
- Page élève : DidacApp.receiveFile(fichier) importe le fichier .didac envoyé par le prof (copie hors ligne, bouton dans Mon cahier). Refuse proprement un renvoi d’élève ou un fichier abîmé.

## v1.37.0 (2.12.2026)
- Fonds « trame de cahier » (bouton Fond) : lignes, petits carreaux 5 mm, grands carreaux Seyès, papier pointé, avec marge rose. Aussi dans les partages et les modèles.
- « Cahier ouvert » (bouton Fond) : double page avec spirale au milieu sur grand écran ; une seule page sous 760 px et en vue téléphone.
- DidacApp.addPage(nom, { bg, book, widgets: [{ type, box: [x, y, w, h] en fractions 0-1, state }] }) crée un modèle de page dans le cours courant et l’ouvre (types limités à STUDENT_TOOLS dans l’espace élève). DidacApp.TRAME_BGS.

## v1.38.0 (2.12.2026)
- Nouvel outil Pomodoro (famille Temps, rose) : 25 min de travail, 5 min de pause, grande pause de 15 min après 4 cycles ; durées et cycles réglables (⚙), tomates du cycle + total, Passer, Remettre, son en fin de phase. FR/DE/EN/IT. Aussi dans l’espace élève (STUDENT_TOOLS).

## v1.39.0 (3.12.2026)
- Export PowerPoint et PDF (menu de la page → Exporter ; aussi dans l’espace élève) : on coche les pages du cours, une diapo 16:9 par page, outils à la même place, titre de la page aux couleurs Didac (Atkinson), fond et trame de cahier repris.
- PowerPoint : textes, consignes (listes), flashcards (tableau recto/verso) et exercices restent modifiables, solutions dans les notes de la diapo ; dessins, cartes mentales, images et autres outils deviennent des images.
- PDF : une page 16:9 par page du tableau, comme à l’écran.
- API : DidacApp.exportPptx([ids], { name }), DidacApp.exportPDF([ids], { name }) (l’ancien exportPDF(html, titre) marche toujours), DidacApp.exportDlg(coursId).
- Bibliothèques dans vendor/ (PptxGenJS, html2canvas, jsPDF, licences MIT), chargées seulement au moment de l’export.

## v1.40.0 (3.12.2026)
- Écrire « comme dans un cahier » : bouton « Sur la trame » dans l’outil Texte. Plus de cadre ni d’en-tête (visibles au survol pour déplacer, la barre de mise en forme apparaît en dessous), le texte se pose sur les lignes de la trame.
- Les trames suivent maintenant l’échelle du tableau (comme les outils) : l’alignement tient sur ordinateur, écran de classe et téléphone.
- Interligne d’écriture : lignes et Seyès 32 (grandes lignes), carreaux 2 carreaux, points 2 points. A+/A− change la police, pas l’interligne ; une police trop grande passe sur 2 lignes.
- En déplaçant ou redimensionnant, le haut et la hauteur s’aimantent aux lignes et le bord gauche à la marge rose. Modèles : addPage(…, { widgets: [{ type: 'text', state: { onTrame: true } }] }).
- Export PowerPoint : texte sur la trame exporté sans cadre.

## v1.40.1 (3.12.2026)
- Texte sur la trame en vue téléphone (disposition auto) : le texte commence à droite de la marge rose, comme sur ordinateur.

## v1.40.2 (3.12.2026)
- Texte sur la trame posé tout en haut (ou tout en bas) du tableau : l’en-tête (déplacer, couleur, ×) s’affiche à l’intérieur, en haut à droite, et la barre de mise en forme passe au-dessus quand elle sortirait en bas. Plus d’en-tête caché sous le bandeau.

## v1.41.0 (3.12.2026)
- « Appliquer un modèle » dans le menu de la page (prof et espace élève) : le fond du modèle (trame, cahier ouvert, verre) remplace celui de la page ; si la page a déjà des outils, on choisit « Fond + outils (ajoutés) » ou « Fond seulement ».
- Nouveaux modèles intégrés : Cahier à lignes ouvert, Seyès (titre + texte sur les lignes), Petits carreaux + calculatrice.
- Espace élève : « Enregistrer comme modèle » dans le menu de la page ; seuls les modèles avec les outils élèves sont proposés.
- API : DidacApp.openTemplates(indexDePage), DidacApp.applyTemplate(idPage, modèle, avecOutils).

- v1.42.0 (3.12.2026) : outil Texte : menu « Style » (Titre / Sous-titre / Normal), A+ / A− sur la partie sélectionnée seulement (sinon tout le texte), surlignage jaune / vert / bleu / rose ; titres posés sur les lignes de la trame (titre = 2 lignes) ; tailles et couleurs gardées dans l’export PowerPoint et PDF.

- v1.43.0 (3.12.2026) : aperçus automatiques : chaque modèle (intégré ou « Mes modèles », aussi ceux des élèves) et chaque page de « Toutes les pages » montre une miniature avec son fond et un bloc par outil, à sa place, dans la couleur de sa famille, avec son icône (texte sur la trame en pointillés). La couleur choisie d’un outil est gardée dans le modèle. API : DidacApp.CAT_COLOR, thumbHTML, pageThumb, tplThumb.

- v1.43.1 (3.12.2026) : cours de démonstration mis à jour : 1re page « Nouveautés · Écrire dans le cahier » (cahier ouvert, texte sur la trame, titres, tailles, surlignage, export, modèles, Pomodoro ; en FR/DE/EN/IT selon la langue), nouvelle page « Mathe · Im Heft rechnen » (petits carreaux + calculatrice), Pomodoro dans « Lerntechniken ». Texte sur la trame : défilement si le texte dépasse (téléphone).

- v1.43.2 (3.12.2026) : Pomodoro et chronomètre dans un petit outil (téléphone) : les chiffres prennent la place qui reste et ne chevauchent plus les tomates ni les boutons ; tomates masquées si c’est trop bas, boutons en icônes si c’est trop étroit ; ⏭ et ⚙ affichés en symboles (pas en emoji iPhone).

- v1.44.0 (3.12.2026) : outils compactés : réglages rangés derrière ⚙ dans l’en-tête (horloge, minuteur, horaire, tirage, groupes, dé, compte à rebours, Pomodoro, consignes, feu, sondage, devoirs, plan de classe, liste) ; ouverts à l’ajout d’un outil ; Consignes de travail : seulement les cadres, clic = choisir ; compte à rebours plus grand ; barre des pages du prof dans la barre du bas sur grand écran. Nouvel outil Sonomètre (micro local, nuage qui réagit, seuil, sensibilité, temps au calme, nombre de fois trop fort).

- v1.45.0 (3.12.2026) : plan de classe flexible : dispositions prêtes (rangées avec allée, en U, double U, U + rangée au milieu, îlots, libre), « Modifier la salle » = cliquer ou glisser pour ajouter/enlever des tables, grille jusqu’à 14 × 16 (changer lignes/colonnes ne déplace plus les tables), salles enregistrées (S.rooms) réutilisables pour toutes les classes.

- v1.45.1 (3.12.2026) : exercices à trous et tableaux avec banque de mots : la banque est en haut, toujours visible ; seul le texte défile.

- v1.45.2 (3.12.2026) : « Remettre dans l’ordre » : glisser-déposer (pointeur, souris et tactile ; l’élément est déplacé, les autres se décalent) ; clic-clic pour échanger et ↑↓ toujours là. Texte lacunaire / tableau : choix « Mots cliquables / Mots cachés » dans l’éditeur, bouton « Cacher les mots / Montrer les mots » pendant l’exercice.

- v1.45.3 (3.12.2026) : dé « Personnalisé » : nombre de faces au choix (2 à 1000), face carrée avec le chiffre ; réglage dans ⚙.

- v1.45.4 (3.12.2026) : Texte : surlignage en bouton double, « ab » applique la dernière couleur choisie (st.hlc, S.hlc pour les nouveaux textes) et prend sa couleur ; ▾ ouvre les 4 couleurs, la couleur active est cerclée.

- v1.46.0 (3.12.2026) : Dessin vectoriel : objets st.objs (traits t:s pinceau b, formes t:sh k, transformation tr=[dx,dy,rot,échelle]) ; flèche de sélection (clic, Maj+clic, encadrer), déplacer, pivoter (poignée ronde, Maj = pas de 15°), redimensionner (coins), barre Dupliquer / Devant / Derrière / Supprimer, flèches du clavier, Ctrl+Z/Y/D/A, Suppr ; 8 pinceaux (stylo, crayon, feutre, surligneur, pinceau doux, calligraphie, spray, gomme) avec aperçus ; couleur libre + blanc ; annuler/rétablir 60 pas ; changer couleur/épaisseur/plein s’applique à la sélection. Anciens dessins gardés en fond (st.base). Plein/Effacer/PNG derrière ⚙. st.img reste l’image complète (aperçus, exports).

- v1.46.1 (3.12.2026) : minuteur : ▶/⏸ au centre de l’anneau (le bouton texte disparaît), en étroit l’anneau passe au-dessus des chiffres, en bas la ligne Réinitialiser se range dans ⚙ ; horaire auto étroit : chiffres qui tiennent, infos plus lisibles ; en-têtes étroits (< 430 px) : Agrandir / Allégé deviennent des icônes, le titre se raccourcit, plus de bouton coupé.

- v1.47.0 (3.12.2026) : fond transparent (wd.clear, CLEAR_TYPES) : pastille à damier dans le choix de couleur de l’outil, pour image, dessin, horloge, minuteur, chrono, compte à rebours, Pomodoro, horaire auto, carte mentale, planning, consignes, feu, sonomètre, dé. Sans cadre ni ombre, en-tête au survol au-dessus, boutons au survol, barre du dessin sous l’outil. Pas pour exercices, flashcards, sondage, groupes, plan de classe, liste, intégration, PDF, calculatrice (lisibilité des formulaires).

- v1.47.1 (4.12.2026) : page prof : langue dans le bandeau magenta (« FR ▾ », liste au clic, #topLang), retirée du bas de la barre des pages et de l’accueil. Page élève inchangée (Mon cahier a déjà son bouton).

- v1.48.0 (4.12.2026) : Planning mode « Critères » (3 états pas encore / en partie / réussi, compteur) ; Groupes : rôles dans ⚙ (étiquette sous le nom selon le numéro, Modifier les rôles, Tourner) ; nouveaux outils Scores (équipes 1-6, points par clic), Parking à questions, QR code (vendor/qrcode.js, qrcode-generator MIT, chargé à la demande), Ticket de sortie (3 réponses, résultats cachés par défaut, questions à écrire).

- v1.48.1 (4.12.2026) : retours de Tony : Précédente/Suivante rangées dans la barre d’outils (plus de superposition) ; barre d’outils masquée après 30 s sans s’en approcher, revient en approchant du bas, bouton épingle (« Auto » / « Épinglée », S.dockAuto) ; couleur des outils dans un petit menu flottant (.wc-pop, grille + « Sans fond » bien visible) ; outils sans fond tout en haut (.w--top) : la barre de titre passe à l’intérieur pour pouvoir les attraper ; nouvel outil Webcam (miroir, figer, choix de caméra, image jamais enregistrée ni envoyée). Intégrer reste un seul outil (lien ou code d’intégration).

- v1.49.0 (4.12.2026) : deux exercices façon LearningApps. « Placer sur une image » (kind pins : image st.pimg + crédit st.pcred, texte « étiquette ; x ; y » en %, clic sur l’image = point, glisser = déplacer ; jeu : clic étiquette puis point, ou glisser ; vérifier / solution). « Vidéo avec questions » (kind video : 1re ligne = lien YouTube ou fichier https .mp4/.webm, puis blocs « m:ss question » + réponses *juste / « = réponse/variante » / rien = info ; éditeur avec lecteur, « + Question ici » au moment actuel ; jeu : la vidéo s’arrête à chaque question, impossible de sauter une question ; API YouTube IFrame chargée seulement à l’usage, youtube-nocookie).

- v1.50.0 (4.12.2026) : exercices de vocabulaire en jeu. « Mot mystère » (kind wordle, façon Wordle : liste mot ; définition ou une liste de Mes listes, recto/verso au choix st.wside ; nombre de cases selon le mot, espaces gardés, accents enlevés ; clavier = lettres du mot + lettres pièges ; 6 essais, vert/jaune/gris). « Dessine et devine » (kind sketch, façon skribbl : mot montré au dessinateur, tableau à dessin simple, temps 60/90/120 s/∞ st.skSec, lettres révélées peu à peu ou sur demande, Trouvé / Passer, score).

- v1.51.0 (4.12.2026) : nouveaux outils. Petit bac (bac : lettre tirée au hasard sans répétition, lettres exclues, catégories modifiables, minuteur). Dés à histoires (story, outil à part : 1-9 dés, 54 images prêtes en emoji ou « Mes faces » = mots et images de la banque des flashcards ; clic sur un dé = le relancer seul). Kanban (kanban : À faire / En cours / Fait, colonnes renommables, 1-6 colonnes, cartes à glisser ou flèches ‹ ›, double usage clic = modifier).

- v1.51.1 (4.12.2026) : Dés à histoires : mode « Mots par dé » (st.src 'dice', st.dw = une liste par dé ; coller plusieurs listes séparées par une ligne vide remplit les dés suivants).

- v1.52.0 (4.12.2026) : « Mes exercices » (S.exos, dans la sauvegarde) : onglet Exercices de l’espace prof (créer avec la galerie des types, modifier dans l’éditeur de l’outil Exercice, titre, étiquettes, recherche, filtres type/étiquette, dupliquer, supprimer, « Au tableau ») ; dans l’outil Exercice, bouton « ★ Mes exercices » (enregistrer celui-ci / charger un exercice enregistré). Petit bac : mode « Jouer (grille) » (champs sans correcteur ni suggestions : autocomplete/autocorrect/autocapitalize off, spellcheck false ; le clavier du téléphone peut quand même proposer des mots), « Vérifier » : 1re lettre (article enlevé) + mot cherché dans le Wiktionnaire de la langue choisie (seuls les mots partent vers Wikimedia) ; ✓ trouvé, ? à juger, ✗ mauvaise lettre. Petit bac et Dés à histoires ajoutés aux outils de l’espace élève.

- v1.53.0 (4.12.2026) : outil « L’imposteur » (spy, façon Undercover, un seul appareil qu’on se passe) : paires « mot des civils ; mot de l’imposteur » (texte, Mes listes ou CSV + exemple CSV), joueurs = classe (présents) ou numéros, 1-3 imposteurs, Mr White en option ; distribution « touche pour voir / cacher et passer », ordre de parole tiré au sort (Mr White ne commence pas), vote « Éliminer » qui révèle le rôle, Mr White peut deviner, fin automatique. Partage : la partie et la classe ne sont pas partagées.

## v1.54.0 (4.12.2026)
- Bandeau supérieur masqué automatiquement après 30 s (comme la barre d'outils) : il revient quand on approche du haut ; une fine bande rose reste visible (à toucher sur téléphone). Épingle propre dans le bandeau (S.topAuto). Jamais sur la page élève.
- Exercice « Audio avec questions » (kind 'audio', même moteur que la vidéo, AVK) : lien direct .mp3/.m4a/.wav… ou fichier de l'ordinateur (IndexedDB AudioDB, ligne « fichier:<id> nom », hors sauvegarde et partage).
- Barre et bandeau : un clic sur un bouton ne bloque plus le masquage (focus-visible seulement).

## v1.55.0 (4.12.2026)
- L'imposteur : distribution des mots au choix (st.dist) : passer l'appareil, QR codes (un par un ou tous, page s/), cartes à imprimer (printCards).
- Nouveaux outils : Quiz Jeopardy (jeo : catégories × points, équipes, tour), Devine le mot (guess : Tabou, Time's Up en 3 manches, Devine-tête), Bingo (bingo : cartes par graine st.seed, QR ou impression, tirage du mot ou de la définition, vérification d'une carte).
- Helpers globaux : secretURL(o), qrSVG(text), printCards(html, title, css).

## v1.56.0 (4.12.2026)
- Outil Noms de code (codes : 5 × 5, clé des chefs par QR type 'k' ou impression, 9/8/7/1, tour, victoire/assassin).
- Exercice Mots mêlés (kind 'search', searchLayout global, glisser ou clic-clic, indices = on cherche le mot à partir de la traduction, option Diagonales st.sdiag, impression).

## v1.57.0 (4.12.2026)
- Cours de démo : séquence de français par thème (Vocabulaire · Les animaux 1 Découvrir / 2 Jouer, Compréhension orale · À la boulangerie, Grammaire · Passé composé en équipes, Oral · Décrire et argumenter). Page « Nouveautés » renommée « Cahier · Écrire dans le cahier » (Tony : ne pas appeler « Nouveautés »).
- Bandeau auto-masqué : il ne revient que sur la bande rose (16 px souris, 24 px doigt), pour pouvoir saisir les outils en haut de la page.
- Noms de code : mots qui ne se coupent plus au milieu.

## v1.57.1 (4.12.2026)
- Accueil : le bandeau supérieur reste fixe et ne se masque plus (il recouvrait le haut de la page). Le masquage automatique et l'épingle ne concernent que le tableau.

## v1.57.2 (4.12.2026)
- Masquage automatique du bandeau et de la barre d'outils après 10 s au lieu de 30 s (demande de Tony).

## v1.58.0 (4.12.2026)
- Bandeau : bouton ⌃ pour le masquer tout de suite (il revient en touchant la bande rose).
- Tableau : la bande rose du haut et une bande de 48 px en bas gardent leur place, les titres des outils et le bas des outils ne passent plus sous la bande ni sous Précédente/Suivante.

## v1.59.0 (4.12.2026)
- Réglages de la page réorganisés (retour de Tony : trop d'informations d'un coup) : « Partager et exporter » en deux grands boutons expliqués, « Organiser » (monter, descendre, épingler, dupliquer), le reste replié dans « Plus d'options » (modèles, outils de la page, taille à l'écran, vider ou supprimer).

## v1.59.1 (4.12.2026)
- Espace prof : le bandeau reste fixe (comme sur l'accueil) et ne recouvre plus les boutons du haut.

## v1.59.2 (4.12.2026)
- Espace prof : plus de barre d'outils (elle remontait en masquage automatique) ; le contenu prend toute la hauteur.

## v1.60.0 (4.12.2026)
- Espace créatif élève (Mon cahier) : 5 outils de plus, validés par Tony : Kanban, Planning (avec critères de réussite que l'élève coche), Enregistreur (micro, enregistrements gardés dans le navigateur), Jeopardy et Devine le mot (Tabou, Time's Up, Devine-tête), que l'élève crée lui-même via ⚙.

## v1.61.0 (4.12.2026)
- Espace prof, connexion en deux zones : « J'ai déjà un mot de passe » et « Créer un mot de passe » (indice facultatif).
- Code de secours (20 caractères, à imprimer) créé avec l'espace : « Mot de passe oublié ? » montre l'indice et permet de choisir un nouveau mot de passe avec le code. Sans mot de passe ni code : seulement « Effacer l'espace prof ». Réglages : nouveau code, modifier l'indice.
- Coffre v2 : une clé de données enveloppée par le mot de passe et par le code de secours. Les coffres existants passent en v2 à la première ouverture, et le code de secours s'affiche alors une fois.
- « Verrouiller » referme l'espace sans rien effacer (le mot de passe est redemandé).

## v1.62.0 (4.12.2026)
- Page élève (espace créatif) : les outils sont rangés en 5 familles colorées (Écrire, Exercices et jeux, Temps, Organiser, Outils) ; chaque famille ouvre un petit menu au-dessus de la barre. Précédente / Suivante restent visibles ; sur téléphone, elles flottent au-dessus de la barre.
- DidacApp.cleanPages(pages) pour Mon cahier : pages d'une sauvegarde nettoyées (états, HTML, ids), rien n'est inséré.

## v1.63.0 (4.12.2026)
- Fonds multicolores (Aurore, Lagune) et effet Verre retirés (demande de Tony : trop coloré). Les pages qui les utilisaient passent à un fond uni Didac (Aurore → rouge, Lagune → bleu), aussi dans les modèles et les activités partagées reçues.

## v1.64.0 (5.12.2026)
- Chapitres dans un cours (demande de Tony) : volet des pages › « + Chapitre » (nom libre ou « Cours du JJ.MM.AAAA »), chapitres repliables avec nombre de pages, menu ⋯ (renommer, monter, descendre, ajouter une page, supprimer : les pages restent). Une page se range par ses réglages (champ Chapitre) ou en la glissant sur une page du chapitre. « + Ajouter une page » ajoute dans le chapitre de la page ouverte. Précédente / Suivante suivent l'ordre des chapitres.
- Agenda et emploi du temps : « Page liée » peut être un chapitre ; « Ouvrir … » ouvre sa première page et déplie le chapitre.
- Partage : le nom du chapitre voyage avec chaque page et les chapitres sont recréés chez l'élève.
- Format : course.chaps = [{ id, name, open }], page.chap = id ; lien d'agenda « ch:<id> ».

## v1.65.0 (5.12.2026)
- Accueil prof recentré sur les cours (demande de Tony, inspiré de l'étagère de Mon cahier) : deux onglets, « Mes cours » (par défaut) et « Premiers pas » (le guide et les explications, avec n/8). Carte « + Nouveau cours ».
- Cliquer sur un cours ouvre sa vue : chapitres repliables avec leurs pages en miniatures (couleurs des outils), « Sans chapitre », « + Ajouter une page » par chapitre, ⋯ sur chaque page (réglages) et chaque chapitre, glisser une carte pour réordonner ou changer de chapitre, « Ouvrir au tableau ›».

## v1.66.0 (5.12.2026)
- Chapitres repliés par défaut, y compris « Sans chapitre » (demande de Tony : moins de pages d'un coup), dans la vue du cours et dans le volet. Ce qui est déplié vaut pour la séance ; le chapitre de la page ouverte se déplie seul dans le volet.
- Glisser-déposer : une page lâchée sur l'en-tête d'un chapitre (même replié) ou sur « Sans chapitre » y est rangée ; les pages se réordonnent librement ; les chapitres se réordonnent en glissant leur en-tête (poignée ⠿). Plus besoin de ⋯ › Monter / Descendre.

## v1.67.0 (5.12.2026)
- Flashcards : nouveau mode « Aimants » (aimants à mots, idée de Tony, façon Mix n' match). Une ligne par catégorie (fonction dans la phrase) : « Sujet ; je, tu, Léa ». Chaque catégorie devient un bouton coloré : un clic tire un mot qui devient un aimant de la même couleur, qu'on glisse librement (souris ou doigt) pour construire des phrases. Tout poser, Ranger, Tout enlever, × sur un aimant. Un seul outil avec plusieurs paquets, aussi sur la page élève.
- 6 nouveaux modèles de pages (fil « modèles Classroomscreen ») : b-minute, b-debate, b-kwl, b-write, b-end, b-break.

## v1.68.0 (5.12.2026)
- Accueil prof au design de Mon cahier (demande de Tony) : les matières sont des petits cahiers à spirale (couleur + image au choix dans « Modifier la matière ») ; une matière ouverte = cahier ouvert : intercalaires (cours) à gauche, feuilles lignées avec les pages à droite. Glisser une page sur un intercalaire la range ; glisser les intercalaires change leur ordre.
- Nouveaux mots (Tony) : Matière › Cours › Page (DE Fach › Lektion › Seite, EN Subject › Lesson › Page, IT Materia › Lezione › Pagina). Les données ne changent pas (course / chaps).

## v1.69.0 (5.12.2026)
- Étiquettes (vignettes) sur les pages, demande de Tony : réglages de la page › Organiser › Étiquettes (séparées par des virgules, 12 max., suggestions cliquables). Elles s'affichent en couleur sur les feuilles et comptent dans la recherche. Pas incluses dans le partage.
- Recherche sur l'accueil (Mes matières et matière ouverte) : nom, contenu et étiquettes de toutes les pages ; puces d'étiquettes pour filtrer ; Entrée ouvre le 1er résultat, Échap efface.

## v1.70.0 (5.12.2026)
- Étiquettes en post-it qui dépassent du haut des pages, comme des marque-pages dans un livre (Tony).
- « Agrandir » sur plus d'outils : Flashcards, Texte, Intégrer, Carte mentale, Dessin, Jeopardy, Noms de code, Kanban, Webcam, Image (en plus d'Exercice et PDF).
- PDF : bouton « Plein écran et annotations » = visualiseur plein écran (PDF.js 3.11.174 dans vendor/, chargé seulement au clic) avec pages, zoom, et outils Surligner (4 couleurs, trait droit, Maj = libre), Stylo (3 couleurs), Zone de texte (réponses), Commentaire (post-it), Gomme, Effacer la page. Annotations gardées dans l'outil (st.ann), compteur sur l'outil ; un nouveau PDF repart à zéro.

## v1.71.0 (5.12.2026)
- Partager / exporter / importer (Tony : « une gestion efficace de l'import, export et partage de fichiers .didac ») :
  - Menu ⋯ d'un cours : grands boutons Partager ↗ et Exporter ↓ (pages du cours cochées, titre = nom du cours). Monter/Descendre retirés (on glisse les intercalaires).
  - Matière ouverte : boutons Partager, Exporter, Importer .didac.
  - Exporter propose maintenant .didac (fichier à rouvrir dans le tableau : collègue, autre ordinateur, sauvegarde) en plus de PDF et PowerPoint.
  - Importer dans une matière : les pages arrivent dans la matière ouverte, dans des cours neufs (jamais mélangés avec les cours existants). Glisser un fichier .didac sur l'accueil marche aussi.
  - Les étiquettes voyagent avec les pages partagées.

## v1.71.1 (5.12.2026)
- Extension des fichiers partagés dans une constante SHARE_EXT (version neutre : .tableau) ; libellés {ext}.

## v1.72.0 (5.12.2026)
- Étiquettes (retours de Tony) : champ « Nouvelle étiquette » + bouton « Ajouter l'étiquette » (Entrée aussi), le champ se vide ; les étiquettes de la page s'affichent en puces ; clic sur une puce = couleur (6 choix, pour toutes les pages qui portent ce nom), Retirer de cette page, Supprimer partout. Base d'étiquettes S.tags = [{ n, c }] (gardée même sans page). Étiquettes existantes proposées en un clic.
- Visualiseur PDF : bouton « PDF annoté » = nouveau PDF avec les annotations (pages en images, jsPDF). Le plein écran porte sur tout le document pour que les confirmations restent visibles.

## v1.73.0 (5.12.2026)
- Aperçus de pages (Tony) : chaque bloc de couleur montre l’icône de l’outil sur une pastille blanche, et son nom quand le bloc est assez grand (container queries). Partout où pageThumb sert : accueil, recherche, catalogue.

## v1.74.0 (5.12.2026)
- Accueil prof (Tony) : volet à droite de « Mes matières », comme Mon cahier. Aujourd'hui = leçons du jour tirées de l'emploi du temps (Maintenant, passées en grisé, ▸ ouvre la page liée). À faire = tâches de l'agenda, à cocher ou ajouter, seulement quand l'espace prof est ouvert (sinon carte « Ouvrir / Créer mon espace prof »). Bientôt = événements des 14 prochains jours. Travaux reçus = cours renvoyés par des élèves.
- prof.js expose window.DidacProf (hasVault, unlocked, lessonsOn, todos, todoDone, todoAdd, open) et l'événement « didac-prof » ; l'emploi du temps miroir garde la page liée.

## v1.74.1 (6.12.2026)
- DidacApp expose shareDlg(courseId, pre) et openShareFile(file, intoCourseId) pour Mon cahier (partager / importer dans une matière de l’élève).

## v1.80.1 (6.12.2026)
- Bandeau du haut toujours fixe sur le site prof (Tony : le masquage auto cachait le contenu et cassait le rythme). Épingle et bouton ⌃ retirés. La barre d’outils du bas garde son masquage auto.

## v1.80.2 (6.12.2026)
- Outil PDF (visualiseur + annotations + PDF annoté) aussi sur la page élève (STUDENT_TOOLS, famille Écrire). Fichier gardé dans le navigateur de l’élève (IndexedDB).

## v1.80.3 (6.12.2026)
- Outil QR code aussi sur la page élève (Tony : partager ce qu’on a préparé, travail de groupe).

## v1.80.4 (6.12.2026)
- DidacApp.mediaIds(pages) / mediaDel(ids) : fichiers locaux (PDF, dictaphone, audio d’exercice) d’un ensemble de pages, pour que Mon cahier les efface à la déconnexion (ordinateurs partagés).

## v1.80.5 (6.12.2026)
- Outil Intégrer (vidéos YouTube/Vimeo, liens) aussi sur la page élève.

## v1.81.1 (7.12.2026)
- Espace prof › Exercices : nouvelle carte « Mes listes de flashcards » (S.lists) : rechercher, créer, modifier (nom + une carte par ligne), dupliquer, supprimer (les flashcards qui l’utilisent gardent une copie), « Au tableau » = outil Flashcards sur cette liste. Avant, les listes ne se géraient que dans l’outil Flashcards.

## v1.81.2 (8.12.2026)
- Outil PDF dans les partages (Tony) : le fichier .didac (Partager › Fichier, Exporter › .didac) contient maintenant les PDF des pages (pkg.media, base64, 25 Mo max) et leurs annotations ; à la réception ils sont rangés dans le navigateur de l’élève. Le lien #share ne peut pas les porter : avertissement dans le dialogue. Fonctionne aussi pour les liens courts ?cours= (le .didac publié contient le PDF).

## v1.81.3 (8.12.2026)
- Dictaphone (Tony) : choix du format de téléchargement MP3 (défaut, lamejs 1.2.1 dans vendor/lame.min.js, chargé au clic), WAV ou Original (webm/m4a). Conversion dans le navigateur (decodeAudioData, mono).

## v1.81.4 (8.12.2026)
- Groupes (Tony) : mode « Former à la main » (N groupes vides + zone « À répartir » avec les élèves présents, à glisser ; on peut aussi les y remettre). Bouton ✓ par groupe = groupe passé (barré et grisé, toujours visible ; st.done, remis à zéro quand on reforme).

## v1.81.5 (8.12.2026)
- Groupes (Tony) : bouton « 🎲 Tirer un groupe » : un cadre noir saute de groupe en groupe et s’arrête sur un groupe au hasard (st.pick), jamais un groupe marqué passé ; si tous sont passés, message.

## v1.81.6 (8.12.2026)
- Liste de classe › Présences (Tony) : 3 boutons Présent (vert) / En retard (orange) / Absent (rouge-rose) ; on choisit le statut puis on touche les noms (re-toucher = présent). Noms colorés selon le statut. Retards du jour = S.presence[c].late (comptés présents pour groupes et tirage). L’espace prof (Absences, statut R) les reporte aussi.

## v1.81.7 (16.12.2026)
- Groupes (Tony) : clic sur le nom d’un groupe = dialogue Nom + Couleur (7 couleurs Didac ou Automatique). st.gname / st.gcol par position, gardés quand on reforme les groupes (commissions fixes).

## v1.81.8 (16.12.2026)
- Groupes (Tony) : « Supprimer ce groupe » dans le dialogue du nom ; ses membres passent dans « À répartir » (à glisser dans les autres groupes).

## v1.81.9 (18.12.2026)
- Outil agrandi « sur la trame » ou « sans fond » (Tony : texte agrandi impossible à réduire) : fond blanc qui couvre la page, en-tête (Réduire, couleur, ×) toujours visible en haut à droite DANS l’outil, barre de texte en haut à gauche (plus cachée sous la barre d’outils). .w-head a container-type inline-size : il faut container-type normal pour une largeur max-content. Échap réduit aussi l’outil agrandi.

## v1.81.10 (21.12.2026)
- Groupes : bouton visible « ✋ À la main » à côté de « Former » (Tony ne trouvait pas l’option dans le menu déroulant) ; le message d’accueil du widget le mentionne.

## v1.81.11 (21.12.2026)
- Groupes (Tony) : « À répartir » trié par ordre alphabétique quand on forme à la main, bouton A→Z pour retrier ; noms plus petits dans cette zone (grandes classes).
