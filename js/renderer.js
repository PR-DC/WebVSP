/**
 * @file WebVSP renderer module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { WEBVSP_MASS_CSV } from './geometry/mass-csv.js';
import { ensureHumanDataLoaded } from './human-data-loader.js';
import { WEBVSP_APP } from './win-app.js';

const app = new WEBVSP_APP();
const ready = app.start();

/**
 * Runs the renderer portion of desktop project output requests.
 */
class WEBVSP_PROJECT_OUTPUT {

  /**
   * Produces a PNG screenshot, STL/GLB mesh, physical-property report, or buildability report.
   * @param {import('./types.js').WvspFile} snapshot Validated project.
   * @param {{format: 'png' | 'stl' | 'glb' | 'report' | 'buildability', width: number, height: number,
   *   axis: string | null, camera?: string, overrideSize?: boolean, scale?: number, targetMass?: number | null, componentIds?: string[] | null,
   *   policy?: object, csv?: boolean, decimalComma?: boolean, includeHidden?: boolean}} options Output request.
   * @returns {Promise<ArrayBuffer | object | string>} Output bytes, physical properties, or buildability report.
   */
  static async render(snapshot, options) {
    const { format, width, height, axis } = options;
    await ready;
    await app.wasm.ready;
    if(!app.state.wasmApi) {
      throw new Error('WebVSP WebAssembly is unavailable. Build the application before producing project output.');
    }
    const remaining = [snapshot.tree.root];
    while(remaining.length) {
      const node = remaining.pop();
      if(node.type === 'human') {
        await ensureHumanDataLoaded(app.state.wasmApi);
        break;
      }
      for(const child of node.children) {
        remaining.push(child);
      }
    }

    const { scene, commands } = app;
    commands.applySnapshot(snapshot);
    commands.selectGeometry('root');
    commands.setGridVisible(false);
    commands.setOriginVisible(false);
    if(format !== 'report' && !scene.modules.visibility.getVisibleMeshes().some((mesh) => mesh.geometry.getAttribute('position')?.count)) {
      throw new Error('The project has no visible geometry.');
    }
    await scene.modules.materials.whenTexturesReady();
    if(format === 'report') {
      const report = commands.analyzeMassProperties({
        scale: options.scale ?? (options.csv ? 1 : undefined), targetMass: options.targetMass,
        includeHidden: options.includeHidden, componentIds: options.componentIds
      });
      return options.csv ? WEBVSP_MASS_CSV.format(report, options.decimalComma) : report;
    }
    if(format === 'buildability') {
      return commands.checkBuildability(options.policy, { scale: options.scale });
    }
    if(format === 'stl') {
      const bytes = await commands.exportStl(options.scale);
      if(!(bytes instanceof ArrayBuffer)) {
        throw new Error('WebVSP could not export the scene as STL.');
      }
      return bytes;
    }
    if(format === 'glb') {
      const bytes = await commands.exportGlb(options.scale);
      if(!(bytes instanceof ArrayBuffer)) {
        throw new Error('WebVSP could not export the scene as GLB.');
      }
      return bytes;
    }

    const viewport = document.getElementById('viewport');
    viewport.style.width = width + 'px';
    viewport.style.height = height + 'px';
    scene.renderer.setPixelRatio(1);
    if(options.camera) {
      const view = scene.modules.renderView;
      view.setActive(true);
      if(!commands.recallRenderCamera(options.camera)) throw new Error('Unknown render camera.');
      if(options.overrideSize) view.resolution = 'viewport';
      scene.resize();
      scene.renderFrame(false);
      if(view.empty || view.unavailable) throw new Error('The saved camera cannot render this scene on this device.');
      view.toggle();
      // Hidden windows can throttle animation frames to one per second.
      // Drive the same worker handshake as the live viewport.
      while(view.tracing && !view.unavailable && view.status !== 'done') {
        scene.renderFrame(false);
        if(view.status !== 'done') await new Promise((resolve) => setTimeout(resolve, view.compiling ? 50 : 4));
      }
      if(view.status !== 'done') throw new Error('The saved render did not complete.');
      const image = await view.capture();
      if(!image) throw new Error('WebVSP could not capture the scene.');
      return image.arrayBuffer();
    } else {
      commands.setCameraMode(axis ? 'orthographic' : 'perspective');
      commands.resetView();
      if(axis) commands.setViewAxis(axis);
      scene.resize();
      commands.fitToVisible();
    }
    scene.renderFrame(false);
    return new Promise((resolve, reject) => {
      scene.renderer.domElement.toBlob((png) => {
        if(png) {
          resolve(png.arrayBuffer());
        } else {
          reject(new Error('WebVSP could not capture the scene.'));
        }
      }, 'image/png');
    });
  }
}

if(location.hash === '#preview') {
  window.webvspProjectOutput = WEBVSP_PROJECT_OUTPUT.render;
} else {
  void ready.then(async () => {
    if(!app.bridge?.test?.enabled) {
      return;
    }
    try {
      const testerPath = '../../tester/gui/tester.js';
      const testerModule = (await import(testerPath));
      const tester = new testerModule.WEBVSP_GUI_TESTER(app);
      app.tester = tester;
      await tester.run();
    } catch(error) {
      console.error(error);
      app.bridge.test.complete({
        passed: 0,
        failed: 1,
        tests: [],
        error: String(error)
      });
    }
  });
}
