# WebVSP — Carnet de croquis de véhicules web

Autres langues : 🇬🇧 [en](../README.md) | 🇷🇸 [sr-Latn](README.sr-Latn.md) | 🇷🇸 [sr-Cyrl](README.sr-Cyrl.md) | 🇫🇷 [fr](README.fr.md) | 🇪🇸 [es](README.es.md) | 🇩🇪 [de](README.de.md) | 🇮🇹 [it](README.it.md) | 🇵🇹 [pt](README.pt.md)

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP.svg?v1" width="150" alt="WebVSP" />
</p>

WebVSP est un éditeur de géométrie **web-first**, **propulsé par WebAssembly** pour **l’esquisse rapide de concepts aéronautiques** ✈️. Il s’inspire du flux de travail rapide de [OpenVSP](https://openvsp.org/), mais se concentre sur ce qui compte le plus dans la phase la plus précoce : **dessiner rapidement des objets volants avec des blocs paramétriques**.

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP_gui.png?v1" width="800">
</p>

Au lieu de partir d’un environnement CAO vide, WebVSP vous fournit **des éléments d’aéronefs prédéfinis et paramétrés** (ailes, fuselages, empennages et autres composants courants). Vous modifiez quelques paramètres pertinents (envergure, flèche, effilement, dièdre, formes de sections, etc.) et voyez immédiatement le résultat en 3D. Cela rend l’itération précoce semblable à un *croquis*, mais avec une géométrie déjà structurée et exportable.

Un objectif clé est **l’accessibilité sans compromis** :
- 🎓 **Écoles / étudiants :** apprendre les concepts de géométrie aéronautique en expérimentant visuellement (pas d’installation lourde, pas d’outils coûteux).
- 🏭 **Industrie / équipes :** aller plus vite en phase amont, communiquer clairement les concepts et exporter une géométrie propre pour revue ou outils en aval.
- 🌍 **Tout le monde :** l’utiliser de façon occasionnelle ou professionnelle ; WebVSP est conçu pour être pratique, léger et accessible.

Et parce que WebVSP est **web-first**, vous pouvez l’exécuter **directement dans un navigateur** — **aucune installation requise** ✅. Cela signifie que vous pouvez l’ouvrir sur presque n’importe quelle machine, commencer à esquisser immédiatement et partager les résultats plus vite. (Une version de bureau Electron est disponible aussi, si vous voulez une application hors ligne dédiée.)

---

## ✨ Pourquoi WebVSP

### ⚙️ Esquisse paramétrique rapide d’aéronefs
Créez des concepts d’aéronefs avec une géométrie prédéfinie et paramétrée (ailes, fuselage, etc.) et itérez en quelques secondes.

### 🦀 Performance Rust/WebAssembly
Un cœur Rust/WASM propulse les mises à jour de géométrie tout en gardant l’interface réactive.

### 🌐 Fonctionne dans le navigateur (sans installation)
Ouvrez WebVSP et commencez à esquisser immédiatement, idéal pour les classes, les revues rapides et les workflows légers.

### 🖥️ Application de bureau optionnelle
Electron + Three.js offrent une expérience native lorsque nécessaire.

### 📦 Exports propres
Exportez en **STL** et **GLB** pour la visualisation et la collaboration, ou conservez les fichiers **WVSP** pour l’itération.

---

## ✅ Statut

WebVSP est actuellement **alpha** 🧪 — utilisable pour l’exploration géométrique et l’export, mais encore en évolution.

**Ce qui fonctionne aujourd’hui**

- Édition paramétrique avec mises à jour en direct du viewport ⚡
- Sauvegarde/chargement de projets (WVSP) 💾
- Export **STL** et **GLB** 📤
- Packaging desktop via Electron 🖥️

---

## 📥 Installation

### 🧰 Télécharger une version packagée

Récupérez le dernier installateur/portable sur la page **Releases** du dépôt :

- 👉 [Releases](../../releases)

---

## 🚀 Bien démarrer

1. Lancez WebVSP.
2. Ajoutez une géométrie depuis le **Geom Browser** ➕
3. Ajustez les paramètres dans le **Geom Editor** 🎛️ et inspectez les résultats dans le viewport 👀
4. Exportez en **STL** ou **GLB** lorsque vous êtes prêt à partager 🔁

---

## 🛠️ Construire depuis les sources

### ✅ Prérequis

- Node.js + npm (recommandé : LTS) 🟩
- Chaîne d’outils Rust (stable) 🦀
- wasm-pack 🧩

Installer Rust (si nécessaire) :

- 👉 https://www.rust-lang.org/tools/install

Installer wasm-pack :

```bash
cargo install wasm-pack
````

Ajouter la cible WASM (si nécessaire) :

```bash
rustup target add wasm32-unknown-unknown
```

### ▶️ Construire et exécuter (desktop)

```bash
npm install
npm run build
npm run dev
```

### 🌍 Build web optionnel

```bash
npm run build:web
```

---

## 📄 Formats de fichier

### 🗂️ WVSP

Format natif : les fichiers WVSP stockent l’état paramétrique de votre projet pour l’itération et le partage.

### 📦 Exports

* **STL** : pour l’impression 3D et les workflows simples en aval
* **GLB** : pour une visualisation rapide dans des viewers web/3D et le partage

---

## 🌍 Traductions

L’interface est disponible dans :

* `en` (English) 🇬🇧
* `sr-Latn` (Serbian, Latin) 🇷🇸
* `sr-Cyrl` (Serbian, Cyrillic) 🇷🇸
* `fr` (French) 🇫🇷
* `es` (Spanish) 🇪🇸
* `de` (German) 🇩🇪
* `it` (Italian) 🇮🇹
* `pt` (Portuguese) 🇵🇹

Les contributions à la localisation sont les bienvenues.

---

## 🤝 Contribuer

Les PRs et issues sont les bienvenues

Lors de l’ouverture d’une issue, merci d’inclure :

* Étapes pour reproduire
* Logs/captures d’écran si pertinent

---

## Prochaines étapes

* Analyse du CdG et outils masse/centrage
* Analyse aérodynamique et rapports
* Environnements 3D pour la visualisation de projets
* Cibles d’import/export élargies pour la CAO et la CFD en aval

---

## Licence

```
Copyright (C) 2026 PR-DC [info@pr-dc.com](mailto:info@pr-dc.com)

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Lesser General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Lesser General Public License for more details.

You should have received a copy of the GNU Lesser General Public License
along with this program. If not, see: [https://www.gnu.org/licenses/](https://www.gnu.org/licenses/)

```
