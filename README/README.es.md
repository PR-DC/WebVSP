# WebVSP — Cuaderno de bocetos de vehículos web

Otros idiomas: 🇬🇧 [en](../README.md) | 🇷🇸 [sr-Latn](README.sr-Latn.md) | 🇷🇸 [sr-Cyrl](README.sr-Cyrl.md) | 🇫🇷 [fr](README.fr.md) | 🇪🇸 [es](README.es.md) | 🇩🇪 [de](README.de.md) | 🇮🇹 [it](README.it.md) | 🇵🇹 [pt](README.pt.md)

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP.svg?v1" width="150" alt="WebVSP" />
</p>

WebVSP es un editor de geometría **web-first**, **potenciado por WebAssembly** para el **boceto rápido de conceptos aeronáuticos** ✈️. Está inspirado en el flujo de trabajo rápido de [OpenVSP](https://openvsp.org/), pero centrado en lo que más importa en la fase más temprana: **dibujar objetos voladores rápidamente con bloques paramétricos**.

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP_gui.png?v1" width="800">
</p>

En lugar de empezar desde un entorno CAD en blanco, WebVSP te ofrece **elementos de aeronaves predefinidos y parametrizados** (alas, fuselajes, colas y otros componentes comunes). Cambias unos pocos parámetros significativos (envergadura, flecha, conicidad, diedro, formas de secciones, etc.) y ves el resultado en 3D de inmediato. Esto hace que la iteración temprana se sienta como *bocetar*, pero con geometría ya estructurada y exportable.

Un objetivo clave es **la accesibilidad sin compromisos**:
- 🎓 **Escuelas / estudiantes:** aprender conceptos de geometría aeronáutica experimentando visualmente (sin configuración pesada, sin herramientas costosas).
- 🏭 **Industria / equipos:** moverse más rápido en el diseño temprano, comunicar conceptos con claridad y exportar geometría limpia para revisión o herramientas posteriores.
- 🌍 **Todos:** usarlo de forma casual o profesional; WebVSP está diseñado para ser práctico, ligero y accesible.

Y porque WebVSP es **web-first**, puedes ejecutarlo **directamente en un navegador** — **sin instalación necesaria** ✅. Eso significa que puedes abrirlo en casi cualquier equipo, empezar a bocetar de inmediato y compartir resultados más rápido. (También hay una versión de escritorio con Electron cuando quieras una app offline dedicada.)

---

## ✨ Por qué WebVSP

### ⚙️ Bocetado aeronáutico paramétrico y rápido
Crea conceptos de aeronaves usando geometría predefinida y parametrizada (alas, fuselaje, etc.) e itera en segundos.

### 🦀 Rendimiento Rust/WebAssembly
Un núcleo Rust/WASM impulsa las actualizaciones de geometría manteniendo la interfaz ágil.

### 🌐 Funciona en el navegador (sin instalación)
Abre WebVSP y empieza a bocetar inmediatamente, ideal para aulas, revisiones rápidas y flujos de trabajo ligeros.

### 🖥️ App de escritorio opcional
Electron + Three.js ofrecen una experiencia de escritorio con sensación nativa cuando se necesita.

### 📦 Exportaciones limpias
Exporta a **STL** y **GLB** para visualización y colaboración, o conserva archivos **WVSP** para iterar.

---

## ✅ Estado

WebVSP actualmente está en **alfa** 🧪 — usable para exploración geométrica y exportación, pero aún en evolución.

**Lo que funciona hoy**

- Edición paramétrica con actualizaciones en vivo del visor ⚡
- Guardar/cargar proyectos (WVSP) 💾
- Exportar **STL** y **GLB** 📤
- Empaquetado de escritorio vía Electron 🖥️

---

## 📥 Instalación

### 🧰 Descargar una versión empaquetada

Obtén el último instalador/portable desde la página de **Releases** del repo:

- 👉 [Releases](../../releases)

---

## 🚀 Primeros pasos

1. Inicia WebVSP.
2. Agrega geometría desde el **Geom Browser** ➕
3. Ajusta parámetros en el **Geom Editor** 🎛️ e inspecciona los resultados en el visor 👀
4. Exporta a **STL** o **GLB** cuando estés listo para compartir 🔁

---

## 🛠️ Compilar desde el código fuente

### ✅ Requisitos previos

- Node.js + npm (recomendado: LTS) 🟩
- Toolchain de Rust (estable) 🦀
- wasm-pack 🧩

Instala Rust (si es necesario):

- 👉 https://www.rust-lang.org/tools/install

Instala wasm-pack:

```bash
cargo install wasm-pack
````

Agrega el target WASM (si es necesario):

```bash
rustup target add wasm32-unknown-unknown
```

### ▶️ Compilar y ejecutar (escritorio)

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

## 📄 Formatos de archivo

### 🗂️ WVSP

Formato nativo: los archivos WVSP guardan el estado paramétrico del proyecto para iteración y compartir.

### 📦 Exportaciones

* **STL**: para impresión 3D y flujos de trabajo simples a posteriori
* **GLB**: para visualización rápida en visores web/3D y para compartir

---

## 🌍 Traducciones

La interfaz incluye traducciones para:

* `en` (English) 🇬🇧
* `sr-Latn` (Serbian, Latin) 🇷🇸
* `sr-Cyrl` (Serbian, Cyrillic) 🇷🇸
* `fr` (French) 🇫🇷
* `es` (Spanish) 🇪🇸
* `de` (German) 🇩🇪
* `it` (Italian) 🇮🇹
* `pt` (Portuguese) 🇵🇹

Las contribuciones de localización son bienvenidas.

---

## 🤝 Contribuir

Los PRs y issues son bienvenidos

Al abrir un issue, incluye:

* Pasos para reproducir
* Logs/capturas de pantalla si es relevante

---

## Próximos pasos

* Análisis de CdG y herramientas de peso/balance
* Análisis aerodinámico e informes
* Entornos 3D para visualización de proyectos
* Objetivos de importación/exportación ampliados para CAD y CFD posteriores

---

## Licencia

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