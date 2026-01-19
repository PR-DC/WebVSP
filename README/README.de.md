# WebVSP — Web-Fahrzeug-Skizzenblock

Weitere Sprachen: 🇬🇧 [en](../README.md) | 🇷🇸 [sr-Latn](README.sr-Latn.md) | 🇷🇸 [sr-Cyrl](README.sr-Cyrl.md) | 🇫🇷 [fr](README.fr.md) | 🇪🇸 [es](README.es.md) | 🇩🇪 [de](README.de.md) | 🇮🇹 [it](README.it.md) | 🇵🇹 [pt](README.pt.md)

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP.svg?v1" width="150" alt="WebVSP" />
</p>

WebVSP ist ein **web-first**, **WebAssembly-gestützter** Geometrie-Editor für **schnelles Skizzieren von Flugzeugkonzepten** ✈️. Er ist vom schnellen Workflow von [OpenVSP](https://openvsp.org/) inspiriert, konzentriert sich aber auf das, was in der allerersten Phase zählt: **fliegende Objekte schnell mit parametrischen Bausteinen zeichnen**.

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP_gui.png?v1" width="800">
</p>

Statt in einer leeren CAD-Umgebung zu starten, liefert dir WebVSP **vordefinierte, parametrisierte Flugzeugelemente** (Flügel, Rümpfe, Leitwerke und andere gängige Komponenten). Du änderst ein paar aussagekräftige Parameter (Spannweite, Pfeilung, Zuspitzung, V-Stellung, Querschnittsformen usw.) und siehst das Ergebnis sofort in 3D. Damit fühlt sich frühe Iteration wie *Skizzieren* an – allerdings mit Geometrie, die bereits strukturiert und exportierbar ist.

Ein zentrales Ziel ist **Zugänglichkeit ohne Kompromisse**:
- 🎓 **Schule / Studierende:** Konzepte der Flugzeuggeometrie visuell erkunden (keine aufwendige Einrichtung, keine teuren Tools).
- 🏭 **Industrie / Teams:** schneller in der frühen Designphase, Konzepte klar kommunizieren und saubere Geometrie für Review oder nachgelagerte Tools exportieren.
- 🌍 **Alle:** privat oder professionell nutzen; WebVSP ist praktisch, leichtgewichtig und zugänglich.

Und weil WebVSP **web-first** ist, kannst du es **direkt im Browser** ausführen — **keine Installation nötig** ✅. Das heißt: Du kannst es auf fast jedem Rechner öffnen, sofort skizzieren und Ergebnisse schneller teilen. (Eine Desktop-Electron-Version gibt es ebenfalls, wenn du eine dedizierte Offline-App möchtest.)

---

## ✨ Warum WebVSP

### ⚙️ Schnelles, parametrisches Flugzeugskizzieren
Erstelle Flugzeugkonzepte mit vordefinierter, parametrisierter Geometrie (Flügel, Rumpf usw.) und iteriere in Sekunden.

### 🦀 Rust/WebAssembly-Performance
Ein Rust/WASM-Kern treibt Geometrie-Updates an und hält die UI reaktionsschnell.

### 🌐 Läuft im Browser (ohne Installation)
Öffne WebVSP und beginne sofort mit dem Skizzieren — ideal für Unterricht, schnelle Reviews und schlanke Workflows.

### 🖥️ Optionale Desktop-App
Electron + Three.js bieten bei Bedarf ein Desktop-Erlebnis mit nativer Anmutung.

### 📦 Saubere Exporte
Exportiere **STL** und **GLB** für Visualisierung und Zusammenarbeit oder behalte **WVSP**-Dateien für Iterationen.

---

## ✅ Status

WebVSP ist derzeit **alpha** 🧪 — nutzbar für frühe Geometrie-Exploration und Export, aber noch in Entwicklung.

**Was heute funktioniert**

- Parametrische Bearbeitung mit Live-Viewport-Updates ⚡
- Projekte speichern/laden (WVSP) 💾
- Export **STL** und **GLB** 📤
- Desktop-Packaging via Electron 🖥️

---

## 📥 Installation

### 🧰 Paketierte Builds herunterladen

Hol dir den neuesten Installer/Portable von der **Releases**-Seite des Repos:

- 👉 [Releases](../../releases)

---

## 🚀 Erste Schritte

1. Starte WebVSP.
2. Füge Geometrie aus dem **Geom Browser** hinzu ➕
3. Passe Parameter im **Geom Editor** 🎛️ an und inspiziere die Ergebnisse im Viewport 👀
4. Exportiere **STL** oder **GLB**, wenn du bereit bist zu teilen 🔁

---

## 🛠️ Aus dem Quellcode bauen

### ✅ Voraussetzungen

- Node.js + npm (empfohlen: LTS) 🟩
- Rust-Toolchain (stabil) 🦀
- wasm-pack 🧩

Rust installieren (falls nötig):

- 👉 https://www.rust-lang.org/tools/install

wasm-pack installieren:

```bash
cargo install wasm-pack
````

WASM-Ziel hinzufügen (falls nötig):

```bash
rustup target add wasm32-unknown-unknown
```

### ▶️ Bauen und ausführen (Desktop)

```bash
npm install
npm run build
npm run dev
```

### 🌍 Optionaler Web-Build

```bash
npm run build:web
```

---

## 📄 Dateiformate

### 🗂️ WVSP

Natives Dateiformat: WVSP-Dateien speichern deinen parametrischen Projektzustand für Iteration und Austausch.

### 📦 Exporte

* **STL**: für 3D-Druck und einfache nachgelagerte Workflows
* **GLB**: für schnelle Visualisierung in Web/3D-Viewern und zum Teilen

---

## 🌍 Übersetzungen

Die UI wird in folgenden Sprachen ausgeliefert:

* `en` (English) 🇬🇧
* `sr-Latn` (Serbian, Latin) 🇷🇸
* `sr-Cyrl` (Serbian, Cyrillic) 🇷🇸
* `fr` (French) 🇫🇷
* `es` (Spanish) 🇪🇸
* `de` (German) 🇩🇪
* `it` (Italian) 🇮🇹
* `pt` (Portuguese) 🇵🇹

Beiträge zur Lokalisierung sind willkommen.

---

## 🤝 Mitmachen

PRs und Issues sind willkommen.

Beim Erstellen eines Issues bitte angeben:

* Schritte zur Reproduktion
* Logs/Screenshots, falls relevant

---

## Nächste Schritte

* Schwerpunktlage (CoG) und Gewichts-/Balance-Tools
* Aerodynamische Analyse und Berichte
* 3D-Umgebungen für Projektvisualisierung
* Erweiterte Import-/Export-Ziele für nachgelagerte CAD- und CFD-Workflows

---

## Lizenz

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
