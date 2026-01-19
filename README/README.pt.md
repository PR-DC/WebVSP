# WebVSP — Bloco de esboços de veículos na web

Outros idiomas: 🇬🇧 [en](../README.md) | 🇷🇸 [sr-Latn](README.sr-Latn.md) | 🇷🇸 [sr-Cyrl](README.sr-Cyrl.md) | 🇫🇷 [fr](README.fr.md) | 🇪🇸 [es](README.es.md) | 🇩🇪 [de](README.de.md) | 🇮🇹 [it](README.it.md) | 🇵🇹 [pt](README.pt.md)

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP.svg?v1" width="150" alt="WebVSP" />
</p>

WebVSP é um editor de geometria **web-first**, **alimentado por WebAssembly** para **esboço rápido de conceitos aeronáuticos** ✈️. É inspirado no fluxo de trabalho rápido do [OpenVSP](https://openvsp.org/), mas focado no que mais importa na fase inicial: **desenhar objetos voadores rapidamente com blocos paramétricos**.

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP_gui.png?v1" width="800">
</p>

Em vez de começar num ambiente CAD em branco, o WebVSP oferece **elementos aeronáuticos predefinidos e parametrizados** (asas, fuselagens, caudas e outros componentes comuns). Altera alguns parâmetros significativos (envergadura, enflechamento, afunilamento, diedro, formas de secção, etc.) e vê imediatamente o resultado em 3D. Isto faz a iteração inicial parecer *esboço*, mas com geometria já estruturada e exportável.

Um objetivo-chave é **a acessibilidade sem compromissos**:
- 🎓 **Escolas / estudantes:** aprender conceitos de geometria aeronáutica experimentando visualmente (sem configuração pesada, sem ferramentas caras).
- 🏭 **Indústria / equipas:** avançar mais rápido no design inicial, comunicar conceitos claramente e exportar geometria limpa para revisão ou ferramentas a jusante.
- 🌍 **Todos:** usar de forma casual ou profissional; o WebVSP foi concebido para ser prático, leve e acessível.

E porque o WebVSP é **web-first**, pode executá-lo **diretamente no navegador** — **sem instalação necessária** ✅. Isso significa que pode abri-lo em quase qualquer máquina, começar a esboçar imediatamente e partilhar resultados mais depressa. (Também existe uma build desktop Electron quando quiser uma app offline dedicada.)

---

## ✨ Porquê o WebVSP

### ⚙️ Esboço aeronáutico paramétrico e rápido
Crie conceitos de aeronaves usando geometria pré-definida e parametrizada (asas, fuselagem, etc.) e itere em segundos.

### 🦀 Desempenho Rust/WebAssembly
Um núcleo Rust/WASM alimenta as atualizações de geometria mantendo a interface responsiva.

### 🌐 Funciona no navegador (sem instalação)
Abra o WebVSP e comece a esboçar imediatamente, ideal para salas de aula, revisões rápidas e fluxos de trabalho leves.

### 🖥️ App desktop opcional
Electron + Three.js fornecem uma experiência desktop com sensação nativa quando necessário.

### 📦 Exportações limpas
Exporte para **STL** e **GLB** para visualização e colaboração, ou mantenha ficheiros **WVSP** para iteração.

---

## ✅ Estado

O WebVSP está atualmente **alpha** 🧪 — utilizável para exploração geométrica e exportação, mas ainda em evolução.

**O que funciona hoje**

- Edição paramétrica com atualizações ao vivo do viewport ⚡
- Guardar/carregar projetos (WVSP) 💾
- Exportar **STL** e **GLB** 📤
- Empacotamento desktop via Electron 🖥️

---

## 📥 Instalação

### 🧰 Descarregar uma versão empacotada

Obtenha o instalador/portable mais recente na página **Releases** do repositório:

- 👉 [Releases](../../releases)

---

## 🚀 Primeiros passos

1. Inicie o WebVSP.
2. Adicione geometria a partir do **Geom Browser** ➕
3. Ajuste os parâmetros no **Geom Editor** 🎛️ e inspecione os resultados no viewport 👀
4. Exporte para **STL** ou **GLB** quando estiver pronto para partilhar 🔁

---

## 🛠️ Compilar a partir do código-fonte

### ✅ Pré-requisitos

- Node.js + npm (recomendado: LTS) 🟩
- Toolchain Rust (stable) 🦀
- wasm-pack 🧩

Instalar Rust (se necessário):

- 👉 https://www.rust-lang.org/tools/install

Instalar wasm-pack:

```bash
cargo install wasm-pack
````

Adicionar o target WASM (se necessário):

```bash
rustup target add wasm32-unknown-unknown
```

### ▶️ Compilar e executar (desktop)

```bash
npm install
npm run build
npm run dev
```

### 🌍 Build web opcional

```bash
npm run build:web
```

---

## 📄 Formatos de ficheiro

### 🗂️ WVSP

O formato nativo WVSP guarda o estado paramétrico do projeto para iteração e partilha.

### 📦 Exportações

* **STL**: para impressão 3D e fluxos de trabalho simples a jusante
* **GLB**: para visualização rápida em viewers web/3D e partilha

---

## 🌍 Traduções

A interface inclui traduções para:

* `en` (English) 🇬🇧
* `sr-Latn` (Serbian, Latin) 🇷🇸
* `sr-Cyrl` (Serbian, Cyrillic) 🇷🇸
* `fr` (French) 🇫🇷
* `es` (Spanish) 🇪🇸
* `de` (German) 🇩🇪
* `it` (Italian) 🇮🇹
* `pt` (Portuguese) 🇵🇹

As contribuições de localização são bem-vindas.

---

## 🤝 Contribuir

PRs e issues são bem-vindos

Ao abrir um issue, inclua:

* Passos para reproduzir
* Logs/capturas de ecrã se relevante

---

## Próximos passos

* Análise do CdG e ferramentas de peso/balanço
* Análise aerodinâmica e relatórios
* Ambientes 3D para visualização de projetos
* Objetivos de importação/exportação alargados para CAD e CFD a jusante

---

## Licença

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
