# Entraîneur de conjugaison Didac – v1.1 (29.11.2026) – v1.1 : bouton Accueil dans l’en-tête

Site statique, sans serveur ni source externe : à mettre tel quel dans un dossier (GitHub Pages : websites/conjugaison/).

- `index.html` : page
- `conj.js` : moteur de conjugaison intégré (règles -er / -ir + ~200 irréguliers et dérivés, 14 temps)
- `app.js` : interface FR/DE, 2 modes (Tableau, Au hasard), résultats, espace prof (listes, partage par lien, export/import JSON)
- `app.css`, `assets/`, `fonts/` : charte Didac

Listes : enregistrées dans le navigateur (localStorage). Partage aux élèves : Espace prof → cocher → « Lien pour les élèves ».
Listes Didac de départ : tableau DEFAULTS au début de app.js.

## v1.2 (29.11.2026)
- Import CSV (Excel « CSV séparateur point-virgule », ou virgule / tabulation) avec aperçu ; colonnes liste, niveau, temps, verbe(s), consigne. Exemples dans `exemples/`.
- Import PDF : pdf.js chargé à la demande depuis cdnjs (connexion Internet nécessaire), repérage des infinitifs, le prof coche. Les PDF scannés (images) ne sont pas lisibles.
- Voix : synthèse vocale du navigateur (voix française), boutons 🔊 + option « Lecture auto ».
- Écriture prédictive des verbes (Ma sélection + éditeur prof), sans accents obligatoires.

## v1.3 (29.11.2026)
- `verbes.js` : ~1400 verbes pour l'écriture prédictive (et l'import PDF) ; nouveaux irréguliers (traire/soustraire, résoudre, coudre, moudre, émouvoir, suffire, nuire, bouillir, vêtir, assaillir, maudire, accroître, pourvoir, inclure, haïr…).
- Un verbe tapé en entier qui suit les règles (-er) est proposé même s'il n'est pas dans la liste.
- Voix : choix automatique de la meilleure voix française (Edge « Natural », Chrome « Google français », voix améliorées Mac) + menu de choix et bouton Tester.
