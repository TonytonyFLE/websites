/* Français au quotidien – contenu (Lernziele Semesterprüfung FrE, 1er semestre 2026/27).
   Vocabulaire : n° | français | allemand. Variantes séparées par « / ». Ce qui est entre parenthèses est facultatif. */
(function (G) {
  'use strict';

  function pack(id, from, fr, de, rows) {
    return { id: id, src: 'n° ' + from + '–' + (from + rows.length - 1), from: from, to: from + rows.length - 1, fr: fr, de: de,
      words: rows.map(function (r, i) { return { n: from + i, fr: r[0], de: r[1] }; }) };
  }

  var VOCAB = [
    pack('v1', 1, 'Les vacances', 'Ferien und Reisen', [
      ['partir en voyage', 'verreisen'], ['un itinéraire', 'eine Route / Reiseroute'], ['faire ses valises', 'die Koffer packen'],
      ['un bureau de change', 'eine Wechselstube'], ['des formalités de douane', 'Zollformalitäten'], ['un dépliant touristique', 'ein touristischer Prospekt'],
      ['une trousse de toilette', 'ein Kulturbeutel'], ['un sac à dos', 'ein Rucksack'], ['prendre des photos', 'Fotos machen'],
      ['défaire ses bagages', 'sein Gepäck auspacken'], ['une chambre d’hôte', 'ein Gästezimmer / ein Bed & Breakfast'], ['une auberge de jeunesse', 'eine Jugendherberge'],
      ['pension complète', 'Vollpension'], ['demi-pension', 'Halbpension'], ['réserver une chambre', 'ein Zimmer reservieren'],
      ['verser des arrhes', 'eine Anzahlung leisten'], ['monter la tente', 'das Zelt aufbauen'], ['un sac de couchage', 'ein Schlafsack'],
      ['un terrain de camping', 'ein Campingplatz'], ['une colonie de vacances', 'ein Ferienlager'], ['faire du co-voiturage', 'eine Fahrgemeinschaft nutzen'],
      ['faire de l’auto-stop', 'per Anhalter fahren'], ['des congés payés', 'bezahlter Urlaub'], ['se reposer', 'sich ausruhen / sich erholen'],
      ['à la campagne', 'auf dem Land'], ['aux sports d’hiver', 'zum Wintersport'], ['une résidence secondaire', 'ein Zweitwohnsitz / Ferienhaus'],
      ['séjourner dans une ville', 'sich in einer Stadt aufhalten'], ['voyager à l’étranger', 'ins Ausland reisen'], ['faire un voyage organisé', 'eine Pauschalreise machen'],
      ['planter le parasol', 'den Sonnenschirm aufstellen'], ['mettre de la crème solaire', 'Sonnencreme auftragen'], ['prendre des bains de soleil', 'sich sonnen'],
      ['bronzer', 'braun werden / sich bräunen'], ['avoir un coup de soleil', 'einen Sonnenbrand bekommen'], ['aller se baigner', 'baden gehen'],
      ['faire de la planche à voile', 'windsurfen'], ['de hautes vagues', 'hohe Wellen'], ['une bouée', 'ein Schwimmreifen'],
      ['risquer de se noyer', 'Gefahr laufen zu ertrinken']]),
    pack('v41', 41, 'Raconter une histoire', 'Wörter zum Erzählen', [
      ['un jour', 'eines Tages'], ['ce jour-là', 'an jenem Tag'], ['d’abord', 'zuerst'],
      ['ensuite / puis', 'dann / danach'], ['soudain / tout à coup', 'plötzlich'], ['à ce moment-là', 'in diesem Moment'],
      ['pendant que', 'während'], ['le lendemain', 'am nächsten Tag'], ['la veille', 'am Vortag'],
      ['heureusement', 'zum Glück'], ['malheureusement', 'leider'], ['finalement', 'schliesslich'],
      ['être en train de faire qc', 'gerade dabei sein, etw. zu tun'], ['d’habitude', 'normalerweise / gewöhnlich'], ['chaque été', 'jeden Sommer']]),
    pack('v56', 56, 'Dire non', 'Die Verneinungen', [
      ['ne… pas du tout', 'überhaupt nicht'], ['ne… plus', 'nicht mehr'], ['ne… jamais', 'nie, niemals'],
      ['ne… pas encore', 'noch nicht'], ['ne… rien', 'nichts'], ['ne… personne', 'niemand'],
      ['ne… aucun(e)', 'kein(e) einzige(r/s)'], ['ne… nulle part', 'nirgends, nirgendwo'], ['ne… plus jamais', 'nie wieder'],
      ['quelque chose', 'etwas'], ['quelqu’un', 'jemand'], ['quelque part', 'irgendwo'],
      ['moi non plus', 'ich auch nicht'], ['Aucune idée !', 'Keine Ahnung!'], ['Jamais de la vie !', 'Niemals! Auf keinen Fall!']]),
    pack('v71', 71, 'Les écrans et la cause', 'Handy, Bildschirme, Gründe', [
      ['parce que', 'weil'], ['car', 'denn'], ['comme (au début)', 'da (am Satzanfang)'], ['puisque', 'da ja, weil ja'],
      ['à cause de', 'wegen (negativ)'], ['grâce à', 'dank'], ['Pourquoi ?', 'Warum?'], ['le portable', 'das Handy'],
      ['l’écran (m.)', 'der Bildschirm'], ['les réseaux sociaux', 'die sozialen Netzwerke'], ['une notification', 'eine Benachrichtigung'],
      ['se concentrer', 'sich konzentrieren'], ['s’ennuyer', 'sich langweilen'], ['relever un défi', 'eine Herausforderung annehmen'],
      ['regretter', 'bereuen']]),
    pack('v86', 86, 'Contes et Noël', 'Märchen und Weihnachten', [
      ['un conte', 'ein Märchen'], ['Il était une fois…', 'Es war einmal…'], ['le héros / l’héroïne', 'der Held / die Heldin'],
      ['le méchant', 'der Bösewicht'], ['un obstacle', 'ein Hindernis'], ['aider qn', 'jdm. helfen'],
      ['le but', 'das Ziel'], ['finalement', 'schliesslich'], ['le sapin', 'der Tannenbaum'], ['la crèche', 'die Krippe'],
      ['le réveillon', 'der Heiligabend (Festessen)'], ['la bûche de Noël', 'der Weihnachtsbaumstamm (Kuchen)'],
      ['emballer un cadeau', 'ein Geschenk einpacken'], ['une tempête de neige', 'ein Schneesturm'], ['fêter', 'feiern']])
  ];


  /* 1er quartal : pas de numéros dans les dossiers ; définition française + traduction allemande (DE_Q). */
  function dpack(id, fr, de, src, rows) {
    return { id: id, fr: fr, de: de, src: src, def: true,
      words: rows.map(function (r, i) { var n = id + '-' + (i + 1); return { n: n, fr: r[0], def: r[1], de: DE_Q[n] }; }) };
  }
  /* Traductions allemandes du 1er quartal (ajoutées 15.12.2026, à la demande de Tony) */
  var DE_Q = {
    'q1-1': 'stammen aus', 'q1-2': 'umziehen', 'q1-3': 'anspruchsvoll', 'q1-4': 'sich begeistern für', 'q1-5': 'trainieren',
    'q1-6': 'ehrenamtlich', 'q1-7': 'ein Workshop, ein Kurs', 'q1-8': 'wieder anfangen mit', 'q1-9': 'zugänglich, für alle offen',
    'q1-10': 'eine Schnupperstunde', 'q1-11': 'verlockend', 'q1-12': 'beherrschen', 'q1-13': 'gegenseitig', 'q1-14': 'abgemacht!',
    'q1-15': '(ein Niveau) erreichen',
    'q2-1': 'kompetent', 'q2-2': 'organisiert', 'q2-3': 'gewissenhaft, seriös', 'q2-4': 'gepflegt', 'q2-5': 'eingebildet, arrogant',
    'q2-6': 'empfindlich, schnell beleidigt', 'q2-7': 'zugänglich, offen', 'q2-8': 'zuverlässig', 'q2-9': 'selbstständig',
    'q2-10': 'solidarisch, hilfsbereit', 'q2-11': 'offen für Kritik', 'q2-12': 'Humor haben', 'q2-13': 'ehrgeizig',
    'q2-14': 'zurückhaltend, diskret', 'q2-15': 'aufmerksam, fürsorglich',
    'q8-1': 'eine Landschaft', 'q8-2': 'ein Hügel', 'q8-3': 'ein (grosser) Fluss, ein Strom', 'q8-4': 'ein Wald', 'q8-5': 'ein bewölkter Himmel',
    'q8-6': 'ein Gewitter', 'q8-7': 'der Nebel', 'q8-8': 'die Hitze', 'q8-9': 'die Kühle, die Frische', 'q8-10': 'ein Sonnenuntergang',
    'q8-11': 'eine Stimmung, eine Atmosphäre', 'q8-12': 'friedlich, ruhig', 'q8-13': 'belebt', 'q8-14': 'überfüllt', 'q8-15': 'dunkel'
  };
  var VOCAB_Q1 = [
    dpack('q1', 'Se présenter', 'Sich vorstellen', 'Dossier 1', [
      ['être originaire de', 'venir de, avoir ses racines dans'], ['déménager', 'changer de logement, de ville'],
      ['exigeant(e)', 'qui demande beaucoup d’efforts'], ['se passionner pour', 'être très intéressé par quelque chose'],
      ['s’entraîner', 'faire des exercices sportifs régulièrement'], ['bénévole', 'qui travaille sans être payé'],
      ['un atelier', 'une session de pratique en groupe'], ['se remettre à', 'recommencer une activité abandonnée'],
      ['accessible', 'facile d’accès, ouvert à tous'], ['une séance d’initiation', 'la première leçon pour débutants'],
      ['tentant(e)', 'qui donne envie'], ['maîtriser', 'connaître parfaitement, contrôler'],
      ['mutuellement', 'l’un envers l’autre, réciproquement'], ['marché conclu', 'c’est d’accord, deal !'],
      ['atteindre (un niveau)', 'arriver à, parvenir à']]),
    dpack('q2', 'Décrire une personne', 'Eine Person beschreiben', 'Dossier 2', [
      ['compétent(e)', 'qui sait bien faire son travail'], ['organisé(e)', 'qui planifie bien, méthodique'],
      ['sérieux / sérieuse', 'qui travaille avec application'], ['soigné(e)', 'propre, attentif à son apparence'],
      ['prétentieux / prétentieuse', 'qui se croit supérieur aux autres'], ['susceptible', 'qui se vexe facilement'],
      ['accessible', 'facile d’approche, ouvert aux autres'], ['fiable', 'sur qui on peut compter'],
      ['autonome', 'qui travaille seul, sans aide'], ['solidaire', 'qui soutient les autres'],
      ['ouvert(e) aux critiques', 'qui accepte les remarques'], ['avoir le sens de l’humour', 'savoir plaisanter, faire rire'],
      ['ambitieux / ambitieuse', 'qui veut réussir, progresser'], ['discret / discrète', 'qui ne se met pas en avant'],
      ['attentionné(e)', 'gentil et aux petits soins pour les autres']]),
    dpack('q8', 'Décrire un lieu et la météo', 'Orte und Wetter beschreiben', 'Dossier 8', [
      ['un paysage', 'une étendue de terrain qu’on peut voir (montagne, forêt, mer…)'], ['une colline', 'une hauteur arrondie, moins haute qu’une montagne'],
      ['un fleuve', 'un grand cours d’eau qui se jette dans la mer'], ['une forêt', 'une grande étendue couverte d’arbres'],
      ['un ciel nuageux', 'un ciel couvert de nuages'], ['un orage', 'une tempête avec tonnerre et éclairs'],
      ['le brouillard', 'une vapeur d’eau qui réduit la visibilité'], ['la chaleur', 'une température élevée, très chaud'],
      ['la fraîcheur', 'une sensation de froid agréable'], ['un coucher de soleil', 'le moment où le soleil disparaît à l’horizon'],
      ['une ambiance', 'une atmosphère, l’impression générale d’un lieu'], ['paisible', 'calme, tranquille'],
      ['animé(e)', 'plein de vie, d’activité'], ['bondé(e)', 'absolument plein, surchargé de monde'],
      ['sombre', 'peu éclairé, pas lumineux']])
  ];
  VOCAB = VOCAB_Q1.concat(VOCAB);

  /* Conjugaison : verbes des Lernziele, par temps (moteur ../conjugaison/conj.js). */
  var CONJ = {
    pres: { fr: 'Le présent', de: 'Das Präsens', letter: 'A', verbs: ['parler', 'finir', 'attendre', 'être', 'avoir', 'aller', 'faire', 'prendre', 'venir', 'pouvoir', 'vouloir', 'devoir', 'savoir', 'se lever', 'se reposer', 'manger', 'choisir', 'habiter'] },
    impf: { fr: 'L’imparfait', de: 'Das Imparfait', letter: 'C', verbs: ['être', 'avoir', 'faire', 'aller', 'jouer', 'finir', 'prendre', 'manger', 'commencer', 'habiter', 'aimer', 'pouvoir', 'vouloir', 'dormir', 'lire'] },
    pc: { fr: 'Le passé composé', de: 'Das Passé composé', letter: 'D', verbs: ['prendre', 'faire', 'voir', 'mettre', 'avoir', 'être', 'aller', 'partir', 'arriver', 'venir', 'rester', 'tomber', 'se reposer', 'se baigner', 'manger', 'finir', 'dire', 'écrire', 'lire', 'boire'] }
  };

  /* Exercices de grammaire.
     Type « mc » : o = options, a = index de la bonne réponse.
     Type « w » : réponse écrite, a = réponses acceptées.
     ex / exde = explication courte FR / DE. */
  var GRAM = {
    interro: { fr: 'Poser des questions', de: 'Fragen stellen', letter: 'B', items: [
      { q: '___ habites-tu ? – À Berne.', o: ['Où', 'Quand', 'Comment', 'Combien'], a: 0, ex: 'Où = le lieu.', exde: 'Où = wo (Ort).' },
      { q: '___ tu t’appelles ? – Léa.', o: ['Comment', 'Qui', 'Quel', 'Où'], a: 0, ex: 'Comment tu t’appelles ? = la question pour le nom.', exde: 'Comment tu t’appelles? = Wie heisst du?' },
      { q: '___ coûte ce t-shirt ? – 20 francs.', o: ['Combien', 'Comment', 'Quand', 'Pourquoi'], a: 0, ex: 'Combien = le prix ou la quantité.', exde: 'Combien = wie viel (Preis, Menge).' },
      { q: '___ tu pars en vacances ? – En juillet.', o: ['Quand', 'Où', 'Qui', 'Comment'], a: 0, ex: 'Quand = le moment.', exde: 'Quand = wann.' },
      { q: '___ tu ne viens pas ? – Parce que je suis malade.', o: ['Pourquoi', 'Comment', 'Quand', 'Où'], a: 0, ex: 'Pourquoi ? → Parce que…', exde: 'Pourquoi? (warum) → Parce que… (weil)' },
      { q: '___ est ton prof de français ? – Monsieur Dubois.', o: ['Qui', 'Que', 'Quel', 'Où'], a: 0, ex: 'Qui = une personne.', exde: 'Qui = wer (Person).' },
      { q: '___ âge as-tu ?', o: ['Quel', 'Quelle', 'Quels', 'Quelles'], a: 0, ex: 'âge est masculin singulier → quel.', exde: 'âge ist männlich Singular → quel.' },
      { q: '___ est ta couleur préférée ?', o: ['Quelle', 'Quel', 'Quels', 'Quelles'], a: 0, ex: 'couleur est féminin singulier → quelle.', exde: 'couleur ist weiblich Singular → quelle.' },
      { q: '___ sports est-ce que tu fais ?', o: ['Quels', 'Quel', 'Quelle', 'Quelles'], a: 0, ex: 'sports est masculin pluriel → quels.', exde: 'sports ist männlich Plural → quels.' },
      { q: '___ tu fais le week-end ? – Je joue au foot.', o: ['Qu’est-ce que', 'Qui est-ce que', 'Est-ce que', 'Où est-ce que'], a: 0, ex: 'Qu’est-ce que = quelle chose ?', exde: 'Qu’est-ce que = was?' },
      { q: 'Tu viens ce soir ? → avec « est-ce que »', w: 1, a: ['Est-ce que tu viens ce soir ?'], ex: 'Est-ce que + phrase normale.', exde: 'Est-ce que + normaler Satz.' },
      { q: 'Tu viens ce soir ? → avec l’inversion', w: 1, a: ['Viens-tu ce soir ?'], ex: 'Inversion : verbe-sujet avec un trait d’union.', exde: 'Inversion: Verb-Subjekt mit Bindestrich.' },
      { q: 'Vous parlez allemand ? → avec l’inversion', w: 1, a: ['Parlez-vous allemand ?'], ex: 'Verbe-sujet : Parlez-vous…', exde: 'Verb-Subjekt: Parlez-vous…' },
      { q: 'Il aime le chocolat ? → avec l’inversion', w: 1, a: ['Aime-t-il le chocolat ?'], ex: 'Entre deux voyelles, on ajoute -t- : aime-t-il.', exde: 'Zwischen zwei Vokalen kommt -t-: aime-t-il.' },
      { q: 'Elle habite à Berne ? → avec « est-ce que »', w: 1, a: ['Est-ce qu’elle habite à Berne ?'], ex: 'Devant une voyelle : est-ce qu’.', exde: 'Vor einem Vokal: est-ce qu’.' },
      { q: 'Où tu vas ? → avec l’inversion', w: 1, a: ['Où vas-tu ?'], ex: 'Mot interrogatif + verbe-sujet.', exde: 'Fragewort + Verb-Subjekt.' }
    ] },
    pcimp: { fr: 'Passé composé ou imparfait ?', de: 'Passé composé oder Imparfait?', letter: 'E', items: [
      { q: 'Quand j’étais petit, je ___ souvent au foot. (jouer)', o: ['jouais', 'ai joué'], a: 0, ex: '« souvent », une habitude → imparfait.', exde: '« souvent », Gewohnheit → Imparfait.' },
      { q: 'Un jour, je ___ un chat dans le jardin. (trouver)', o: ['trouvais', 'ai trouvé'], a: 1, ex: '« un jour », une action précise → passé composé.', exde: '« un jour », einmalige Handlung → Passé composé.' },
      { q: 'Il ___ beau quand nous sommes arrivés. (faire)', o: ['faisait', 'a fait'], a: 0, ex: 'La météo, le décor → imparfait.', exde: 'Wetter, Hintergrund → Imparfait.' },
      { q: 'Soudain, l’orage ___. (commencer)', o: ['commençait', 'a commencé'], a: 1, ex: '« soudain » → passé composé.', exde: '« soudain » (plötzlich) → Passé composé.' },
      { q: 'D’habitude, nous ___ à la plage l’après-midi. (aller)', o: ['allions', 'sommes allés'], a: 0, ex: '« d’habitude » → imparfait.', exde: '« d’habitude » (normalerweise) → Imparfait.' },
      { q: 'Le lendemain, nous ___ le train pour Paris. (prendre)', o: ['prenions', 'avons pris'], a: 1, ex: '« le lendemain », une action → passé composé.', exde: '« le lendemain », eine Handlung → Passé composé.' },
      { q: 'Pendant que je lisais, mon frère ___. (dormir)', o: ['dormait', 'a dormi'], a: 0, ex: '« pendant que » : deux actions en cours → imparfait.', exde: '« pendant que » (während): zwei laufende Handlungen → Imparfait.' },
      { q: 'J’étais en train de manger quand le téléphone ___. (sonner)', o: ['sonnait', 'a sonné'], a: 1, ex: 'Une action arrive au milieu d’une autre → passé composé.', exde: 'Eine Handlung unterbricht eine andere → Passé composé.' },
      { q: 'L’hôtel ___ grand et très beau. (être)', o: ['était', 'a été'], a: 0, ex: 'Une description → imparfait.', exde: 'Beschreibung → Imparfait.' },
      { q: 'Ce jour-là, Léa ___ son passeport. (oublier)', o: ['oubliait', 'a oublié'], a: 1, ex: '« ce jour-là » → passé composé.', exde: '« ce jour-là » (an jenem Tag) → Passé composé.' },
      { q: 'Chaque été, mes grands-parents nous ___. (inviter)', o: ['invitaient', 'ont invité'], a: 0, ex: '« chaque été », une habitude → imparfait.', exde: '« chaque été » (jeden Sommer) → Imparfait.' },
      { q: 'Tout à coup, j’___ un bruit bizarre. (entendre)', o: ['entendais', 'ai entendu'], a: 1, ex: '« tout à coup » → passé composé.', exde: '« tout à coup » (plötzlich) → Passé composé.' },
      { q: 'Il y ___ beaucoup de monde sur la plage. (avoir)', o: ['avait', 'a eu'], a: 0, ex: 'Le décor → imparfait.', exde: 'Hintergrund → Imparfait.' },
      { q: 'Finalement, nous ___ à l’hôtel à minuit. (rentrer)', o: ['rentrions', 'sommes rentrés'], a: 1, ex: '« finalement », la fin de l’histoire → passé composé.', exde: '« finalement » (schliesslich) → Passé composé.' },
      { q: 'Quand j’avais 8 ans, j’___ peur du noir. (avoir)', o: ['avais', 'ai eu'], a: 0, ex: 'Un souvenir, un état → imparfait.', exde: 'Erinnerung, Zustand → Imparfait.' },
      { q: 'Hier soir, j’___ un film avec mes amis. (regarder)', o: ['regardais', 'ai regardé'], a: 1, ex: '« hier soir », une action finie → passé composé.', exde: '« hier soir », abgeschlossene Handlung → Passé composé.' }
    ] },
    neg: { fr: 'La négation', de: 'Die Verneinung', letter: 'F', items: [
      { q: 'Je mange de la viande. (ne… jamais)', w: 1, a: ['Je ne mange jamais de viande.'], ex: 'Après la négation : de (pas « de la »).', exde: 'Nach der Verneinung: de (nicht « de la »).' },
      { q: 'Il a un portable. (ne… pas)', w: 1, a: ['Il n’a pas de portable.'], ex: 'un → de après la négation. ne → n’ devant une voyelle.', exde: 'un → de nach der Verneinung. ne → n’ vor Vokal.' },
      { q: 'Nous habitons à Berne. (ne… plus)', w: 1, a: ['Nous n’habitons plus à Berne.'], ex: 'ne + verbe + plus.', exde: 'ne + Verb + plus.' },
      { q: 'J’ai vu quelqu’un. (ne… personne)', w: 1, a: ['Je n’ai vu personne.'], ex: 'Au passé composé, « personne » va APRÈS le participe.', exde: 'Im Passé composé steht « personne » NACH dem Partizip.' },
      { q: 'Elle a mangé quelque chose. (ne… rien)', w: 1, a: ['Elle n’a rien mangé.'], ex: 'Au passé composé, « rien » va AVANT le participe.', exde: 'Im Passé composé steht « rien » VOR dem Partizip.' },
      { q: 'J’ai fini mes devoirs. (ne… pas encore)', w: 1, a: ['Je n’ai pas encore fini mes devoirs.'], ex: 'ne + avoir + pas encore + participe.', exde: 'ne + avoir + pas encore + Partizip.' },
      { q: 'Il va quelque part ce week-end. (ne… nulle part)', w: 1, a: ['Il ne va nulle part ce week-end.'], ex: 'quelque part ↔ nulle part.', exde: 'quelque part (irgendwo) ↔ nulle part (nirgends).' },
      { q: 'J’aime le sport. (ne… pas du tout)', w: 1, a: ['Je n’aime pas du tout le sport.'], ex: 'Avec aimer, on garde « le » : je n’aime pas le sport.', exde: 'Bei aimer bleibt « le »: je n’aime pas le sport.' },
      { q: 'Il a des amis à Berne. (ne… aucun)', w: 1, a: ['Il n’a aucun ami à Berne.'], ex: '« aucun » + nom au singulier.', exde: '« aucun » + Nomen im Singular.' },
      { q: 'Je fais ça. (ne… plus jamais)', w: 1, a: ['Je ne fais plus jamais ça.'], ex: 'ne + verbe + plus jamais.', exde: 'ne + Verb + plus jamais (nie wieder).' },
      { q: 'Nous sommes allés au cinéma. (ne… pas)', w: 1, a: ['Nous ne sommes pas allés au cinéma.'], ex: 'Au passé composé : ne + être/avoir + pas + participe.', exde: 'Im Passé composé: ne + être/avoir + pas + Partizip.' },
      { q: 'Elle se lève tôt. (ne… jamais)', w: 1, a: ['Elle ne se lève jamais tôt.'], ex: 'ne + pronom + verbe + jamais.', exde: 'ne + Pronomen + Verb + jamais.' },
      { q: '« Je n’aime pas les épinards. » – « ___ ! »', o: ['Moi non plus', 'Moi aussi', 'Moi si'], a: 0, ex: 'Être d’accord avec une phrase négative → moi non plus.', exde: 'Zustimmung zu einem verneinten Satz → moi non plus (ich auch nicht).' },
      { q: 'Tu veux manger des insectes ? – ___ !', o: ['Jamais de la vie', 'Aucune idée', 'Moi non plus'], a: 0, ex: 'Jamais de la vie = absolument pas.', exde: 'Jamais de la vie = auf keinen Fall.' },
      { q: 'Où sont mes clés ? – ___ !', o: ['Aucune idée', 'Jamais de la vie', 'Personne'], a: 0, ex: 'Aucune idée = je ne sais pas.', exde: 'Aucune idée = keine Ahnung.' },
      { q: 'Il n’y a ___ dans le frigo. Il est vide !', o: ['rien', 'personne', 'nulle part'], a: 0, ex: 'rien = aucune chose.', exde: 'rien = nichts.' },
      { q: 'Je cherche mon chat, mais je ne le trouve ___.', o: ['nulle part', 'personne', 'rien'], a: 0, ex: 'nulle part = aucun lieu.', exde: 'nulle part = nirgends.' },
      { q: 'Je n’ai pas ___ temps.', o: ['de', 'du', 'des'], a: 0, ex: 'Après la négation : de.', exde: 'Nach der Verneinung: de.' }
    ] },
    cause: { fr: 'La cause', de: 'Einen Grund angeben', letter: 'G', items: [
      { q: 'Je reste à la maison ___ je suis malade.', o: ['parce que', 'à cause de', 'grâce à'], a: 0, ex: 'parce que + phrase (sujet + verbe).', exde: 'parce que + Satz (Subjekt + Verb).' },
      { q: '___ il neigeait, nous sommes restés à la maison.', o: ['Comme', 'Parce que', 'Car'], a: 0, ex: 'Au début de la phrase → comme.', exde: 'Am Satzanfang → comme.' },
      { q: 'Le match est annulé ___ la pluie.', o: ['à cause de', 'grâce à', 'parce que'], a: 0, ex: 'à cause de + nom, pour une cause négative.', exde: 'à cause de + Nomen, negativer Grund.' },
      { q: 'J’ai réussi l’examen ___ mon prof.', o: ['grâce à', 'à cause de', 'car'], a: 0, ex: 'grâce à + nom, pour une cause positive.', exde: 'grâce à + Nomen, positiver Grund.' },
      { q: 'Je n’ai pas dormi ___ bruit.', o: ['à cause du', 'à cause de', 'grâce au'], a: 0, ex: 'de + le = du → à cause du bruit.', exde: 'de + le = du → à cause du bruit.' },
      { q: 'Il est arrivé à l’heure ___ GPS.', o: ['grâce au', 'grâce à le', 'à cause du'], a: 0, ex: 'à + le = au → grâce au GPS.', exde: 'à + le = au → grâce au GPS.' },
      { q: 'Je ne viens pas, ___ je dois travailler.', o: ['car', 'comme', 'grâce à'], a: 0, ex: 'car : au milieu de la phrase, après une virgule.', exde: 'car (denn): in der Satzmitte, nach einem Komma.' },
      { q: '___ tu es là, tu peux m’aider !', o: ['Puisque', 'À cause de', 'Grâce à'], a: 0, ex: 'puisque = une raison que tout le monde connaît.', exde: 'puisque = ein Grund, den alle kennen (da ja).' },
      { q: 'Pourquoi tu es fatigué ? – ___ j’ai joué toute la nuit.', o: ['Parce que', 'Car', 'Comme'], a: 0, ex: 'Réponse à « Pourquoi ? » → parce que.', exde: 'Antwort auf « Pourquoi? » → parce que.' },
      { q: 'Nous sommes en retard ___ embouteillages.', o: ['à cause des', 'à cause de les', 'grâce aux'], a: 0, ex: 'de + les = des → à cause des embouteillages.', exde: 'de + les = des → à cause des embouteillages.' },
      { q: 'Elle a trouvé un travail ___ ses amis.', o: ['grâce à', 'à cause de', 'parce que'], a: 0, ex: 'Positif + nom → grâce à.', exde: 'Positiv + Nomen → grâce à.' },
      { q: '___ son portable, Kevin ne se concentre pas.', o: ['À cause de', 'Grâce à', 'Comme'], a: 0, ex: 'Négatif + nom → à cause de.', exde: 'Negativ + Nomen → à cause de.' },
      { q: 'Il est content ___ il a gagné.', o: ['parce qu’', 'à cause d’', 'grâce à'], a: 0, ex: 'parce que → parce qu’ devant une voyelle.', exde: 'parce que → parce qu’ vor einem Vokal.' }
    ] }
  };

  /* Ordre d’affichage des thèmes de grammaire (A–G des Lernziele). */
  var THEMES = [
    { id: 'pres', kind: 'conj' }, { id: 'interro', kind: 'gram' }, { id: 'impf', kind: 'conj' },
    { id: 'pc', kind: 'conj' }, { id: 'pcimp', kind: 'gram' }, { id: 'neg', kind: 'gram' }, { id: 'cause', kind: 'gram' }
  ];

  G.FQ_DATA = { VOCAB: VOCAB, CONJ: CONJ, GRAM: GRAM, THEMES: THEMES };
})(window);
