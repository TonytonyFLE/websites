# Entraîneur de conjugaison Didac – v1.1 (29.11.2026) – v1.1 : bouton Accueil dans l’en-tête

Site statique, sans serveur ni source externe : à mettre tel quel dans un dossier (GitHub Pages : websites/conjugaison/).

- `index.html` : page
- `conj.js` : moteur de conjugaison intégré (règles -er / -ir + ~200 irréguliers et dérivés, 14 temps)
- `app.js` : interface FR/DE, 2 modes (Tableau, Au hasard), résultats, espace prof (listes, partage par lien, export/import JSON)
- `app.css`, `assets/`, `fonts/` : charte Didac

Listes : enregistrées dans le navigateur (localStorage). Partage aux élèves : Espace prof → cocher → « Lien pour les élèves ».
Listes Didac de départ : tableau DEFAULTS au début de app.js.
