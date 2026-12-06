/* =====================================================================
   DIDAC · MON CAHIER (page élève) — v0.1
   Le cahier digital de l'élève : emploi du temps, vacances, dossiers par matière
   (notes, flashcards, séquences du prof). Tout reste sur l'appareil (localStorage,
   clé 'didac-cahier-v1'). Mot de passe facultatif : PBKDF2-SHA256 → AES-GCM 256.
   Règles de Tony : aucun dossier créé sans l'accord de l'élève ; un rendez-vous ne crée
   rien ; un dossier n'est jamais supprimé tout seul (archivage manuel) ; un nouvel horaire
   garde l'ancien en historique ; les vacances masquent les cours, pas les rendez-vous.
   Chargé après app.js : réutilise window.DidacApp (dialogues, téléchargement, images).
   ===================================================================== */
(function () {
'use strict';
const A = window.DidacApp; if (!A || !window.DIDAC_STUDENT_PAGE) return;
const { esc, uid, h, $ } = A;
const KEY = 'didac-cahier-v1', ITER = 310000, LOCK_MIN = 20;
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const fmt = s => { const d = parseISO(s); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/, TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLORS = ['rot', 'blau', 'gruen', 'gelb', 'orange', 'pink']; // v2.15 : même palette que le site prof (rouge de la charte + 5 couleurs secondaires) ; gris1 reste lisible pour les anciennes matières
const DIDAC_SLOTS = [['08:40', '09:20'], ['09:25', '10:05'], ['10:20', '11:00'], ['11:05', '11:45'], ['11:50', '12:30'], ['12:35', '13:30', 1], ['13:30', '14:10'], ['14:20', '15:00'], ['15:05', '15:45'], ['15:50', '16:30'], ['16:40', '17:20']].map(([s, e, k]) => ({ s, e, brk: !!k }));
const BOXES = [0, 1, 2, 4, 8, 16]; // jours avant la prochaine révision, selon la boîte

/* ---------- Textes (FR / DE / IT / EN) ---------- */
const I = {
  fr: { space: 'Espace créatif', spaceHint: 'Tes pages libres pour cette matière : texte, carte mentale, dessin, images, flashcards, exercices, minuteur, dés, calculatrice…', spaceOpen: 'Ouvrir mon espace', spaceNew: 'Créer mon espace', spacePages: '{n} page(s)', spaceBack: 'Le bouton « Accueil » en haut à gauche te ramène ici.', slot: 'Plage horaire', otherTime: 'Autre horaire', otherTimes: 'Autres horaires', editSlots: 'Plages horaires', slotBreak: 'Pause', addSlot: 'Plage', slotReset: 'Horaires de l’école', slotsNote: 'Les cours posés sur une plage suivent ses nouveaux horaires.', title: 'Mon cahier', home: 'Accueil', week: 'Horaire', folders: 'Dossiers', seqs: 'Mes séquences', seqsNone: 'Pas encore de séquence. Ouvre le lien que ton prof t’envoie : elle apparaîtra ici.',
    open: 'Ouvrir', today: 'Aujourd’hui', nothingToday: 'Rien de prévu aujourd’hui.', holidays: 'Vacances', holidayNow: 'Vacances : {n}', toReview: 'À réviser', cardsDue: '{n} carte(s) à réviser',
    noFolder: 'Pas encore de dossier. Crée-les depuis ton horaire ou avec « + Dossier ».', addFolder: '+ Dossier', archived: 'Archivés', archive: 'Archiver', unarchive: 'Ressortir', rename: 'Renommer', del: 'Supprimer', color: 'Couleur',
    name: 'Nom', save: 'Enregistrer', cancel: 'Annuler', ok: 'OK', back: 'Retour', close: 'Fermer', edit: 'Modifier',
    notes: 'Notes', notesPh: 'Tes notes pour cette matière…', flash: 'Flashcards', decks: 'Paquets', addDeck: '+ Paquet', noDeck: 'Pas encore de paquet.', importSeq: 'Importer d’une séquence', importNone: 'Aucune liste dans tes séquences.', imported: '{n} cartes importées',
    addCard: '+ Carte', front: 'Recto (question)', backS: 'Verso (réponse)', image: 'Image', addImg: 'Ajouter une image', delImg: 'Enlever l’image', cards: '{n} cartes', review: 'Réviser ({n})', reviewAll: 'Tout réviser', noCards: 'Pas encore de carte.',
    knew: 'Je savais', again: 'À revoir', flip: 'Retourner', reverse: 'Commencer par le verso', imgSide: 'Image : {s}', sideA: 'réponse', sideQ: 'question', sideOff: 'masquée', done: 'Bravo, paquet terminé !', left: '{n} restante(s)',
    linkSeq: 'Relier une séquence', seqLinked: 'Séquences de ce dossier',
    day1: 'Lundi', day2: 'Mardi', day3: 'Mercredi', day4: 'Jeudi', day5: 'Vendredi', day6: 'Samedi', weekOf: 'Semaine du {d}',
    addBlock: '+ Bloc', addRdv: '+ Rendez-vous', block: 'Bloc de l’horaire', rdv: 'Rendez-vous', day: 'Jour', start: 'Début', end: 'Fin', date: 'Date', type: 'Type', tCours: 'Cours (matière)', tAutre: 'Autre (pas de dossier)', room: 'Salle (facultatif)',
    newTt: 'Nouvel horaire', newTtHint: 'À partir de quelle date ? L’ancien horaire reste dans l’historique et tes dossiers ne changent pas. Les blocs actuels sont repris : tu ajoutes ou enlèves ce qui change.', ttFrom: 'Horaire valable dès le {d}',
    folderQ: 'Le cours « {n} » n’a pas encore de dossier.', folderCreate: 'Créer le dossier « {n} »', folderLink: 'Relier à un dossier existant', folderNone: 'Pas de dossier', folderOf: 'Dossier',
    holTitle: 'Vacances', holHint: 'Pendant ces périodes, les cours disparaissent de l’horaire. Tes rendez-vous restent.', holAdd: '+ Période', from: 'Du', to: 'Au',
    delQ: 'Supprimer « {n} » ? Tout son contenu sera perdu.', delBlockQ: 'Supprimer ce bloc ? Le dossier reste.',
    lock: 'Verrouiller', pwSet: 'Protéger par mot de passe', pwChange: 'Changer le mot de passe', pwOff: 'Retirer le mot de passe', pw: 'Mot de passe', pw2: 'Répéter', pwHint: 'Au moins 6 caractères. Personne ne peut le récupérer : note-le bien et fais des sauvegardes.', pwShort: 'Mot de passe trop court.', pwDiff: 'Les deux mots de passe sont différents.',
    unlockT: 'Mon cahier est verrouillé', unlock: 'Ouvrir', pwWrong: 'Mot de passe incorrect.', forgot: 'Mot de passe oublié ?', forgotT: 'Le mot de passe ne peut pas être récupéré. Tu peux restaurer une sauvegarde ou tout effacer et recommencer.', wipe: 'Tout effacer', wipeQ: 'Effacer tout le cahier de cet appareil ?',
    backup: 'Sauvegarder', restore: 'Restaurer', backupHint: 'Ton cahier est seulement sur cet appareil. Sauvegarde-le régulièrement (fichier).', restoreQ: 'Remplacer ton cahier par cette sauvegarde ?', restored: 'Cahier restauré.', badFile: 'Fichier illisible.', settings: 'Réglages', privacy: 'Ton cahier reste sur cet appareil : ni ton prof ni Didac ne le voient.',
    full: 'Mémoire pleine : enlève des photos ou fais une sauvegarde.', toCahier: 'Mon cahier', imgCredit: 'Image' },
  de: { space: 'Kreativraum', spaceHint: 'Deine freien Seiten für dieses Fach: Text, Mindmap, Zeichnen, Bilder, Lernkarten, Übungen, Timer, Würfel, Rechner…', spaceOpen: 'Meinen Raum öffnen', spaceNew: 'Meinen Raum erstellen', spacePages: '{n} Seite(n)', spaceBack: 'Die Schaltfläche «Start» oben links bringt dich hierher zurück.', slot: 'Zeitfenster', otherTime: 'Andere Zeit', otherTimes: 'Andere Zeiten', editSlots: 'Zeitfenster', slotBreak: 'Pause', addSlot: 'Zeitfenster', slotReset: 'Schulzeiten', slotsNote: 'Lektionen in einem Zeitfenster übernehmen dessen neue Zeiten.', title: 'Mein Heft', home: 'Start', week: 'Stundenplan', folders: 'Ordner', seqs: 'Meine Sequenzen', seqsNone: 'Noch keine Sequenz. Öffne den Link deiner Lehrperson: Sie erscheint hier.',
    open: 'Öffnen', today: 'Heute', nothingToday: 'Heute nichts geplant.', holidays: 'Ferien', holidayNow: 'Ferien: {n}', toReview: 'Zu wiederholen', cardsDue: '{n} Karte(n) zu wiederholen',
    noFolder: 'Noch kein Ordner. Erstelle sie im Stundenplan oder mit «+ Ordner».', addFolder: '+ Ordner', archived: 'Archiviert', archive: 'Archivieren', unarchive: 'Zurückholen', rename: 'Umbenennen', del: 'Löschen', color: 'Farbe',
    name: 'Name', save: 'Speichern', cancel: 'Abbrechen', ok: 'OK', back: 'Zurück', close: 'Schliessen', edit: 'Bearbeiten',
    notes: 'Notizen', notesPh: 'Deine Notizen zu diesem Fach…', flash: 'Lernkarten', decks: 'Stapel', addDeck: '+ Stapel', noDeck: 'Noch kein Stapel.', importSeq: 'Aus einer Sequenz importieren', importNone: 'Keine Liste in deinen Sequenzen.', imported: '{n} Karten importiert',
    addCard: '+ Karte', front: 'Vorderseite (Frage)', backS: 'Rückseite (Antwort)', image: 'Bild', addImg: 'Bild hinzufügen', delImg: 'Bild entfernen', cards: '{n} Karten', review: 'Lernen ({n})', reviewAll: 'Alle lernen', noCards: 'Noch keine Karte.',
    knew: 'Gewusst', again: 'Nochmals', flip: 'Umdrehen', reverse: 'Mit der Rückseite beginnen', imgSide: 'Bild: {s}', sideA: 'Antwort', sideQ: 'Frage', sideOff: 'versteckt', done: 'Super, Stapel fertig!', left: 'noch {n}',
    linkSeq: 'Sequenz verknüpfen', seqLinked: 'Sequenzen dieses Ordners',
    day1: 'Montag', day2: 'Dienstag', day3: 'Mittwoch', day4: 'Donnerstag', day5: 'Freitag', day6: 'Samstag', weekOf: 'Woche vom {d}',
    addBlock: '+ Lektion', addRdv: '+ Termin', block: 'Lektion im Stundenplan', rdv: 'Termin', day: 'Tag', start: 'Beginn', end: 'Ende', date: 'Datum', type: 'Art', tCours: 'Unterricht (Fach)', tAutre: 'Anderes (kein Ordner)', room: 'Zimmer (optional)',
    newTt: 'Neuer Stundenplan', newTtHint: 'Ab welchem Datum? Der alte Stundenplan bleibt im Verlauf und deine Ordner bleiben. Die aktuellen Lektionen werden übernommen: Du ergänzt oder löschst, was sich ändert.', ttFrom: 'Stundenplan gültig ab {d}',
    folderQ: 'Das Fach «{n}» hat noch keinen Ordner.', folderCreate: 'Ordner «{n}» erstellen', folderLink: 'Mit einem bestehenden Ordner verknüpfen', folderNone: 'Kein Ordner', folderOf: 'Ordner',
    holTitle: 'Ferien', holHint: 'In diesen Zeiten verschwinden die Lektionen aus dem Stundenplan. Deine Termine bleiben.', holAdd: '+ Zeitraum', from: 'Vom', to: 'Bis',
    delQ: '«{n}» löschen? Der ganze Inhalt geht verloren.', delBlockQ: 'Diese Lektion löschen? Der Ordner bleibt.',
    lock: 'Sperren', pwSet: 'Mit Passwort schützen', pwChange: 'Passwort ändern', pwOff: 'Passwort entfernen', pw: 'Passwort', pw2: 'Wiederholen', pwHint: 'Mindestens 6 Zeichen. Niemand kann es wiederherstellen: Notiere es gut und mache Sicherungen.', pwShort: 'Passwort zu kurz.', pwDiff: 'Die zwei Passwörter sind verschieden.',
    unlockT: 'Mein Heft ist gesperrt', unlock: 'Öffnen', pwWrong: 'Falsches Passwort.', forgot: 'Passwort vergessen?', forgotT: 'Das Passwort kann nicht wiederhergestellt werden. Du kannst eine Sicherung laden oder alles löschen und neu beginnen.', wipe: 'Alles löschen', wipeQ: 'Das ganze Heft auf diesem Gerät löschen?',
    backup: 'Sichern', restore: 'Wiederherstellen', backupHint: 'Dein Heft ist nur auf diesem Gerät. Sichere es regelmässig (Datei).', restoreQ: 'Dein Heft durch diese Sicherung ersetzen?', restored: 'Heft wiederhergestellt.', badFile: 'Datei nicht lesbar.', settings: 'Einstellungen', privacy: 'Dein Heft bleibt auf diesem Gerät: Weder deine Lehrperson noch Didac sehen es.',
    full: 'Speicher voll: Entferne Fotos oder mache eine Sicherung.', toCahier: 'Mein Heft', imgCredit: 'Bild' },
  it: { space: 'Spazio creativo', spaceHint: 'Le tue pagine libere per questa materia: testo, mappa mentale, disegno, immagini, flashcard, esercizi, timer, dadi, calcolatrice…', spaceOpen: 'Apri il mio spazio', spaceNew: 'Crea il mio spazio', spacePages: '{n} pagina/e', spaceBack: 'Il pulsante «Inizio» in alto a sinistra ti riporta qui.', slot: 'Fascia oraria', otherTime: 'Altro orario', otherTimes: 'Altri orari', editSlots: 'Fasce orarie', slotBreak: 'Pausa', addSlot: 'Fascia', slotReset: 'Orari della scuola', slotsNote: 'Le lezioni in una fascia seguono i suoi nuovi orari.', title: 'Il mio quaderno', home: 'Inizio', week: 'Orario', folders: 'Cartelle', seqs: 'Le mie sequenze', seqsNone: 'Ancora nessuna sequenza. Apri il link del tuo docente: apparirà qui.',
    open: 'Apri', today: 'Oggi', nothingToday: 'Niente in programma oggi.', holidays: 'Vacanze', holidayNow: 'Vacanze: {n}', toReview: 'Da ripassare', cardsDue: '{n} carta/e da ripassare',
    noFolder: 'Ancora nessuna cartella. Creale dall’orario o con «+ Cartella».', addFolder: '+ Cartella', archived: 'Archiviate', archive: 'Archivia', unarchive: 'Ripristina', rename: 'Rinomina', del: 'Elimina', color: 'Colore',
    name: 'Nome', save: 'Salva', cancel: 'Annulla', ok: 'OK', back: 'Indietro', close: 'Chiudi', edit: 'Modifica',
    notes: 'Note', notesPh: 'Le tue note per questa materia…', flash: 'Flashcard', decks: 'Mazzi', addDeck: '+ Mazzo', noDeck: 'Ancora nessun mazzo.', importSeq: 'Importa da una sequenza', importNone: 'Nessuna lista nelle tue sequenze.', imported: '{n} carte importate',
    addCard: '+ Carta', front: 'Fronte (domanda)', backS: 'Retro (risposta)', image: 'Immagine', addImg: 'Aggiungi immagine', delImg: 'Togli immagine', cards: '{n} carte', review: 'Ripassa ({n})', reviewAll: 'Ripassa tutto', noCards: 'Ancora nessuna carta.',
    knew: 'Lo sapevo', again: 'Da rivedere', flip: 'Gira', reverse: 'Inizia dal retro', imgSide: 'Immagine: {s}', sideA: 'risposta', sideQ: 'domanda', sideOff: 'nascosta', done: 'Bravo, mazzo finito!', left: 'ne restano {n}',
    linkSeq: 'Collega una sequenza', seqLinked: 'Sequenze di questa cartella',
    day1: 'Lunedì', day2: 'Martedì', day3: 'Mercoledì', day4: 'Giovedì', day5: 'Venerdì', day6: 'Sabato', weekOf: 'Settimana del {d}',
    addBlock: '+ Lezione', addRdv: '+ Appuntamento', block: 'Lezione dell’orario', rdv: 'Appuntamento', day: 'Giorno', start: 'Inizio', end: 'Fine', date: 'Data', type: 'Tipo', tCours: 'Lezione (materia)', tAutre: 'Altro (nessuna cartella)', room: 'Aula (facoltativo)',
    newTt: 'Nuovo orario', newTtHint: 'Da quale data? Il vecchio orario resta nella cronologia e le tue cartelle non cambiano. Le lezioni attuali vengono riprese: aggiungi o togli ciò che cambia.', ttFrom: 'Orario valido dal {d}',
    folderQ: 'La materia «{n}» non ha ancora una cartella.', folderCreate: 'Crea la cartella «{n}»', folderLink: 'Collega a una cartella esistente', folderNone: 'Nessuna cartella', folderOf: 'Cartella',
    holTitle: 'Vacanze', holHint: 'In questi periodi le lezioni spariscono dall’orario. I tuoi appuntamenti restano.', holAdd: '+ Periodo', from: 'Dal', to: 'Al',
    delQ: 'Eliminare «{n}»? Tutto il contenuto andrà perso.', delBlockQ: 'Eliminare questa lezione? La cartella resta.',
    lock: 'Blocca', pwSet: 'Proteggi con password', pwChange: 'Cambia password', pwOff: 'Togli la password', pw: 'Password', pw2: 'Ripeti', pwHint: 'Almeno 6 caratteri. Nessuno può recuperarla: annotala bene e fai dei salvataggi.', pwShort: 'Password troppo corta.', pwDiff: 'Le due password sono diverse.',
    unlockT: 'Il mio quaderno è bloccato', unlock: 'Apri', pwWrong: 'Password sbagliata.', forgot: 'Password dimenticata?', forgotT: 'La password non può essere recuperata. Puoi ripristinare un salvataggio o cancellare tutto e ricominciare.', wipe: 'Cancella tutto', wipeQ: 'Cancellare tutto il quaderno da questo dispositivo?',
    backup: 'Salva', restore: 'Ripristina', backupHint: 'Il tuo quaderno è solo su questo dispositivo. Salvalo regolarmente (file).', restoreQ: 'Sostituire il quaderno con questo salvataggio?', restored: 'Quaderno ripristinato.', badFile: 'File illeggibile.', settings: 'Impostazioni', privacy: 'Il tuo quaderno resta su questo dispositivo: né il docente né Didac lo vedono.',
    full: 'Memoria piena: togli delle foto o fai un salvataggio.', toCahier: 'Il mio quaderno', imgCredit: 'Immagine' }
};
I.en = { space: 'Creative space', spaceHint: 'Your free pages for this subject: text, mind map, drawing, images, flashcards, exercises, timer, dice, calculator…', spaceOpen: 'Open my space', spaceNew: 'Create my space', spacePages: '{n} page(s)', spaceBack: 'The “Home” button at the top left brings you back here.', slot: 'Time slot', otherTime: 'Other time', otherTimes: 'Other times', editSlots: 'Time slots', slotBreak: 'Break', addSlot: 'Slot', slotReset: 'School times', slotsNote: 'Lessons placed in a slot follow its new times.', title: 'My notebook', home: 'Home', week: 'Timetable', folders: 'Folders', seqs: 'My sequences', seqsNone: 'No sequence yet. Open the link your teacher sends you: it will appear here.',
    open: 'Open', today: 'Today', nothingToday: 'Nothing planned today.', holidays: 'Holidays', holidayNow: 'Holidays: {n}', toReview: 'To review', cardsDue: '{n} card(s) to review',
    noFolder: 'No folder yet. Create them from your timetable or with “+ Folder”.', addFolder: '+ Folder', archived: 'Archived', archive: 'Archive', unarchive: 'Restore', rename: 'Rename', del: 'Delete', color: 'Colour',
    name: 'Name', save: 'Save', cancel: 'Cancel', ok: 'OK', back: 'Back', close: 'Close', edit: 'Edit',
    notes: 'Notes', notesPh: 'Your notes for this subject…', flash: 'Flashcards', decks: 'Decks', addDeck: '+ Deck', noDeck: 'No deck yet.', importSeq: 'Import from a sequence', importNone: 'No list in your sequences.', imported: '{n} cards imported',
    addCard: '+ Card', front: 'Front (question)', backS: 'Back (answer)', image: 'Image', addImg: 'Add an image', delImg: 'Remove the image', cards: '{n} cards', review: 'Review ({n})', reviewAll: 'Review all', noCards: 'No card yet.',
    knew: 'I knew it', again: 'Again', flip: 'Flip', reverse: 'Start with the back', imgSide: 'Image: {s}', sideA: 'answer', sideQ: 'question', sideOff: 'hidden', done: 'Well done, deck finished!', left: '{n} left',
    linkSeq: 'Link a sequence', seqLinked: 'Sequences in this folder',
    day1: 'Monday', day2: 'Tuesday', day3: 'Wednesday', day4: 'Thursday', day5: 'Friday', day6: 'Saturday', weekOf: 'Week of {d}',
    addBlock: '+ Lesson', addRdv: '+ Appointment', block: 'Timetable lesson', rdv: 'Appointment', day: 'Day', start: 'Start', end: 'End', date: 'Date', type: 'Type', tCours: 'Lesson (subject)', tAutre: 'Other (no folder)', room: 'Room (optional)',
    newTt: 'New timetable', newTtHint: 'From which date? The old timetable stays in the history and your folders do not change. Current lessons are copied: add or remove what changes.', ttFrom: 'Timetable valid from {d}',
    folderQ: 'The subject “{n}” has no folder yet.', folderCreate: 'Create the folder “{n}”', folderLink: 'Link to an existing folder', folderNone: 'No folder', folderOf: 'Folder',
    holTitle: 'Holidays', holHint: 'During these periods, lessons disappear from the timetable. Your appointments stay.', holAdd: '+ Period', from: 'From', to: 'To',
    delQ: 'Delete “{n}”? All its content will be lost.', delBlockQ: 'Delete this lesson? The folder stays.',
    lock: 'Lock', pwSet: 'Protect with a password', pwChange: 'Change the password', pwOff: 'Remove the password', pw: 'Password', pw2: 'Repeat', pwHint: 'At least 6 characters. Nobody can recover it: write it down and make backups.', pwShort: 'Password too short.', pwDiff: 'The two passwords are different.',
    unlockT: 'My notebook is locked', unlock: 'Open', pwWrong: 'Wrong password.', forgot: 'Forgot your password?', forgotT: 'The password cannot be recovered. You can restore a backup or erase everything and start again.', wipe: 'Erase everything', wipeQ: 'Erase the whole notebook from this device?',
    backup: 'Back up', restore: 'Restore', backupHint: 'Your notebook is only on this device. Back it up regularly (file).', restoreQ: 'Replace your notebook with this backup?', restored: 'Notebook restored.', badFile: 'Unreadable file.', settings: 'Settings', privacy: 'Your notebook stays on this device: neither your teacher nor Didac can see it.',
    full: 'Storage full: remove photos or make a backup.', toCahier: 'My notebook', imgCredit: 'Image' };
/* textes du cahier « façon cahier » (v0.7) : remplacent les anciens */
Object.assign(I.fr, { chapDrag: "Glisser pour déplacer le chapitre", chapDragHint: "Astuce : glisse une page sur un chapitre pour l’y ranger, et un chapitre par ⠿ pour changer l’ordre.", chapEdit: "Nom et jour", chapDate: "Jour dans l’agenda", chapNoDate: "Sans date", chapAg: "Mes chapitres du jour", chapAdd: "+ Chapitre / jour de cours", chapNew: "Nouveau chapitre", chapDef: "Cours du {d}", chapMenu: "Options du chapitre", chapEmpty: "Pas encore de page dans ce chapitre.", chapRename: "Renommer", chapUp: "Monter", chapDown: "Descendre", chapDel: "Supprimer le chapitre", chapDelQ: "Supprimer le chapitre « {n} » ? Ses pages restent dans le cahier.", chapMove: "Ranger dans un chapitre", chapLoose: "Sans chapitre", agViews: "Vues de l’agenda", agv_day: "Jour", agv_week: "Semaine", agv_paper: "Agenda papier", agv_month: "Mois", agLessons: "Mes cours", agNoLesson: "Pas de cours ce jour-là.", agNothing: "Rien de prévu.", agTomorrow: "Pour demain", day7: "Dimanche", agenda: "Agenda", addItem: "Ajouter", k_hw: "Devoir", k_test: "Contrôle", k_task: "Tâche", itemTitle: "Quoi ?", itemNotes: "Notes", nextLesson: "→ Pour le prochain cours de ce cahier", noNext: "Pas de prochain cours trouvé dans ton horaire.", pickBook: "Choisis d’abord un cahier.", todoT: "À faire", todoNone: "Rien à faire pour l’instant. 🎉", clearDone: "Enlever les {n} terminé(s)", late: "En retard", doneQ: "Fait", rcCopy: "Copier", rcCopied: "Code copié.", rcCheck: "J’ai imprimé ou noté mon code", rcDone: "Continuer", loginSub: "Connecte-toi pour ouvrir ton cahier.", haveT: "J’ai déjà un mot de passe", haveHint: "Mot de passe ou code de secours", createT: "Créer un mot de passe", createHint: "Ton nouveau cahier, protégé par ton mot de passe (au moins 6 caractères). Tu recevras aussi un code de secours.", createBtn: "Créer mon cahier", restoreLogin: "Restaurer une sauvegarde", noPw: "Utiliser sans mot de passe (appareil personnel)", pwWrong2: "Mot de passe ou code incorrect.", checking: "Vérification…", forgotT2: "Tape ton code de secours dans « J’ai déjà un mot de passe » (ton prof l’a peut-être gardé). Sans mot de passe ni code, personne ne peut rouvrir ce cahier : tu peux en créer un nouveau.", rcT: "Code de secours", rcHint: "Si tu oublies ton mot de passe, ce code ouvre ton cahier. Note-le ou donne-le à ton prof : il ne sera plus affiché.", rcPrint: "Imprimer", rcDone: "Je l’ai noté", rcName: "Nom", logout: "Se déconnecter", logoutNoPwQ: "Ton cahier n’a pas de mot de passe : la prochaine personne sur cet appareil pourrait le voir. Protège-le par un mot de passe pour pouvoir te déconnecter.", rcUsed: "Tu as ouvert ton cahier avec le code de secours. Choisis un nouveau mot de passe.", pwSaved: "Mot de passe changé.", rcNew: "Nouveau code de secours", rcNewQ: "L’ancien code ne marchera plus. Continuer ?", delBook: "Effacer mon cahier de cet appareil", delBookQ: "Effacer ton cahier et tes pages de cet appareil ? Fais d’abord une sauvegarde si tu veux les garder.", restoredLogin: "Sauvegarde ajoutée : connecte-toi avec son mot de passe.", pwHint: "Au moins 6 caractères. Tu recevras aussi un code de secours.", recentPages: "Pages récentes", pMenu: "Options de la page", tplApply: "Appliquer un modèle", tplSave: "Enregistrer comme modèle", tplMine: "Mes modèles", tplBuiltin: "Modèles", tplMineEmpty: "Ouvre une page que tu aimes et choisis ⋯ → « Enregistrer comme modèle ».", tplApplyQ: "Cette page contient déjà des choses. Que veux-tu faire ?", tplBgOnly: "Changer seulement le fond", tplWithTools: "Fond + outils du modèle", tplSaved: "Modèle enregistré", tplDelQ: "Supprimer le modèle « {n} » ?", exportPages: "Exporter en PowerPoint / PDF", tplHint: "Choisis un modèle : tu pourras tout changer ensuite.", tpl_lines: "Page lignée", tpl_grid: "Petits carreaux", tpl_seyes: "Grands carreaux (Seyès)", tpl_blank: "Page blanche", tpl_summary: "Résumé de leçon", tpl_vocab: "Vocabulaire", tpl_mind: "Mind map", tpl_draw: "Dessin libre", tpl_project: "Exposé / projet", importFile: "Importer un fichier du prof", shelf: "Mes cahiers", hello: "Salut ! 👋", helloSub: "Choisis un cahier, écris, dessine, révise.", nPages: "{n} p.", nCards: "{n} fiches", newBook: "Nouveau cahier", reviewNow: "Réviser maintenant", tPages: "Mes pages", tCards: "Fiches", tNotes: "Brouillon", pagesHint: "Tes pages à toi : texte, dessins, cartes mentales, images, exercices… Crée une page et utilise la barre d’outils en bas.", newPage: "Nouvelle page", pageN: "Page {n}", reloadHint: "Recharge la page pour activer tes pages.", cardsHint: "Crée tes paquets de fiches et révise-les. Les étoiles montrent ce que tu sais déjà.", profHint: "Les leçons que ton prof t’a envoyées. Range-les dans ce cahier.", icon: "Image du cahier", seqs: "Du prof", seqsNone: "Rien reçu pour l’instant. Ouvre le lien que ton prof t’envoie : la leçon apparaîtra ici.", importSeq: "Importer les fiches d’une leçon du prof", importNone: "Aucune liste de fiches dans les leçons du prof.", linkSeq: "Ranger ici", seqLinked: "Leçons du prof dans ce cahier", addFolder: "+ Cahier", noFolder: "Crée ton premier cahier : un par matière, par exemple.", folders: "Mes cahiers", flash: "Fiches", addDeck: "+ Paquet de fiches", folderOf: "Cahier", folderCreate: "Créer le cahier « {n} »", folderLink: "Ranger dans un cahier existant", folderNone: "Pas de cahier", folderQ: "Le cours « {n} » n’a pas encore de cahier.", toCahier: "Mon cahier" });
Object.assign(I.de, { chapDrag: "Ziehen, um das Kapitel zu verschieben", chapDragHint: "Tipp: Ziehe eine Seite auf ein Kapitel, um sie dort abzulegen, und ein Kapitel an ⠿, um die Reihenfolge zu ändern.", chapEdit: "Name und Tag", chapDate: "Tag in der Agenda", chapNoDate: "Ohne Datum", chapAg: "Meine Kapitel heute", chapAdd: "+ Kapitel / Lektionstag", chapNew: "Neues Kapitel", chapDef: "Lektion vom {d}", chapMenu: "Kapiteloptionen", chapEmpty: "Noch keine Seite in diesem Kapitel.", chapRename: "Umbenennen", chapUp: "Nach oben", chapDown: "Nach unten", chapDel: "Kapitel löschen", chapDelQ: "Kapitel «{n}» löschen? Die Seiten bleiben im Heft.", chapMove: "In ein Kapitel legen", chapLoose: "Ohne Kapitel", agViews: "Ansichten der Agenda", agv_day: "Tag", agv_week: "Woche", agv_paper: "Papieragenda", agv_month: "Monat", agLessons: "Meine Lektionen", agNoLesson: "Keine Lektion an diesem Tag.", agNothing: "Nichts geplant.", agTomorrow: "Für morgen", day7: "Sonntag", agenda: "Agenda", addItem: "Hinzufügen", k_hw: "Hausaufgabe", k_test: "Prüfung", k_task: "Aufgabe", itemTitle: "Was?", itemNotes: "Notizen", nextLesson: "→ Für die nächste Lektion dieses Hefts", noNext: "Keine nächste Lektion im Stundenplan gefunden.", pickBook: "Wähle zuerst ein Heft.", todoT: "Zu erledigen", todoNone: "Im Moment nichts zu tun. 🎉", clearDone: "{n} erledigte entfernen", late: "Verspätet", doneQ: "Erledigt", rcCopy: "Kopieren", rcCopied: "Code kopiert.", rcCheck: "Ich habe meinen Code gedruckt oder notiert", rcDone: "Weiter", loginSub: "Melde dich an, um dein Heft zu öffnen.", haveT: "Ich habe schon ein Passwort", haveHint: "Passwort oder Notfallcode", createT: "Passwort erstellen", createHint: "Dein neues Heft, mit deinem Passwort geschützt (mindestens 6 Zeichen). Du bekommst auch einen Notfallcode.", createBtn: "Mein Heft erstellen", restoreLogin: "Sicherung laden", noPw: "Ohne Passwort benutzen (eigenes Gerät)", pwWrong2: "Falsches Passwort oder falscher Code.", checking: "Wird geprüft…", forgotT2: "Gib deinen Notfallcode bei «Ich habe schon ein Passwort» ein (vielleicht hat ihn deine Lehrperson). Ohne Passwort und Code kann niemand dieses Heft öffnen: Du kannst ein neues erstellen.", rcT: "Notfallcode", rcHint: "Wenn du dein Passwort vergisst, öffnet dieser Code dein Heft. Notiere ihn oder gib ihn deiner Lehrperson: Er wird nicht mehr angezeigt.", rcPrint: "Drucken", rcDone: "Ich habe ihn notiert", rcName: "Name", logout: "Abmelden", logoutNoPwQ: "Dein Heft hat kein Passwort: Die nächste Person an diesem Gerät könnte es sehen. Schütze es mit einem Passwort, um dich abmelden zu können.", rcUsed: "Du hast dein Heft mit dem Notfallcode geöffnet. Wähle ein neues Passwort.", pwSaved: "Passwort geändert.", rcNew: "Neuer Notfallcode", rcNewQ: "Der alte Code funktioniert dann nicht mehr. Weiter?", delBook: "Mein Heft von diesem Gerät löschen", delBookQ: "Dein Heft und deine Seiten von diesem Gerät löschen? Mache zuerst eine Sicherung, wenn du sie behalten willst.", restoredLogin: "Sicherung hinzugefügt: Melde dich mit ihrem Passwort an.", pwHint: "Mindestens 6 Zeichen. Du bekommst auch einen Notfallcode.", recentPages: "Zuletzt bearbeitet", pMenu: "Seitenoptionen", tplApply: "Vorlage anwenden", tplSave: "Als Vorlage speichern", tplMine: "Meine Vorlagen", tplBuiltin: "Vorlagen", tplMineEmpty: "Öffne eine Seite, die dir gefällt, und wähle ⋯ → «Als Vorlage speichern».", tplApplyQ: "Auf dieser Seite ist schon etwas. Was möchtest du tun?", tplBgOnly: "Nur den Hintergrund ändern", tplWithTools: "Hintergrund + Werkzeuge der Vorlage", tplSaved: "Vorlage gespeichert", tplDelQ: "Vorlage «{n}» löschen?", exportPages: "Als PowerPoint / PDF exportieren", tplHint: "Wähle eine Vorlage: Du kannst danach alles ändern.", tpl_lines: "Liniert", tpl_grid: "Kariert", tpl_seyes: "Grosse Karos (Seyès)", tpl_blank: "Leere Seite", tpl_summary: "Zusammenfassung", tpl_vocab: "Wortschatz", tpl_mind: "Mindmap", tpl_draw: "Freies Zeichnen", tpl_project: "Vortrag / Projekt", importFile: "Datei der Lehrperson importieren", shelf: "Meine Hefte", hello: "Hallo! 👋", helloSub: "Wähle ein Heft: schreiben, zeichnen, lernen.", nPages: "{n} S.", nCards: "{n} Karten", newBook: "Neues Heft", reviewNow: "Jetzt lernen", tPages: "Meine Seiten", tCards: "Lernkarten", tNotes: "Notizblock", pagesHint: "Deine eigenen Seiten: Text, Zeichnungen, Mindmaps, Bilder, Übungen… Erstelle eine Seite und nutze die Werkzeugleiste unten.", newPage: "Neue Seite", pageN: "Seite {n}", reloadHint: "Lade die Seite neu, um deine Seiten zu aktivieren.", cardsHint: "Erstelle Kartenstapel und lerne sie. Die Sterne zeigen, was du schon kannst.", profHint: "Lektionen, die dir deine Lehrperson geschickt hat. Lege sie in dieses Heft.", icon: "Bild des Hefts", seqs: "Von der Lehrperson", seqsNone: "Noch nichts erhalten. Öffne den Link deiner Lehrperson: Die Lektion erscheint hier.", importSeq: "Karten aus einer Lektion importieren", importNone: "Keine Kartenliste in den Lektionen.", linkSeq: "Hier ablegen", seqLinked: "Lektionen in diesem Heft", addFolder: "+ Heft", noFolder: "Erstelle dein erstes Heft, zum Beispiel eines pro Fach.", folders: "Meine Hefte", flash: "Lernkarten", addDeck: "+ Kartenstapel", folderOf: "Heft", folderCreate: "Heft «{n}» erstellen", folderLink: "In ein bestehendes Heft legen", folderNone: "Kein Heft", folderQ: "Das Fach «{n}» hat noch kein Heft." });
Object.assign(I.it, { chapDrag: "Trascina per spostare il capitolo", chapDragHint: "Suggerimento: trascina una pagina su un capitolo per metterla lì, e un capitolo da ⠿ per cambiare l’ordine.", chapEdit: "Nome e giorno", chapDate: "Giorno nell’agenda", chapNoDate: "Senza data", chapAg: "I miei capitoli del giorno", chapAdd: "+ Capitolo / giorno di lezione", chapNew: "Nuovo capitolo", chapDef: "Lezione del {d}", chapMenu: "Opzioni del capitolo", chapEmpty: "Ancora nessuna pagina in questo capitolo.", chapRename: "Rinomina", chapUp: "Sposta su", chapDown: "Sposta giù", chapDel: "Elimina il capitolo", chapDelQ: "Eliminare il capitolo «{n}»? Le pagine restano nel quaderno.", chapMove: "Metti in un capitolo", chapLoose: "Senza capitolo", agViews: "Viste dell’agenda", agv_day: "Giorno", agv_week: "Settimana", agv_paper: "Diario", agv_month: "Mese", agLessons: "Le mie lezioni", agNoLesson: "Nessuna lezione quel giorno.", agNothing: "Niente in programma.", agTomorrow: "Per domani", day7: "Domenica", agenda: "Agenda", addItem: "Aggiungi", k_hw: "Compito", k_test: "Verifica", k_task: "Attività", itemTitle: "Cosa?", itemNotes: "Note", nextLesson: "→ Per la prossima lezione di questo quaderno", noNext: "Nessuna prossima lezione trovata nell’orario.", pickBook: "Scegli prima un quaderno.", todoT: "Da fare", todoNone: "Niente da fare per ora. 🎉", clearDone: "Togli i {n} completati", late: "In ritardo", doneQ: "Fatto", rcCopy: "Copia", rcCopied: "Codice copiato.", rcCheck: "Ho stampato o annotato il mio codice", rcDone: "Continua", loginSub: "Accedi per aprire il tuo quaderno.", haveT: "Ho già una password", haveHint: "Password o codice di emergenza", createT: "Crea una password", createHint: "Il tuo nuovo quaderno, protetto dalla tua password (almeno 6 caratteri). Riceverai anche un codice di emergenza.", createBtn: "Crea il mio quaderno", restoreLogin: "Ripristina un salvataggio", noPw: "Usa senza password (dispositivo personale)", pwWrong2: "Password o codice sbagliati.", checking: "Verifica…", forgotT2: "Scrivi il codice di emergenza in «Ho già una password» (forse ce l’ha il docente). Senza password né codice nessuno può riaprire questo quaderno: puoi crearne uno nuovo.", rcT: "Codice di emergenza", rcHint: "Se dimentichi la password, questo codice apre il tuo quaderno. Annotalo o dallo al docente: non sarà più mostrato.", rcPrint: "Stampa", rcDone: "L’ho annotato", rcName: "Nome", logout: "Esci", logoutNoPwQ: "Il tuo quaderno non ha una password: la prossima persona su questo dispositivo potrebbe vederlo. Proteggilo con una password per poter uscire.", rcUsed: "Hai aperto il quaderno con il codice di emergenza. Scegli una nuova password.", pwSaved: "Password cambiata.", rcNew: "Nuovo codice di emergenza", rcNewQ: "Il vecchio codice non funzionerà più. Continuare?", delBook: "Cancella il mio quaderno da questo dispositivo", delBookQ: "Cancellare quaderno e pagine da questo dispositivo? Prima fai un salvataggio se vuoi tenerli.", restoredLogin: "Salvataggio aggiunto: accedi con la sua password.", pwHint: "Almeno 6 caratteri. Riceverai anche un codice di emergenza.", recentPages: "Pagine recenti", pMenu: "Opzioni della pagina", tplApply: "Applica un modello", tplSave: "Salva come modello", tplMine: "I miei modelli", tplBuiltin: "Modelli", tplMineEmpty: "Apri una pagina che ti piace e scegli ⋯ → «Salva come modello».", tplApplyQ: "Questa pagina contiene già qualcosa. Cosa vuoi fare?", tplBgOnly: "Cambia solo lo sfondo", tplWithTools: "Sfondo + strumenti del modello", tplSaved: "Modello salvato", tplDelQ: "Eliminare il modello «{n}»?", exportPages: "Esporta in PowerPoint / PDF", tplHint: "Scegli un modello: potrai cambiare tutto dopo.", tpl_lines: "Pagina a righe", tpl_grid: "Quadretti", tpl_seyes: "Quadretti grandi (Seyès)", tpl_blank: "Pagina bianca", tpl_summary: "Riassunto della lezione", tpl_vocab: "Vocabolario", tpl_mind: "Mappa mentale", tpl_draw: "Disegno libero", tpl_project: "Presentazione / progetto", importFile: "Importa un file del docente", shelf: "I miei quaderni", hello: "Ciao! 👋", helloSub: "Scegli un quaderno: scrivi, disegna, ripassa.", nPages: "{n} pag.", nCards: "{n} carte", newBook: "Nuovo quaderno", reviewNow: "Ripassa ora", tPages: "Le mie pagine", tCards: "Flashcard", tNotes: "Brutta copia", pagesHint: "Le tue pagine: testo, disegni, mappe mentali, immagini, esercizi… Crea una pagina e usa la barra degli strumenti in basso.", newPage: "Nuova pagina", pageN: "Pagina {n}", reloadHint: "Ricarica la pagina per attivare le tue pagine.", cardsHint: "Crea i tuoi mazzi e ripassali. Le stelle mostrano ciò che sai già.", profHint: "Le lezioni che il docente ti ha inviato. Mettile in questo quaderno.", icon: "Immagine del quaderno", seqs: "Dal docente", seqsNone: "Ancora niente. Apri il link del docente: la lezione apparirà qui.", importSeq: "Importa le carte di una lezione", importNone: "Nessuna lista di carte nelle lezioni.", linkSeq: "Metti qui", seqLinked: "Lezioni in questo quaderno", addFolder: "+ Quaderno", noFolder: "Crea il tuo primo quaderno, per esempio uno per materia.", folders: "I miei quaderni", flash: "Flashcard", addDeck: "+ Mazzo", folderOf: "Quaderno", folderCreate: "Crea il quaderno «{n}»", folderLink: "Metti in un quaderno esistente", folderNone: "Nessun quaderno", folderQ: "La materia «{n}» non ha ancora un quaderno." });
Object.assign(I.en, { chapDrag: "Drag to move the chapter", chapDragHint: "Tip: drag a page onto a chapter to put it there, and a chapter by ⠿ to change the order.", chapEdit: "Name and day", chapDate: "Day in the planner", chapNoDate: "No date", chapAg: "My chapters for the day", chapAdd: "+ Chapter / lesson day", chapNew: "New chapter", chapDef: "Lesson of {d}", chapMenu: "Chapter options", chapEmpty: "No page in this chapter yet.", chapRename: "Rename", chapUp: "Move up", chapDown: "Move down", chapDel: "Delete chapter", chapDelQ: "Delete the chapter “{n}”? Its pages stay in the notebook.", chapMove: "Put in a chapter", chapLoose: "No chapter", agViews: "Planner views", agv_day: "Day", agv_week: "Week", agv_paper: "Paper planner", agv_month: "Month", agLessons: "My lessons", agNoLesson: "No lesson that day.", agNothing: "Nothing planned.", agTomorrow: "For tomorrow", day7: "Sunday", agenda: "Planner", addItem: "Add", k_hw: "Homework", k_test: "Test", k_task: "Task", itemTitle: "What?", itemNotes: "Notes", nextLesson: "→ For the next lesson of this notebook", noNext: "No next lesson found in your timetable.", pickBook: "Pick a notebook first.", todoT: "To do", todoNone: "Nothing to do for now. 🎉", clearDone: "Remove the {n} done", late: "Late", doneQ: "Done", rcCopy: "Copy", rcCopied: "Code copied.", rcCheck: "I printed or wrote down my code", rcDone: "Continue", loginSub: "Sign in to open your notebook.", haveT: "I already have a password", haveHint: "Password or recovery code", createT: "Create a password", createHint: "Your new notebook, protected by your password (at least 6 characters). You will also get a recovery code.", createBtn: "Create my notebook", restoreLogin: "Restore a backup", noPw: "Use without a password (personal device)", pwWrong2: "Wrong password or code.", checking: "Checking…", forgotT2: "Type your recovery code in “I already have a password” (your teacher may have kept it). Without the password or the code, nobody can reopen this notebook: you can create a new one.", rcT: "Recovery code", rcHint: "If you forget your password, this code opens your notebook. Write it down or give it to your teacher: it will not be shown again.", rcPrint: "Print", rcDone: "I wrote it down", rcName: "Name", logout: "Sign out", logoutNoPwQ: "Your notebook has no password: the next person on this device could see it. Protect it with a password to be able to sign out.", rcUsed: "You opened your notebook with the recovery code. Choose a new password.", pwSaved: "Password changed.", rcNew: "New recovery code", rcNewQ: "The old code will stop working. Continue?", delBook: "Erase my notebook from this device", delBookQ: "Erase your notebook and pages from this device? Make a backup first if you want to keep them.", restoredLogin: "Backup added: sign in with its password.", pwHint: "At least 6 characters. You will also get a recovery code.", recentPages: "Recent pages", pMenu: "Page options", tplApply: "Apply a template", tplSave: "Save as template", tplMine: "My templates", tplBuiltin: "Templates", tplMineEmpty: "Open a page you like and choose ⋯ → “Save as template”.", tplApplyQ: "This page already has content. What do you want to do?", tplBgOnly: "Change the background only", tplWithTools: "Background + template tools", tplSaved: "Template saved", tplDelQ: "Delete the template “{n}”?", exportPages: "Export to PowerPoint / PDF", tplHint: "Pick a template: you can change everything afterwards.", tpl_lines: "Lined page", tpl_grid: "Squared paper", tpl_seyes: "French ruled (Seyès)", tpl_blank: "Blank page", tpl_summary: "Lesson summary", tpl_vocab: "Vocabulary", tpl_mind: "Mind map", tpl_draw: "Free drawing", tpl_project: "Presentation / project", importFile: "Import a file from my teacher", shelf: "My notebooks", hello: "Hi! 👋", helloSub: "Pick a notebook: write, draw, review.", nPages: "{n} p.", nCards: "{n} cards", newBook: "New notebook", reviewNow: "Review now", tPages: "My pages", tCards: "Flashcards", tNotes: "Scratchpad", pagesHint: "Your own pages: text, drawings, mind maps, images, exercises… Create a page and use the toolbar at the bottom.", newPage: "New page", pageN: "Page {n}", reloadHint: "Reload the page to enable your pages.", cardsHint: "Make your decks and review them. The stars show what you already know.", profHint: "Lessons your teacher sent you. Keep them in this notebook.", icon: "Notebook picture", seqs: "From my teacher", seqsNone: "Nothing received yet. Open the link your teacher sends you: the lesson will appear here.", importSeq: "Import cards from a lesson", importNone: "No card list in the lessons.", linkSeq: "Keep here", seqLinked: "Lessons in this notebook", addFolder: "+ Notebook", noFolder: "Create your first notebook, for example one per subject.", folders: "My notebooks", flash: "Flashcards", addDeck: "+ Deck", folderOf: "Notebook", folderCreate: "Create the notebook “{n}”", folderLink: "Put in an existing notebook", folderNone: "No notebook", folderQ: "The subject “{n}” has no notebook yet." });
Object.assign(I.fr, {"sPh": "Rechercher dans mes pages, cours, fiches, devoirs…", "sLbl": "Rechercher", "sRes": "{n} résultat(s)", "sClear": "Effacer", "sNone": "Rien trouvé. Essaie un autre mot.", "sCours": "Cours"});
Object.assign(I.de, {"sPh": "In meinen Seiten, Lektionen, Karten, Aufgaben suchen…", "sLbl": "Suchen", "sRes": "{n} Ergebnis(se)", "sClear": "Löschen", "sNone": "Nichts gefunden. Versuche ein anderes Wort.", "sCours": "Lektionen"});
Object.assign(I.it, {"sPh": "Cerca nelle mie pagine, lezioni, carte, compiti…", "sLbl": "Cerca", "sRes": "{n} risultato/i", "sClear": "Cancella", "sNone": "Niente trovato. Prova un’altra parola.", "sCours": "Lezioni"});
Object.assign(I.en, {"sPh": "Search my pages, lessons, cards, homework…", "sLbl": "Search", "sRes": "{n} result(s)", "sClear": "Clear", "sNone": "Nothing found. Try another word.", "sCours": "Lessons"});
Object.assign(I.fr, {"pgName": "Nom de la page", "fOpen": "Ouvrir", "profAdd": "+ Leçon du prof", "fromProf": "du prof", "openLesson": "Ouvrir la leçon", "unseqF": "Retirer de la matière", "profAddT": "Leçon du prof", "profAddHint": "Importe le fichier que ton prof t’a envoyé, ou range ici une leçon déjà reçue.", "lessonHint": "Les pages de ton prof. Ouvre la leçon pour travailler dedans.", "fTeacher": "Prof (facultatif)", "roomS": "Salle {r}", "fOpts": "Options de la matière", "fShare": "Partager", "fExport": "Exporter", "fImport": "Importer", "fImportHint": "Ajouter à cette matière les pages d’un fichier partagé (par un camarade ou ton prof)", "fEdit": "Modifier la matière"});
Object.assign(I.de, {"pgName": "Name der Seite", "fOpen": "Öffnen", "profAdd": "+ Lektion der Lehrperson", "fromProf": "von der Lehrperson", "openLesson": "Lektion öffnen", "unseqF": "Aus dem Fach entfernen", "profAddT": "Lektion der Lehrperson", "profAddHint": "Importiere die Datei deiner Lehrperson oder lege hier eine schon erhaltene Lektion ab.", "lessonHint": "Die Seiten deiner Lehrperson. Öffne die Lektion, um darin zu arbeiten.", "fTeacher": "Lehrperson (optional)", "roomS": "Zimmer {r}", "fOpts": "Optionen des Fachs", "fShare": "Teilen", "fExport": "Exportieren", "fImport": "Importieren", "fImportHint": "Seiten aus einer geteilten Datei (von Mitschülern oder deiner Lehrperson) zu diesem Fach hinzufügen", "fEdit": "Fach bearbeiten"});
Object.assign(I.it, {"pgName": "Nome della pagina", "fOpen": "Apri", "profAdd": "+ Lezione del docente", "fromProf": "del docente", "openLesson": "Apri la lezione", "unseqF": "Togli dalla materia", "profAddT": "Lezione del docente", "profAddHint": "Importa il file che ti ha mandato il docente, o metti qui una lezione già ricevuta.", "lessonHint": "Le pagine del tuo docente. Apri la lezione per lavorarci.", "fTeacher": "Docente (facoltativo)", "roomS": "Aula {r}", "fOpts": "Opzioni della materia", "fShare": "Condividi", "fExport": "Esporta", "fImport": "Importa", "fImportHint": "Aggiungi a questa materia le pagine di un file condiviso (di un compagno o del docente)", "fEdit": "Modifica la materia"});
Object.assign(I.en, {"pgName": "Page name", "fOpen": "Open", "profAdd": "+ Lesson from teacher", "fromProf": "from teacher", "openLesson": "Open the lesson", "unseqF": "Remove from subject", "profAddT": "Lesson from your teacher", "profAddHint": "Import the file your teacher sent you, or keep here a lesson you already received.", "lessonHint": "Your teacher’s pages. Open the lesson to work in it.", "fTeacher": "Teacher (optional)", "roomS": "Room {r}", "fOpts": "Subject options", "fShare": "Share", "fExport": "Export", "fImport": "Import", "fImportHint": "Add the pages of a shared file (from a classmate or your teacher) to this subject", "fEdit": "Edit the subject"});
Object.assign(I.fr, {"sPhF": "Rechercher dans {n}…", "tagsLbl": "Étiquettes", "tagsPh": "ex. test, vocabulaire, à revoir (séparées par des virgules)"});
Object.assign(I.de, {"sPhF": "In {n} suchen…", "tagsLbl": "Etiketten", "tagsPh": "z. B. Test, Wortschatz, wiederholen (mit Kommas getrennt)"});
Object.assign(I.it, {"sPhF": "Cerca in {n}…", "tagsLbl": "Etichette", "tagsPh": "es. verifica, vocabolario, da ripassare (separate da virgole)"});
Object.assign(I.en, {"sPhF": "Search in {n}…", "tagsLbl": "Tags", "tagsPh": "e.g. test, vocabulary, to review (separated by commas)"});
// Appellations communes avec le site prof (Tony, 6.12.2026) : Matière > Cours > Page
Object.assign(I.fr, {"chapDrag": "Glisser pour déplacer le cours", "chapDragHint": "Astuce : glisse une page sur un cours pour l’y ranger, et un cours par ⠿ pour changer l’ordre.", "agLessons": "Horaire du jour", "chapAg": "Mes cours du jour", "chapAdd": "+ Cours", "chapNew": "Nouveau cours", "chapMenu": "Options du cours", "chapEmpty": "Pas encore de page dans ce cours.", "chapDel": "Supprimer le cours", "chapDelQ": "Supprimer le cours « {n} » ? Ses pages restent dans la matière.", "chapMove": "Ranger dans un cours", "chapLoose": "Hors cours", "nextLesson": "→ Pour le prochain cours de cette matière", "pickBook": "Choisis d’abord une matière.", "shelf": "Mes matières", "helloSub": "Choisis une matière : écris, dessine, révise.", "newBook": "Nouvelle matière", "profHint": "Les leçons que ton prof t’a envoyées. Range-les dans cette matière.", "icon": "Image de la matière", "seqLinked": "Leçons du prof dans cette matière", "addFolder": "+ Matière", "noFolder": "Crée ta première matière : français, maths, allemand…", "folders": "Mes matières", "folderOf": "Matière", "folderCreate": "Créer la matière « {n} »", "folderLink": "Ranger dans une matière existante", "folderNone": "Pas de matière", "folderQ": "La matière « {n} » n’est pas encore dans ton cahier."});
Object.assign(I.de, {"chapDrag": "Ziehen, um die Lektion zu verschieben", "chapDragHint": "Tipp: Ziehe eine Seite auf eine Lektion, um sie dort abzulegen, und eine Lektion an ⠿, um die Reihenfolge zu ändern.", "agLessons": "Stundenplan heute", "chapAg": "Meine Lektionen heute", "chapAdd": "+ Lektion", "chapNew": "Neue Lektion", "chapMenu": "Lektionsoptionen", "chapEmpty": "Noch keine Seite in dieser Lektion.", "chapDel": "Lektion löschen", "chapDelQ": "Lektion «{n}» löschen? Die Seiten bleiben im Fach.", "chapMove": "In eine Lektion legen", "chapLoose": "Ohne Lektion", "nextLesson": "→ Für die nächste Lektion dieses Fachs", "pickBook": "Wähle zuerst ein Fach.", "shelf": "Meine Fächer", "helloSub": "Wähle ein Fach: schreiben, zeichnen, lernen.", "newBook": "Neues Fach", "profHint": "Material, das dir deine Lehrperson geschickt hat. Lege es in dieses Fach.", "icon": "Bild des Fachs", "seqLinked": "Von der Lehrperson in diesem Fach", "addFolder": "+ Fach", "noFolder": "Erstelle dein erstes Fach: Französisch, Mathe, Deutsch…", "folders": "Meine Fächer", "folderOf": "Fach", "folderCreate": "Fach «{n}» erstellen", "folderLink": "In ein bestehendes Fach legen", "folderNone": "Kein Fach", "folderQ": "Das Fach «{n}» ist noch nicht in deinem Heft."});
Object.assign(I.it, {"chapDrag": "Trascina per spostare la lezione", "chapDragHint": "Suggerimento: trascina una pagina su una lezione per metterla lì, e una lezione da ⠿ per cambiare l’ordine.", "agLessons": "Orario del giorno", "chapAg": "Le mie lezioni del giorno", "chapAdd": "+ Lezione", "chapNew": "Nuova lezione", "chapMenu": "Opzioni della lezione", "chapEmpty": "Ancora nessuna pagina in questa lezione.", "chapDel": "Elimina la lezione", "chapDelQ": "Eliminare la lezione «{n}»? Le pagine restano nella materia.", "chapMove": "Metti in una lezione", "chapLoose": "Senza lezione", "nextLesson": "→ Per la prossima lezione di questa materia", "pickBook": "Scegli prima una materia.", "shelf": "Le mie materie", "helloSub": "Scegli una materia: scrivi, disegna, ripassa.", "newBook": "Nuova materia", "profHint": "Le lezioni che il docente ti ha inviato. Mettile in questa materia.", "icon": "Immagine della materia", "seqLinked": "Dal docente in questa materia", "addFolder": "+ Materia", "noFolder": "Crea la tua prima materia: francese, matematica, tedesco…", "folders": "Le mie materie", "folderOf": "Materia", "folderCreate": "Crea la materia «{n}»", "folderLink": "Metti in una materia esistente", "folderNone": "Nessuna materia", "folderQ": "La materia «{n}» non è ancora nel tuo quaderno."});
Object.assign(I.en, {"chapDrag": "Drag to move the lesson", "chapDragHint": "Tip: drag a page onto a lesson to put it there, and a lesson by ⠿ to change the order.", "agLessons": "Today’s timetable", "chapAg": "My lessons for the day", "chapAdd": "+ Lesson", "chapNew": "New lesson", "chapMenu": "Lesson options", "chapEmpty": "No page in this lesson yet.", "chapDel": "Delete the lesson", "chapDelQ": "Delete the lesson “{n}”? Its pages stay in the subject.", "chapMove": "Put in a lesson", "chapLoose": "No lesson", "nextLesson": "→ For the next lesson of this subject", "pickBook": "Pick a subject first.", "shelf": "My subjects", "helloSub": "Pick a subject: write, draw, review.", "newBook": "New subject", "profHint": "Lessons your teacher sent you. Keep them in this subject.", "icon": "Subject picture", "seqLinked": "From my teacher in this subject", "addFolder": "+ Subject", "noFolder": "Create your first subject: French, maths, German…", "folders": "My subjects", "folderOf": "Subject", "folderCreate": "Create the subject “{n}”", "folderLink": "Put in an existing subject", "folderNone": "No subject", "folderQ": "The subject “{n}” is not in your notebook yet."});
const lang = () => (A.state && I[A.state.lang]) ? A.state.lang : 'fr';
const t = (k, v) => { let s = (I[lang()] || I.fr)[k] || I.fr[k] || k; if (v) Object.keys(v).forEach(x => { s = s.replace('{' + x + '}', v[x]); }); return s; };

/* ---------- État et stockage ---------- */
let D = null, prof = null, K = null, Kraw = null, wraps = null, locked = true, booting = true, saveT = 0, lastAct = Date.now();
const blank = () => ({ v: 1, todo: [], slots: DIDAC_SLOTS.map(x => Object.assign({}, x)), folders: [], tts: [{ id: uid(), from: '2000-01-01', blocks: [] }], rdv: [], hol: [], imgSide: 'a', reverse: false });
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
function clean(d) { // tout ce qui vient d'un fichier ou du stockage est vérifié
  const o = blank(); if (!d || typeof d !== 'object') return o;
  const imgOk = im => im && typeof im.src === 'string' && (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(im.src) && im.src.length < 160000 || /^https:\/\/(static\.arasaac\.org\/pictograms\/\d{1,7}\/\d{1,7}_(300|500)\.png|api\.openverse\.org\/v1\/images\/[0-9a-f-]{36}\/thumb\/)$/.test(im.src))
    ? { src: im.src, by: str(im.by, 160), lic: str(im.lic, 60), link: /^https:\/\/[^\s"<>]+$/.test(im.link || '') ? str(im.link, 400) : '', from: ['arasaac', 'openverse', 'photo'].includes(im.from) ? im.from : 'photo' } : null;
  o.folders = (Array.isArray(d.folders) ? d.folders : []).slice(0, 200).map(f => ({ id: str(f.id, 40) || uid(), name: str(f.name, 80) || '?', color: COLORS.includes(f.color) || f.color === 'gris1' ? f.color : 'gelb', archived: !!f.archived, notes: str(f.notes, 100000), icon: /^[a-z0-9-]{1,40}$/.test(f.icon || '') ? f.icon : 'book-reading', spaceUsed: !!f.spaceUsed, teacher: str(f.teacher, 60), room: str(f.room, 40),
    seqs: (Array.isArray(f.seqs) ? f.seqs : []).slice(0, 100).map(s => str(s, 80)),
    decks: (Array.isArray(f.decks) ? f.decks : []).slice(0, 100).map(k => ({ id: str(k.id, 40) || uid(), name: str(k.name, 80) || '?',
      cards: (Array.isArray(k.cards) ? k.cards : []).slice(0, 2000).map(c => ({ id: str(c.id, 40) || uid(), q: str(c.q, 400), a: str(c.a, 400), img: imgOk(c.img), box: Math.max(0, Math.min(5, +c.box || 0)), due: ISO_RE.test(c.due) ? c.due : '' })) })) }));
  o.folders.forEach((f, i) => { const r = d.folders[i] || {}; // chapitres (2e niveau : jours de cours / chapitres)
    f.chaps = (Array.isArray(r.chaps) ? r.chaps : []).slice(0, 300).filter(c => c && c.id).map(c => ({ id: str(c.id, 40), name: str(c.name, 80) || '?', open: c.open !== false, date: ISO_RE.test(c.date) ? c.date : '' }));
    const cid = new Set(f.chaps.map(c => c.id)); f.pchap = {};
    if (r.pchap && typeof r.pchap === 'object') Object.keys(r.pchap).slice(0, 3000).forEach(k => { if (cid.has(r.pchap[k])) f.pchap[str(k, 60)] = r.pchap[k]; });
    f.chd = {}; if (r.chd && typeof r.chd === 'object') Object.keys(r.chd).slice(0, 500).forEach(k => { if (ISO_RE.test(r.chd[k])) f.chd[str(k, 40)] = r.chd[k]; }); });
  const ids = new Set(o.folders.map(f => f.id));
  const tts = (Array.isArray(d.tts) ? d.tts : []).slice(0, 50).map(x => ({ id: str(x.id, 40) || uid(), from: ISO_RE.test(x.from) ? x.from : '2000-01-01',
    blocks: (Array.isArray(x.blocks) ? x.blocks : []).slice(0, 200).filter(b => TIME_RE.test(b.start) && TIME_RE.test(b.end) && b.day >= 1 && b.day <= 6).map(b => ({ id: str(b.id, 40) || uid(), day: +b.day, start: b.start, end: b.end, name: str(b.name, 80), room: str(b.room, 40), type: b.type === 'autre' ? 'autre' : 'cours', folder: ids.has(b.folder) ? b.folder : '', slot: Number.isInteger(b.slot) && b.slot >= 0 && b.slot < 40 ? b.slot : undefined })) }));
  const sl = (Array.isArray(d.slots) ? d.slots : []).slice(0, 40).filter(x => x && TIME_RE.test(x.s) && TIME_RE.test(x.e)).map(x => ({ s: x.s, e: x.e, brk: !!x.brk }));
  if (sl.length) o.slots = sl;
  if (tts.length) o.tts = tts.sort((a, b) => a.from < b.from ? -1 : 1);
  o.rdv = (Array.isArray(d.rdv) ? d.rdv : []).slice(0, 1000).filter(r => ISO_RE.test(r.date)).map(r => ({ id: str(r.id, 40) || uid(), date: r.date, start: TIME_RE.test(r.start) ? r.start : '', end: TIME_RE.test(r.end) ? r.end : '', name: str(r.name, 120) }));
  o.todo = (Array.isArray(d.todo) ? d.todo : []).slice(0, 3000).filter(x => x && ISO_RE.test(x.date)).map(x => ({ id: str(x.id, 40) || uid(), kind: ['hw', 'test', 'task'].includes(x.kind) ? x.kind : 'task', date: x.date, folder: ids.has(x.folder) ? x.folder : '', title: str(x.title, 160) || '?', notes: str(x.notes, 2000), done: !!x.done }));
  o.hol = (Array.isArray(d.hol) ? d.hol : []).slice(0, 100).filter(x => ISO_RE.test(x.from) && ISO_RE.test(x.to)).map(x => ({ id: str(x.id, 40) || uid(), name: str(x.name, 80), from: x.from, to: x.to }));
  if (d.calc && typeof d.calc === 'object') o.calc = { expr: str(d.calc.expr, 400), deg: d.calc.deg !== false, hist: (Array.isArray(d.calc.hist) ? d.calc.hist : []).slice(-100).filter(x => x && typeof x === 'object').map(x => ({ e: str(x.e, 400), r: str(x.r, 200), v: typeof x.v === 'number' && isFinite(x.v) ? x.v : undefined })) };
  o.seen = (Array.isArray(d.seen) ? d.seen : []).slice(-500).map(x => str(x, 80));
  o.imgSide = ['a', 'q', 'off'].includes(d.imgSide) ? d.imgSide : 'a'; o.reverse = !!d.reverse;
  return o;
}
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/* Comptes du cahier (v1.6) : chaque cahier protégé = un « profil » chiffré, clé PFX + id.
   Une clé de données aléatoire (K) chiffre le cahier ET ses pages (vault) ; K est enveloppée deux fois :
   par le mot de passe et par un code de secours. Plusieurs élèves peuvent avoir leur cahier sur un même ordinateur.
   Pendant la session, K reste dans sessionStorage (onglet seulement) ; « Se déconnecter » l'efface et range les pages. */
const PFX = 'didac-cahier-p-', SKEY = 'didac-cahier-sess', ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
async function derive(pw, s, it) { const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: s, iterations: it || ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const importK = r => crypto.subtle.importKey('raw', r, 'AES-GCM', false, ['encrypt', 'decrypt']);
function genCode() { const r = rnd(20); let s = ''; for (let i = 0; i < 20; i++) s += ALPH[r[i] % ALPH.length]; return s.match(/.{4}/g).join('-'); }
const normCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const isCode = s => { const n = normCode(s); return n.length === 20 && [...n].every(c => ALPH.includes(c)); };
async function wrapK(secret) { const s = rnd(16), iv = rnd(12), kek = await derive(secret, s); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, Kraw); return { salt: b64(s), iv: b64(iv), ct: b64(ct), iter: ITER }; }
async function unwrapK(w, secret) { const kek = await derive(secret, unb64(w.salt), w.iter); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, kek, unb64(w.ct))); }
async function seal(obj) { const iv = rnd(12); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, K, enc.encode(JSON.stringify(obj))); return { v: 2, id: prof, wraps, iv: b64(iv), ct: b64(ct) }; }
async function unseal(rec, k) { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv) }, k, unb64(rec.ct)))); }
async function openLegacy(e, pw) { const k = await derive(pw, unb64(e.salt), e.iter); const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, k, unb64(e.ct)); return JSON.parse(dec.decode(pt)); }
const readJ = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const raw = () => readJ(KEY);
const profKeys = () => { const r = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(PFX) === 0) r.push(k); } } catch (e) { } return r; };
const hasLegacy = () => { const r = raw(); return !!(r && r.enc); };
/* pages de l'espace créatif du cahier ouvert (dans le stockage du tableau) */
function snapVault() { const S = A.state; if (!S || !D) return null; const ids = new Set(D.folders.map(f => 'own-' + f.id));
  return { courses: S.courses.filter(c => c.own && ids.has(c.id)), pages: S.pages.filter(p => ids.has(p.course)), templates: (S.templates || []).slice() }; }
function restoreVault(v, imported) {
  const S = A.state; if (!S || !v || typeof v !== 'object') return;
  let pages = Array.isArray(v.pages) ? v.pages : [];
  if (imported) { // fichier venu de l'extérieur : nettoyé par le tableau (ids neufs, états vérifiés), on remet le bon espace
    if (!A.cleanPages) return; const src = pages.filter(p => p && /^own-[\w-]{1,60}$/.test(p.course)), cl = A.cleanPages(src) || [];
    pages = cl.length === src.length ? cl.map((q, i) => Object.assign(q, { course: src[i].course })) : []; }
  (Array.isArray(v.courses) ? v.courses : []).forEach(c => { if (c && /^own-[\w-]{1,60}$/.test(c.id) && !S.courses.some(x => x.id === c.id)) S.courses.push({ id: c.id, name: str(c.name, 80), color: 'rot', own: true, created: +c.created || Date.now() }); });
  pages.forEach(p => { if (p && p.id && /^own-/.test(p.course) && !S.pages.some(x => x.id === p.id)) S.pages.push(p); });
  if (!imported && Array.isArray(v.templates)) { S.templates = S.templates || []; v.templates.forEach(x => { if (x && x.id && !S.templates.some(y => y.id === x.id)) S.templates.push(x); }); }
  if (A.save) A.save(true);
}
function dropOwn(keepIds) { // retire de l'écran les pages des espaces qui ne sont pas à garder
  const S = A.state; if (!S) return false; const keep = new Set(keepIds || []), before = S.pages.length + S.courses.length;
  S.pages = S.pages.filter(p => !/^own-/.test(p.course || '') || keep.has(p.course)); S.courses = S.courses.filter(c => !c.own || keep.has(c.id));
  if (!keepIds) S.templates = [];
  if (!S.pages.length && A.addPage) A.addPage('');
  S.current = Math.max(0, Math.min(S.current || 0, S.pages.length - 1));
  if (A.save) A.save(true); return before !== S.pages.length + S.courses.length;
}
const setSess = () => { try { if (prof && Kraw) sessionStorage.setItem(SKEY, JSON.stringify({ id: prof, k: b64(Kraw) })); else sessionStorage.removeItem(SKEY); } catch (e) { } };
let lastSig = '', heldVault = null; // heldVault : pages d'une sauvegarde importée, gardées chiffrées tant que le tableau ne sait pas les nettoyer
async function persist() {
  if (!D) return;
  try {
    if (prof && K) { const v = snapVault(); lastSig = JSON.stringify(v); const rec = await seal(Object.assign({}, D, { vault: heldVault || v })); if (heldVault) rec.imported = true; localStorage.setItem(PFX + prof, JSON.stringify(rec)); }
    else localStorage.setItem(KEY, JSON.stringify({ v: 1, plain: D }));
  } catch (e) { console.warn('cahier', e); A.toast ? A.toast(t('full')) : alert(t('full')); }
}
const save = () => { clearTimeout(saveT); saveT = setTimeout(persist, 300); };
async function enter(id, raw32, data, imported) { // ouvre le profil id avec sa clé
  prof = id; Kraw = raw32; K = await importK(raw32); const rec = readJ(PFX + id); wraps = rec ? rec.wraps : wraps;
  heldVault = imported && !A.cleanPages ? (data && data.vault) || null : null;
  D = clean(data); if (!heldVault) restoreVault(data && data.vault, imported); locked = false; lastAct = Date.now(); setSess();
  await persist();
}
async function boot() {
  let s = null; try { s = JSON.parse(sessionStorage.getItem(SKEY) || 'null'); } catch (e) { }
  if (s && s.id) { const rec = readJ(PFX + s.id);
    if (rec) try { const r32 = unb64(s.k), k = await importK(r32), d = await unseal(rec, k); await enter(s.id, r32, d, rec.imported); return; } catch (e) { } }
  try { sessionStorage.removeItem(SKEY); } catch (e) { }
  const r = raw(), P = profKeys();
  if (r && r.plain && !P.length) { D = clean(r.plain); locked = false; return; } // appareil perso, sans mot de passe
  // personne n'est connecté : rien ne doit rester visible des cahiers protégés
  if (P.length && !hasLegacy()) dropOwn(r && r.plain ? clean(r.plain).folders.map(f => 'own-' + f.id) : []);
  D = null; locked = true;
}
async function unlockWith(secret) {
  const P = profKeys(), code = isCode(secret) ? normCode(secret).match(/.{4}/g).join('-') : null;
  for (const k of P) { const rec = readJ(k); if (!rec || !rec.wraps) continue;
    for (const w of [rec.wraps.pw, code && rec.wraps.rc]) { if (!w) continue;
      try { const r32 = await unwrapK(w, w === rec.wraps.rc ? code : secret); const d = await unseal(rec, await importK(r32)); await enter(rec.id, r32, d, rec.imported); return w === rec.wraps.rc ? 'rc' : 'pw'; } catch (e) { } } }
  const L = raw(); if (L && L.enc) { try { const d = await openLegacy(L.enc, secret); await createProf(secret, d); localStorage.removeItem(KEY); return 'legacy'; } catch (e) { } }
  return null;
}
async function createProf(pw, data) { // nouveau cahier protégé (ou cahier existant que l'on protège)
  prof = uid(); Kraw = rnd(32); K = await importK(Kraw); const code = genCode(); lastCode = code;
  wraps = { pw: await wrapK(pw), rc: await wrapK(code) };
  D = clean(data || null); locked = false; lastAct = Date.now(); setSess(); await persist(); return code;
}
async function logout() {
  clearTimeout(saveT); A.closeDlg && A.closeDlg();
  if (prof && K) { await persist(); try { sessionStorage.removeItem('student-space'); sessionStorage.removeItem('student-course'); } catch (e) { } if (A.leaveSpace) A.leaveSpace(true); dropOwn(null); }
  prof = null; K = null; Kraw = null; wraps = null; D = null; heldVault = null; locked = true; view = { v: 'home' }; setSess(); render();
}

/* ---------- Calculs ---------- */
const folder = id => D.folders.find(f => f.id === id);
const ttAt = dateISO => { let cur = D.tts[0]; for (const x of D.tts) if (x.from <= dateISO) cur = x; return cur; };
const holAt = dateISO => D.hol.find(x => x.from <= dateISO && dateISO <= x.to);
const allCards = f => f.decks.flatMap(k => k.cards);
const isDue = c => !c.due || c.due <= iso(new Date());
const dueCount = f => allCards(f).filter(isDue).length;
function dayItems(dateISO) { // blocs du jour (masqués en vacances) + rendez-vous, triés par heure
  const d = parseISO(dateISO), wd = (d.getDay() + 6) % 7 + 1, hol = holAt(dateISO);
  const bl = wd <= 6 ? ttAt(dateISO).blocks.filter(b => b.day === wd && !(hol && b.type === 'cours')) : [];
  const rv = D.rdv.filter(r => r.date === dateISO).map(r => Object.assign({ isRdv: true }, r));
  return { hol, items: bl.concat(rv).sort((a, b) => (a.start || '99') < (b.start || '99') ? -1 : 1) };
}
const seqCourses = () => ((A.state && A.state.courses) || []).filter(c => c.shared && c.shared.from === 'prof');
const seqName = c => (c && (c.name || (c.shared && c.shared.src))) || '?';

/* ---------- Interface ---------- */
let root = null, view = { v: 'home' }, weekStart = monday(new Date());
function mount() {
  root = h(`<section class="chr" id="cahier" role="dialog" aria-modal="false" aria-label="${esc(t('title'))}"></section>`);
  document.body.appendChild(root); dndInit();
  // bouton « Mon cahier » dans le bandeau (visible aussi dans une séquence)
  // bouton « Accueil » à gauche du bandeau, comme sur le site prof : il ramène à l'accueil du cahier
  const b = h(`<button type="button" class="side-tog home-tog chr-homebtn" id="btnCahier"></button>`);
  const sb = $('#btnSide'), ta = $('.top-actions'); if (sb) sb.before(b); else if (ta) ta.prepend(b);
  // Accueil : depuis une page → la matière et le cours de cette page ; dans une matière → l'étagère (comme le site prof)
  b.onclick = () => { if (!root.hidden && view.v === 'home') return;
    if (root.hidden && D && !locked && A.state) { const p = A.state.pages[A.state.current]; if (p && goCourse(p.course, p.chap || '')) return; }
    view = { v: 'home' }; show(true); root.scrollTop = 0; }; homeBtn();
  // chemin de la page dans le volet (app.js) : nom de la matière et retour au bon intercalaire
  A.pathLabel = c => { if (!D) return ''; const f = /^own-/.test(c.id) ? folder(c.id.slice(4)) : D.folders.find(x => x.seqs.includes(c.id)); return !f ? '' : /^own-/.test(c.id) ? f.name : [f.name, c.name || '']; };
  document.addEventListener('page-path', e => { if (!D || locked) return; e.preventDefault(); goCourse(e.detail.course, e.detail.chap); });
  // langue : seulement la langue active dans le bandeau ; un clic ouvre la liste
  const lb = h(`<div class="chr-lw"><button type="button" class="top-btn chr-lbtn" id="btnLang" aria-haspopup="true" aria-expanded="false"></button><div class="chr-lmenu" id="langMenu" role="menu" hidden></div></div>`);
  if (ta) ta.prepend(lb);
  const NAMES = { fr: 'Français', de: 'Deutsch', it: 'Italiano', en: 'English' };
  const paintLang = () => { $('#btnLang').innerHTML = `${lang().toUpperCase()} <span aria-hidden="true">▾</span>`; $('#btnLang').setAttribute('aria-label', NAMES[lang()]);
    $('#langMenu').innerHTML = ['fr', 'de', 'it', 'en'].map(l => `<button type="button" role="menuitemradio" aria-checked="${l === lang()}" data-l="${l}">${l.toUpperCase()} · ${NAMES[l]}</button>`).join(''); };
  const closeM = () => { $('#langMenu').hidden = true; $('#btnLang').setAttribute('aria-expanded', 'false'); };
  paintLang();
  $('#btnLang').onclick = e => { e.stopPropagation(); const m = $('#langMenu'); m.hidden = !m.hidden; $('#btnLang').setAttribute('aria-expanded', String(!m.hidden)); };
  $('#langMenu').onclick = e => { const x = e.target.closest('[data-l]'); if (!x) return; closeM(); setLang2(x.dataset.l); };
  document.addEventListener('click', e => { if (!e.target.closest('.chr-lw')) closeM(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeM(); });
  window.addEventListener('didac-lang', paintLang);
  ['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true }));
  setInterval(() => { if (prof && !locked && Date.now() - lastAct > LOCK_MIN * 60000) logout(); }, 30000);
  setInterval(() => { if (prof && K && D && JSON.stringify(snapVault()) !== lastSig) persist(); }, 10000); // pages modifiées : copie chiffrée à jour
  document.addEventListener('visibilitychange', () => { if (document.hidden && prof && K && D) persist(); });
}
function goCourse(cid, chap) { // ouvre la matière qui contient ce cours (espace de l'élève ou leçon du prof), sur le bon intercalaire
  const own = /^own-/.test(cid), f = own ? folder(cid.slice(4)) : D.folders.find(x => x.seqs.includes(cid)); if (!f) return false;
  if (chap !== null) chOnly(own ? (chap && CH(f).some(c => c.id === chap) ? chap : LOOSE) : 'seq:' + cid);
  view = { v: 'folder', id: f.id, tab: 'pages' }; show(true); root.scrollTop = 0; return true;
}
function show(on) { root.hidden = !on; document.body.classList.toggle('chr-on', on); homeBtn(); if (on) render(); }
const go = v => { if (v.v !== view.v || v.id !== view.id) { SQ = ''; STAG = ''; } view = v; render(); root.scrollTop = 0; };

function shell(inner, back) {
  const nav = [['home', t('shelf'), 'book-reading'], ['week', t('week'), 'blank-calendar'], ['agenda', t('agenda'), 'check-square']];
  const cur = view.v === 'week' || view.v === 'agenda' ? view.v : 'home';
  return `<div class="chr-in">
    <nav class="chr-nav" aria-label="${esc(t('title'))}">${nav.map(([k, l, ic]) => `<button type="button" data-go="${k}" aria-current="${cur === k ? 'page' : 'false'}"><span class="chr-ni">${ICO(ic, cur === k ? 'blanc' : 'couleur')}</span><span class="chr-nl">${esc(l)}</span></button>`).join('')}
      <span class="chr-sp"></span>${A.mountCalc ? `<button type="button" class="chr-tool" data-act="calc"><span class="chr-ni">${ICO('computer-pc-desktop')}</span><span class="chr-tl">${esc(A.T('w_calc'))}</span></button>` : ''}<button type="button" class="chr-tool" data-act="settings" aria-label="${esc(t('settings'))}"><span class="chr-ni">⚙</span><span class="chr-tl">${esc(t('settings'))}</span></button><button type="button" class="chr-tool" data-act="lock" aria-label="${esc(t('logout'))}"><span class="chr-ni">🚪</span><span class="chr-tl">${esc(t('logout'))}</span></button></nav>
    ${back ? `<button type="button" class="chr-back" data-back="1">‹ ${esc(back)}</button>` : ''}
    ${inner}</div>`;
}
function autoFile() { // une leçon reçue va une fois dans la matière du même nom (nom de la matière du prof, sinon titre de la leçon)
  if (!D || !A.state) return; let ch = false;
  seqCourses().forEach(c => { if (D.seen.includes(c.id)) return; D.seen.push(c.id); ch = true;
    if (D.folders.some(f => f.seqs.includes(c.id))) return;
    const s = fold((c.shared && c.shared.subj) || '').trim(); if (!s) return;
    const f = D.folders.find(x => !x.archived && fold(x.name).trim() === s); if (f) f.seqs.push(c.id); });
  if (ch) { D.seen = D.seen.slice(-500); save(); }
}
function render() {
  if (!root || root.hidden) return;
  if (locked) { renderLock(); return; }
  autoFile();
  const V = { home: vHome, week: vWeek, agenda: vAgenda, folders: vHome, folder: vFolder, deck: vDeck, play: vPlay }[view.v] || vHome;
  V();
}
const ICO = (n, v) => (A.ICON ? A.ICON(n, v || 'couleur') : '');
const ICONS = ['book-reading', 'dictionary-language-book', 'brain-cognitive', 'global-learning', 'paint-palette', 'music-note-1', 'computer-pc-desktop', 'lightbulb', 'star-1', 'heart', 'trophy', 'politics-speech', 'news-paper', 'camera-video', 'location-pin-3', 'magnifying-glass', 'user-multiple-group', 'graduation-cap'];

/* --- Langue : même choix que le reste de la page élève (FR / DE / IT / EN) --- */
const langBar = () => `<div class="seg-s chr-lang" role="group" aria-label="Langue / Sprache / Lingua / Language">${['fr', 'de', 'it', 'en'].map(l => `<button type="button" data-lang2="${l}" aria-pressed="${lang() === l}">${l.toUpperCase()}</button>`).join('')}</div>`;
function setLang2(l) { const b = document.querySelector('#side [data-lang="' + l + '"]'); if (b) b.click(); }
const HOME_ICO = '<svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 9.5 10 3l7 6.5"/><path d="M5 8v9h10V8"/></svg>';
function homeBtn() { const b = $('#btnCahier'); if (!b) return; b.innerHTML = `${HOME_ICO}<span class="lbl">${esc(t('home'))}</span>`; b.title = t('home'); b.setAttribute('aria-pressed', String(!!root && !root.hidden)); }
window.addEventListener('didac-lang', () => { homeBtn(); if (root) root.setAttribute('aria-label', t('title')); render(); });

/* --- Accueil : l'étagère de cahiers --- */
const spaceOf = f => (A.ownSpaces ? A.ownSpaces() : []).find(x => x.id === f.id || x.courseId === 'own-' + f.id);
const pagesOf = f => { const sp = spaceOf(f); return sp && A.state ? A.state.pages.filter(p => p.course === sp.courseId) : []; };
const fMeta = f => [f.teacher, f.room ? t('roomS', { r: f.room }) : ''].filter(Boolean).join(' · ');
const cover = f => { const np = pagesOf(f).length, nc = allCards(f).length, due = dueCount(f);
  return `<button type="button" class="chr-cover c-${f.color}" data-folder="${esc(f.id)}"><span class="chr-spiral" aria-hidden="true"></span>
    <span class="chr-label"><span class="chr-cico">${ICO(f.icon || 'book-reading')}</span><b>${esc(f.name)}</b>${fMeta(f) ? `<small class="chr-meta">${esc(fMeta(f))}</small>` : ''}</span>
    <span class="chr-cstat">${esc(t('nPages', { n: np }))} · ${esc(t('nCards', { n: nc }))}</span>${due ? `<span class="chr-due">${due}</span>` : ''}</button>`; };
function recentPages(n) {
  if (!A.state) return [];
  const live = new Map(D.folders.filter(f => !f.archived).map(f => ['own-' + f.id, f]));
  return A.state.pages.filter(p => live.has(p.course) && (p.widgets || []).length).slice(-n).reverse().map(p => ({ p, f: live.get(p.course) }));
}
function vHome() {
  const td = iso(new Date()), { hol, items } = dayItems(td);
  const act = D.folders.filter(f => !f.archived), arc = D.folders.filter(f => f.archived), due = act.reduce((n, f) => n + dueCount(f), 0), S = seqCourses(), R = recentPages(4);
  root.innerHTML = shell(`<div class="chr-home">
    <div class="chr-main">
      <header class="chr-hello"><h1>${esc(t('hello'))}</h1><p>${esc(t('helloSub'))}</p></header>
      ${searchBar(null)}<div id="chHomeMain"${SQ.trim() || STAG ? ' hidden' : ''}>
      <h2 class="chr-h2">${esc(t('shelf'))}</h2>
      <div class="chr-shelf">${act.map(cover).join('')}
        <button type="button" class="chr-cover chr-cover--new" data-act="addFolder"><span class="chr-plus">+</span><b>${esc(t('newBook'))}</b></button></div>
      ${!act.length ? `<p class="chr-muted">${esc(t('noFolder'))}</p>` : ''}
      ${R.length ? `<h2 class="chr-h2">${esc(t('recentPages'))}</h2><div class="chr-recent">${R.map(({ p, f }) => `<button type="button" class="chr-rpage" data-rpage="${esc(f.id)}|${esc(p.id)}">${thumb(p)}<b>${esc(p.name || t('newPage'))}</b><span class="chr-rbook c-${esc(f.color)}">${esc(f.name)}</span></button>`).join('')}</div>` : ''}
      ${arc.length ? `<details class="chr-arc"><summary>${esc(t('archived'))} (${arc.length})</summary><div class="chr-shelf">${arc.map(cover).join('')}</div></details>` : ''}
    </div></div>
    <aside class="chr-aside">
      ${due ? `<button type="button" class="chr-postit" data-act="reviewDue"><b>${esc(t('cardsDue', { n: due }))}</b><span>${esc(t('reviewNow'))} →</span></button>` : ''}
      <section class="chr-card"><div class="chr-row chr-h2row"><h2 class="chr-h2">${esc(t('today'))}</h2><button type="button" class="chr-link" data-go="week">${esc(t('week'))} →</button></div>
        ${hol ? `<span class="chr-hol">${esc(t('holidayNow', { n: hol.name || t('holidays') }))}</span>` : ''}
        ${items.length ? `<ul class="chr-day">${items.map(itemLi).join('')}</ul>` : `<p class="chr-muted">${esc(t('nothingToday'))}</p>`}</section>
      <section class="chr-card"><div class="chr-row chr-h2row"><h2 class="chr-h2">${esc(t('todoT'))}</h2><button type="button" class="chr-link" data-go="agenda">${esc(t('agenda'))} →</button></div>
        ${openTodos().length ? `<ul class="chr-todos">${openTodos().slice(0, 5).map(x => todoLi(x, true)).join('')}</ul>` : `<p class="chr-muted">${esc(t('todoNone'))}</p>`}
        <button type="button" class="btn btn--ghost btn--s chr-import" data-addtodo="${iso(new Date())}">+ ${esc(t('addItem'))}</button></section>
      <section class="chr-card"><div class="chr-row chr-h2row"><h2 class="chr-h2">${esc(t('seqs'))}</h2></div>
        ${S.length ? `<div class="chr-mail">${S.map(c => `<button type="button" class="chr-letter" data-seq="${esc(c.id)}"><span class="chr-cico">${ICO('mail-send-envelope')}</span><b>${esc(seqName(c))}</b>${(ff => ff ? `<small class="chr-tagf c-${esc(ff.color)}">${esc(ff.name)}</small>` : '')(D.folders.find(x => x.seqs.includes(c.id)))}</button>`).join('')}</div>` : `<p class="chr-muted">${esc(t('seqsNone'))}</p>`}
        <label class="btn btn--ghost btn--s chr-import" ${A.receiveFile ? '' : 'hidden'}>${esc(t('importFile'))}<input type="file" accept=".didac,.json,application/json" hidden data-role="impfile"></label></section>
      <p class="chr-muted chr-priv">${esc(t('privacy'))}</p>
    </aside></div>`);
  wire();
}
/* --- Recherche (comme sur le site prof) : pages, cours, fiches, à faire, brouillons, leçons du prof --- */
let SQ = '', STAG = '';
/* étiquettes : même format que le site prof (page.tags = noms ; state.tags = [{ n, c }] pour les couleurs) */
const TAG_COLS = ['gelb', 'gruen', 'blau', 'pink', 'orange', 'gris1'];
const tagHash = x => { let h = 0; for (const ch of fold(x)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return TAG_COLS[h % 5]; };
const pgTags = p => Array.isArray(p.tags) ? p.tags.filter(x => typeof x === 'string' && x) : [];
function tagDB() { const S = A.state; if (!S) return []; if (!Array.isArray(S.tags)) S.tags = []; return S.tags.filter(x => x && typeof x.n === 'string'); }
const tagCol = x => { const d = tagDB().find(y => fold(y.n) === fold(x)); return 'tag--' + (d && TAG_COLS.includes(d.c) ? d.c : tagHash(x)); };
const parseTags = v => { const out = []; String(v || '').split(/[,;#\n]/).map(x => x.trim().replace(/\s+/g, ' ').slice(0, 30)).filter(Boolean).forEach(x => { if (!out.some(y => fold(y) === fold(x)) && out.length < 12) out.push(x); }); return out; };
const tagFlags = p => { const L = pgTags(p); return L.length ? `<span class="hp-flags" aria-label="${esc(L.join(', '))}">${L.slice(0, 4).map((x, k) => `<span class="hp-flag ${tagCol(x)}" style="--r:${[-2, 1.5, -1, 2][k]}deg" title="${esc(x)}">${esc(x)}</span>`).join('')}${L.length > 4 ? `<span class="hp-flag hp-flag--more">+${L.length - 4}</span>` : ''}</span>` : ''; }; // comme le site prof (post-it)
const thumb = p => A.pageThumb ? A.pageThumb(p) : pagePrev(p);
const scopePages = only => (only ? [only] : D.folders).flatMap(f => pagesOf(f));
function searchBar(only) {
  const m = new Map(); scopePages(only).forEach(p => pgTags(p).forEach(x => { const k = fold(x), o = m.get(k); if (o) o[1]++; else m.set(k, [x, 1]); }));
  const T2 = [...m.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const on = !!(SQ.trim() || STAG);
  return `<div class="chr-sbar"><span class="chr-sico" aria-hidden="true">🔍</span><input class="inp chr-sq" type="search" id="chQ" value="${esc(SQ)}" placeholder="${esc(t(only ? 'sPhF' : 'sPh', { n: only ? only.name : '' }))}" aria-label="${esc(t('sLbl'))}" autocomplete="off"></div>
    ${T2.length ? `<div class="chr-stags" role="group" aria-label="${esc(t('tagsLbl'))}">${T2.slice(0, 24).map(([x, n]) => `<button type="button" class="tag ${tagCol(x)}" data-stag="${esc(x)}" aria-pressed="${fold(x) === fold(STAG)}">${esc(x)} <small>${n}</small></button>`).join('')}</div>` : ''}
    <div id="chRes"${on ? '' : ' hidden'}>${on ? searchRes(only) : ''}</div>`;
}
function tagsDlg(f, pid) {
  const pg = pageById(pid); if (!pg) return; const all = tagDB().map(x => x.n).concat(scopePages(null).flatMap(pgTags)).filter((x, i, a) => a.findIndex(y => fold(y) === fold(x)) === i);
  A.openDlg(`<h2>${esc(t('tagsLbl'))}</h2><label class="field"><span>${esc(pg.name || t('newPage'))}</span><input class="inp" id="tgIn" value="${esc(pgTags(pg).join(', '))}" placeholder="${esc(t('tagsPh'))}"></label>
    ${all.length ? `<div class="chr-stags">${all.slice(0, 40).map(x => `<button type="button" class="tag ${tagCol(x)}" data-tg="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="tgOk">${esc(t('save'))}</button></div>`, body => {
    const I2 = $('#tgIn', body);
    body.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => { const L = parseTags(I2.value), x = b.dataset.tg, k = L.findIndex(y => fold(y) === fold(x)); if (k >= 0) L.splice(k, 1); else L.push(x); I2.value = L.join(', '); });
    const ok = () => { const L = parseTags(I2.value); if (L.length) pg.tags = L; else delete pg.tags;
      const S = A.state; if (!Array.isArray(S.tags)) S.tags = []; L.forEach(x => { if (!S.tags.some(y => fold(y.n) === fold(x))) S.tags.push({ n: x, c: tagHash(x) }); });
      A.closeDlg(); saveAll(); render(); };
    $('#tgOk', body).onclick = ok; I2.onkeydown = e => { if (e.key === 'Enter') ok(); }; I2.focus();
  });
}
const fold = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ptext = p => { const out = [p.name].concat(Array.isArray(p.tags) ? p.tags : []);
  (p.widgets || []).forEach(w => { const st = w.state || {}; out.push(st.title, st.text, st.label, typeof st.html === 'string' && st.html.replace(/<[^>]+>/g, ' ')); (st.items || []).forEach(it => it && out.push(it.t)); });
  return fold(out.filter(x => typeof x === 'string').join(' ')); };
function searchRes(only) {
  const W = fold(SQ).split(/\s+/).filter(Boolean), tg = fold(STAG); if (!W.length && !tg) return '';
  const hit = txt => { const f = fold(txt); return W.every(w => f.includes(w)); };
  const snip = (txt, n = 90) => { const s0 = String(txt || '').replace(/\s+/g, ' ').trim(), i = Math.max(0, fold(s0).indexOf(W[0]) - 30); return (i ? '…' : '') + s0.slice(i, i + n) + (s0.length > i + n ? '…' : ''); };
  const act = only ? [only] : D.folders.filter(f => !f.archived).concat(D.folders.filter(f => f.archived)), P = [], C = [], K = [], N = [];
  act.forEach(f => {
    pagesOf(f).forEach(p => { if ((!tg || pgTags(p).some(x => fold(x) === tg)) && W.every(w => ptext(p).includes(w))) P.push({ p, f }); });
    if (tg) return;
    CH(f).forEach(c => { if (hit(c.name)) C.push({ f, c }); });
    f.decks.forEach(k => k.cards.forEach(cd => { if (hit(cd.q + ' ' + cd.a + ' ' + k.name)) K.push({ f, k, cd }); }));
    if (f.notes && hit(f.notes)) N.push(f);
  });
  const TD = tg ? [] : D.todo.filter(x => (!only || x.folder === only.id) && hit(x.title + ' ' + x.notes));
  const SQs = tg ? [] : seqCourses().filter(c => !only || only.seqs.includes(c.id)).filter(c => hit(seqName(c)) || (A.state.pages || []).some(p => p.course === c.id && W.every(w => ptext(p).includes(w))));
  const n = P.length + C.length + K.length + N.length + TD.length + SQs.length;
  const where = f => `<span class="chr-rbook c-${esc(f.color)}">${esc(f.name)}</span>`;
  const grp = (title, body) => `<h3 class="chr-sh3">${esc(title)}</h3>${body}`;
  return `<div class="chr-row chr-h2row"><h2 class="chr-h2">${esc(t('sRes', { n }))}</h2><button type="button" class="chr-link" data-sclear="1">✕ ${esc(t('sClear'))}</button></div>
    ${!n ? `<p class="chr-muted">${esc(t('sNone'))}</p>` : ''}
    ${P.length ? grp(t('tPages'), `<div class="chr-recent">${P.slice(0, 40).map(({ p, f }) => { const h = chapOf(f, p.id); return `<button type="button" class="chr-rpage" data-rpage="${esc(f.id)}|${esc(p.id)}">${thumb(p)}<b>${esc(p.name || t('newPage'))}</b>${only ? '' : where(f)}${h ? `<small class="chr-muted">› ${esc(h.name)}</small>` : ''}${tagFlags(p)}</button>`; }).join('')}</div>`) : ''}
    ${C.length ? grp(t('sCours'), `<div class="chr-chlinks">${C.slice(0, 30).map(chapChip).join('')}</div>`) : ''}
    ${K.length ? grp(t('tCards'), `<ul class="chr-slist">${K.slice(0, 40).map(({ f, k, cd }) => `<li><button type="button" class="chr-shit" data-sdeck="${esc(f.id)}|${esc(k.id)}"><b>${esc(cd.q)}</b> <span>→ ${esc(cd.a)}</span>${where(f)}<small class="chr-muted">${esc(k.name)}</small></button></li>`).join('')}</ul>`) : ''}
    ${TD.length ? grp(t('todoT'), `<ul class="chr-todos">${TD.slice(0, 30).map(x => todoLi(x, true)).join('')}</ul>`) : ''}
    ${N.length ? grp(t('tNotes'), `<ul class="chr-slist">${N.map(f => `<li><button type="button" class="chr-shit" data-snotes="${esc(f.id)}">${where(f)}<span>${esc(snip(f.notes))}</span></button></li>`).join('')}</ul>`) : ''}
    ${SQs.length ? grp(t('seqs'), `<div class="chr-mail">${SQs.map(c => `<button type="button" class="chr-letter" data-seq="${esc(c.id)}"><span class="chr-cico">${ICO('mail-send-envelope')}</span><b>${esc(seqName(c))}</b></button>`).join('')}</div>`) : ''}`;
}
function searchRefresh() { const r = $('#chRes', root), m = $('#chHomeMain', root); if (!r || !m) return; const on = !!(SQ.trim() || STAG); r.hidden = !on; m.hidden = on; r.innerHTML = on ? searchRes(view.v === 'folder' ? folder(view.id) : null) : ''; }
const itemLi = it => {
  const f = it.folder && folder(it.folder);
  return `<li class="chr-it ${it.isRdv ? 'is-rdv' : it.type === 'autre' ? 'is-autre' : 'c-' + (f ? f.color : 'gris1')}" ${f ? `data-folder="${esc(f.id)}"` : ''}>
    <span class="chr-time">${esc(it.start || '')}${it.end ? '–' + esc(it.end) : ''}</span><b>${esc(it.name || (f && f.name) || '')}</b>${it.room ? `<span class="chr-room">${esc(it.room)}</span>` : ''}${it.isRdv ? `<span class="chr-tag">${esc(t('rdv'))}</span>` : ''}</li>`;
};

/* --- Horaire --- */
/* Plages horaires (comme l'emploi du temps du prof) : modifiables, horaires de l'école par défaut.
   Un bloc posé sur une plage garde son numéro (b.slot) : si la plage change, le bloc suit. */
const slotOf = it => { if (Number.isInteger(it.slot) && D.slots[it.slot] && !D.slots[it.slot].brk) return it.slot; const i = D.slots.findIndex(sl => !sl.brk && it.start && sl.s <= it.start && it.start < sl.e); return i; };
let dayPick = 0; // téléphone : un jour à la fois
function vWeek() {
  const days = [1, 2, 3, 4, 5, 6].map(n => iso(addDays(weekStart, n - 1)));
  const tt = ttAt(days[0]), hol = days.map(holAt).find(Boolean);
  const showSat = ttAt(days[5]).blocks.some(b => b.day === 6) || D.rdv.some(r => r.date === days[5]);
  const nd = showSat ? 6 : 5, phone = window.matchMedia('(max-width: 600px)').matches;
  if (phone && !dayPick) { const w = (new Date().getDay() + 6) % 7; dayPick = w < nd ? w + 1 : 1; }
  const vis = phone ? [Math.min(dayPick, nd)] : [...Array(nd)].map((x, i) => i + 1);
  const items = vis.map(dn => dayItems(days[dn - 1]).items);
  const cell = (k, i) => { const L = items[k].filter(it => slotOf(it) === i);
    return L.length ? L.map(it => itemLi(it).replace('<li ', `<li data-edit="${esc(it.id)}" data-kind="${it.isRdv ? 'rdv' : 'block'}" tabindex="0" `)).join('')
      : `<li><button type="button" class="chr-add" data-addat="${vis[k]}-${i}" aria-label="${esc(t('addBlock'))} ${esc(t('day' + vis[k]))} ${esc(D.slots[i].s)}">+</button></li>`; };
  const other = items.map(L => L.filter(it => slotOf(it) < 0));
  root.innerHTML = shell(`
    <div class="chr-weekbar"><button type="button" class="btn btn--ghost btn--s" data-wk="-1" aria-label="‹">‹</button><b>${esc(t('weekOf', { d: fmt(days[0]) }))}</b><button type="button" class="btn btn--ghost btn--s" data-wk="1" aria-label="›">›</button>
      <button type="button" class="btn btn--ghost btn--s" data-wk="0">${esc(t('today'))}</button></div>
    ${hol ? `<p class="chr-hol">${esc(t('holidayNow', { n: hol.name || t('holidays') }))} (${esc(fmt(hol.from))} – ${esc(fmt(hol.to))})</p>` : ''}
    ${phone ? `<div class="seg-s chr-days" role="group">${[...Array(nd)].map((x, i) => `<button type="button" data-dpick="${i + 1}" aria-pressed="${vis[0] === i + 1}">${esc(t('day' + (i + 1)).slice(0, 2))}</button>`).join('')}</div>` : ''}
    <div class="chr-tt" style="--nd:${vis.length}">
      <div class="chr-tth"></div>${vis.map(dn => `<div class="chr-tth ${days[dn - 1] === iso(new Date()) ? 'is-today' : ''}"><b>${esc(t('day' + dn))}</b> <small>${esc(fmt(days[dn - 1]).slice(0, 5))}</small></div>`).join('')}
      ${D.slots.map((sl, i) => sl.brk ? `<div class="chr-brk" style="grid-column:1/-1">${esc(sl.s)}–${esc(sl.e)} · ${esc(t('slotBreak'))}</div>`
        : `<div class="chr-tts">${esc(sl.s)}<br>${esc(sl.e)}</div>${vis.map((dn, k) => `<ul class="chr-day chr-ttc">${cell(k, i)}</ul>`).join('')}`).join('')}
      ${other.some(L => L.length) ? `<div class="chr-tts">${esc(t('otherTimes'))}</div>${other.map(L => `<ul class="chr-day chr-ttc">${L.map(it => itemLi(it).replace('<li ', `<li data-edit="${esc(it.id)}" data-kind="${it.isRdv ? 'rdv' : 'block'}" tabindex="0" `)).join('')}</ul>`).join('')}` : ''}
    </div>
    <div class="chr-row"><button type="button" class="btn btn--s" data-act="addBlock">${esc(t('addBlock'))}</button><button type="button" class="btn btn--ghost btn--s" data-act="addRdv">${esc(t('addRdv'))}</button>
      <button type="button" class="btn btn--ghost btn--s" data-act="slots">${esc(t('editSlots'))}</button>
      <button type="button" class="btn btn--ghost btn--s" data-act="hol">${esc(t('holTitle'))}</button><button type="button" class="btn btn--ghost btn--s" data-act="newTt">${esc(t('newTt'))}</button></div>
    <p class="chr-muted">${esc(t('ttFrom', { d: tt.from === '2000-01-01' ? '–' : fmt(tt.from) }))}</p>`);
  wire();
}
function slotsDlg() {
  let L = D.slots.map(x => Object.assign({}, x));
  const draw = body => { $('#csl', body).innerHTML = L.map((sl, i) => `<tr><td><input class="inp" type="time" data-i="${i}" data-k="s" value="${esc(sl.s)}"></td><td><input class="inp" type="time" data-i="${i}" data-k="e" value="${esc(sl.e)}"></td>
      <td class="num"><input type="checkbox" data-i="${i}" data-k="brk" ${sl.brk ? 'checked' : ''} aria-label="${esc(t('slotBreak'))}"></td><td><button type="button" class="chr-x" data-del="${i}" aria-label="${esc(t('del'))}">✕</button></td></tr>`).join(''); };
  const map = []; L.forEach((x, i) => map.push(i)); // ancien numéro → nouveau
  A.openDlg(`<h2>${esc(t('editSlots'))}</h2><p class="lbl-s">${esc(t('slotsNote'))}</p>
    <table class="chr-sltab"><thead><tr><th>${esc(t('start'))}</th><th>${esc(t('end'))}</th><th>${esc(t('slotBreak'))}</th><th></th></tr></thead><tbody id="csl"></tbody></table>
    <div class="row"><button type="button" class="btn btn--ghost btn--s" id="cslAdd">+ ${esc(t('addSlot'))}</button><button type="button" class="btn btn--ghost btn--s" id="cslReset">${esc(t('slotReset'))}</button><span style="flex:1"></span>
      <button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="cslOk">${esc(t('save'))}</button></div>`, body => {
    draw(body);
    const upd = e => { const x = e.target; if (x.dataset.k) L[+x.dataset.i][x.dataset.k] = x.type === 'checkbox' ? x.checked : x.value; }; body.addEventListener('input', upd); body.addEventListener('change', upd);
    body.addEventListener('click', e => { const x = e.target.closest('[data-del]'); if (!x) return; const i = +x.dataset.del; L.splice(i, 1);
      map.forEach((v, k) => { if (v === i) map[k] = -1; else if (v > i) map[k] = v - 1; }); draw(body); });
    $('#cslAdd', body).onclick = () => { const last = L[L.length - 1]; L.push({ s: last ? last.e : '08:00', e: last ? last.e : '08:45', brk: false }); draw(body); };
    $('#cslReset', body).onclick = () => { L = DIDAC_SLOTS.map(x => Object.assign({}, x)); map.forEach((v, k) => { map[k] = k < L.length ? k : -1; }); draw(body); };
    $('#cslOk', body).onclick = () => {
      L = L.filter(x => TIME_RE.test(x.s) && TIME_RE.test(x.e)); if (!L.length) return;
      D.slots = L.map(x => ({ s: x.s, e: x.e < x.s ? x.s : x.e, brk: !!x.brk }));
      D.tts.forEach(tt => tt.blocks.forEach(b => { if (!Number.isInteger(b.slot)) return; const n = map[b.slot];
        if (n == null || n < 0 || !D.slots[n] || D.slots[n].brk) { delete b.slot; return; } b.slot = n; b.start = D.slots[n].s; b.end = D.slots[n].e; }));
      save(); A.closeDlg(); render(); };
  });
}
function blockDlg(b, at) {
  const tt = ttAt(iso(weekStart)), isNew = !b;
  if (!b) { const sl = at && D.slots[at.slot]; b = { day: at ? at.day : 1, start: sl ? sl.s : '08:00', end: sl ? sl.e : '08:45', name: '', room: '', type: 'cours', folder: '' }; if (sl) b.slot = at.slot; }
  const cur = Number.isInteger(b.slot) ? b.slot : -1;
  A.openDlg(`<h2>${esc(t('block'))}</h2>
    <label class="field"><span>${esc(t('name'))}</span><input class="inp" id="cbName" maxlength="80" value="${esc(b.name)}" list="cbNames"></label>
    <datalist id="cbNames">${D.folders.map(f => `<option value="${esc(f.name)}">`).join('')}</datalist>
    <div class="chr-f3"><label class="field"><span>${esc(t('day'))}</span><select class="inp" id="cbDay">${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${b.day === n ? 'selected' : ''}>${esc(t('day' + n))}</option>`).join('')}</select></label>
      <label class="field"><span>${esc(t('slot'))}</span><select class="inp" id="cbSlot">${D.slots.map((sl, i) => sl.brk ? '' : `<option value="${i}" ${cur === i ? 'selected' : ''}>${esc(sl.s)}–${esc(sl.e)}</option>`).join('')}<option value="-1" ${cur < 0 ? 'selected' : ''}>${esc(t('otherTime'))}</option></select></label></div>
    <div class="chr-f3" id="cbTimes" ${cur >= 0 ? 'hidden' : ''}><label class="field"><span>${esc(t('start'))}</span><input class="inp" type="time" id="cbS" value="${esc(b.start)}"></label><label class="field"><span>${esc(t('end'))}</span><input class="inp" type="time" id="cbE" value="${esc(b.end)}"></label></div>
    <div class="seg-s" role="group" aria-label="${esc(t('type'))}"><button type="button" data-ty="cours" aria-pressed="${b.type === 'cours'}">${esc(t('tCours'))}</button><button type="button" data-ty="autre" aria-pressed="${b.type === 'autre'}">${esc(t('tAutre'))}</button></div>
    <label class="field"><span>${esc(t('room'))}</span><input class="inp" id="cbRoom" maxlength="40" value="${esc(b.room)}"></label>
    <div class="row row--end">${isNew ? '' : `<button class="btn btn--ghost" id="cbDel">${esc(t('del'))}</button>`}<button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="cbOk">${esc(t('save'))}</button></div>`, body => {
    let ty = b.type;
    $('#cbName', body).onchange = () => { const v = $('#cbName', body).value.trim().toLowerCase(), mf = D.folders.find(x => x.name.toLowerCase() === v), r = $('#cbRoom', body); if (mf && mf.room && !r.value.trim()) r.value = mf.room; };
    $('#cbSlot', body).onchange = e => { $('#cbTimes', body).hidden = +e.target.value >= 0; };
    body.querySelectorAll('[data-ty]').forEach(x => x.onclick = () => { ty = x.dataset.ty; body.querySelectorAll('[data-ty]').forEach(y => y.setAttribute('aria-pressed', y === x)); });
    if (!isNew) $('#cbDel', body).onclick = () => A.confirmBox(esc(t('delBlockQ')), t('del')).then(ok => { if (!ok) return; D.tts.forEach(z => { z.blocks = z.blocks.filter(x => x.id !== b.id); }); save(); render(); });
    $('#cbOk', body).onclick = () => {
      const name = $('#cbName', body).value.trim(), si = +$('#cbSlot', body).value, sl = D.slots[si];
      const s = si >= 0 && sl ? sl.s : $('#cbS', body).value, e = si >= 0 && sl ? sl.e : $('#cbE', body).value;
      if (!name || !TIME_RE.test(s) || !TIME_RE.test(e)) { $('#cbName', body).focus(); return; }
      const nb = Object.assign(b, { id: b.id || uid(), day: +$('#cbDay', body).value, start: s, end: e < s ? s : e, name, room: $('#cbRoom', body).value.trim(), type: ty });
      if (si >= 0 && sl) nb.slot = si; else delete nb.slot;
      if (ty === 'autre') nb.folder = '';
      if (isNew) tt.blocks.push(nb);
      save(); A.closeDlg();
      if (ty === 'cours' && !(nb.folder && folder(nb.folder))) askFolder(nb); else render();
    };
    $('#cbName', body).focus();
  });
}
function askFolder(b) { // jamais automatique : l'élève choisit
  const same = D.folders.find(f => f.name.toLowerCase() === b.name.toLowerCase()), L = D.folders;
  A.openDlg(`<h2>${esc(t('folderOf'))}</h2><p>${esc(t('folderQ', { n: b.name }))}</p>
    <div class="chr-col">${same ? '' : `<button class="btn" id="afNew">${esc(t('folderCreate', { n: b.name }))}</button>`}
    ${L.length ? `<div class="chr-row"><select class="inp" id="afSel">${L.map(f => `<option value="${esc(f.id)}" ${same === f ? 'selected' : ''}>${esc(f.name)}${f.archived ? ' (' + esc(t('archived')) + ')' : ''}</option>`).join('')}</select><button class="btn ${same ? '' : 'btn--ghost'}" id="afLink">${esc(t('folderLink'))}</button></div>` : ''}
    <button class="btn btn--ghost" id="afNo">${esc(t('folderNone'))}</button></div>`, body => {
    const fin = () => { save(); A.closeDlg(); render(); };
    if (!same) $('#afNew', body).onclick = () => { const f = newFolder(b.name); b.folder = f.id; same && 0; fin(); };
    if (L.length) $('#afLink', body).onclick = () => { b.folder = $('#afSel', body).value; const f = folder(b.folder); if (f) f.archived = false; fin(); };
    $('#afNo', body).onclick = fin;
  });
}
function newFolder(name) { const used = D.folders.map(f => f.color); const f = { id: uid(), name: name.slice(0, 80), color: COLORS.find(c => !used.includes(c)) || COLORS[D.folders.length % COLORS.length], archived: false, notes: '', seqs: [], decks: [], chaps: [], pchap: {}, chd: {} }; D.folders.push(f); return f; }
/* --- Agenda : devoirs, contrôles, tâches (+ cours et rendez-vous du jour) --- */
const KINDS = { hw: 'gelb', test: 'pink', task: 'blau' }, openNotes = new Set();
function nextLesson(fid, fromISO) { // prochain jour (après fromISO) où ce cahier a un cours, hors vacances
  for (let i = 1; i <= 60; i++) { const d = iso(addDays(parseISO(fromISO), i)), wd = (parseISO(d).getDay() + 6) % 7 + 1;
    if (wd <= 6 && !holAt(d) && ttAt(d).blocks.some(b => b.folder === fid && b.type === 'cours' && b.day === wd)) return d; }
  return null;
}
const todoLi = (x, withDate) => { const f = x.folder && folder(x.folder), late = !x.done && x.date < iso(new Date());
  return `<li class="chr-todo${x.done ? ' is-done' : ''}${late ? ' is-late' : ''}"><input type="checkbox" data-tdone="${esc(x.id)}" ${x.done ? 'checked' : ''} aria-label="${esc(t('doneQ'))}">
    <button type="button" class="chr-todo-b" data-todo="${esc(x.id)}"><span class="chr-kind c-${KINDS[x.kind]}">${esc(t('k_' + x.kind))}</span>${withDate ? `<span class="chr-time">${esc(fmt(x.date).slice(0, 5))}</span>` : ''}<b>${esc(x.title)}</b>${f ? `<span class="chr-rbook c-${esc(f.color)}">${esc(f.name)}</span>` : ''}${late ? `<span class="chr-late">${esc(t('late'))}</span>` : ''}</button>${x.notes ? `<button type="button" class="chr-tnx" data-tnotes="${esc(x.id)}" aria-expanded="${openNotes.has(x.id)}" aria-label="${esc(t('itemNotes'))}">▸</button>
    <div class="chr-tnotes" ${openNotes.has(x.id) ? '' : 'hidden'}>${esc(x.notes)}</div>` : ''}</li>`; };
const openTodos = () => D.todo.filter(x => !x.done).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
let agView = 'week', agDay = iso(new Date()); // vue de l'agenda : week | paper | day | month
const AG_VIEWS = ['day', 'week', 'paper', 'month'];
const dayName = d => t('day' + ((parseISO(d).getDay() + 6) % 7 + 1));
const monthName = d => { try { return parseISO(d).toLocaleDateString({ fr: 'fr-CH', de: 'de-CH', it: 'it-CH', en: 'en-GB' }[lang()], { month: 'long', year: 'numeric' }); } catch (e) { return fmt(d).slice(3); } }, cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const pillOf = it => { const f = it.folder && folder(it.folder); return `<span class="chr-pill ${it.isRdv || it.type === 'autre' ? 'is-rdv' : 'c-' + (f ? f.color : 'gris1')}">${esc(it.start || '')} ${esc(it.name || (f && f.name) || '')}</span>`; };
function agMove(n) { // n = -1 | 1 | 0 (aujourd'hui)
  const d = parseISO(agDay);
  if (n === 0) agDay = iso(new Date());
  else if (agView === 'day') agDay = iso(addDays(d, n));
  else if (agView === 'month') agDay = iso(new Date(d.getFullYear(), d.getMonth() + n, 1));
  else agDay = iso(addDays(d, 7 * n));
  weekStart = monday(parseISO(agDay));
}
function vAgenda() {
  const td = iso(new Date()); weekStart = monday(parseISO(agDay));
  const days = [...Array(7)].map((x, i) => iso(addDays(weekStart, i)));
  const addBtn = d => `<button type="button" class="chr-link" data-addtodo="${d}" aria-label="${esc(t('addItem'))} (${esc(dayName(d))})">+ ${esc(t('addItem'))}</button>`;
  const todosOf = d => D.todo.filter(x => x.date === d);
  const label = agView === 'day' ? `${dayName(agDay)} ${fmt(agDay)}` : agView === 'month' ? cap(monthName(agDay)) : t('weekOf', { d: fmt(days[0]) });
  let body = '';
  if (agView === 'week') {
    body = `<div class="chr-adays">${days.map(d => { const { items } = dayItems(d), T2 = todosOf(d);
      return `<section class="chr-aday${d === td ? ' is-today' : ''}"><div class="chr-row chr-h2row"><h3><button type="button" class="chr-dlink" data-agday="${d}">${esc(dayName(d))} <small>${esc(fmt(d).slice(0, 5))}</small></button></h3>${addBtn(d)}</div>
        ${items.length ? `<div class="chr-apills">${items.map(pillOf).join('')}</div>` : ''}
        ${chapsOn(d).map(chapChip).join('')}
        ${T2.length ? `<ul class="chr-todos">${T2.map(x => todoLi(x, false)).join('')}</ul>` : ''}</section>`; }).join('')}</div>`;
  } else if (agView === 'paper') {
    const cell = d => { const { hol, items } = dayItems(d), T2 = todosOf(d), we = d === days[5] || d === days[6];
      return `<section class="chr-pday${d === td ? ' is-today' : ''}${we ? ' is-we' : ''}"><header><button type="button" class="chr-dlink" data-agday="${d}"><b>${esc(parseISO(d).getDate())}</b> ${esc(dayName(d))}</button>${addBtn(d)}</header>
        ${hol ? `<p class="chr-phol">${esc(hol.name || '')}</p>` : ''}
        ${items.length ? `<p class="chr-plessons">${items.map(it => { const f = it.folder && folder(it.folder); return `<span class="chr-pdot c-${esc(f ? f.color : 'gris2')}"></span>${esc(it.name || (f && f.name) || '')}`; }).join(' · ')}</p>` : ''}
        ${chapsOn(d).map(chapChip).join('')}<ul class="chr-todos chr-plines">${T2.map(x => todoLi(x, false)).join('')}</ul></section>`; };
    body = `<div class="chr-paper2"><div class="chr-ppage">${days.slice(0, 3).map(cell).join('')}</div><div class="chr-pring" aria-hidden="true"></div><div class="chr-ppage">${days.slice(3, 5).map(cell).join('')}<div class="chr-pwe">${days.slice(5).map(cell).join('')}</div></div></div>`;
  } else if (agView === 'day') {
    const { hol, items } = dayItems(agDay), T2 = todosOf(agDay);
    const tomorrow = iso(addDays(parseISO(agDay), 1)), T3 = D.todo.filter(x => x.date === tomorrow && !x.done);
    body = `<div class="chr-dview${agDay === td ? ' is-today' : ''}">
      ${hol ? `<p class="chr-phol">${esc(hol.name || '')}</p>` : ''}
      <section class="chr-card"><h2 class="chr-h2">${esc(t('agLessons'))}</h2>${items.length ? `<ol class="chr-dtl">${items.map(it => { const f = it.folder && folder(it.folder);
        return `<li class="${it.isRdv || it.type === 'autre' ? 'is-rdv' : 'c-' + esc(f ? f.color : 'gris1')}"><span class="chr-dtime">${esc(it.start || '')}${it.end ? '<br>' + esc(it.end) : ''}</span><b>${esc(it.name || (f && f.name) || '')}</b>${it.room ? `<small>${esc(it.room)}</small>` : ''}</li>`; }).join('')}</ol>` : `<p class="chr-muted">${esc(t('agNoLesson'))}</p>`}</section>
      ${chapsOn(agDay).length ? `<section class="chr-card"><h2 class="chr-h2">${esc(t('chapAg'))}</h2><div class="chr-chlinks">${chapsOn(agDay).map(chapChip).join('')}</div></section>` : ''}
      <section class="chr-card"><div class="chr-row chr-h2row"><h2 class="chr-h2">${esc(t('todoT'))}</h2>${addBtn(agDay)}</div>${T2.length ? `<ul class="chr-todos">${T2.map(x => todoLi(x, false)).join('')}</ul>` : `<p class="chr-muted">${esc(t('agNothing'))}</p>`}</section>
      ${T3.length ? `<section class="chr-card"><h2 class="chr-h2">${esc(t('agTomorrow'))}</h2><ul class="chr-todos">${T3.map(x => todoLi(x, false)).join('')}</ul></section>` : ''}</div>`;
  } else {
    const d0 = parseISO(agDay), first = new Date(d0.getFullYear(), d0.getMonth(), 1), start = monday(first), m = d0.getMonth();
    const cells = [...Array(42)].map((x, i) => iso(addDays(start, i)));
    const rows = cells.slice(35).every(d => parseISO(d).getMonth() !== m) ? cells.slice(0, 35) : cells;
    body = `<div class="chr-month" role="grid">${[1, 2, 3, 4, 5, 6, 7].map(n => `<div class="chr-mhd" role="columnheader">${esc(t('day' + n).slice(0, 2))}</div>`).join('')}
      ${rows.map(d => { const T2 = todosOf(d), out = parseISO(d).getMonth() !== m, hol = holAt(d);
        return `<button type="button" class="chr-mday${out ? ' is-out' : ''}${d === td ? ' is-today' : ''}${hol ? ' is-hol' : ''}" data-agday="${d}" aria-label="${esc(dayName(d) + ' ' + fmt(d))}${T2.length ? ' : ' + T2.length : ''}"><span class="chr-mnum">${esc(parseISO(d).getDate())}${chapsOn(d).length ? ' <span class="chr-mch" aria-hidden="true">📖</span>' : ''}</span>
          ${T2.slice(0, 3).map(x => `<span class="chr-mit c-${KINDS[x.kind]}${x.done ? ' is-done' : ''}">${esc(x.title)}</span>`).join('')}${T2.length > 3 ? `<span class="chr-mmore">+${T2.length - 3}</span>` : ''}</button>`; }).join('')}</div>`;
  }
  const open = openTodos(), done = D.todo.filter(x => x.done).length;
  root.innerHTML = shell(`<div class="chr-agenda">
    <div class="chr-amain"><div class="chr-weekbar"><div class="seg-s chr-agv" role="group" aria-label="${esc(t('agViews'))}">${AG_VIEWS.map(v => `<button type="button" data-agv="${v}" aria-pressed="${agView === v}">${esc(t('agv_' + v))}</button>`).join('')}</div>
      <span class="chr-sp"></span><button type="button" class="btn btn--s" data-addtodo="${agView === 'day' ? agDay : days.includes(td) ? td : days[0]}">+ ${esc(t('addItem'))}</button></div>
      <div class="chr-weekbar"><button type="button" class="btn btn--ghost btn--s" data-agnav="-1" aria-label="‹">‹</button><b class="chr-aglabel">${esc(label)}</b><button type="button" class="btn btn--ghost btn--s" data-agnav="1" aria-label="›">›</button>
      <button type="button" class="btn btn--ghost btn--s" data-agnav="0">${esc(t('today'))}</button></div>
      ${body}</div>
    <aside class="chr-aside"><section class="chr-card"><h2 class="chr-h2">${esc(t('todoT'))}</h2>
      ${open.length ? `<ul class="chr-todos">${open.map(x => todoLi(x, true)).join('')}</ul>` : `<p class="chr-muted">${esc(t('todoNone'))}</p>`}
      ${done ? `<button type="button" class="chr-link" data-act="clearDone">${esc(t('clearDone', { n: done }))}</button>` : ''}</section></aside></div>`);
  wire();
}
function todoDlg(x, date) {
  const isNew = !x; x = x || { kind: 'hw', date: date || iso(new Date()), folder: view.v === 'folder' ? view.id : '', title: '', notes: '', done: false };
  const act = D.folders.filter(f => !f.archived);
  A.openDlg(`<h2>${esc(t(isNew ? 'addItem' : 'edit'))}</h2>
    <div class="seg-s" role="group" id="ctK">${Object.keys(KINDS).map(k => `<button type="button" data-k="${k}" aria-pressed="${x.kind === k}">${esc(t('k_' + k))}</button>`).join('')}</div>
    <label class="field"><span>${esc(t('itemTitle'))}</span><input class="inp" id="ctT" maxlength="160" value="${esc(x.title)}"></label>
    <div class="chr-f3"><label class="field"><span>${esc(t('folderOf'))}</span><select class="inp" id="ctF"><option value="">—</option>${act.map(f => `<option value="${esc(f.id)}" ${f.id === x.folder ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
      <label class="field"><span>${esc(t('date'))}</span><input class="inp" type="date" id="ctD" value="${esc(x.date)}"></label></div>
    <button type="button" class="chr-link" id="ctNext">${esc(t('nextLesson'))}</button><p class="chr-err" id="ctE" role="alert"></p>
    <label class="field"><span>${esc(t('itemNotes'))}</span><textarea class="inp" id="ctN" rows="3" maxlength="2000">${esc(x.notes)}</textarea></label>
    <div class="row row--end">${isNew ? '' : `<button class="btn btn--ghost" id="ctDel">${esc(t('del'))}</button>`}<button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="ctOk">${esc(t('save'))}</button></div>`, body => {
    let kind = x.kind;
    body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; body.querySelectorAll('[data-k]').forEach(z => z.setAttribute('aria-pressed', String(z === b))); });
    $('#ctNext', body).onclick = () => { const fid = $('#ctF', body).value; if (!fid) { $('#ctE', body).textContent = t('pickBook'); return; }
      const d = nextLesson(fid, iso(new Date())); if (d) { $('#ctD', body).value = d; $('#ctE', body).textContent = ''; } else $('#ctE', body).textContent = t('noNext'); };
    if (!isNew) $('#ctDel', body).onclick = () => { D.todo = D.todo.filter(z => z.id !== x.id); save(); A.closeDlg(); render(); };
    $('#ctOk', body).onclick = () => { const title = $('#ctT', body).value.trim(), d = $('#ctD', body).value; if (!title || !ISO_RE.test(d)) { $('#ctT', body).focus(); return; }
      Object.assign(x, { id: x.id || uid(), kind, title, date: d, folder: $('#ctF', body).value, notes: $('#ctN', body).value.slice(0, 2000) }); if (isNew) D.todo.push(x); save(); A.closeDlg(); render(); };
    $('#ctT', body).focus();
  });
}
function rdvDlg(r) {
  const isNew = !r; r = r || { date: iso(new Date()), start: '', end: '', name: '' };
  A.openDlg(`<h2>${esc(t('rdv'))}</h2>
    <label class="field"><span>${esc(t('name'))}</span><input class="inp" id="crName" maxlength="120" value="${esc(r.name)}"></label>
    <div class="chr-f3"><label class="field"><span>${esc(t('date'))}</span><input class="inp" type="date" id="crD" value="${esc(r.date)}"></label>
      <label class="field"><span>${esc(t('start'))}</span><input class="inp" type="time" id="crS" value="${esc(r.start)}"></label><label class="field"><span>${esc(t('end'))}</span><input class="inp" type="time" id="crE" value="${esc(r.end)}"></label></div>
    <div class="row row--end">${isNew ? '' : `<button class="btn btn--ghost" id="crDel">${esc(t('del'))}</button>`}<button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="crOk">${esc(t('save'))}</button></div>`, body => {
    if (!isNew) $('#crDel', body).onclick = () => { D.rdv = D.rdv.filter(x => x.id !== r.id); save(); A.closeDlg(); render(); };
    $('#crOk', body).onclick = () => { const name = $('#crName', body).value.trim(), d = $('#crD', body).value; if (!name || !ISO_RE.test(d)) return;
      Object.assign(r, { id: r.id || uid(), name, date: d, start: $('#crS', body).value, end: $('#crE', body).value }); if (isNew) D.rdv.push(r); save(); A.closeDlg(); render(); };
    $('#crName', body).focus();
  });
}
function holDlg() {
  const row = x => `<div class="chr-f3 chr-holrow" data-h="${esc(x.id)}"><label class="field"><span>${esc(t('name'))}</span><input class="inp" data-k="name" value="${esc(x.name)}" maxlength="80"></label>
    <label class="field"><span>${esc(t('from'))}</span><input class="inp" type="date" data-k="from" value="${esc(x.from)}"></label><label class="field"><span>${esc(t('to'))}</span><input class="inp" type="date" data-k="to" value="${esc(x.to)}"></label><button type="button" class="btn btn--ghost btn--s" data-hdel="${esc(x.id)}" aria-label="${esc(t('del'))}">✕</button></div>`;
  A.openDlg(`<h2>${esc(t('holTitle'))}</h2><p class="lbl-s">${esc(t('holHint'))}</p><div id="chHol">${D.hol.map(row).join('')}</div>
    <div class="row row--end"><button class="btn btn--ghost" id="chAdd">${esc(t('holAdd'))}</button><button class="btn" id="chOk">${esc(t('ok'))}</button></div>`, body => {
    const sync = () => { D.hol = [...body.querySelectorAll('[data-h]')].map(r => ({ id: r.dataset.h, name: $('[data-k=name]', r).value.trim(), from: $('[data-k=from]', r).value, to: $('[data-k=to]', r).value }))
      .filter(x => ISO_RE.test(x.from) && ISO_RE.test(x.to)).map(x => x.to < x.from ? Object.assign(x, { to: x.from }) : x); save(); };
    $('#chAdd', body).onclick = () => { const d = iso(new Date()); $('#chHol', body).appendChild(h(row({ id: uid(), name: '', from: d, to: iso(addDays(new Date(), 13)) }))); };
    body.addEventListener('click', e => { const x = e.target.closest('[data-hdel]'); if (x) { x.parentElement.remove(); } });
    $('#chOk', body).onclick = () => { sync(); A.closeDlg(); render(); };
  });
}
function newTtDlg() {
  A.openDlg(`<h2>${esc(t('newTt'))}</h2><p class="lbl-s">${esc(t('newTtHint'))}</p>
    <label class="field"><span>${esc(t('date'))}</span><input class="inp" type="date" id="ntD" value="${esc(iso(monday(addDays(new Date(), 7))))}"></label>
    ${D.tts.length > 1 ? `<ul class="chr-muted">${D.tts.map(x => `<li>${esc(t('ttFrom', { d: x.from === '2000-01-01' ? '–' : fmt(x.from) }))} · ${x.blocks.length}</li>`).join('')}</ul>` : ''}
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="ntOk">${esc(t('ok'))}</button></div>`, body => {
    $('#ntOk', body).onclick = () => { const d = $('#ntD', body).value; if (!ISO_RE.test(d)) return;
      const base = ttAt(d), ex = D.tts.find(x => x.from === d);
      if (!ex) { D.tts.push({ id: uid(), from: d, blocks: base.blocks.map(b => Object.assign({}, b, { id: uid() })) }); D.tts.sort((a, b) => a.from < b.from ? -1 : 1); }
      weekStart = monday(parseISO(d)); save(); A.closeDlg(); render(); };
  });
}

/* --- Chapitres : 2e niveau dans « Mes pages » --- */
let pendChap = null; // chapitre où ranger la prochaine page créée
const CH_OPEN = new Set(), LOOSE = '__loose', chOnly = id => { CH_OPEN.clear(); CH_OPEN.add(id); }; // chapitres dépliés : seulement pour la séance (tout replié par défaut, comme le site prof)
function sortable(sel, onDrop, onChap) { // glisser-déposer (souris ; au doigt seulement par la poignée ⠿), même logique que le site prof
  root.addEventListener('pointerdown', e => {
    const it = e.target.closest(sel); if (!it || !root.contains(it) || e.button) return;
    const grip = e.target.closest('.chr-grip'); if (!grip && e.pointerType !== 'mouse') return; if (grip) e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY; let on = false, tgt = null, after = false, chT = null;
    const clear = () => root.querySelectorAll('.drop-b, .drop-a, .drop-ch').forEach(x => x.classList.remove('drop-b', 'drop-a', 'drop-ch'));
    const mv = ev => {
      if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; on = true; it.classList.add('is-drag'); document.body.classList.add('sorting'); }
      ev.preventDefault(); clear(); tgt = null; chT = null;
      if (onChap) { const u = document.elementFromPoint(ev.clientX, ev.clientY), ch = u && u.closest('[data-chdrop]'); if (ch && root.contains(ch)) { chT = ch; ch.classList.add('drop-ch'); return; } }
      for (const x of root.querySelectorAll(sel + '[data-tgt]')) { if (x === it) continue; const r = x.getBoundingClientRect();
        if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) continue;
        const grid = it.classList.contains('bk-div') ? !matchMedia('(min-width: 761px)').matches : r.width < root.clientWidth * .6; after = grid ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2; tgt = x; x.classList.add(after ? 'drop-a' : 'drop-b'); break; }
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      clear(); it.classList.remove('is-drag'); document.body.classList.remove('sorting'); if (!on) return;
      const stop = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', stop, true); setTimeout(() => removeEventListener('click', stop, true), 60);
      if (chT) onChap(it, chT.dataset.chdrop); else if (tgt) onDrop(it, tgt, after); };
    addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}
const moveIn = (arr, x, to, after) => { const i = arr.indexOf(x); if (i < 0 || x === to) return; arr.splice(i, 1); const j = arr.indexOf(to); arr.splice(after ? j + 1 : j, 0, x); };
function dndInit() {
  const cur = () => view.v === 'folder' && folder(view.id);
  sortable('.chr-sheetw[data-pid]', (it, tg, after) => { const f = cur(), a = pageById(it.dataset.pid), b = pageById(tg.dataset.pid); if (!f || !a || !b) return;
    moveIn(A.state.pages, a, b, after); if (b.chap) a.chap = b.chap; else delete a.chap; chapSort(f); saveAll(); render(); },
    (it, cid) => { const f = cur(); if (!f) return; setChap(f, it.dataset.pid, cid); render(); });
  sortable('.bk-div[data-ch]', (it, tg, after) => { const f = cur(); if (!f) return; const L = CH(f), a = L.find(c => c.id === it.dataset.ch), b = L.find(c => c.id === tg.dataset.ch); if (!a || !b) return;
    moveIn(L, a, b, after); chapSort(f); saveAll(); render(); });
}
const crsOf = f => { const sp = spaceOf(f); return sp && A.state ? A.state.courses.find(c => c.id === sp.courseId) : null; };
const ensureCrs = f => crsOf(f) || (A.openSpace && A.openSpace({ id: f.id, name: f.name }) ? crsOf(f) : null);
const saveAll = () => { if (A.save) A.save(); save(); };
function CH(f, make) { // chapitres du cahier = course.chaps de son espace (même format que le site prof : page.chap = id)
  let c = crsOf(f); if (!c && make && A.openSpace) { A.openSpace({ id: f.id, name: f.name }); c = crsOf(f); }
  if (!c) return [];
  if (!Array.isArray(c.chaps)) c.chaps = [];
  if (f.chaps && f.chaps.length) { // migration des chapitres v2.0-2.1 (rangés dans le cahier)
    f.chaps.forEach(h => { if (!c.chaps.some(x => x.id === h.id)) c.chaps.push({ id: h.id, name: h.name, open: h.open !== false }); if (h.date) f.chd[h.id] = h.date; });
    (A.state.pages || []).forEach(q => { if (q.course === c.id && f.pchap[q.id]) q.chap = f.pchap[q.id]; });
    f.chaps = []; f.pchap = {}; saveAll();
  }
  return c.chaps;
}
const chd = (f, c) => (f.chd || {})[c.id] || '';
const pageById = pid => A.state && A.state.pages.find(q => q.id === pid);
const chapOf = (f, pid) => { const q = pageById(pid); return q && q.chap ? CH(f).find(c => c.id === q.chap) : null; };
const sheet = (p, i) => `<div class="hp chr-sheetw" data-pid="${esc(p.id)}" data-tgt="1"><button type="button" class="hp-open" data-page="${esc(p.id)}">${thumb(p)}<span class="hp-n">${esc(p.name || t('pageN', { n: i + 1 }))}</span></button>${tagFlags(p)}<button type="button" class="hp-more" data-pmenu="${esc(p.id)}" title="${esc(t('pMenu'))}" aria-label="${esc(t('pMenu'))}">⋯</button></div>`;
function chapSort(f) { // même règle que le site prof : chapitre par chapitre, puis les pages sans chapitre (Précédente/Suivante, export)
  const S = A.state, sp = spaceOf(f); if (!S || !sp) return;
  const idx = [], P = []; S.pages.forEach((p, i) => { if (p.course === sp.courseId) { idx.push(i); P.push(p); } });
  const L = CH(f), rank = p => { const k = L.findIndex(x => x.id === p.chap); return k < 0 ? L.length : k; };
  const sorted = P.map((p, i) => [p, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
  if (sorted.some((p, i) => p !== P[i])) { const cur = S.pages[S.current]; idx.forEach((k, i) => { S.pages[k] = sorted[i]; }); const ci = S.pages.indexOf(cur); if (ci >= 0) S.current = ci; if (A.save) A.save(); }
}
function setChap(f, pid, cid) { const q = pageById(pid); if (!q) return; if (cid) q.chap = cid; else delete q.chap; chapSort(f); saveAll(); }
const hasLesson = (fid, d) => { const wd = (parseISO(d).getDay() + 6) % 7 + 1; return wd <= 6 && !holAt(d) && ttAt(d).blocks.some(b => b.folder === fid && b.type === 'cours' && b.day === wd); };
// chapDlg(f) : nouveau chapitre ; chapDlg(f, c) : modifier nom + jour de l'agenda
function chapDlg(f, c, then) {
  const isNew = !c, td = iso(new Date()), d0 = c ? chd(f, c) : (hasLesson(f.id, td) ? td : nextLesson(f.id, td) || td);
  const auto = d => t('chapDef', { d: fmt(d) });
  A.openDlg(`<h2>${esc(t(isNew ? 'chapNew' : 'chapEdit'))}</h2>
    <label class="field"><span>${esc(t('name'))}</span><input class="inp" id="chN" maxlength="80" value="${esc(c ? c.name : auto(d0))}"></label>
    <label class="field"><span>${esc(t('chapDate'))}</span><input class="inp" type="date" id="chD" value="${esc(d0)}"></label>
    <div class="chr-row"><button type="button" class="chr-link" id="chNext">${esc(t('nextLesson'))}</button><button type="button" class="chr-link" id="chNo">${esc(t('chapNoDate'))}</button></div><p class="chr-err" id="chE" role="alert"></p>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="chOk">${esc(t('save'))}</button></div>`, body => {
    const N = $('#chN', body), Dt = $('#chD', body); let touched = !isNew;
    N.oninput = () => { touched = true; };
    const setD = d => { const was = Dt.value; Dt.value = d; if (!touched || N.value === auto(was)) N.value = d ? auto(d) : N.value; };
    Dt.onchange = () => { if (!touched && Dt.value) N.value = auto(Dt.value); };
    $('#chNext', body).onclick = () => { const d = nextLesson(f.id, td); if (d) { setD(d); $('#chE', body).textContent = ''; } else $('#chE', body).textContent = t('noNext'); };
    $('#chNo', body).onclick = () => { Dt.value = ''; };
    const ok = () => { const n = N.value.trim(); if (!n) { N.focus(); return; } const d = ISO_RE.test(Dt.value) ? Dt.value : '';
      if (isNew) { const L = CH(f, true); if (!crsOf(f)) { A.closeDlg(); return; } c = { id: uid(), name: n.slice(0, 80) }; L.push(c); chOnly(c.id); } else c.name = n.slice(0, 80);
      if (d) f.chd[c.id] = d; else delete f.chd[c.id];
      saveAll(); A.closeDlg(); if (then) then(c); else render(); };
    $('#chOk', body).onclick = ok; N.onkeydown = e => { if (e.key === 'Enter') ok(); }; N.focus(); N.select();
  });
}
const addChapDlg = (f, then) => chapDlg(f, null, then);
const chapsOn = d => D.folders.filter(f => !f.archived && Object.values(f.chd || {}).includes(d)).flatMap(f => CH(f).filter(c => chd(f, c) === d).map(c => ({ f, c })));
const chapChip = ({ f, c }) => `<button type="button" class="chr-chlink c-${esc(f.color)}" data-openchap="${esc(f.id)}|${esc(c.id)}"><span aria-hidden="true">📖</span> ${esc(f.name)} · ${esc(c.name)}</button>`;
function chapMenu(f, cid) {
  const L = CH(f), c = L.find(x => x.id === cid); if (!c) return; const k = L.indexOf(c);
  A.openDlg(`<h2>${esc(c.name)}</h2><div class="chr-pmenu"><button class="btn btn--ghost" data-m="ren">✎ ${esc(t('chapEdit'))}</button>
    <button class="btn btn--ghost" data-m="del">${esc(t('chapDel'))}</button></div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('close'))}</button></div>`, body => {
    body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { A.closeDlg(); const m = b.dataset.m;
      if (m === 'ren') chapDlg(f, c);
      else if (m === 'up' || m === 'down') { const j = k + (m === 'up' ? -1 : 1); L.splice(k, 1); L.splice(j, 0, c); chapSort(f); saveAll(); render(); }
      else A.confirmBox(esc(t('chapDelQ', { n: c.name })), t('del')).then(ok => { if (!ok) return; L.splice(L.indexOf(c), 1); delete f.chd[c.id]; A.state.pages.forEach(q => { if (q.chap === c.id) delete q.chap; }); chapSort(f); saveAll(); render(); }); });
  });
}
function moveDlg(f, pid) {
  const cur = (chapOf(f, pid) || {}).id || '';
  A.openDlg(`<h2>${esc(t('chapMove'))}</h2><div class="chr-pmenu">${[{ id: '', name: t('chapLoose') }].concat(CH(f)).map(c => `<button class="btn ${c.id === cur ? '' : 'btn--ghost'}" data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('')}
    <button class="btn btn--ghost" data-c="+">${esc(t('chapAdd'))}</button></div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button></div>`, body => {
    body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { A.closeDlg(); if (b.dataset.c === '+') addChapDlg(f, c => { setChap(f, pid, c.id); render(); }); else { setChap(f, pid, b.dataset.c); render(); } });
  });
}

/* --- Un cahier ouvert : couverture à gauche, intercalaires et pages à droite --- */
function vFolders() { vHome(); }
function vFolder() {
  const f = folder(view.id); if (!f) { go({ v: 'home' }); return; }
  const tab = view.tab && view.tab !== 'prof' ? view.tab : 'pages', S = seqCourses(), linked = S.filter(c => f.seqs.includes(c.id));
  const TABS = [['pages', t('tPages'), 'pencil'], ['cards', t('tCards'), 'cards'], ['notes', t('tNotes'), 'chat-bubble-square-write'], ['prof', t('seqs'), 'class-lesson']];
  let body = '';
  let L = [], P = [], loose = [], showLoose = true, sel = LOOSE;
  if (tab === 'pages') {
    P = pagesOf(f); L = CH(f); loose = P.filter(p => !chapOf(f, p.id)); showLoose = !!loose.length || !L.length;
    sel = [...CH_OPEN][0];
    const lsn = /^seq:/.test(sel || '') && linked.find(x => 'seq:' + x.id === sel);
    if (!lsn && !(sel === LOOSE && showLoose) && !L.some(c => c.id === sel)) sel = L.length ? L[0].id : linked.length ? 'seq:' + linked[0].id : LOOSE;
    chOnly(sel);
    const c = L.find(x => x.id === sel), list = c ? P.filter(p => p.chap === c.id) : loose, sq = linked.find(x => 'seq:' + x.id === sel);
    if (sq) { const SP = (A.state.pages || []).filter(p => p.course === sq.id);
      body = `<div class="bk-ph chr-cph"><h2 class="bk-pt">${esc(seqName(sq))}</h2><span class="chr-fp">${esc(t('fromProf'))}</span></div>
      <p class="chr-hint">${esc(t('lessonHint'))}</p>
      <div class="chr-row"><button type="button" class="btn btn--s" data-seq="${esc(sq.id)}">${esc(t('openLesson'))} ›</button><button type="button" class="btn btn--ghost btn--s" data-unseq="${esc(sq.id)}">${esc(t('unseqF'))}</button></div>
      <div class="hp-grid bk-sheets">${SP.map((q, i) => `<div class="hp"><button type="button" class="hp-open" data-seqpg="${esc(sq.id)}|${esc(q.id)}">${thumb(q)}<span class="hp-n">${esc(q.name || t('pageN', { n: i + 1 }))}</span></button></div>`).join('')}</div>`;
    } else
    body = A.openSpace ? `<div class="bk-ph chr-cph"><h2 class="bk-pt">${esc(c ? c.name : L.length ? t('chapLoose') : t('tPages'))}</h2>${c && chd(f, c) ? `<small class="chr-cdate">📅 ${esc(fmt(chd(f, c)).slice(0, 5))}</small>` : ''}${c ? `<button type="button" class="btn btn--ghost btn--s" data-chapm="${esc(c.id)}" aria-label="${esc(t('chapMenu'))} : ${esc(c.name)}" title="${esc(t('chapMenu'))}">⋯</button>` : ''}</div>
      ${list.length ? '' : `<p class="chr-hint">${esc(c ? t('chapEmpty') : t('pagesHint'))}</p>`}
      <div class="hp-grid bk-sheets">${list.map(p => sheet(p, P.indexOf(p))).join('')}<button type="button" class="hp-add" ${c ? `data-chapnew="${esc(c.id)}"` : 'data-act="newPage"'}><span aria-hidden="true">+</span>${esc(A.T ? A.T('addPage') : t('newPage'))}</button></div>
      ${L.length ? `<p class="lbl-s chr-draghint">${esc(t('chapDragHint'))}</p>` : ''}`
      : `<p class="chr-muted">${esc(t('reloadHint'))}</p>`;
  } else if (tab === 'cards') {
    const n = allCards(f).filter(isDue).length;
    body = `<p class="chr-hint">${esc(t('cardsHint'))}</p><div class="chr-sheets">
      <button type="button" class="chr-stack chr-stack--new" data-act="addDeck"><span class="chr-plus">+</span><b>${esc(t('addDeck').replace('+ ', ''))}</b></button>
      ${f.decks.map(k => { const d = k.cards.filter(isDue).length, known = k.cards.filter(c => c.box >= 3).length;
        return `<button type="button" class="chr-stack" data-deck="${esc(k.id)}"><b>${esc(k.name)}</b><span>${esc(t('cards', { n: k.cards.length }))}</span>
          <span class="chr-stars" aria-label="${known}/${k.cards.length}">${'★'.repeat(Math.round(5 * known / Math.max(1, k.cards.length)))}${'☆'.repeat(5 - Math.round(5 * known / Math.max(1, k.cards.length)))}</span>${d ? `<span class="chr-due">${d}</span>` : ''}</button>`; }).join('')}</div>
      <div class="chr-row"><button type="button" class="btn btn--ghost btn--s" data-act="importSeq">${esc(t('importSeq'))}</button></div>`;
  } else if (tab === 'notes') {
    body = `<textarea class="chr-paper" id="chNotes" placeholder="${esc(t('notesPh'))}">${esc(f.notes)}</textarea>`;
  } else {
    body = `<p class="chr-hint">${esc(t('profHint'))}</p><div class="chr-row"><label class="btn btn--ghost btn--s chr-import" ${A.receiveFile ? '' : 'hidden'}>${esc(t('importFile'))}<input type="file" accept=".didac,.json,application/json" hidden data-role="impfile"></label></div>${linked.length ? `<div class="chr-mail">${linked.map(c => `<span class="chr-letter-w"><button type="button" class="chr-letter" data-seq="${esc(c.id)}"><span class="chr-cico">${ICO('mail-send-envelope')}</span><b>${esc(seqName(c))}</b></button><button type="button" class="chr-x" data-unseq="${esc(c.id)}" aria-label="${esc(t('del'))}">✕</button></span>`).join('')}</div>` : ''}
      ${S.filter(c => !f.seqs.includes(c.id)).length ? `<div class="chr-row"><select class="inp" id="chSeqSel">${S.filter(c => !f.seqs.includes(c.id)).map(c => `<option value="${esc(c.id)}">${esc(seqName(c))}</option>`).join('')}</select><button type="button" class="btn btn--s" data-act="linkSeq">${esc(t('linkSeq'))}</button></div>` : (linked.length ? '' : `<p class="chr-muted">${esc(t('seqsNone'))}</p>`)}`;
  }
  const impL = A.T && A.SHARE_EXT ? A.T('importInto').replace('{ext}', A.SHARE_EXT) : t('fImport');
  root.innerHTML = shell(`<div class="chr-hbar" role="group" aria-label="${esc(t('fOpts'))}"><button type="button" class="btn btn--ghost btn--s" data-back="1">← ${esc(t('shelf'))}</button><span class="chr-sp"></span>
      ${A.shareDlg ? `<button type="button" class="btn btn--ghost btn--s" data-act="fShare">${esc(t('fShare'))} ↗</button>` : ''}
      ${A.exportDlg ? `<button type="button" class="btn btn--ghost btn--s" data-act="exportPages">${esc(t('fExport'))} ↓</button>` : ''}
      ${A.openShareFile ? `<label class="btn btn--ghost btn--s" title="${esc(t('fImportHint'))}">${esc(impL)}<input type="file" accept=".didac,.tableau,.json,application/json" hidden data-role="fimport"></label>` : ''}
      <button type="button" class="btn btn--ghost btn--s" data-act="fEdit">✎ ${esc(t('fEdit'))}</button><button type="button" class="btn" data-act="fOpen">${esc(t('fOpen'))} ›</button></div>
    <div class="chr-book">
    <aside class="chr-left"><div class="chr-band c-${f.color}"><span class="chr-cico">${ICO(f.icon || 'book-reading')}</span><span class="chr-bandt"><b>${esc(f.name)}</b>${fMeta(f) ? `<small>${esc(fMeta(f))}</small>` : ''}</span></div>
      <div class="bk-divs chr-cdivs" role="tablist" aria-label="${esc(t('folders'))}">${cdivs(f, tab, sel)}
        <span class="chr-dsep" aria-hidden="true"></span>
        ${TABS.slice(1, 3).map(([k, l, ic]) => `<div class="bk-div chr-xdiv"><button type="button" role="tab" class="bk-dt" data-tab="${k}" aria-selected="${tab === k}"><span class="chr-ni">${ICO(ic)}</span><span>${esc(l)}</span><small>${esc(tabCount(f, k))}</small></button></div>`).join('')}</div>
</aside>
    <span class="chr-binding" aria-hidden="true"></span>
    <section class="chr-right">${searchBar(f)}<div id="chHomeMain"${SQ.trim() || STAG ? ' hidden' : ''}>${tab === 'pages' ? '' : `<h2 class="chr-ptitle">${esc((TABS.find(x => x[0] === tab) || [])[1] || '')}</h2>`}${body}</div></section></div>`);
  wire();
  const ta = $('#chNotes', root); if (ta) ta.addEventListener('input', () => { f.notes = ta.value.slice(0, 100000); save(); });
}
const CTAB = ['gelb', 'gruen', 'blau', 'pink', 'orange'];
function cdivs(f, tab, sel) { // intercalaires = cours de la matière, leçons du prof, puis « Hors cours », « + Cours », « + Leçon du prof »
  if (!A.openSpace) return '';
  const LS = seqCourses().filter(c => f.seqs.includes(c.id));
  const P = pagesOf(f), L = CH(f), loose = P.filter(p => !chapOf(f, p.id)), showLoose = !!loose.length || !L.length;
  if (tab !== 'pages') sel = null;
  const div = (c, k) => { const id = c ? c.id : LOOSE, n = c ? P.filter(p => p.chap === c.id).length : loose.length;
    return `<div class="bk-div" style="--tab:var(--d-${CTAB[k % CTAB.length]})" data-chdrop="${c ? esc(id) : ''}"${c ? ` data-ch="${esc(id)}" data-tgt="1"` : ''}>${c ? `<span class="chr-grip" title="${esc(t('chapDrag'))}" aria-hidden="true">⠿</span>` : ''}<button type="button" role="tab" class="bk-dt" data-csel="${esc(id)}" aria-selected="${id === sel}"><span>${esc(c ? c.name : L.length ? t('chapLoose') : t('tPages'))}</span>${c && chd(f, c) ? `<small class="chr-cd">📅 ${esc(fmt(chd(f, c)).slice(0, 5))}</small>` : ''}<small>${n}</small></button></div>`; };
  const pdiv = (c, k) => `<div class="bk-div chr-pdiv" style="--tab:var(--d-${CTAB[k % CTAB.length]})"><button type="button" role="tab" class="bk-dt" data-csel="seq:${esc(c.id)}" aria-selected="${'seq:' + c.id === sel}"><span class="chr-ni">${ICO('class-lesson')}</span><span>${esc(seqName(c))}</span><small>${(A.state.pages || []).filter(p => p.course === c.id).length}</small></button></div>`;
  return L.map(div).join('') + LS.map((c, i) => pdiv(c, L.length + i)).join('') + (showLoose ? div(null, L.length + LS.length) : '')
    + `<button type="button" class="bk-div bk-div--new" data-act="cAddChap">${esc(t('chapAdd'))}</button><button type="button" class="bk-div bk-div--new chr-pnew" data-act="profAdd">${esc(t('profAdd'))}</button>`;
}
const tabCount = (f, k) => k === 'pages' ? String(pagesOf(f).length) : k === 'cards' ? String(allCards(f).length) : k === 'prof' ? String(seqCourses().filter(c => f.seqs.includes(c.id)).length) : '';
/* Modèles de pages : fond « trame de cahier » + outils déjà posés (DidacApp.addPage(name, {bg, widgets})) */
const TPLS = [
  { k: 'lines', bg: 'lignes', w: [{ type: 'text', box: [.047, .05, .41, .9], st: { onTrame: true } }, { type: 'text', box: [.54, .05, .42, .9], st: { onTrame: true } }] },
  { k: 'grid', bg: 'carreaux', w: [{ type: 'text', box: [.047, .05, .41, .9], st: { onTrame: true } }, { type: 'text', box: [.54, .05, .42, .9], st: { onTrame: true } }] },
  { k: 'seyes', bg: 'seyes', w: [{ type: 'text', box: [.047, .05, .41, .9], st: { onTrame: true } }, { type: 'text', box: [.54, .05, .42, .9], st: { onTrame: true } }] },
  { k: 'blank', bg: 'blanc', w: [] },
  { k: 'summary', bg: 'lignes', w: [{ type: 'text', box: [.047, .05, .41, .9], st: { onTrame: true } }, { type: 'image', box: [.54, .05, .42, .5] }] },
  { k: 'vocab', bg: 'carreaux', w: [{ type: 'flash', box: [.04, .05, .42, .6] }, { type: 'text', box: [.54, .05, .42, .9], st: { onTrame: true } }] },
  { k: 'mind', bg: 'points', w: [{ type: 'mind', box: [.03, .04, .94, .92] }] },
  { k: 'draw', bg: 'blanc', w: [{ type: 'draw', box: [.03, .04, .94, .92] }] },
  { k: 'project', bg: 'lignes', w: [{ type: 'text', box: [.047, .05, .41, .9], st: { onTrame: true } }, { type: 'image', box: [.54, .05, .42, .42] }, { type: 'timer', box: [.54, .52, .24, .4] }] }
];
const tplOk = () => !!(A.addPage && A.addPage.length >= 2) || !!A.pageTemplates;
const TBG = ['lignes', 'carreaux', 'seyes', 'points', 'blanc'];
const myTpls = () => ((A.state && A.state.templates) || []).filter(x => x && Array.isArray(x.widgets)).map(x => ({ id: x.id, name: x.name, bg: x.bg, bgImg: x.bgImg, book: !!x.book, mine: true,
  w: x.widgets.filter(z => Array.isArray(z)).map(([type, a, b, c, d, st]) => ({ type, box: [a, b, c, d], st })) }));
const tplName = x => x.mine ? x.name : t('tpl_' + x.k);
/* Aperçu automatique : un bloc par outil, à sa place, couleur de sa famille + son icône */
const CATC = A.CAT_COLOR || { clock: 'pink', timer: 'pink', stopwatch: 'pink', pomodoro: 'pink', countdown: 'pink', schedule: 'pink', roster: 'gruen', random: 'gruen', groups: 'gruen', seats: 'gruen', homework: 'gruen', plan: 'gruen',
  exo: 'gelb', flash: 'gelb', goose: 'gelb', dice: 'gelb', poll: 'gelb', text: 'blau', mind: 'blau', image: 'blau', pdf: 'blau', embed: 'blau', work: 'orange', light: 'orange', rec: 'orange', calc: 'orange', draw: 'orange', sticker: 'gelb' };
const PCOL = ['gelb', 'blau', 'gruen', 'pink', 'orange', 'rot', 'gris1', 'gris2', 'blanc'];
function wIcon(type) { const W = (A.WIDGETS || {})[type]; if (!W) return ''; return W.icon ? (A.ICON(W.icon) || '') : `<b class="twg">${esc(W.glyph || '')}</b>`; }
function miniPrev(bg, list) {
  const pc = v => Math.max(0, Math.min(100, (+v || 0) * 100)).toFixed(1);
  return `<span class="chr-tplp bg-${TBG.includes(bg) ? bg : 'blanc'}">${list.slice(0, 16).map(w => { const tr = w.st && w.st.onTrame, c = PCOL.includes(w.color) ? w.color : w.st && PCOL.includes(w.st._color) ? w.st._color : (CATC[w.type] || 'gris1');
    return `<i class="tw${tr ? ' tw-trame' : ''}" style="left:${pc(w.box[0])}%;top:${pc(w.box[1])}%;width:${pc(w.box[2])}%;height:${pc(w.box[3])}%${tr ? '' : `;background:var(--d-${c})`}">${tr ? '' : `<span class="twi">${wIcon(w.type)}</span>`}</i>`; }).join('')}</span>`;
}
function pagePrev(p) {
  const bd = document.querySelector('.board'), rb = bd ? bd.getBoundingClientRect() : { width: 1400, height: 800 };
  const W = p.ref && p.ref.w > 50 ? p.ref.w : Math.max(600, rb.width), H = p.ref && p.ref.h > 50 ? p.ref.h : Math.max(400, rb.height);
  return miniPrev(p.bg, (p.widgets || []).map(w => ({ type: w.type, color: w.color, st: w.state, box: [w.x / W, w.y / H, w.w / W, w.h / H] })));
}
function tplCard(x) {
  return `<span class="chr-tplw"><button type="button" class="chr-tpl" data-tpl="${esc(x.mine ? x.id : x.k)}">
      ${miniPrev(x.bg, x.w)}<b>${esc(tplName(x))}</b></button>${x.mine ? `<button type="button" class="chr-tpl-x" data-tpldel="${esc(x.id)}" aria-label="${esc(t('del'))} ${esc(x.name)}">×</button>` : ''}</span>`;
}
// tplDlg(f) : nouvelle page ; tplDlg(f, pageId) : appliquer à une page existante
function tplDlg(f, pid) {
  const M = myTpls();
  const chN = !pid && pendChap && CH(f).find(c => c.id === pendChap), nP = chN ? pagesOf(f).filter(p => p.chap === chN.id).length : pagesOf(f).length;
  const sug = chN ? `${chN.name} · ${nP + 1}` : t('pageN', { n: nP + 1 });
  A.openDlg(`<h2>${esc(t(pid ? 'tplApply' : 'newPage'))}</h2>${pid ? '' : `<label class="field"><span>${esc(t('pgName'))}</span><input class="inp" id="tpN" maxlength="120" value="${esc(sug)}"></label>`}<p class="lbl-s">${esc(t('tplHint'))}</p>
    <h3 class="chr-tplh">${esc(t('tplBuiltin'))}</h3><div class="chr-tpls">${TPLS.map(tplCard).join('')}</div>
    <h3 class="chr-tplh">${esc(t('tplMine'))}</h3>${M.length ? `<div class="chr-tpls">${M.map(tplCard).join('')}</div>` : `<p class="lbl-s">${esc(t('tplMineEmpty'))}</p>`}
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button></div>`, body => {
    body.onclick = e => {
      const del = e.target.closest('[data-tpldel]');
      if (del) { const x = M.find(z => z.id === del.dataset.tpldel); if (!x) return;
        A.confirmBox(esc(t('tplDelQ', { n: x.name })), t('del')).then(ok => { if (ok) { A.state.templates = A.state.templates.filter(z => z.id !== x.id); A.save(); } tplDlg(f, pid); }); return; }
      const b = e.target.closest('[data-tpl]'); if (!b) return;
      const x = TPLS.find(z => z.k === b.dataset.tpl) || M.find(z => z.id === b.dataset.tpl); if (!x) return;
      const nm = !pid && $('#tpN', body) ? $('#tpN', body).value.trim().slice(0, 120) : '';
      A.closeDlg(); if (pid) applyTpl(f, pid, x); else openPage(f, null, x, nm);
    };
  }, true);
}
const tplWidgets = x => x.w.map(w => ({ type: w.type, box: w.box, state: JSON.parse(JSON.stringify(w.st || {})) }));
function applyTpl(f, pid, x) {
  if (!A.openSpace || !A.openSpace({ id: f.id, name: f.name })) return;
  const S = A.state, p = S.pages.find(q => q.id === pid); if (!p) return;
  const run = tools => {
    if (tools && x.w.length) {
      const id2 = A.addPage('', { bg: x.bg, book: x.book !== false, widgets: tplWidgets(x) }), j = S.pages.findIndex(q => q.id === id2);
      if (j >= 0) { const p2 = S.pages[j], r2 = p2.ref || { w: 1, h: 1 }, r = p.ref || r2, sx = r.w / r2.w, sy = r.h / r2.h;
        (p2.widgets || []).forEach(w => { w.x = Math.round(w.x * sx); w.y = Math.round(w.y * sy); w.w = Math.round(w.w * sx); w.h = Math.round(w.h * sy); });
        p.widgets = (p.widgets || []).concat(p2.widgets || []); if (!p.ref) p.ref = r2; S.pages.splice(j, 1); }
    }
    p.bg = x.bg === 'image' && !x.bgImg ? 'blanc' : (x.bg || 'blanc'); if (x.bg === 'image') p.bgImg = x.bgImg; p.book = x.book !== false;
    A.save(); A.goPage(pid); f.spaceUsed = true; save(); show(false);
  };
  if (!(p.widgets || []).length || !x.w.length) { run(true); return; }
  A.openDlg(`<h2>${esc(t('tplApply'))}</h2><p>${esc(t('tplApplyQ'))}</p><div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button>
    <button class="btn btn--ghost" data-r="0">${esc(t('tplBgOnly'))}</button><button class="btn" data-r="1">${esc(t('tplWithTools'))}</button></div>`, body => {
    body.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { A.closeDlg(); run(b.dataset.r === '1'); });
  });
}
function saveTpl(pid) {
  const S = A.state, p = S.pages.find(q => q.id === pid); if (!p) return;
  const bd = document.querySelector('.board'), rb = bd ? bd.getBoundingClientRect() : { width: 1400, height: 800 }, W = p.ref && p.ref.w > 50 ? p.ref.w : Math.max(600, rb.width), H = p.ref && p.ref.h > 50 ? p.ref.h : Math.max(400, rb.height);
  const reset = { random: { drawn: [], last: null }, timer: { endAt: null }, stopwatch: { start: null, acc: 0, laps: [] }, pomodoro: { endAt: null }, flash: { pos: 0, known: [], flipped: false } };
  nameDlg(t('tplSave'), p.name || '', n => {
    const widgets = (p.widgets || []).map(w => [w.type, +(w.x / W).toFixed(3), +(w.y / H).toFixed(3), +(w.w / W).toFixed(3), +(w.h / H).toFixed(3), Object.assign(JSON.parse(JSON.stringify(w.state || {})), reset[w.type] || {})]);
    S.templates = S.templates || []; S.templates.push({ id: A.uid(), name: n, bg: p.bg, bgImg: p.bg === 'image' ? p.bgImg : undefined, book: p.book || undefined, widgets, created: Date.now() });
    A.save(); render();
  });
}
function pageMenu(f, pid) {
  A.openDlg(`<h2>${esc(t('pMenu'))}</h2><div class="chr-pmenu"><button class="btn btn--ghost" data-m="move">${esc(t('chapMove'))}</button><button class="btn btn--ghost" data-m="tags">🏷 ${esc(t('tagsLbl'))}</button>${tplOk() ? `<button class="btn btn--ghost" data-m="apply">${esc(t('tplApply'))}</button><button class="btn btn--ghost" data-m="save">${esc(t('tplSave'))}</button>` : ''}</div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('close'))}</button></div>`, body => {
    body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { A.closeDlg(); if (b.dataset.m === 'move') moveDlg(f, pid); else if (b.dataset.m === 'tags') tagsDlg(f, pid); else if (b.dataset.m === 'apply') tplDlg(f, pid); else saveTpl(pid); });
  });
}
function openPage(f, pageId, tpl, nm) {
  if (tpl && A.openSpace && A.openSpace({ id: f.id, name: f.name })) {
    const P = pagesOf(f), blankFirst = P.length === 1 && !(P[0].widgets || []).length && !f.spaceUsed;
    let id = null; try { id = A.addPage(nm || tplName(tpl), { bg: tpl.bg === 'image' ? 'blanc' : tpl.bg, book: tpl.book !== false, widgets: tplWidgets(tpl) }); } catch (e) { id = null; }
    if (id && blankFirst) { const S = A.state, i = S.pages.findIndex(p => p.id === P[0].id && !(p.widgets || []).length); if (i >= 0 && S.pages.length > 1) { S.pages.splice(i, 1); if (A.save) A.save(); } }
    if (id && pendChap) { setChap(f, id, pendChap); chOnly(pendChap); } pendChap = null;
    if (id) A.goPage(id); f.spaceUsed = true; save(); show(false); return;
  }
  if (!A.openSpace || !A.openSpace({ id: f.id, name: f.name })) return;
  if (pageId) A.goPage(pageId);
  else { const P = pagesOf(f); const blankFirst = P.length === 1 && !(P[0].widgets || []).length && !f.spaceUsed;
    if (!blankFirst) { const id = A.addPage(''); if (pendChap) { setChap(f, id, pendChap); chOnly(pendChap); } A.goPage(id); } else if (pendChap && P[0]) setChap(f, P[0].id, pendChap); pendChap = null; f.spaceUsed = true; save(); }
  show(false);
}
function folderDlg(f) {
  const isNew = !f;
  A.openDlg(`<h2>${esc(isNew ? t('addFolder').replace('+ ', '') : t('edit'))}</h2>
    <label class="field"><span>${esc(t('name'))}</span><input class="inp" id="cfName" maxlength="80" value="${esc(f ? f.name : '')}"></label>
    <div class="chr-f2"><label class="field"><span>${esc(t('fTeacher'))}</span><input class="inp" id="cfTeach" maxlength="60" value="${esc(f ? f.teacher || '' : '')}"></label><label class="field"><span>${esc(t('room'))}</span><input class="inp" id="cfRoom" maxlength="40" value="${esc(f ? f.room || '' : '')}"></label></div>
    <p class="lbl-s">${esc(t('icon'))}</p><div class="chr-icons">${ICONS.map(n => `<button type="button" class="chr-icb" data-ic="${n}" aria-pressed="${(f && f.icon || 'book-reading') === n}" aria-label="${n}">${ICO(n)}</button>`).join('')}</div>
    <p class="lbl-s">${esc(t('color'))}</p><div class="chr-colors">${COLORS.map(c => `<button type="button" class="chr-sw c-${c}" data-c="${c}" aria-pressed="${(f ? f.color : '') === c}" aria-label="${c}"></button>`).join('')}</div>
    <div class="row row--end">${isNew ? '' : `<button class="btn btn--ghost" id="cfDel">${esc(t('del'))}</button><button class="btn btn--ghost" id="cfArch">${esc(f.archived ? t('unarchive') : t('archive'))}</button>`}<button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="cfOk">${esc(t('save'))}</button></div>`, body => {
    let col = f ? f.color : '', ic = f ? f.icon || 'book-reading' : 'book-reading';
    body.querySelectorAll('[data-ic]').forEach(x => x.onclick = () => { ic = x.dataset.ic; body.querySelectorAll('[data-ic]').forEach(y => y.setAttribute('aria-pressed', y === x)); });
    body.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { col = x.dataset.c; body.querySelectorAll('[data-c]').forEach(y => y.setAttribute('aria-pressed', y === x)); });
    if (!isNew) $('#cfArch', body).onclick = () => { f.archived = !f.archived; save(); A.closeDlg(); if (f.archived) go({ v: 'home' }); else render(); };
    if (!isNew) $('#cfDel', body).onclick = () => A.confirmBox(esc(t('delQ', { n: f.name })), t('del')).then(ok => { if (!ok) return;
      D.folders = D.folders.filter(x => x !== f); D.tts.forEach(tt => tt.blocks.forEach(b => { if (b.folder === f.id) b.folder = ''; })); save(); go({ v: 'home' }); });
    $('#cfOk', body).onclick = () => { const n = $('#cfName', body).value.trim(); if (!n) return;
      const te = $('#cfTeach', body).value.trim().slice(0, 60), ro = $('#cfRoom', body).value.trim().slice(0, 40);
      if (isNew) { const nf = newFolder(n); if (col) nf.color = col; nf.icon = ic; nf.teacher = te; nf.room = ro; save(); A.closeDlg(); go({ v: 'folder', id: nf.id }); }
      else { f.name = n; if (col) f.color = col; f.icon = ic; f.teacher = te; f.room = ro; save(); A.closeDlg(); render(); } };
    $('#cfName', body).focus();
  });
}
function profAddDlg(f) { // importer un fichier du prof dans cette matière, ou y ranger une leçon déjà reçue
  const free = seqCourses().filter(c => !f.seqs.includes(c.id));
  A.openDlg(`<h2>${esc(t('profAddT'))}</h2><p class="chr-hint">${esc(t('profAddHint'))}</p>
    <div class="chr-col"><label class="btn" ${A.receiveFile ? '' : 'hidden'}>${esc(t('importFile'))}<input type="file" accept=".didac,.json,application/json" hidden id="paFile"></label>
    ${free.map(c => `<button type="button" class="btn btn--ghost" data-pa="${esc(c.id)}">${esc(seqName(c))} · ${esc(t('linkSeq'))}</button>`).join('')}</div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button></div>`, body => {
    body.querySelectorAll('[data-pa]').forEach(b => b.onclick = () => { if (!f.seqs.includes(b.dataset.pa)) f.seqs.push(b.dataset.pa); chOnly('seq:' + b.dataset.pa); save(); A.closeDlg(); render(); });
    const fi = $('#paFile', body); if (fi) fi.onchange = () => { const fl = fi.files[0]; fi.value = ''; A.closeDlg(); importFile(fl); };
  });
}
function nameDlg(title, val, done) {
  A.openDlg(`<h2>${esc(title)}</h2><label class="field"><span>${esc(t('name'))}</span><input class="inp" id="cnN" maxlength="80" value="${esc(val)}"></label>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="cnOk">${esc(t('save'))}</button></div>`, body => {
    const ok = () => { const v = $('#cnN', body).value.trim(); if (v) { A.closeDlg(); done(v); } };
    $('#cnOk', body).onclick = ok; $('#cnN', body).onkeydown = e => { if (e.key === 'Enter') ok(); }; $('#cnN', body).focus();
  });
}
const splitLine = l => { const m = l.match(/^(.*?)\s*(?:;|\t|\|)\s*(.*)$/); return m ? [m[1].trim(), m[2].trim()] : [l.trim(), '']; };
function importDlg(f) {
  const L = (A.state && A.state.lists) || [];
  if (!L.length) { A.openDlg(`<h2>${esc(t('importSeq'))}</h2><p>${esc(t('importNone'))}</p><div class="row row--end"><button class="btn" data-act="closeDlg">${esc(t('ok'))}</button></div>`); return; }
  A.openDlg(`<h2>${esc(t('importSeq'))}</h2><div class="chr-col">${L.map(l => `<button class="btn btn--ghost" data-l="${esc(l.id)}">${esc(l.name)} (${String(l.text || '').split('\n').filter(x => x.trim()).length})</button>`).join('')}</div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button></div>`, body => {
    body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => {
      const l = L.find(x => x.id === b.dataset.l); if (!l) return;
      const imgs = A.cleanImgs ? A.cleanImgs(l.imgs) : [];
      const cards = String(l.text || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 2000).map(x => { const [q, a] = splitLine(x); const im = imgs.find(i => i.k === q);
        return { id: uid(), q: q.slice(0, 400), a: a.slice(0, 400), img: im ? { src: im.src, by: im.by, lic: im.lic, link: im.link, from: im.from } : null, box: 0, due: '' }; });
      f.decks.push({ id: uid(), name: String(l.name || '?').slice(0, 80), cards }); save(); A.closeDlg(); render(); if (A.toast) A.toast(esc(t('imported', { n: cards.length })));
    });
  });
}

/* --- Paquet de flashcards --- */
function vDeck() {
  const f = folder(view.id), k = f && f.decks.find(x => x.id === view.deck); if (!k) { go({ v: 'folder', id: view.id }); return; }
  const n = k.cards.filter(isDue).length;
  root.innerHTML = shell(`<header class="chr-fh c-${f.color}"><h1>${esc(k.name)}</h1><div class="chr-row">
      <button type="button" class="btn btn--ghost btn--s" data-act="dRen">${esc(t('rename'))}</button><button type="button" class="btn btn--ghost btn--s" data-act="dDel">${esc(t('del'))}</button></div></header>
    <div class="chr-row"><button type="button" class="btn" data-act="play" ${n ? '' : 'disabled'}>${esc(t('review', { n }))}</button><button type="button" class="btn btn--ghost" data-act="playAll" ${k.cards.length ? '' : 'disabled'}>${esc(t('reviewAll'))}</button>
      <button type="button" class="btn btn--ghost" data-act="addCard">${esc(t('addCard'))}</button></div>
    ${k.cards.length ? `<ul class="chr-cards">${k.cards.map(c => `<li><button type="button" class="chr-cardrow" data-card="${esc(c.id)}">${c.img ? `<img src="${esc(c.img.src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="chr-noimg"></span>'}<b>${esc(c.q)}</b><span>${esc(c.a)}</span><small>${'●'.repeat(c.box)}${'○'.repeat(5 - c.box)}</small></button></li>`).join('')}</ul>` : `<p class="chr-muted">${esc(t('noCards'))}</p>`}`, f.name);
  wire();
}
function cardDlg(k, c, draft) {
  const isNew = !c; const v = draft || { q: c ? c.q : '', a: c ? c.a : '', img: c ? c.img : null };
  A.openDlg(`<h2>${esc(t(isNew ? 'addCard' : 'edit').replace('+ ', ''))}</h2>
    <label class="field"><span>${esc(t('front'))}</span><input class="inp" id="ccQ" maxlength="400" value="${esc(v.q)}"></label>
    <label class="field"><span>${esc(t('backS'))}</span><input class="inp" id="ccA" maxlength="400" value="${esc(v.a)}"></label>
    <div class="chr-imgbox">${v.img ? `<img src="${esc(v.img.src)}" alt="" referrerpolicy="no-referrer"><small>${esc([v.img.by, v.img.lic].filter(Boolean).join(' · '))}</small>` : ''}
      <div class="chr-row">${A.imgPicker ? `<button type="button" class="btn btn--ghost btn--s" id="ccImg">${esc(t('addImg'))}</button>` : ''}${v.img ? `<button type="button" class="btn btn--ghost btn--s" id="ccNoImg">${esc(t('delImg'))}</button>` : ''}</div></div>
    <div class="row row--end">${isNew ? '' : `<button class="btn btn--ghost" id="ccDel">${esc(t('del'))}</button>`}<button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="ccOk">${esc(t('save'))}</button>${isNew ? `<button class="btn" id="ccNext">${esc(t('save'))} +</button>` : ''}</div>`, body => {
    const cur = () => ({ q: $('#ccQ', body).value.trim(), a: $('#ccA', body).value.trim(), img: v.img });
    const store = () => { const x = cur(); if (!x.q) { $('#ccQ', body).focus(); return false; }
      if (isNew) k.cards.push({ id: uid(), q: x.q, a: x.a, img: x.img, box: 0, due: '' }); else Object.assign(c, { q: x.q, a: x.a, img: x.img }); save(); return true; };
    if (A.imgPicker) $('#ccImg', body).onclick = () => { const x = cur(); A.imgPicker(x.a || x.q, im => { x.img = im; cardDlg(k, c, x); }, () => cardDlg(k, c, x)); };
    if (v.img) $('#ccNoImg', body).onclick = () => { const x = cur(); x.img = null; cardDlg(k, c, x); };
    if (!isNew) $('#ccDel', body).onclick = () => { k.cards = k.cards.filter(x => x !== c); save(); A.closeDlg(); render(); };
    $('#ccOk', body).onclick = () => { if (store()) { A.closeDlg(); render(); } };
    if (isNew) $('#ccNext', body).onclick = () => { if (store()) { render(); cardDlg(k, null); } };
    $('#ccQ', body).focus();
  });
}

/* --- Révision (boîtes de Leitner) --- */
let P = null;
function startPlay(k, all) { const L = (all ? k.cards : k.cards.filter(isDue)).map(c => c.id); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  P = { q: L, flipped: false, done: 0 }; go({ v: 'play', id: view.id, deck: k.id }); }
function vPlay() {
  const f = folder(view.id), k = f && f.decks.find(x => x.id === view.deck); if (!k || !P) { go({ v: 'deck', id: view.id, deck: view.deck }); return; }
  const c = k.cards.find(x => x.id === P.q[0]);
  const sideLbl = { a: t('sideA'), q: t('sideQ'), off: t('sideOff') }[D.imgSide];
  if (!c) { root.innerHTML = shell(`<div class="chr-play"><div class="chr-fc is-done"><b>🏆 ${esc(t('done'))}</b></div><div class="chr-row"><button type="button" class="btn" data-back="1">${esc(t('back'))}</button></div></div>`, k.name); wire(); return; }
  const front = D.reverse ? c.a : c.q, back = D.reverse ? c.q : c.a, side = P.flipped ? 'a' : 'q';
  const im = c.img && D.imgSide === side ? `<figure class="chr-fimg"><img src="${esc(c.img.src)}" alt="" referrerpolicy="no-referrer">${c.img.by || c.img.lic ? `<figcaption>${esc([c.img.by, c.img.lic].filter(Boolean).join(' · '))}</figcaption>` : ''}</figure>` : '';
  root.innerHTML = shell(`<div class="chr-play">
    <div class="chr-row chr-pbar"><span class="chr-muted">${esc(t('left', { n: P.q.length }))}</span><span class="chr-sp"></span>
      <label class="chk"><input type="checkbox" id="chRev" ${D.reverse ? 'checked' : ''}> ${esc(t('reverse'))}</label>
      <button type="button" class="btn btn--ghost btn--s" data-act="imgSide">${esc(t('imgSide', { s: sideLbl }))}</button></div>
    <button type="button" class="chr-fc ${P.flipped ? 'is-back' : ''}" data-act="flip">${im}<span class="chr-fct">${esc(P.flipped ? back : front)}</span>${P.flipped ? `<small class="chr-muted">${esc(front)}</small>` : ''}</button>
    <div class="chr-row chr-pbtn">${P.flipped ? `<button type="button" class="btn btn--ghost" data-act="again">✗ ${esc(t('again'))}</button><button type="button" class="btn" data-act="knew">✓ ${esc(t('knew'))}</button>`
      : `<button type="button" class="btn" data-act="flip">${esc(t('flip'))}</button>`}</div></div>`, k.name);
  wire();
  $('#chRev', root).onchange = e => { D.reverse = e.target.checked; P.flipped = false; save(); render(); };
}
function answer(k, ok) {
  const c = k.cards.find(x => x.id === P.q[0]); if (!c) return;
  if (ok) { c.box = Math.min(5, c.box + 1); c.due = iso(addDays(new Date(), BOXES[c.box])); P.q.shift(); }
  else { c.box = 0; c.due = iso(new Date()); P.q.push(P.q.shift()); }
  P.flipped = false; save(); render();
}

/* --- Calculatrice (celle du tableau, historique gardé dans le cahier) --- */
function calcDlg() {
  if (!A.mountCalc) return;
  if (!D.calc || typeof D.calc !== 'object') D.calc = { expr: '', hist: [], deg: true };
  A.openDlg(`<h2>${esc(A.T('w_calc'))}</h2><div class="chr-calc" id="chCalc"></div><div class="row row--end"><button class="btn" data-act="closeDlg">${esc(t('close'))}</button></div>`, body => {
    A.mountCalc($('#chCalc', body), D.calc, save); const ci = $('.sc-in', body); if (ci) setTimeout(() => ci.focus(), 30);
  }, true);
}

/* --- Connexion, réglages, sauvegarde --- */
function renderLock() {
  if (booting) { root.innerHTML = ''; return; }
  root.innerHTML = `<div class="chr-in"><header class="chr-hello"><h1>${esc(t('hello'))}</h1><p>${esc(t('loginSub'))}</p></header>
    <div class="chr-login">
      <form class="chr-card chr-lcol" id="clF"><h2 class="chr-h2">🔑 ${esc(t('haveT'))}</h2>
        <label class="field"><span>${esc(t('haveHint'))}</span><input class="inp" type="password" id="clP" autocomplete="current-password"></label>
        <p class="chr-err" id="clE" role="alert"></p><div class="row"><button class="btn" id="clGo">${esc(t('unlock'))}</button><button type="button" class="chr-link" id="clForgot">${esc(t('forgot'))}</button></div></form>
      <form class="chr-card chr-lcol" id="cnF"><h2 class="chr-h2">✨ ${esc(t('createT'))}</h2><p class="lbl-s">${esc(t('createHint'))}</p>
        <label class="field"><span>${esc(t('pw'))}</span><input class="inp" type="password" id="cn1" autocomplete="new-password"></label>
        <label class="field"><span>${esc(t('pw2'))}</span><input class="inp" type="password" id="cn2" autocomplete="new-password"></label>
        <p class="chr-err" id="cnE" role="alert"></p><div class="row"><button class="btn">${esc(t('createBtn'))}</button></div></form>
    </div>
    <div class="row chr-lfoot"><label class="chr-link">${esc(t('restoreLogin'))}<input type="file" accept=".json,application/json" hidden id="clR"></label>${raw() && raw().plain ? '' : `<button type="button" class="chr-link" id="clNo">${esc(t('noPw'))}</button>`}</div>
    <p class="chr-muted chr-priv">${esc(t('privacy'))}</p></div>`;
  $('#clF', root).onsubmit = async e => { e.preventDefault(); const v = $('#clP', root).value; if (!v) return;
    const bt = $('#clGo', root); bt.disabled = true; $('#clE', root).textContent = t('checking');
    const how = await unlockWith(v); bt.disabled = false;
    if (!how) { $('#clE', root).textContent = t('pwWrong2'); return; }
    view = { v: 'home' }; render(); if (how === 'rc') pwDlg(null, true); if (how === 'legacy') codeDlg(lastCode); };
  $('#cnF', root).onsubmit = async e => { e.preventDefault(); const a = $('#cn1', root).value, b = $('#cn2', root).value;
    if (a.length < 6) { $('#cnE', root).textContent = t('pwShort'); return; } if (a !== b) { $('#cnE', root).textContent = t('pwDiff'); return; }
    const code = await createProf(a, null); view = { v: 'home' }; render(); codeDlg(code); };
  $('#clForgot', root).onclick = () => A.openDlg(`<h2>${esc(t('forgot'))}</h2><p>${esc(t('forgotT2'))}</p><div class="row row--end"><button class="btn" data-act="closeDlg">${esc(t('close'))}</button></div>`);
  $('#clR', root).onchange = e => restoreFile(e.target.files[0]);
  const no = $('#clNo', root); if (no) no.onclick = async () => { D = clean(null); locked = false; await persist(); render(); };
  setTimeout(() => { const p = $('#clP', root); if (p) p.focus(); }, 50);
}
let lastCode = '';
function codeDlg(code) {
  if (!code) return;
  A.openDlg(`<h2>${esc(t('rcT'))}</h2><p>${esc(t('rcHint'))}</p><p class="chr-code">${esc(code)}</p>
    <label class="chk"><input type="checkbox" id="rcOkC"> ${esc(t('rcCheck'))}</label>
    <div class="row row--end"><button class="btn btn--ghost" id="rcCp">${esc(t('rcCopy'))}</button><button class="btn btn--ghost" id="rcPr">${esc(t('rcPrint'))}</button><button class="btn" id="rcGo" disabled>${esc(t('rcDone'))}</button></div>`, body => {
    $('#rcOkC', body).onchange = e => { $('#rcGo', body).disabled = !e.target.checked; };
    $('#rcGo', body).onclick = () => A.closeDlg();
    $('#rcCp', body).onclick = () => { try { navigator.clipboard.writeText(code); if (A.toast) A.toast(esc(t('rcCopied'))); } catch (e) { } };
    $('#rcPr', body).onclick = () => { const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0'; document.body.appendChild(f);
      f.contentDocument.write(`<!doctype html><meta charset="utf-8"><title>${esc(t('rcT'))}</title><body style="font:16px Verdana,sans-serif;padding:24px"><div style="border:2px dashed #000;padding:18px 22px;max-width:420px">
        <p style="margin:0 0 6px;font-weight:700">${esc(t('title'))} · ${esc(t('rcT'))}</p><p style="font:700 24px monospace;letter-spacing:2px;margin:10px 0">${esc(code)}</p>
        <p style="margin:18px 0 0">${esc(t('rcName'))} : ________________________</p></div></body>`); f.contentDocument.close();
      setTimeout(() => { f.contentWindow.print(); setTimeout(() => f.remove(), 1000); }, 100); };
  });
}
function logoutDlg() {
  if (prof) { logout(); return; }
  A.openDlg(`<h2>${esc(t('logout'))}</h2><p>${esc(t('logoutNoPwQ'))}</p>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="loPw">${esc(t('pwSet'))}</button></div>`, body => {
    $('#loPw', body).onclick = () => { A.closeDlg(); pwDlg(() => logout()); };
  });
}
function pwDlg(done, afterRc) { // créer (cahier sans mot de passe) ou changer le mot de passe
  A.openDlg(`<h2>${esc(t(prof ? 'pwChange' : 'pwSet'))}</h2><p class="lbl-s">${esc(t(afterRc ? 'rcUsed' : 'pwHint'))}</p>
    <label class="field"><span>${esc(t('pw'))}</span><input class="inp" type="password" id="cp1" autocomplete="new-password"></label>
    <label class="field"><span>${esc(t('pw2'))}</span><input class="inp" type="password" id="cp2" autocomplete="new-password"></label><p class="chr-err" id="cpE" role="alert"></p>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('cancel'))}</button><button class="btn" id="cpOk">${esc(t('save'))}</button></div>`, body => {
    $('#cpOk', body).onclick = async () => { const a = $('#cp1', body).value, b = $('#cp2', body).value;
      if (a.length < 6) { $('#cpE', body).textContent = t('pwShort'); return; } if (a !== b) { $('#cpE', body).textContent = t('pwDiff'); return; }
      $('#cpOk', body).disabled = true;
      if (prof) { wraps = Object.assign({}, wraps, { pw: await wrapK(a) }); await persist(); A.closeDlg(); if (A.toast) A.toast(esc(t('pwSaved'))); done && done(); return; }
      const code = await createProf(a, D); try { localStorage.removeItem(KEY); } catch (e) { } A.closeDlg(); render(); codeDlg(code);
      if (done) { const w = () => { if (!$('#dlg').open) { done(); } else setTimeout(w, 400); }; setTimeout(w, 400); } };
    $('#cp1', body).focus();
  });
}
async function backupRec() { if (prof && K) return seal(Object.assign({}, D, { vault: heldVault || snapVault() })); return { v: 1, plain: D }; }
function settingsDlg() {
  A.openDlg(`<h2>${esc(t('settings'))}</h2>${langBar()}<p class="lbl-s">${esc(t('privacy'))}</p>
    <div class="chr-col"><button class="btn btn--ghost" id="csPw">${esc(t(prof ? 'pwChange' : 'pwSet'))}</button>${prof ? `<button class="btn btn--ghost" id="csRc">${esc(t('rcNew'))}</button>` : ''}</div>
    <p class="lbl-s">${esc(t('backupHint'))}</p>
    <div class="row"><button class="btn" id="csB">${esc(t('backup'))}</button><label class="btn btn--ghost">${esc(t('restore'))}<input type="file" accept=".json,application/json" hidden id="csR"></label></div>
    <div class="row"><button class="btn btn--ghost" id="csDel">${esc(t('delBook'))}</button></div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${esc(t('close'))}</button></div>`, body => {
    $('#csPw', body).onclick = () => pwDlg(render);
    body.querySelectorAll('[data-lang2]').forEach(b => b.onclick = () => { setLang2(b.dataset.lang2); A.closeDlg(); });
    if (prof) $('#csRc', body).onclick = () => A.confirmBox(esc(t('rcNewQ')), t('rcNew')).then(async ok => { if (!ok) return; const code = genCode(); wraps = Object.assign({}, wraps, { rc: await wrapK(code) }); await persist(); codeDlg(code); });
    $('#csB', body).onclick = async () => { const rec = await backupRec();
      A.download(`mon-cahier-didac-${iso(new Date())}.json`, JSON.stringify(Object.assign({ app: 'didac-cahier', saved: new Date().toISOString() }, rec))); };
    $('#csR', body).onchange = e => restoreFile(e.target.files[0]);
    $('#csDel', body).onclick = () => A.confirmBox(esc(t('delBookQ')), t('wipe')).then(ok => { if (!ok) return;
      const ids = D.folders.map(f => 'own-' + f.id); if (prof) try { localStorage.removeItem(PFX + prof); } catch (e) { } else try { localStorage.removeItem(KEY); } catch (e) { }
      const S = A.state;
      // fichiers locaux de ces pages (PDF, dictaphone, audio/vidéo) : la base IndexedDB est commune au site prof, on n'efface que ces ids
      if (S && A.mediaIds && A.mediaDel) try { const M = A.mediaIds(S.pages.filter(p => ids.includes(p.course))); if (M && M.length) Promise.resolve(A.mediaDel(M)).catch(() => { }); } catch (e) { }
      if (S) { S.pages = S.pages.filter(p => !ids.includes(p.course)); S.courses = S.courses.filter(c => !ids.includes(c.id)); if (prof) S.templates = []; if (!S.pages.length && A.addPage) A.addPage(''); S.current = 0; A.save(true); }
      try { sessionStorage.removeItem('student-space'); } catch (e) { } if (A.leaveSpace) A.leaveSpace(true);
      prof = null; K = null; Kraw = null; wraps = null; D = null; locked = true; setSess(); A.closeDlg(); render(); });
  });
}
function restoreFile(file) { // une sauvegarde protégée devient un cahier de cet appareil ; on l'ouvre ensuite avec son mot de passe
  if (!file) return;
  file.text().then(async txt => {
    let p; try { p = JSON.parse(txt); if (p.app !== 'didac-cahier') throw 0; } catch (e) { A.closeDlg(); A.openDlg('<h2>' + esc(t('badFile')) + '</h2><div class="row row--end"><button class="btn" data-act="closeDlg">OK</button></div>'); return; }
    if (p.v === 2 && p.wraps && p.wraps.pw && p.iv && p.ct) {
      const id = /^[\w-]{1,40}$/.test(p.id || '') && !readJ(PFX + p.id) ? p.id : uid();
      localStorage.setItem(PFX + id, JSON.stringify({ v: 2, id, wraps: { pw: p.wraps.pw, rc: p.wraps.rc }, iv: p.iv, ct: p.ct, imported: true }));
      A.closeDlg(); if (prof || D) await logout(); else render(); if (A.toast) A.toast(esc(t('restoredLogin'))); return;
    }
    if (p.plain) { const ok = await A.confirmBox(esc(t('restoreQ')), t('restore')); if (!ok) return;
      if (prof) await logout(); D = clean(p.plain); locked = false; await persist(); render(); if (A.toast) A.toast(esc(t('restored'))); return; }
    if (p.enc) { localStorage.setItem(KEY, JSON.stringify({ v: 1, enc: p.enc })); A.closeDlg(); if (prof || D) await logout(); else render(); if (A.toast) A.toast(esc(t('restoredLogin'))); }
  });
}

/* --- Ouvrir une séquence du prof (elle s'affiche sous le cahier, dans la page élève habituelle) --- */
function openSeq(id, pid) {
  try { if (pid) sessionStorage.setItem('cahier-page', pid); else sessionStorage.removeItem('cahier-page'); } catch (e) { }
  let cur = null; try { cur = sessionStorage.getItem('student-course'); } catch (e) { }
  if (cur === id && document.body.classList.contains('student') && !$('#stuNone')) { show(false); if (pid && A.goPage) { try { sessionStorage.removeItem('cahier-page'); } catch (e) { } A.goPage(pid); } return; }
  try { sessionStorage.removeItem('student-space'); sessionStorage.setItem('student-course', id); sessionStorage.setItem('cahier-skip', '1'); } catch (e) { }
  location.reload();
}

/* --- Clics --- */
async function importFile(file) {
  if (!file || !A.receiveFile) return;
  const fid = view.v === 'folder' ? view.id : null;
  const before = new Set(seqCourses().map(c => c.id));
  let id = null; try { id = await A.receiveFile(file); } catch (e) { id = null; }
  // le nouveau cours du prof est rangé dans le cahier ouvert
  const nw = id || (seqCourses().find(c => !before.has(c.id)) || {}).id;
  if (nw && fid) { const f = folder(fid); if (f && !f.seqs.includes(nw)) { f.seqs.push(nw); if (!D.seen.includes(nw)) D.seen.push(nw); chOnly('seq:' + nw); save(); } }
  if (nw && document.body.classList.contains('student') && !document.body.classList.contains('space')) show(false);
}
function wire() {
  root.onchange = e => { if (e.target.dataset && e.target.dataset.tdone) { const x = D && D.todo.find(z => z.id === e.target.dataset.tdone); if (x) { x.done = e.target.checked; save(); render(); } return; }
    if (e.target.dataset && e.target.dataset.role === 'impfile') { const f = e.target.files[0]; e.target.value = ''; importFile(f); }
    if (e.target.dataset && e.target.dataset.role === 'fimport') { const fl = e.target.files[0], f = view.id && folder(view.id); e.target.value = ''; if (!fl || !f) return; const c = ensureCrs(f); if (!c) return;
      Promise.resolve(A.openShareFile(fl, c.id)).catch(err => console.warn(err)).then(() => { f.spaceUsed = true; save(); show(true); }); } };
  root.oninput = e => { if (e.target.id === 'chQ') { SQ = e.target.value.slice(0, 120); searchRefresh(); } };
  root.onkeydown = e => { if (e.target.id === 'chQ') { if (e.key === 'Enter') { const f = root.querySelector('#chRes [data-rpage], #chRes [data-openchap], #chRes [data-sdeck], #chRes [data-todo], #chRes [data-snotes], #chRes [data-seq]'); if (f) { e.preventDefault(); f.click(); } }
      if (e.key === 'Escape' && (SQ || STAG)) { e.preventDefault(); SQ = ''; STAG = ''; e.target.value = ''; root.querySelectorAll('[data-stag]').forEach(b => b.setAttribute('aria-pressed', 'false')); searchRefresh(); } return; }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.edit) e.target.click(); };
  root.onclick = e => {
    if (!D) return; // écran de connexion : ses boutons ont leurs propres actions
    const x = e.target.closest('button, [data-edit], [data-folder]'); if (!x || !root.contains(x)) return;
    const d = x.dataset;
    if (d.go) { go({ v: d.go }); return; }
    if (d.lang2) { setLang2(d.lang2); return; }
    if (d.addat) { const [dy, sl] = d.addat.split('-').map(Number); blockDlg(null, { day: dy, slot: sl }); return; }
    if (d.dpick) { dayPick = +d.dpick; render(); return; }
    if (d.back) { if (view.v === 'play') { P = null; go({ v: 'deck', id: view.id, deck: view.deck }); } else if (view.v === 'deck') go({ v: 'folder', id: view.id, tab: 'cards' }); else go({ v: 'home' }); return; }
    if (d.seqpg) { const [ci, pi] = d.seqpg.split('|'); openSeq(ci, pi); return; }
    if (d.seq) { openSeq(d.seq); return; }
    if (d.stag !== undefined) { STAG = fold(STAG) === fold(d.stag) ? '' : d.stag; root.querySelectorAll('[data-stag]').forEach(b => b.setAttribute('aria-pressed', String(fold(b.dataset.stag) === fold(STAG)))); searchRefresh(); return; }
    if (d.sclear) { SQ = ''; STAG = ''; root.querySelectorAll('[data-stag]').forEach(b => b.setAttribute('aria-pressed', 'false')); const q = $('#chQ', root); if (q) { q.value = ''; q.focus(); } searchRefresh(); return; }
    if (d.sdeck) { const [fi, ki] = d.sdeck.split('|'); go({ v: 'deck', id: fi, deck: ki }); return; }
    if (d.snotes) { go({ v: 'folder', id: d.snotes, tab: 'notes' }); return; }
    if (d.edit) { const tt = ttAt(iso(weekStart)); if (d.kind === 'rdv') rdvDlg(D.rdv.find(r => r.id === d.edit)); else { const b = tt.blocks.find(b => b.id === d.edit) || D.tts.flatMap(z => z.blocks).find(b => b.id === d.edit); if (b) blockDlg(b); } return; }
    if (d.folder) { go({ v: 'folder', id: d.folder }); return; }
    if (d.csel) { chOnly(d.csel); view.tab = 'pages'; render(); return; }
    if (d.tab) { view.tab = d.tab; render(); return; }
    if (d.tnotes) { const on = !openNotes.has(d.tnotes); on ? openNotes.add(d.tnotes) : openNotes.delete(d.tnotes);
      root.querySelectorAll(`[data-tnotes="${CSS.escape(d.tnotes)}"]`).forEach(b => { b.setAttribute('aria-expanded', String(on)); const n = b.nextElementSibling; if (n) n.hidden = !on; }); return; }
    if (d.addtodo) { todoDlg(null, d.addtodo); return; }
    if (d.todo) { const x = D.todo.find(z => z.id === d.todo); if (x) todoDlg(x); return; }
    if (d.rpage) { const [fi, pi] = d.rpage.split('|'), ff = folder(fi); if (ff) openPage(ff, pi); return; }
    if (d.pmenu) { pageMenu(folder(view.id), d.pmenu); return; }
    if (d.chap) { const f = folder(view.id), id = d.chap; if (f) { const was = CH_OPEN.has(id); CH_OPEN.clear(); if (!was) CH_OPEN.add(id); render(); const el = root.querySelector(`[data-chap="${CSS.escape(id)}"]`); if (el && !was) el.scrollIntoView({ block: 'nearest' }); } return; }
    if (d.openchap) { const [fi, ci] = d.openchap.split('|'), ff = folder(fi), c = ff && CH(ff).find(x => x.id === ci); if (!c) return;
      chOnly(c.id); go({ v: 'folder', id: fi, tab: 'pages' }); const el = root.querySelector(`[data-chap="${CSS.escape(ci)}"]`); if (el) { el.scrollIntoView({ block: 'start' }); el.focus(); } return; }
    if (d.chapm) { chapMenu(folder(view.id), d.chapm); return; }
    if (d.chapnew) { const f = folder(view.id); if (!f) return; pendChap = d.chapnew; if (tplOk()) tplDlg(f); else openPage(f, null); return; }
    if (d.page) { openPage(folder(view.id), d.page); return; }
    if (d.deck) { go({ v: 'deck', id: view.id, deck: d.deck }); return; }
    if (d.card) { const k = folder(view.id).decks.find(z => z.id === view.deck); cardDlg(k, k.cards.find(c => c.id === d.card)); return; }
    if (d.unseq) { const f = folder(view.id); f.seqs = f.seqs.filter(s => s !== d.unseq); save(); render(); return; }
    if (d.agv) { agView = d.agv; render(); return; }
    if (d.agnav) { agMove(+d.agnav); render(); return; }
    if (d.agday) { agDay = d.agday; agView = 'day'; render(); return; }
    if (d.wk) { weekStart = d.wk === '0' ? monday(new Date()) : addDays(weekStart, 7 * +d.wk); render(); return; }
    const f = view.id && folder(view.id), k = f && f.decks.find(z => z.id === view.deck);
    switch (d.act) {
      case 'settings': settingsDlg(); break;
      case 'clearDone': D.todo = D.todo.filter(z => !z.done); save(); render(); break;
      case 'calc': calcDlg(); break;
      case 'lock': logoutDlg(); break;
      case 'addBlock': blockDlg(null); break;
      case 'addRdv': rdvDlg(null); break;
      case 'hol': holDlg(); break;
      case 'slots': slotsDlg(); break;
      case 'newTt': newTtDlg(); break;
      case 'addFolder': folderDlg(null); break;
      case 'fEdit': folderDlg(f); break;
      case 'fShare': { const c = ensureCrs(f); if (c) A.shareDlg(c.id, { ids: pagesOf(f).map(p => p.id), title: f.name }); break; }
      case 'newPage': pendChap = null; if (tplOk()) tplDlg(f); else openPage(f, null); break;
      case 'cAddChap': addChapDlg(f); break;
      case 'profAdd': profAddDlg(f); break;
      case 'exportPages': { if (!A.openSpace({ id: f.id, name: f.name })) break; const sp = spaceOf(f); show(false); if (sp) setTimeout(() => A.exportDlg(sp.courseId), 60); break; }
      case 'reviewDue': { const L = D.folders.filter(x => !x.archived && dueCount(x)); const ff = L[0]; if (!ff) break; const kk = ff.decks.find(z => z.cards.some(isDue)); view = { v: 'deck', id: ff.id, deck: kk.id }; startPlay(kk, false); break; }
      case 'fArch': f.archived = !f.archived; save(); render(); break;
      case 'fOpen': { const sel = [...CH_OPEN][0] || '';
        if (/^seq:/.test(sel) && f.seqs.includes(sel.slice(4))) { openSeq(sel.slice(4)); break; }
        const P = pagesOf(f), c = CH(f).find(x => x.id === sel), L = c ? P.filter(p => p.chap === c.id) : sel === LOOSE ? P.filter(p => !chapOf(f, p.id)) : P;
        if (!L.length && c) { pendChap = c.id; if (tplOk()) tplDlg(f); else openPage(f, null); break; }
        openPage(f, (L[0] || P[0] || {}).id || null); break; }
      case 'linkSeq': { const s = $('#chSeqSel', root).value; if (s && !f.seqs.includes(s)) f.seqs.push(s); save(); render(); break; }
      case 'addDeck': nameDlg(t('addDeck').replace('+ ', ''), '', n => { const nk = { id: uid(), name: n, cards: [] }; f.decks.push(nk); save(); go({ v: 'deck', id: f.id, deck: nk.id }); }); break;
      case 'importSeq': importDlg(f); break;
      case 'dRen': nameDlg(t('rename'), k.name, n => { k.name = n; save(); render(); }); break;
      case 'dDel': A.confirmBox(esc(t('delQ', { n: k.name })), t('del')).then(ok => { if (ok) { f.decks = f.decks.filter(z => z !== k); save(); go({ v: 'folder', id: f.id, tab: 'cards' }); } }); break;
      case 'addCard': cardDlg(k, null); break;
      case 'play': startPlay(k, false); break;
      case 'playAll': startPlay(k, true); break;
      case 'flip': P.flipped = !P.flipped; render(); break;
      case 'knew': answer(k, true); break;
      case 'again': answer(k, false); break;
      case 'imgSide': D.imgSide = { a: 'q', q: 'off', off: 'a' }[D.imgSide]; save(); render(); break;
    }
  };
}

/* ---------- Démarrage ---------- */
mount();
boot().catch(e => { console.warn('cahier', e); D = null; locked = true; }).then(() => { booting = false; render(); });
window.addEventListener('beforeunload', () => { if (saveT && D) { clearTimeout(saveT); if (!prof) try { localStorage.setItem(KEY, JSON.stringify({ v: 1, plain: D })); } catch (e) { } } });
window.addEventListener('storage', e => { if (e.key === KEY && !prof && D) { const r = raw(); if (r && r.plain) { D = clean(r.plain); render(); } } });
// Mon cahier = page d'accueil. Exceptions : une leçon que le cahier vient d'ouvrir (rechargement demandé par le cahier)
// et un lien de leçon du prof (?cours= ou #share=) ouvert pour la première fois ; ensuite ce lien ramène aussi au cahier.
let skip = false; try { skip = sessionStorage.getItem('cahier-skip') === '1'; sessionStorage.removeItem('cahier-skip'); } catch (e) { }
const E0 = String(window.DIDAC_ENTRY != null ? window.DIDAC_ENTRY : location.search + location.hash);
const link0 = (E0.match(/[?&]cours=([^&#]{1,80})/) || [])[1] || (/#share=/.test(E0) ? 'share:' + E0.length + ':' + E0.slice(-24) : '');
let firstLink = false;
if (link0) { try { const seen = JSON.parse(localStorage.getItem('didac-cahier-links') || '[]'); firstLink = !seen.includes(link0);
  if (firstLink) localStorage.setItem('didac-cahier-links', JSON.stringify(seen.concat(link0).slice(-200))); } catch (e) { firstLink = true; } }
show(!(skip || firstLink));
if (skip) { let pg0 = null; try { pg0 = sessionStorage.getItem('cahier-page'); sessionStorage.removeItem('cahier-page'); } catch (e) { } if (pg0 && A.goPage) setTimeout(() => { try { A.goPage(pg0); } catch (e) { } }, 0); }
window.addEventListener('hashchange', () => { if (/^#share=/.test(location.hash)) show(false); });
window.DidacCahier = { show, version: '0.1' };
})();
