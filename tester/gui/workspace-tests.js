/**
 * @file Verifies the shared Design and Render viewport and desktop image export.
 * @license LGPL-3.0-or-later
 */

import { Vector3 } from 'three';

export const workspaceTests = [
  ['Render workspace saves lighting, targets shots and exports transparent camera and animation files', async (gui) => {
    const { scene, commands } = gui.app;
    const { renderView: view, renderSetup: setup, renderCameras: cameras } = scene.modules;
    const original = commands.getSnapshot();
    const before = cameras.snapshot();
    const { id } = await gui.add('box');
    gui.tab('gen');
    gui.choose('#material-select', 'Clear Glass');
    gui.equal(gui.app.geometry.getAppearance(id).material.transmission, 1, 'Physical glass preset');
    const material = { roughness: 0.28, metalness: 0.15, transmission: 0.2, ior: 1.42 };
    for(const [key, value] of Object.entries(material)) {
      gui.enter('#mat-' + key, value);
      gui.closeTo(gui.app.geometry.getAppearance(id).material[key], value, key + ' in material');
    }
    gui.click('#view-fit');
    gui.click('#workspace-render');
    try {
      gui.choose('#render-projection', 'perspective');
      gui.click('#render-tab-output');
      gui.choose('#render-engine', 'studio');
      gui.choose('#render-resolution', 'custom');
      gui.enter('#render-pixels-x', 128);
      for(const ratio of ['9:16', '1:1', '16:9', '4:3']) gui.choose('#render-aspect', ratio);
      gui.enter('#render-pixels-y', 96);
      gui.equal(view.canvas.width, 128, 'Linked output width');
      gui.choose('#render-aspect', 'free');
      gui.enter('#render-samples', 2);
      gui.enter('#render-noise', 10);
      gui.click('#render-tab-camera');
      gui.enter('#render-name', 'Front');
      gui.click('#render-add');
      gui.click('#render-frame');
      scene.renderFrame();
      const frame = setup.guides.markers.get(setup.shot).lines.geometry.attributes.position;
      const distance = new Vector3(...setup.shot.position).distanceTo(new Vector3(...setup.shot.target));
      gui.closeTo(-frame.getZ(0), distance, 'Frame at the actual target plane', 0.0001);
      gui.closeTo(Math.abs(frame.getX(0) / frame.getY(0)), 4 / 3, 'Output frame ratio', 0.0001);
      gui.click('#render-frame');
      const pick = (button) => {
        scene.renderFrame();
        const rect = view.design.getBoundingClientRect();
        const point = setup.center.clone().project(scene.modules.camera.getCamera());
        gui.click('#render-' + button);
        view.design.dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true, cancelable: true, pointerId: 1, button: 0,
          clientX: rect.left + rect.width * (1 + point.x) / 2,
          clientY: rect.top + rect.height * (1 - point.y) / 2
        }));
        gui.equal(setup.pickMode, '', 'Surface picked by ' + button);
      };
      for(const key of ['x', 'y', 'z', 'rx', 'ry', 'rz']) {
        const field = '#render-' + key;
        gui.enter(field, Number(gui.find(field).value) + 0.01);
      }
      pick('aim');
      gui.enter('#render-focus', 2);
      gui.enter('#render-aperture', 0.01);
      pick('pick-focus');
      gui.ok(view.options.focus > 0 && view.options.focus !== 2, 'Picked world depth');
      gui.click('#render-tab-light');
      gui.click('#render-create-light');
      gui.enter('#render-light-name', 'Key light');
      gui.equal(setup.lights[0].name, 'Key light', 'Light name updated');
      gui.click('#render-source .tree-item[data-name="Key light"] .tree-visibility');
      gui.ok(!setup.lights[0].enabled && !gui.find('#render-enabled').checked, 'Eye toggles the actual light');
      gui.click('#render-source .tree-item[data-name="Key light"] .tree-visibility');
      pick('aim');
      const input = HTMLInputElement.prototype.click;
      try {
        HTMLInputElement.prototype.click = function() {
          if(this.accept !== '.hdr') return input.call(this);
          const files = new DataTransfer();
          const header = '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 4\n';
          files.items.add(new File([header, new Uint8Array(32).fill(128)], 'sky.hdr'));
          this.files = files.files;
          this.dispatchEvent(new Event('change'));
        };
        gui.click('#render-import-hdr');
      } finally {
        HTMLInputElement.prototype.click = input;
      }
      await gui.wait(() => view.options.hdr === 'sky.hdr', 'Local panorama import');
      gui.choose('#render-hdr', '');
      gui.choose('#render-hdr', 'sky.hdr');
      gui.enter('#render-rotation', 45);
      gui.enter('#render-brightness', 0.8);
      gui.choose('#render-background', 'color');
      const backdrop = gui.control('#render-backdrop');
      backdrop.value = '#3388cc';
      backdrop.dispatchEvent(new Event('change', { bubbles: true }));
      gui.choose('#render-background', 'preset');
      gui.choose('#render-background', 'environment');
      gui.enter('#render-rig-name', 'Key');
      gui.click('#render-store');
      gui.click('#render-delete-light');
      gui.choose('#render-rigs', '');
      gui.choose('#render-rigs', 'Key');
      gui.equal(setup.lights.length, 1, 'Lighting setup restores emitters');
      gui.choose('#render-background', 'transparent');
      if(!view.floor) gui.click('#render-floor');
      gui.click('#render-shadow');
      gui.click('#render-tab-camera');
      gui.click('#render-update');
      gui.click('#render-tab-output');
      gui.enter('#render-pixels-x', 144);
      gui.click('#render-tab-camera');
      gui.enter('#render-name', 'Top');
      gui.click('#render-add');
      gui.click('#render-camera .tree-item[data-name="Front"]');
      const snapshot = commands.getSnapshot();
      gui.equal(snapshot.renderEnvironments.length, 1, 'Shared panorama stored once');
      gui.equal(snapshot.renderPresets[0].options.rotation, 45, 'Stored environment angle');
      gui.equal(snapshot.renderCameras[0].options.width, 128, 'Stored output resolution');
      commands.applySnapshot(snapshot);
      gui.click('#render-camera .tree-item[data-name="Front"]');
      gui.equal(view.options.hdr, 'sky.hdr', 'Saved HDR restored');
      gui.click('#render-tab-output');
      gui.click('#render-action');
      await gui.wait(() => view.status === 'done', 'Transparent shading', 20000);
      const image = await createImageBitmap(await view.capture());
      const context = new OffscreenCanvas(128, 96).getContext('2d');
      context.drawImage(image, 0, 0);
      image.close();
      const rgba = context.getImageData(0, 0, 128, 96).data;
      gui.ok(rgba[3] === 0 && rgba.some((value, i) => i % 4 === 3 && value > 200), 'Visible object and transparent background');
      gui.enter('#render-samples', 64);
      await gui.wait(() => view.status === 'done' && view.converged, 'Adaptive convergence', 20000);
      gui.ok(view.samples >= 16 && view.samples < view.limit, 'Adaptive render reports actual sample count');
      gui.click('#render-stop');
      gui.enter('#render-samples', 2);
      gui.click('#render-batch');
      await gui.wait(() => !setup.job, 'Camera batch complete', 30000);
      const zip = await gui.artifact('zip');
      const entries = new TextDecoder().decode(zip);
      gui.ok(entries.includes('001-Front.png') && entries.includes('002-Top.png'), 'Both named cameras exported');
      const zipView = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
      let offset = 0;
      for(const width of [128, 144]) {
        const start = offset + 30 + zipView.getUint16(offset + 26, true) + zipView.getUint16(offset + 28, true);
        gui.equal(zipView.getUint32(start + 16), width, 'Per-camera width in batch');
        offset = start + zipView.getUint32(offset + 18, true);
      }
      gui.enter('#render-frames', 4);
      gui.enter('#render-fps', 12);
      gui.click('#render-turntable');
      gui.click('#render-stop');
      gui.ok(!setup.job && setup.shot.name === 'Front', 'Stop restores the selected camera');
      gui.click('#render-turntable');
      await gui.wait(() => !setup.job, 'Turntable complete', 30000);
      const png = await gui.artifact('apng');
      const data = new DataView(png.buffer, png.byteOffset, png.byteLength);
      gui.equal(data.getUint32(16), 128, 'Animation width');
      gui.equal(data.getUint32(20), 96, 'Animation height');
      gui.equal(data.getUint32(41), 4, 'Animation frame count');
      const decoder = new ImageDecoder({ data: png, type: 'image/png' });
      await decoder.tracks.ready;
      gui.equal(decoder.tracks.selectedTrack.frameCount, 4, 'Animated PNG decodes');
      const last = await decoder.decode({ frameIndex: 3 });
      gui.ok(last.complete, 'Last frame decodes');
      last.image.close();
      decoder.close();
      gui.equal(JSON.stringify(commands.getSnapshot().renderCameras), JSON.stringify(snapshot.renderCameras), 'Jobs preserve poses');
      gui.click('#render-tab-light');
      gui.choose('#render-rigs', 'Key');
      gui.click('#render-delete-rig');
      gui.click('#render-remove-hdr');
      gui.ok(!commands.getSnapshot().renderEnvironments && !commands.getSnapshot().renderPresets, 'Unused libraries omitted');
    } finally {
      gui.click('#workspace-design');
      commands.applySnapshot(original);
      cameras.applySettings(before);
    }
  }],
  ['Render workspace preserves the design, tracks the camera and exports a clean PNG', async (gui) => {
    const { scene, commands } = gui.app;
    const view = scene.modules.renderView;
    const settings = scene.modules.renderCameras.snapshot();
    gui.assertDisabled('#workspace-analysis', true);
    gui.equal(gui.find('#workspace-analysis').textContent.trim(), 'Analysis', 'Only the workspace name appears in the tab');
    const sidebar = () => [...document.querySelectorAll('#left-sidebar button')].map((button) => {
      const { x, y, width, height } = button.getBoundingClientRect();
      return [button.id || button.dataset.panel, x, y, width, height].join();
    }).join('|');
    const heading = () => gui.find('#geom-browser .geom-header span').textContent;
    const browserLabel = () => gui.find('.sidebar-button[data-panel="geom"]').getAttribute('aria-label');
    const designBar = sidebar();
    gui.equal(heading(), 'Model', 'Design tree heading');
    gui.click('#workspace-render');
    try {
      gui.equal(view.status, 'empty', 'No placeholder model');
      gui.equal(heading(), 'Scene', 'Render tree heading');
      gui.equal(browserLabel(), heading(), 'Scene control matches its panel');
      gui.equal(sidebar(), designBar, 'Render preserves every left sidebar button and position');
      gui.click('.sidebar-button[data-panel="io"]');
      gui.ok(gui.find('#io-panel'), 'Import and export stay available in Render');
      gui.click('.sidebar-button[data-panel="settings"]');
      gui.ok(gui.find('#settings-panel'), 'Settings stay available in Render');
      gui.click('.sidebar-button[data-panel="geom"]');
      gui.ok(gui.find('#geom-browser #render-tree') && !gui.find('#geom-tree'), 'Scene opens the render tree');
      gui.assertDisabled('#render-save');
      gui.click('#workspace-design');
      gui.equal(heading(), 'Model', 'Design restores the Model heading');
      gui.equal(browserLabel(), heading(), 'Model control matches its panel');
      const hidden = await gui.add('box');
      gui.click(gui.row(hidden.id) + ' .tree-visibility');
      const wing = await gui.add('wing');
      gui.tab('design');
      gui.click('#view-fit');
      const camera = scene.modules.camera.getCamera();
      const before = JSON.stringify(commands.getSnapshot().geometries);
      const original = scene.getGeometryRender(wing.id).mesh;
      const material = original.material;
      const tone = scene.renderer.toneMapping;
      gui.click('#workspace-render');
      gui.ok(view.active && gui.find('#render-panel') && !gui.find('#geom-editor') && gui.find('#geom-browser #render-tree') && !gui.find('#geom-tree'), 'Render workspace');
      gui.equal(scene.modules.camera.getCamera(), camera, 'Shared camera');
      gui.ok(!view.worker && !gui.find('#render-preview'), 'Setup initially uses only the editor renderer');
      gui.ok(gui.find('.viewport-toolbar #render-look') && !gui.find('#render-panel #render-look'), 'Camera view in viewport toolbar');
      gui.click('#render-look');
      await gui.wait(() => view.imageReady, 'Worker preview');
      gui.ok(view.worker instanceof Worker, 'Shaders are owned by a dedicated worker');
      gui.equal(view.surfaces,
        scene.modules.visibility.getVisibleMeshes().length + 1, 'Visible surfaces and ground only');
      gui.equal(original.material, material, 'Design material untouched');
      gui.click('#render-close');
      gui.ok(!gui.find('#render-panel') && view.active, 'Unobstructed render');
      gui.click('#render-toggle');
      gui.click('#render-tab-output');
      gui.enter('#render-samples', 2);
      gui.enter('#render-exposure', 0.5);
      gui.equal(view.exposure, 0.5, 'Exposure change');
      gui.click('#render-tab-output');
      gui.enter('#render-exposure', 8);
      gui.equal(view.exposure, 0.5, 'Out-of-range exposure rejected');
      gui.contextMenu('#render-exposure');
      gui.click('#input-context-reset');
      gui.equal(view.exposure, 0, 'Reset uses the render setting default');
      for(const name of ['day', 'sunset', 'studio']) {
        gui.click('#render-tab-light');
        gui.choose('#render-light', name);
        gui.equal(view.light, name, 'Light preset');
      }
      gui.click('#render-tab-light');
      gui.click('#render-floor');
      // Use an opaque, contrasting background so two noisy samples of the
      // pale wing cannot be mistaken for the studio sky.
      gui.choose('#render-background', 'color');
      const backdrop = gui.control('#render-backdrop');
      backdrop.value = '#000000';
      backdrop.dispatchEvent(new Event('change', { bubbles: true }));
      scene.renderFrame();
      await gui.wait(() => view.imageReady, 'Updated preview');
      gui.equal(view.surfaces, 2, 'Wing with its symmetric instance');
      if(scene.renderer.extensions.has('EXT_color_buffer_float')) {
        gui.equal(view.status, 'preview', 'Instant preview before starting the GPU path tracer');
        gui.click('#render-tab-output');
        gui.choose('#render-engine', 'studio');
        gui.click('#render-action');
        await gui.wait(() => view.status === 'done', 'Two shaded samples', 8000);
        gui.equal(view.samples, 2, 'Fast rendering without shader preparation');
        gui.ok(view.imageReady && view.engine === 'studio', 'Fast renderer is independent of path tracing');
        gui.click('#render-stop');
        gui.equal(view.status, 'preview', 'Stop returns to preview');
        gui.click('#render-tab-output');
        gui.choose('#render-engine', 'path');
        // Age the job before yielding to a worker reply.
        gui.click('#render-action');
        scene.renderFrame();
        const expired = view.worker;
        view.lastProgress -= 181000;
        scene.renderFrame();
        gui.notifications.expect('workspace.render', 'render.timeout');
        gui.equal(view.status, 'preview', 'Stalled initialization returns to a usable preview');
        gui.ok(!view.worker && !view.pending, 'Timed-out job released');
        expired.onmessage({ data: { fraction: 100, failed: true } });
        gui.equal(view.samples, 0, 'Late worker reply ignored');
        gui.click('#render-action');
        gui.click('#render-action');
        scene.renderFrame();
        gui.equal(view.status, 'paused', 'Sampling paused');
        gui.click('#render-action');
        scene.renderFrame();
        gui.equal(view.status, 'preparing', 'Loads the path tracer on demand');
        gui.ok(!gui.find('#render-progress').hasAttribute('value'), 'Indeterminate setup before the first tile');
        let previous = performance.now();
        let longest = 0;
        const heartbeat = setInterval(() => {
          const now = performance.now();
          longest = Math.max(longest, now - previous);
          previous = now;
        }, 40);
        try {
          await gui.wait(() => view.status === 'compiling' || view.fraction > 0, 'Path tracer starts', 180000);
          gui.click('#render-close');
          gui.click('#render-toggle');
          gui.ok(gui.find('#render-panel'), 'Controls still work during shader setup');
          await gui.wait(() => view.status === 'done', 'Two GPU samples, including first shader compilation', 200000);
          gui.ok(Math.max(longest, performance.now() - previous) < 1000, 'No one-second editor stall during a render');
        } finally {
          clearInterval(heartbeat);
        }
        gui.equal(view.samples, 2, 'Exact sample limit');
        gui.assertDisabled('#render-action');
      } else {
        gui.equal(view.status, 'unavailable', 'Raster fallback');
        gui.assertDisabled('#render-action', true);
      }
      gui.click('#render-save');
      const bytes = await gui.artifact('png');
      gui.equal(bytes.slice(0, 8).join(), '137,80,78,71,13,10,26,10', 'PNG signature');
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      gui.equal(image.width, scene.renderer.domElement.width, 'Viewport pixel width');
      gui.equal(image.height, scene.renderer.domElement.height, 'Viewport pixel height');
      const context = new OffscreenCanvas(96, 64).getContext('2d');
      context.drawImage(image, 0, 0, 96, 64);
      const pixels = context.getImageData(0, 0, 96, 64).data;
      image.close();
      for(const corner of [0, 95, 63 * 96, 64 * 96 - 1]) {
        const offset = corner * 4;
        gui.ok(pixels[offset] < 10 && pixels[offset + 3] === 255, 'Opaque black PNG corner ' + corner);
      }
      let wingPixels = 0;
      for(let y = 16; y < 48; y++) {
        for(let x = 24; x < 72; x++) {
          const offset = (y * 96 + x) * 4;
          if(pixels[offset] > 64 && pixels[offset + 3] === 255) wingPixels++;
        }
      }
      gui.ok(wingPixels >= 8, 'Visible wing against black background, bright pixels: ' + wingPixels);
      gui.click('#view-reset');
      scene.renderFrame();
      gui.equal(view.samples, 0, 'Camera change invalidates prior samples');
      gui.click('#render-tab-output');
      gui.choose('#render-engine', 'studio');
      gui.enter('#render-samples', 64);
      gui.click('#render-tab-light');
      gui.click('#render-floor');
      gui.click('#workspace-design');
      gui.ok(gui.find('#design-thickness') && gui.find('#geom-browser'), 'Editor returns to its Design tab');
      gui.equal(gui.app.state.activeGeometryId, wing.id, 'Selection restored');
      gui.equal(scene.renderer.toneMapping, tone, 'Design renderer restored');
      gui.equal(JSON.stringify(commands.getSnapshot().geometries), before, 'Rendering does not edit design properties');
      gui.ok(!view.worker && !view.canvas.isConnected, 'Design releases the render worker and its frame');
    } finally {
      if(view.active) gui.click('#workspace-design');
      scene.modules.renderCameras.applySettings(settings);
    }
  }],
  ['Render workspace remains interactive when a compiler never replies', async (gui) => {
    const { scene } = gui.app;
    const view = scene.modules.renderView;
    await gui.add('box');
    // Hold the first path tracing request indefinitely. Stopping must detach
    // the worker without forcing its compiling GPU context to tear down.
    const jobs = [];
    view.createWorker = () => {
      const job = {
        requests: [],
        postMessage: (message) => job.requests.push(message),
        terminate: () => { job.terminated = true; }
      };
      jobs.push(job);
      return job;
    };
    try {
      gui.click('#workspace-render');
      gui.click('#render-tab-output');
      gui.choose('#render-engine', 'path');
      gui.click('#render-action');
      scene.renderFrame();
      const blocked = jobs.at(-1);
      await gui.wait(() => blocked.requests.length === 1, 'First request delivered');
      const preview = new OffscreenCanvas(16, 16);
      preview.getContext('2d');
      const bitmap = preview.transferToImageBitmap();
      blocked.onmessage({ data: { fraction: 0, bitmap } });
      await gui.wait(() => blocked.requests[1]?.engine === 'path', 'Path job delivered');
      gui.click('#view-fit');
      scene.renderFrame();
      gui.click('#view-reset');
      scene.renderFrame();
      gui.equal(blocked.requests.length, 2, 'One outstanding frame while the compiler is blocked');
      gui.click('#render-action');
      scene.renderFrame();
      gui.equal(view.status, 'paused', 'Pause does not wait for the worker');
      const exportAttempt = view.capture();
      gui.click('#render-stop');
      gui.ok(blocked.requests.at(-1).close && !blocked.terminated && view.worker !== blocked, 'Stop retires a blocked worker asynchronously');
      gui.equal(await exportAttempt, null, 'Cancelled export cannot save a stale frame');
      const replacement = view.worker;
      gui.click('#workspace-design');
      gui.ok(replacement.requests.at(-1).close && !view.active && !view.worker, 'Design never waits for a worker reply');
      replacement.onmessage({ data: { failed: true } });
    } finally {
      delete view.createWorker;
      if(view.active) gui.click('#workspace-design');
      for(const job of jobs) job.onmessage({ data: { closed: true } });
    }
  }],
  ['Render workspace reuses the Design viewport and the actual transform handles', async (gui) => {
    const { scene, commands } = gui.app;
    const { id } = await gui.add('box');
    await gui.validMesh(id);
    const original = commands.getSnapshot();
    const { renderer, controls, scene: world } = scene;
    const { grid, transformGizmo: gizmo, viewHelper } = scene.modules;
    const camera = controls.object;
    const canvas = renderer.domElement;
    const plane = grid.getGridObject();
    const handles = gizmo.getHandles();
    const parts = [...handles.children];
    const origin = handles.getObjectByName('origin');
    const enabled = scene.isGeometryGizmoEnabled();
    const beforeRender = origin.onBeforeRender;
    let drawn;
    // Check what Three.js actually draws. A duplicate gizmo could leave the
    // original objects attached to the application graph but unused.
    origin.onBeforeRender = (activeRenderer, activeScene, eye) => {
      if(activeRenderer === renderer && activeScene === world && eye === camera) drawn = true;
    };
    const checkViewport = (stage) => {
      drawn = false;
      scene.renderFrame();
      gui.equal(gui.find('#viewport canvas'), canvas, stage + ' uses the Design canvas');
      gui.equal(scene.controls, controls, stage + ' uses the Design orbit controls');
      gui.equal(scene.modules.grid.getGridObject(), plane, stage + ' uses the Design grid');
      gui.equal(scene.modules.viewHelper, viewHelper, stage + ' uses the Design orientation widget');
      gui.equal(scene.modules.transformGizmo, gizmo, stage + ' uses the Design gizmo controller');
      gui.equal(gizmo.getHandles(), handles, stage + ' uses the Design handle group');
      gui.ok(parts.every((part) => part.parent === handles), stage + ' retains the original arrows and rotation balls');
      gui.ok(drawn, stage + ' renders the original gizmo with the Design renderer, scene and camera');
    };
    try {
      if(!enabled) gui.click('#transform-gizmo-toggle');
      checkViewport('Geometry');
      gui.click('#workspace-render');
      gui.click('#render-tab-camera');
      gui.enter('#render-name', 'Shot');
      gui.click('#render-add');
      checkViewport('Camera');
      gui.click('#render-tab-light');
      gui.click('#render-create-light');
      checkViewport('Light');
      gui.click('#render-look');
      await gui.wait(() => scene.modules.renderView.imageReady, 'Camera image over the shared scene', 10000);
      checkViewport('With preview');
      gui.click('#workspace-design');
      checkViewport('Back in Design');
    } finally {
      origin.onBeforeRender = beforeRender;
      if(scene.modules.renderView.active) gui.click('#workspace-design');
      if(scene.isGeometryGizmoEnabled() !== enabled) gui.click('#transform-gizmo-toggle');
      commands.applySnapshot(original);
    }
  }],
  ['Render workspace stages cameras and shared area lights with the viewport gizmo', async (gui) => {
    const { scene, commands } = gui.app;
    const { renderView: view, renderSetup: setup, transformGizmo: gizmo } = scene.modules;
    await gui.add('wing');
    gui.click('#view-fit');
    const old = commands.getSnapshot();
    gui.click('#workspace-render');
    try {
      gui.click('#render-tab-camera');
      gui.choose('#render-projection', 'perspective');
      gui.enter('#render-name', 'Shot');
      gui.click('#render-add');
      const camera = commands.getSnapshot().renderCameras[0];
      gui.click('#render-tab-light');
      gui.ok(!gui.find('#render-source .tree-item'), 'Empty area light group');
      gui.ok(setup.active && !gui.find('#render-preview'), 'Setup is the initial scene');
      gui.equal(scene.controls.object, scene.modules.camera.getCamera(), 'Design camera drives the setup viewport');
      gui.equal(gizmo.getHandles().parent, scene.scene, 'Design handles remain in the shared scene');
      gui.ok(!document.querySelector('.render-guides'), 'No duplicate screen-space gizmo');
      gui.click('#render-tab-light');
      gui.click('#render-create-light');
      gui.click('#render-create-light');
      gui.click('#render-source .tree-item[data-name="Light 2"]');
      gui.click('#render-delete-light');
      gui.click('#render-tab-light');
      gui.click('#render-camera .tree-item[data-name="Shot"]');
      gui.click('#render-source .tree-item[data-name="Light 1"]');
      gui.enter('#render-width', 5);
      gui.enter('#render-height', 3);
      gui.enter('#render-height', 0);
      gui.enter('#render-intensity', 21);
      const color = gui.control('#render-color');
      color.value = '#ff9900';
      color.dispatchEvent(new Event('change', { bubbles: true }));
      gui.click('#render-enabled');
      gui.ok(!commands.getSnapshot().renderLights[0].enabled, 'Disabled light retained');
      gui.click('#render-enabled');
      gui.click('#view-fit');
      const light = commands.getSnapshot().renderLights[0];
      gui.ok(light.enabled && light.color === '#ff9900' && light.intensity === 21 && light.width === 5 && light.height === 3,
        'Light controls update the project and reject zero area');
      await gui.wait(() => setup.guides.markers.size === 2, 'Two live scene guides');
      gui.ok(setup.guides.group.parent === scene.scene && gizmo.isVisible(), 'Shared scene and gizmo');
      const canvas = view.design;
      const point = (world) => {
        const rect = canvas.getBoundingClientRect();
        const p = world.clone().project(scene.modules.camera.getCamera());
        return { x: rect.left + (1 + p.x) * rect.width / 2, y: rect.top + (1 - p.y) * rect.height / 2 };
      };
      const drag = async (rotate) => {
        gizmo.sync();
        const handles = gizmo.getHandles();
        handles.updateMatrixWorld(true);
        const from = rotate ? point(handles.getObjectByName('rotate-x').getWorldPosition(new Vector3()))
          : point(new Vector3(0.75, 0, 0).applyMatrix4(handles.matrixWorld));
        const to = rotate ? { x: from.x + 25, y: from.y + 22 }
          : point(new Vector3(1.25, 0, 0).applyMatrix4(handles.matrixWorld));
        await gui.drag(from, to);
        gui.ok(!gizmo.isDragging(), 'Gizmo releases after the edit');
        scene.renderFrame();
      };
      await drag(false);
      const moved = commands.getSnapshot().renderLights[0];
      gui.ok(new Vector3(...moved.position).distanceTo(new Vector3(...light.position)) > 0.1, 'Light moved');
      await drag(true);
      const rotated = commands.getSnapshot().renderLights[0];
      gui.ok(new Vector3(...moved.target).distanceTo(new Vector3(...rotated.target)) > 0.1, 'Light rotated');
      gui.app.ui.history.undo();
      gui.equal(commands.getSnapshot().renderLights[0].target.join(), moved.target.join(), 'Undo one light gesture');
      gui.app.ui.history.redo();
      gui.equal(commands.getSnapshot().renderLights[0].target.join(), rotated.target.join(), 'Redo light gesture');
      scene.renderFrame();
      await gui.clickAt(canvas, point(new Vector3(...camera.position)));
      gui.equal(setup.selected.name, 'Shot', 'Camera selected through the viewport');
      await drag(false);
      const movedCamera = commands.getSnapshot().renderCameras[0];
      gui.ok(new Vector3(...movedCamera.position).distanceTo(new Vector3(...camera.position)) > 0.1, 'Camera moved');
      await drag(true);
      const saved = commands.getSnapshot();
      const shot = saved.renderCameras[0];
      gui.ok(new Vector3(...movedCamera.target).distanceTo(new Vector3(...shot.target)) > 0.1, 'Camera rotated');
      await gui.clickAt(canvas, point(new Vector3(...rotated.position)));
      gui.equal(setup.selected.name, 'Light 1', 'Light selected through the viewport');
      gui.equal(gui.find('#render-source .selected').dataset.name, 'Light 1', 'The tree follows a viewport pick');
      gui.ok(gui.find('#render-camera [aria-current="true"] .tree-label').textContent === 'Shot', 'Output camera stays active');
      gui.click('#render-look');
      await gui.wait(() => view.imageReady && gui.find('#render-preview'), 'Camera overlay', 10000);
      gui.ok(gizmo.isVisible() && setup.active, 'Gizmo remains visible behind the camera view');
      const checkMinimized = () => {
        const overlay = gui.find('#render-preview').getBoundingClientRect();
        const viewport = gui.find('#viewport').getBoundingClientRect();
        const toolbar = gui.find('.viewport-toolbar').getBoundingClientRect();
        gui.ok(Math.abs(overlay.left + overlay.width / 2 - (viewport.left + viewport.width / 2)) < 1,
          'Small preview is centered horizontally');
        gui.ok(Math.abs(overlay.bottom - toolbar.bottom) < 1 && overlay.right < toolbar.left,
          'Small preview aligns with the bottom toolbar without covering it');
      };
      checkMinimized();
      gui.closeTo(setup.output.position.distanceTo(new Vector3(...shot.position)), 0, 'Edited shot restored');
      gui.closeTo(setup.target.distanceTo(new Vector3(...shot.target)), 0, 'Edited aim restored');
      const width = view.canvas.clientWidth;
      gui.click('#render-preview');
      gui.ok(view.canvas.clientWidth > width, 'Preview expands without changing output size');
      const expanded = gui.find('#render-preview').getBoundingClientRect();
      gui.equal(expanded.top, gui.find('#geom-browser').getBoundingClientRect().top, 'Expanded preview keeps its top position');
      gui.click('#render-preview');
      checkMinimized();
      gui.click('#view-reset');
      scene.renderFrame();
      gui.closeTo(setup.output.position.distanceTo(new Vector3(...shot.position)), 0, 'Navigation leaves the saved eye fixed');
      gui.click('#render-look');
      gui.ok(!gui.find('#render-preview') && gizmo.isVisible(), 'Hide only the overlay');
      gui.click('#render-tab-camera');
      gui.click('#render-camera .tree-item[data-name="Shot"]');
      gui.click('#render-action');
      gui.ok(setup.active && view.tracing && gui.find('#render-preview'), 'Start opens preview over the scene');
      gui.click('#workspace-design');
      gui.ok(!gui.find('#render-look') && !gui.find('#render-preview') && !setup.guides.markers.size, 'Design hides render tools');
      commands.applySnapshot(old);
      gui.ok(!commands.getSnapshot().renderLights, 'Opening an older project clears lights');
      commands.applySnapshot(saved);
      gui.equal(JSON.stringify(commands.getSnapshot().renderLights), JSON.stringify(saved.renderLights), 'Lights round trip');
    } finally {
      if(view.active) gui.click('#workspace-design');
      commands.applySnapshot(old);
    }
  }],
  ['Render workspace saves reusable cameras, lighting and fixed image dimensions', async (gui) => {
    const { scene, commands } = gui.app;
    const view = scene.modules.renderView;
    await gui.add('wing');
    const old = commands.getSnapshot();
    gui.click('#workspace-render');
    try {
      gui.click('#render-tab-camera');
      gui.choose('#render-projection', 'perspective');
      gui.enter('#render-fov', 32);
      gui.click('#render-tab-output');
      gui.choose('#render-resolution', 'hd');
      gui.click('#render-tab-light');
      gui.choose('#render-light', 'day');
      gui.click('#view-fit');
      gui.click('#render-tab-camera');
      gui.enter('#render-name', 'Front');
      gui.click('#render-add');
      const first = commands.getSnapshot().renderCameras[0];
      gui.equal(first.fov, 32, 'Lens saved');
      gui.equal(first.resolution, 'hd', 'Output saved');
      gui.click('#render-tab-output');
      gui.choose('#render-resolution', 'full');
      gui.choose('#render-resolution', 'portrait');
      gui.choose('#render-resolution', 'square');
      gui.click('#render-tab-light');
      gui.choose('#render-light', 'sunset');
      gui.click('#render-tab-camera');
      gui.choose('#render-projection', 'orthographic');
      gui.assertDisabled('#render-fov');
      gui.click('#view-reset');
      gui.click('#render-tab-camera');
      gui.enter('#render-name', 'Plan');
      gui.click('#render-add');
      gui.click('#render-camera .tree-item[data-name="Plan"]');
      gui.enter('#render-name', 'Front');
      gui.click('#render-update');
      gui.notifications.expect('render.camera', 'render.conflict');
      gui.click('#render-tab-camera');
      gui.enter('#render-name', 'Top');
      gui.click('#render-update');
      gui.click('#render-camera .tree-item[data-name=""]');
      gui.click('#render-camera .tree-item[data-name="Front"]');
      gui.click('#view-reset');
      gui.click('#render-recall');
      scene.renderFrame();
      const eye = view.setup.output;
      gui.ok(eye.isPerspectiveCamera && eye.fov === 32, 'Projection and angle recalled');
      gui.ok(eye.position.toArray().every((p, i) => Math.abs(p - first.position[i]) < 1e-8), 'Eye restored');
      gui.ok(view.setup.target.toArray().every((p, i) => Math.abs(p - first.target[i]) < 1e-8), 'Orbit center restored');
      gui.equal(view.light, 'day', 'Lighting recalled');
      gui.click('#render-save');
      const bytes = await gui.artifact('png');
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      gui.equal(image.width, 1280, 'Fixed output width');
      gui.equal(image.height, 720, 'Fixed output height');
      image.close();
      gui.click('#workspace-design');
      await gui.panel('io');
      gui.click('#save-wvsp');
      const saved = JSON.parse(new TextDecoder().decode(await gui.artifact('wvsp')));
      gui.equal(saved.renderCameras.map((item) => item.name).join(), 'Front,Top', 'Both cameras serialized');
      commands.applySnapshot(old);
      gui.ok(!commands.getSnapshot().renderCameras, 'Older project cannot inherit cameras');
      gui.click('#load-wvsp');
      await gui.wait(() => commands.getSnapshot().renderCameras?.length === 2, 'Saved cameras loaded');
      gui.click('#workspace-render');
      gui.ok(gui.find('#io-panel'), 'Workspace switch preserves the active sidebar panel');
      await gui.panel('geom');
      gui.click('#render-camera .tree-item[data-name="Top"]');
      scene.renderFrame();
      gui.ok(view.setup.output.isOrthographicCamera, 'Orthographic shot after reopening');
      gui.equal(view.resolution, 'square', 'Square output restored');
      gui.click('#render-delete');
      gui.click('#render-tab-camera');
      gui.click('#render-camera .tree-item[data-name="Front"]');
      gui.click('#render-delete');
      gui.ok(!commands.getSnapshot().renderCameras, 'Removing the last camera omits the optional project field');
      gui.app.ui.history.undo();
      gui.equal(commands.getSnapshot().renderCameras[0].name, 'Front', 'Undo restores the removed camera');
      gui.app.ui.history.redo();
      gui.ok(!commands.getSnapshot().renderCameras, 'Redo removes the camera again');
      gui.click('#render-tab-output');
      gui.choose('#render-resolution', 'viewport');
      gui.click('#render-tab-light');
      gui.choose('#render-light', 'studio');
      gui.click('#render-tab-camera');
      gui.enter('#render-fov', 45);
    } finally {
      if(view.active) gui.click('#workspace-design');
    }
  }]
];
