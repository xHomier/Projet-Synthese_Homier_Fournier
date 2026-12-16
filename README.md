# M.A. Simulation

  > Simulation d'évacuation par intelligence artificielle représenté en web avec la librairie Three.js. 

# Qu'est-ce que M.A. Simulation?

   > M.A. Simulation est un projet réalisé par Alexandre Homier et Mathieu Fournier.
   >> Il permet à n'importe qui de vérifier qu'elles sorties seraient les plus utilisé en situation d'urgence. Notre site vous offre la possibilitée de créer un plan et de le simuler grâce à notre algorithme personnalisé.
  
# Essayer sans compte

   > Aucune connexion n'est requise pour utiliser l'application :
   >> - **Tester la simulation 3D** (page d'accueil) lance directement une simulation 3D sur un plan de démonstration (`/visualisation?demo=1`).
   >> - **Créer un plan sans compte** ouvre l'outil de création (`/build`) en mode invité (bouton « Plan démo » pour partir d'un exemple).
   >> - Un compte sert seulement à enregistrer un plan dans le classement et à voter.

# Installation (Cloudflare Workers)

   > L'application roule maintenant entièrement sur un Worker Cloudflare :
   >> - `public/` : pages HTML, CSS, JS, images et objet 3D (servis par les *Static Assets* du Worker). Three.js r124, OrbitControls, ThreeCSG et viselect sont inclus dans `public/vendor/`.
   >> - `worker/` : API (`/api/...`) qui remplace les fichiers `Ajax*.php` / `action/*.php`.
   >> - `public/js/simulation/engine.js` : port JavaScript de l'algorithme Python (A*) de `dev/dev_Python`. Le même code roule dans le Worker (`POST /api/simulate`) et, si le Worker n'y arrive pas (ex. : limite de 10 ms CPU du plan gratuit), directement dans le navigateur.
   >> - `migrations/` : schéma de la base D1 (remplace PostgreSQL).
   >> - L'ancienne version PHP/Python est conservée dans `dev/` à titre de référence.

```bash
npm install
```

```bash
npm run db:migrate:local
```

```bash
npm run dev
```

   > Le site est alors disponible sur http://localhost:8787.

## Déploiement

```bash
npx wrangler login
```

```bash
npx wrangler d1 create ma-simulation
```

   > Copier le `database_id` retourné dans `wrangler.jsonc`, puis :

```bash
npm run db:migrate:remote
```

```bash
npm run deploy
```

   > Sans base D1, le site fonctionne quand même en mode invité (création + simulation 3D); seuls les comptes et le classement sont désactivés.

   > Optionnel, pour « Mot de passe oublié » : ajouter `"vars": { "MAIL_SENDER": "noreply@votre-domaine.ca" }` dans `wrangler.jsonc` et la clé SMTP2GO comme secret :

```bash
npx wrangler secret put SMTP2GO_API_KEY
```

   > Tests du moteur de simulation : `npm test`

# Utilisation

   > Pour l'utilisation de la grille, vous aurez besoin d'une grille en CSS qui contient ces attributs:
  
  ![alt text](https://i.imgur.com/4vdHoAC.png)
  
   > Ensuite vous devrez créer la grille avec l'lélement HTML de la grille ci-haut:
  
  ![alt text](https://i.imgur.com/TLQkgJn.png)
  
   > Finalement, pour la visualisation, vous devrez initialiser une autre grille dans le dossier d
  
  ![alt text](https://i.imgur.com/XY0qnVa.png)
  
   > Celle-ci prendra en paramètre une grille, les importations de ThreeJS et la scene ThreeJS.

   > La grille pour la visulation est généré par l'algorithme, qui se retrouve dans dev_Python (port JavaScript : public/js/simulation/engine.js).
   >> Le type d'algorithme est un "Astar Pathfinding Algorithm"

# Références

 - Librairie de sélection multiple en JavaScript : https://github.com/Simonwep/selection/tree/master/packages/vanilla (Simonwep multi select)
 - Librairie 3D en Javascript: https://threejs.org/ (ThreeJS)
 - Librairie pour modéliser façilement des objets ThreeJs : https://www.npmjs.com/package/three-csg-ts (ThreeCSG)

# Remerciements

 - Merci à Frédéric pour son expertise en Web
 - Merci à Jean-Christophe pour son aide.
 - Merci à Pierre-Paul pour son aide

# Liscence MIT

MIT License

Copyright (c) 2022 Alexhomier

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
