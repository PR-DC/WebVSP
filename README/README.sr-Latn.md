# WebVSP — Veb blok za skiciranje vozila

Ostali jezici: 🇬🇧 [en](../README.md) | 🇷🇸 [sr-Latn](README.sr-Latn.md) | 🇷🇸 [sr-Cyrl](README.sr-Cyrl.md) | 🇫🇷 [fr](README.fr.md) | 🇪🇸 [es](README.es.md) | 🇩🇪 [de](README.de.md) | 🇮🇹 [it](README.it.md) | 🇵🇹 [pt](README.pt.md)

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP.svg?v1" width="150" alt="WebVSP" />
</p>

WebVSP je **web-orijentican**,  uređivač geometrije zasnovan na **WebAssembly** tehnologiji za **brzo skiciranje vazduhoplovnih tela** ✈️. Inspirisan je brzim tokom rada u programu [OpenVSP](https://openvsp.org/), ali je fokusiran na ono što je najvažnije u najranijoj fazi projektovanja: **brzo crtanje objekata pomoću parametarskih gradivnih blokova**.

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP_gui.png?v1" width="800">
</p>

Umesto da se krene od praznog CAD okruženja, WebVSP daje **predefinisane, parametrizovane vazduhoplovne elemente** (krila, trupove, repove i druge uobičajene komponente). Menjanjem nekoliko značajnih parametara (razmah, strela, suženje, dijedar, oblici poprečnih preseka itd.) odmah vidite rezultat u 3D okruženju. Zbog toga rana iteracija liči na *skiciranju*, ali sa geometrijom koja je već strukturisana i pripremljena za izvoz.

Ključni cilj je **dostupnost bez kompromisa**:
- 🎓 **Škole / studenti:** uče koncepte geometrije vazduhoplova kroz vizuelno eksperimentisanje (bez zahtevnog podešavanja, bez skupih alata).
- 🏭 **Industrija / timovi:** brže rade u ranoj fazi projektovanja, jasnije komuniciraju koncepte i izvoze čistu geometriju za pregled ili dalji rad.
- 🌍 **Svi:** koriste ga neformalno ili profesionalno, WebVSP je osmišljen da bude praktičan, lagan i pristupačan.

A pošto je WebVSP **web-orijentican**, možete ga pokrenuti **direktno u internet pregledaču** — **bez instalacije** ✅. To znači da ga možete otvoriti na gotovo svakoj mašini, odmah početi sa skiciranjem i brže deliti rezultate. (Dostupna je i desktop Electron verzija kada želite namenski offline program.)

---

## ✨ Zašto WebVSP

### ⚙️ Brzo, parametarsko skiciranje letelica
Kreirajte koncepte letelica koristeći predefinisanu, parametrizovanu geometriju (krila, trup itd.) i prođite kroz iteracije za nekoliko sekundi.

### 🦀 Rust/WebAssembly performanse
Rust/WASM jezgro programa pokreće ažuriranja geometrije dok interfejs ostaje responzivan.

### 🌐 Radi u pregledaču (bez instalacije)
Otvorite WebVSP i odmah krenite sa skiciranjem, idealno za učionice, brze preglede i tokove rada.

### 🖥️ Opciona desktop aplikacija
Electron + Three.js pružaju desktop iskustvo kada je potrebno.

### 📦 Čisti izvozi
Izvezite **STL** i **GLB** za vizuelizaciju i saradnju, ili sačuvajte **WVSP** fajlove za iteraciju.

---

## ✅ Status

WebVSP je trenutno **alpha** fazi 🧪 — upotrebljiv za ranu geometrijsku eksploraciju i izvoz, ali se i dalje razvija.

**Šta danas radi**

- Parametarsko uređivanje sa direktnim ažuriranjima prikaza ⚡
- Čuvanje/učitavanje projekata (WVSP) 💾
- Izvoz/Uvoz **STL** i **GLB** 📤
- Desktop pakovanje preko Electron-a 🖥️

---

## 📥 Instalacija

### 🧰 Preuzmite spakovan program

Preuzmite najnoviji instalater sa stranice **Releases** repozitorijuma:

- 👉 [Releases](../../releases)

---

## 🚀 Prvi koraci

1. Pokrenite WebVSP.
2. Dodajte geometriju iz **Pregledača geometrije** ➕
3. Podesite parametre u **Izmeni geometriju** 🖋️ i pregledajte rezultate u prikazu 👀
4. Izvezite u **STL** ili **GLB** kada ste spremni da podelite 🔁

---

## 🛠️ Izgradnja iz izvornog koda

### ✅ Preduslovi

- Node.js + npm (preporučeno: LTS) 🟩
- Rust (stabilan) 🦀
- wasm-pack 🧩

Instalirajte Rust (ako je potrebno):

- 👉 https://www.rust-lang.org/tools/install

Instalirajte wasm-pack:

```bash
cargo install wasm-pack
````

Dodajte WASM target (ako je potrebno):

```bash
rustup target add wasm32-unknown-unknown
```

### ▶️ Kompajliranje i pokretanje (Desktop)

```bash
npm install
npm run build
npm run dev
```

### 🌍 Opciono web kompajliranje

```bash
npm run build:web
```

---

## 📄 Formati fajlova

### 🗂️ WVSP

Izvorni format: WVSP fajlovi čuvaju parametarsko stanje projekta za iteraciju i deljenje.

### 📦 Izvozi

* **STL**: za 3D štampu i jednostavne nizvodne tokove rada
* **GLB**: za brzu vizuelizaciju u web/3D pregledačima i deljenje

---

## 🌍 Prevodi

Korisnički interfejs dolazi sa prevodima na:

* `en` (English) 🇬🇧
* `sr-Latn` (Serbian, Latin) 🇷🇸
* `sr-Cyrl` (Serbian, Cyrillic) 🇷🇸
* `fr` (French) 🇫🇷
* `es` (Spanish) 🇪🇸
* `de` (German) 🇩🇪
* `it` (Italian) 🇮🇹
* `pt` (Portuguese) 🇵🇹

Doprinosi lokalizaciji su dobrodošli.

---

## 🤝 Doprinos

Zakrpe i prijave problema su dobrodošli

Pri otvaranju prijave problema, navedite:

* Koraci za reprodukciju
* Logovi/snimci ekrana ako je relevantno

---

## Sledeći koraci

* Analiza težišta (CoG)
* Aerodinamička analiza i izveštaji
* 3D okruženja za vizuelizaciju projekata
* Proširenje uvoza/izvoza za CAD i CFD tokove
* Projektni šabloni i biblioteke ponovo upotrebljive geometrije

---

## Licenca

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
