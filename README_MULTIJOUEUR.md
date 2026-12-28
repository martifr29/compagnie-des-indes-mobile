# Compagnie des Indes — Mode Multijoueur (Node.js + WebSocket)

Ce jeu fonctionne désormais avec un **serveur multijoueur temps réel** (navigation partagée, chat maritime, colonies synchronisées et **duels PvP** en arène navale 2D) **sans aucune facturation Google Cloud**.

## 1. Lancer en local ou sur votre réseau Wi-Fi / LAN

Assurez-vous d'avoir **Node.js 18+** installé, puis dans ce dossier :

```bash
npm install
npm start
```

Ouvrez ensuite dans votre navigateur :
- Sur votre PC : `http://localhost:8080`
- Pour vos amis sur le même réseau : `http://<VOTRE_IP_LOCALE>:8080`

## 2. Héberger gratuitement en ligne (Render / Railway)

### Render (gratuit)
1. Envoyez ce dossier sur un dépôt GitHub.
2. Sur [render.com](https://render.com), cliquez **New → Blueprint** (le fichier `render.yaml` est déjà prêt) ou **New → Web Service**.
3. Build command : `npm install` — Start command : `npm start`.
4. Partagez l'URL `https://votre-app.onrender.com` avec vos amis !

### Railway / Fly.io
Tout hébergeur Node.js standard avec support WebSocket fonctionne directement grâce à `package.json` (`npm start` écoute sur `process.env.PORT || 8080`).

## 3. Jouer ensemble

- Entrez votre **Nom de Capitaine**, choisissez votre **Royaume** et un **Salon** identique (ex. `atlantique`).
- Cliquez **🌐 En ligne** (ou touche `P`) pour voir les autres capitaines connectés et leur position.
- Utilisez le **Chat maritime** en bas à gauche pour discuter en direct.
- Approchez un autre capitaine en mer et cliquez **⚔️ Défier (PvP)** ou faites **Clic droit** pour ouvrir un duel naval 2D en temps réel !
- Le jeu reste jouable en **mode Solo** si le fichier HTML autonome est ouvert hors-ligne.
