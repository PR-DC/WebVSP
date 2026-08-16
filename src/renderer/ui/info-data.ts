/**
 * @file WebVSP generated application information module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

export type InfoData = {
  app: { name: string; version: string; inspiredBy: { name: string; url: string } };
  repository: { name: string; url: string };
  stack: Array<{ name: string; url: string }>;
  usedProjects: Array<{ name: string; url: string }>;
};

export const infoData: InfoData = {
  "app": {
    "name": "WebVSP",
    "version": "0.2.0",
    "inspiredBy": {
      "name": "OpenVSP",
      "url": "https://openvsp.org"
    }
  },
  "repository": {
    "name": "PR-DC/WebVSP",
    "url": "https://github.com/PR-DC/WebVSP"
  },
  "stack": [
    {
      "name": "TypeScript",
      "url": "https://www.typescriptlang.org"
    },
    {
      "name": "Rust",
      "url": "https://www.rust-lang.org"
    },
    {
      "name": "WebAssembly",
      "url": "https://webassembly.org"
    }
  ],
  "usedProjects": [
    {
      "name": "@simonwep/pickr",
      "url": "https://www.npmjs.com/package/@simonwep/pickr"
    },
    {
      "name": "@types/node",
      "url": "https://www.npmjs.com/package/@types/node"
    },
    {
      "name": "@types/three",
      "url": "https://www.npmjs.com/package/@types/three"
    },
    {
      "name": "driver.js",
      "url": "https://www.npmjs.com/package/driver.js"
    },
    {
      "name": "electron",
      "url": "https://www.npmjs.com/package/electron"
    },
    {
      "name": "electron-builder",
      "url": "https://www.npmjs.com/package/electron-builder"
    },
    {
      "name": "electron-store",
      "url": "https://www.npmjs.com/package/electron-store"
    },
    {
      "name": "js-sys",
      "url": "https://crates.io/crates/js-sys"
    },
    {
      "name": "num-complex",
      "url": "https://crates.io/crates/num-complex"
    },
    {
      "name": "rimraf",
      "url": "https://www.npmjs.com/package/rimraf"
    },
    {
      "name": "three",
      "url": "https://www.npmjs.com/package/three"
    },
    {
      "name": "typescript",
      "url": "https://www.npmjs.com/package/typescript"
    },
    {
      "name": "wasm-bindgen",
      "url": "https://crates.io/crates/wasm-bindgen"
    },
    {
      "name": "web-sys",
      "url": "https://crates.io/crates/web-sys"
    }
  ]
};
