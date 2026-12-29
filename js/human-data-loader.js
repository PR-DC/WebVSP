/**
 * @file WebVSP human data loader module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./types.js').WasmApi} WasmApi */

/**
 * @typedef {'float32' | 'int32'} AssetKind
 */

/**
 * @type {Array<{ name: string; kind: AssetKind }>}
 */
const ASSETS = [
  { name: 'human_male_coeffs.bin', kind: 'float32' },
  { name: 'human_female_coeffs.bin', kind: 'float32' },
  { name: 'human_male_skel_verts.bin', kind: 'float32' },
  { name: 'human_female_skel_verts.bin', kind: 'float32' },
  { name: 'human_male_skel_pcs.bin', kind: 'float32' },
  { name: 'human_female_skel_pcs.bin', kind: 'float32' },
  { name: 'human_male_half_verts.bin', kind: 'float32' },
  { name: 'human_female_half_verts.bin', kind: 'float32' },
  { name: 'human_male_half_pcs.bin', kind: 'float32' },
  { name: 'human_female_half_pcs.bin', kind: 'float32' },
  { name: 'human_skel_indx.bin', kind: 'int32' },
  { name: 'human_half_tris.bin', kind: 'int32' }
];

const assetBaseUrl = (() => {
  if(typeof document !== 'undefined' && document.baseURI) {
    return new URL('./assets/human_data/', document.baseURI);
  }
  if(typeof window !== 'undefined') {
    return new URL('./assets/human_data/', window.location.href);
  }
  return new URL('./assets/human_data/', 'http://localhost/');
})();

let humanDataReady = false;

/**
 * @type {Promise<void> | null}
 */
let humanDataPromise = null;

/**
 * Loads and caches the binary reference inputs for human mesh generation.
 */
class WEBVSP_HUMAN_DATA_LOADER {

  /**
   * Loads the binary reference data for the human mesh generator.
   * @param {{ name: string }} asset
   * @returns {Promise<ArrayBuffer>}
   */
  static async fetchAsset(asset) {
    const url = new URL(asset.name, assetBaseUrl);
    const response = await fetch(url.href);
    if(!response.ok) {
      throw new Error(`Failed to load ${asset.name}: ${response.statusText}`);
    }
    return response.arrayBuffer();
  }

  /**
   * Loads the anthropometric reference buffers once for the active WASM module.
   * @param {WasmApi} wasmApi
   * @param {(asset: {name: string}) => Promise<ArrayBuffer>} [readAsset=fetchAsset] Loads binary anthropometric data.
   * @returns {Promise<void>}
   */
  static ensureHumanDataLoaded(wasmApi, readAsset = fetchAsset) {
    if(humanDataReady) {
      return Promise.resolve();
    }
    if(humanDataPromise) {
      return humanDataPromise;
    }
    if(!wasmApi?.init_human_data) {
      return Promise.reject(new Error('WASM API is not ready'));
    }

    humanDataPromise = (async () => {
      const buffers = await Promise.all(ASSETS.map(readAsset));

      /**
       * @type {Float32Array[]}
       */
      const floatArrays = [];

      /**
       * @type {Int32Array[]}
       */
      const intArrays = [];
      for(let i = 0; i < ASSETS.length; i += 1) {
        const buffer = buffers[i];
        if(ASSETS[i].kind === 'float32') {
          floatArrays.push(new Float32Array(buffer));
        } else {
          intArrays.push(new Int32Array(buffer));
        }
      }
      if(floatArrays.length !== 10 || intArrays.length !== 2) {
        throw new Error('Unexpected human data asset count');
      }
      const initialized = wasmApi.init_human_data(
        floatArrays[0],
        floatArrays[1],
        floatArrays[2],
        floatArrays[3],
        floatArrays[4],
        floatArrays[5],
        floatArrays[6],
        floatArrays[7],
        floatArrays[8],
        floatArrays[9],
        intArrays[0],
        intArrays[1]
      );
      if(initialized === false) {
        throw new Error('WASM rejected the anthropometric model data');
      }
      humanDataReady = true;
    })().catch((error) => {
      humanDataPromise = null;
      console.error('Failed to load human data', error);
      throw error;
    });

    return humanDataPromise;
  }

  /**
   * Reports whether the native generator has received its reference data.
   * @returns {boolean}
   */
  static isHumanDataReady() {
    return humanDataReady;
  }
}

const { fetchAsset } = WEBVSP_HUMAN_DATA_LOADER;

export const { ensureHumanDataLoaded, isHumanDataReady } = WEBVSP_HUMAN_DATA_LOADER;
