# Compagnie des Indes — Version Mobile & PWA

Édition tactile et plein écran (PWA) de **Compagnie des Indes (XVIᵉ–XVIIIᵉ siècle)**, connectée au **même serveur unique multijoueur** (`monde`) et incluant toutes les fonctionnalités de la version PC :

- **10 navires historiques** (de *La Niña 1492* au *HMS Victory 1765 — 104 canons*) avec **plans SVG fidèles**, progression **Niv. 1 → 5** et **reprise 50 %**.
- **23 ports européens** (France, Angleterre, Espagne & ports indépendants), cours dynamiques, saisons et assurance cargaison.
- **Contrôles tactiles complets** :
  - **Au Port** : joystick virtuel gauche + bouton contextuel d’interaction.
  - **En Mer** : barre bâbord/tribord, voiles, allure *Près*, *Faux pavillon*, *Combattre*, *Accoster* et **pinch-to-zoom** à 2 doigts.
  - **En Arène de Combat 2D** : barre + voiles, **2 gros boutons de bordée** (`◀ Bâbord` / `Tribord ▶`) avec décompte de rechargement, munitions (`1●` / `2⛓` / `3✦`), *Tir d’essai*, *Feu*, *Pomper* et *Aborder*.
- **HUD compact & tiroir `☰ Menu`**, chat maritime replié en bulle, modales parchemin plein écran (`100dvh`) adaptées aux pouces (`≥ 44 px`).
- **PWA installable** sur iPhone / Android (*Partager → Sur l’écran d’accueil* ou *Installer l’application*).

## Lancer localement

```bash
npm install
npm start
```

Ouvrez ensuite `http://localhost:8080` sur votre téléphone (ou sur PC avec `?mobile=1` pour tester l’interface tactile).

## Connexion au serveur PC (Cross-Play)

Par défaut, l’application mobile se connecte directement au **serveur unique PC** (`https://compagnie-des-indes.onrender.com`) :
- **Mêmes comptes** : connecte-toi sur mobile avec ton identifiant PC pour retrouver ton navire, tes écus et ta réputation.
- **Même monde en temps réel (`monde`)** : les joueurs mobile et PC se croisent en mer, commercent sur les mêmes cours et s’affrontent en PvP / sièges de ports.
- **Override local** : ajoute `?server=http://IP_DE_TON_PC:8080` à l’URL pour tester contre un serveur local.

## Déployer sur Render

Ce dépôt contient `render.yaml` : créez simplement un **Web Service** (ou **Static Site**) sur Render relié à `martifr29/compagnie-des-indes-mobile` (`buildCommand: npm install`, `startCommand: npm start`).
