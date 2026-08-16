/**
 * @file WebVSP human data loader module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { WasmApi } from './types.js';

type AssetKind = 'float32' | 'int32';

const ASSETS: Array<{ name: string; kind: AssetKind }> = [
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
let humanDataPromise: Promise<void> | null = null;

const fetchAsset = async (asset: { name: string }) => {
  const url = new URL(asset.name, assetBaseUrl);
  const response = await fetch(url.href);
  if(!response.ok) {
    throw new Error(`Failed to load ${asset.name}: ${response.statusText}`);
  }
  return response.arrayBuffer();
};

export const ensureHumanDataLoaded = (wasmApi: WasmApi): Promise<void> => {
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
    const buffers = await Promise.all(ASSETS.map((asset) => fetchAsset(asset)));
    const floatArrays: Float32Array[] = [];
    const intArrays: Int32Array[] = [];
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
    wasmApi.init_human_data(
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
    humanDataReady = true;
  })().catch((error) => {
    humanDataPromise = null;
    console.error('Failed to load human data', error);
    throw error;
  });

  return humanDataPromise;
};

export const isHumanDataReady = () => humanDataReady;
