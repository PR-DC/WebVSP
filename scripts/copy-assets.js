/**
 * @file WebVSP copy assets script
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const projectRoot = path.resolve(process.cwd());
const target = process.argv[2] ?? 'renderer';
if(target !== 'renderer' && target !== 'web') {
  throw new Error('Expected an asset target of renderer or web.');
}
const distDir = path.join(projectRoot, 'dist', target);
const srcHtml = path.join(projectRoot, 'js', 'index.html');
const destHtml = path.join(distDir, 'index.html');
const srcCss = path.join(projectRoot, 'js', 'styles.css');
const destCss = path.join(distDir, 'styles.css');
const vendorDir = path.join(distDir, 'vendor');
const iconDir = path.join(projectRoot, 'assets', 'icons');
const destIconDir = path.join(distDir, 'assets', 'icons');
const iconFiles = (await readdir(iconDir)).filter((file) => file !== 'splash.bmp');
const imgDir = path.join(projectRoot, 'assets', 'img');
const destImgDir = path.join(distDir, 'assets', 'img');
const imgFiles = ['icon.svg', 'og-image.png'];
const pickrJsSrc = path.join(projectRoot, 'node_modules', '@simonwep', 'pickr', 'dist', 'pickr.min.js');
const pickrCssSrc = path.join(projectRoot, 'node_modules', '@simonwep', 'pickr', 'dist', 'themes', 'nano.min.css');
const driverCssSrc = new URL(import.meta.resolve('driver.js/dist/driver.css'));
const driverJsSrc = new URL(import.meta.resolve('driver.js'));
const pickrJsDest = path.join(vendorDir, 'pickr.min.js');
const pickrCssDest = path.join(vendorDir, 'pickr-nano.min.css');
const driverCssDest = path.join(vendorDir, 'driver.css');
const driverJsDest = path.join(vendorDir, 'driver.js');
const threeModuleSrc = path.join(projectRoot, 'node_modules', 'three', 'build', 'three.module.js');
const threeCoreSrc = path.join(projectRoot, 'node_modules', 'three', 'build', 'three.core.js');
const threeModuleDest = path.join(distDir, 'three.module.js');
const threeCoreDest = path.join(distDir, 'three.core.js');
const orbitSrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'controls', 'OrbitControls.js');
const orbitDest = path.join(distDir, 'OrbitControls.js');
const viewHelperSrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'helpers', 'ViewHelper.js');
const viewHelperDest = path.join(distDir, 'ViewHelper.js');
const mathDir = path.join(distDir, 'math');
const convexHullSrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'math', 'ConvexHull.js');
const convexHullDest = path.join(mathDir, 'ConvexHull.js');
const linesDir = path.join(distDir, 'lines');
const line2Src = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'lines', 'Line2.js');
const lineSegments2Src = path.join(
  projectRoot,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'lines',
  'LineSegments2.js'
);
const lineSegmentsGeometrySrc = path.join(
  projectRoot,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'lines',
  'LineSegmentsGeometry.js'
);
const lineMaterialSrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'lines', 'LineMaterial.js');
const lineGeometrySrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'lines', 'LineGeometry.js');
const line2Dest = path.join(linesDir, 'Line2.js');
const lineSegments2Dest = path.join(linesDir, 'LineSegments2.js');
const lineSegmentsGeometryDest = path.join(linesDir, 'LineSegmentsGeometry.js');
const lineMaterialDest = path.join(linesDir, 'LineMaterial.js');
const lineGeometryDest = path.join(linesDir, 'LineGeometry.js');
const postprocessingDir = path.join(distDir, 'postprocessing');
const shadersDir = path.join(distDir, 'shaders');
const utilsDir = path.join(distDir, 'utils');
const effectComposerSrc = path.join(
  projectRoot,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'postprocessing',
  'EffectComposer.js'
);
const renderPassSrc = path.join(
  projectRoot,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'postprocessing',
  'RenderPass.js'
);
const outlinePassSrc = path.join(
  projectRoot,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'postprocessing',
  'OutlinePass.js'
);
const passSrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'postprocessing', 'Pass.js');
const shaderPassSrc = path.join(
  projectRoot,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'postprocessing',
  'ShaderPass.js'
);
const maskPassSrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'postprocessing', 'MaskPass.js');
const copyShaderSrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'shaders', 'CopyShader.js');
const bufferGeometryUtilsSrc = path.join(
  projectRoot,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'utils',
  'BufferGeometryUtils.js'
);
const exportersDir = path.join(distDir, 'exporters');
const loadersDir = path.join(distDir, 'loaders');
const stlExporterSrc = path.join(
  projectRoot,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'exporters',
  'STLExporter.js'
);
const gltfExporterSrc = path.join(
  projectRoot,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'exporters',
  'GLTFExporter.js'
);
const stlExporterDest = path.join(exportersDir, 'STLExporter.js');
const gltfExporterDest = path.join(exportersDir, 'GLTFExporter.js');
const stlLoaderSrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'loaders', 'STLLoader.js');
const gltfLoaderSrc = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', 'loaders', 'GLTFLoader.js');
const stlLoaderDest = path.join(loadersDir, 'STLLoader.js');
const gltfLoaderDest = path.join(loadersDir, 'GLTFLoader.js');
const effectComposerDest = path.join(postprocessingDir, 'EffectComposer.js');
const renderPassDest = path.join(postprocessingDir, 'RenderPass.js');
const outlinePassDest = path.join(postprocessingDir, 'OutlinePass.js');
const passDest = path.join(postprocessingDir, 'Pass.js');
const shaderPassDest = path.join(postprocessingDir, 'ShaderPass.js');
const maskPassDest = path.join(postprocessingDir, 'MaskPass.js');
const copyShaderDest = path.join(shadersDir, 'CopyShader.js');
const bufferGeometryUtilsDest = path.join(utilsDir, 'BufferGeometryUtils.js');

await mkdir(distDir, { recursive: true });
await mkdir(postprocessingDir, { recursive: true });
await mkdir(shadersDir, { recursive: true });
await mkdir(utilsDir, { recursive: true });
await mkdir(vendorDir, { recursive: true });
// Dedicated module workers do not inherit the HTML import map. Resolve the
// three direct dependencies against the same vendored files in both builds.
for(const name of ['three-gpu-pathtracer', 'three-mesh-bvh']) {
  const root = path.join(projectRoot, 'node_modules', name);
  const source = await readFile(path.join(root, 'build', 'index.module.js'), 'utf8');
  await writeFile(path.join(vendorDir, name + '.js'), source
    .replaceAll("from 'three'", "from '../three.module.js'")
    .replaceAll("from 'three-mesh-bvh'", "from './three-mesh-bvh.js'")
    .replaceAll("from 'three/examples/jsm/postprocessing/Pass.js'", "from '../postprocessing/Pass.js'"));
  await copyFile(path.join(root, 'LICENSE'), path.join(vendorDir, name + '.LICENSE'));
}
for(const name of ['lights/RectAreaLightUniformsLib.js', 'lights/RectAreaLightTexturesLib.js', 'loaders/HDRLoader.js', 'libs/fflate.module.js']) {
  const source = path.join(projectRoot, 'node_modules', 'three', 'examples', 'jsm', name);
  await writeFile(path.join(vendorDir, path.basename(name)), (await readFile(source, 'utf8')).replaceAll("from 'three'", "from '../three.module.js'"));
}
const manifoldDir = path.join(vendorDir, 'manifold');
await mkdir(manifoldDir, { recursive: true });
for(const file of ['manifold.js', 'manifold.wasm', 'LICENSE']) {
  await copyFile(path.join(projectRoot, 'node_modules', 'manifold-3d', file), path.join(manifoldDir, file));
}
await mkdir(destIconDir, { recursive: true });
await mkdir(destImgDir, { recursive: true });
await mkdir(exportersDir, { recursive: true });
await mkdir(loadersDir, { recursive: true });
await mkdir(linesDir, { recursive: true });
await mkdir(mathDir, { recursive: true });
await copyFile(srcHtml, destHtml);
await copyFile(srcCss, destCss);
await Promise.all(iconFiles.map((file) => copyFile(path.join(iconDir, file), path.join(destIconDir, file))));
if(target === 'web') {
  const appIcons = path.join(projectRoot, 'assets', 'icons');
  const output = path.join(distDir, 'icons');
  await mkdir(output, { recursive: true });
  const entries = await readdir(appIcons, { withFileTypes: true });
  await Promise.all(entries.filter((entry) => entry.isFile()).map(({ name }) =>
    copyFile(path.join(appIcons, name), path.join(output, name))));
}
await Promise.all(imgFiles.map((file) => copyFile(path.join(imgDir, file), path.join(destImgDir, file))));
await copyFile(pickrJsSrc, pickrJsDest);
await copyFile(pickrCssSrc, pickrCssDest);
await copyFile(driverCssSrc, driverCssDest);
await copyFile(driverJsSrc, driverJsDest);
await copyFile(threeModuleSrc, threeModuleDest);
await copyFile(threeCoreSrc, threeCoreDest);
await copyFile(orbitSrc, orbitDest);
await copyFile(convexHullSrc, convexHullDest);
const viewHelperSource = await readFile(viewHelperSrc, 'utf8');
const tunedViewHelper = viewHelperSource
  .replace("const color4 = new Color( '#000000' );", "const color4 = new Color( '#2b3540' );")
  .replace('negXAxisHelper.material.opacity = 0.2;', 'negXAxisHelper.material.opacity = 0.55;')
  .replace('negYAxisHelper.material.opacity = 0.2;', 'negYAxisHelper.material.opacity = 0.55;')
  .replace('negZAxisHelper.material.opacity = 0.2;', 'negZAxisHelper.material.opacity = 0.55;')
  .replace('const x = domElement.offsetWidth - dim;', 'const x = domElement.offsetWidth - dim - 16;')
  .replace(
    'const y = renderer.isWebGPURenderer ? domElement.offsetHeight - dim : 0;',
    'const y = renderer.isWebGPURenderer ? domElement.offsetHeight - dim - 48 : 48;'
  )
  .replace(
    'const offsetX = rect.left + ( domElement.offsetWidth - dim );',
    'const offsetX = rect.left + ( domElement.offsetWidth - dim - 16 );'
  )
  .replace(
    'const offsetY = rect.top + ( domElement.offsetHeight - dim );',
    'const offsetY = rect.top + ( domElement.offsetHeight - dim - 48 );'
  )
  .replace(
    'mouse.x = ( ( event.clientX - offsetX ) / ( rect.right - offsetX ) ) * 2 - 1;',
    'mouse.x = ( ( event.clientX - offsetX ) / dim ) * 2 - 1;'
  )
  .replace(
    'mouse.y = - ( ( event.clientY - offsetY ) / ( rect.bottom - offsetY ) ) * 2 + 1;',
    'mouse.y = - ( ( event.clientY - offsetY ) / dim ) * 2 + 1;'
  );
await writeFile(viewHelperDest, tunedViewHelper);
await copyFile(effectComposerSrc, effectComposerDest);
await copyFile(renderPassSrc, renderPassDest);
await copyFile(outlinePassSrc, outlinePassDest);
await writeFile(passDest, (await readFile(passSrc, 'utf8')).replaceAll("from 'three'", "from '../three.module.js'"));
await copyFile(shaderPassSrc, shaderPassDest);
await copyFile(maskPassSrc, maskPassDest);
await copyFile(copyShaderSrc, copyShaderDest);
await copyFile(bufferGeometryUtilsSrc, bufferGeometryUtilsDest);
await copyFile(line2Src, line2Dest);
await copyFile(lineSegments2Src, lineSegments2Dest);
await copyFile(lineSegmentsGeometrySrc, lineSegmentsGeometryDest);
await copyFile(lineMaterialSrc, lineMaterialDest);
await copyFile(lineGeometrySrc, lineGeometryDest);
await copyFile(stlExporterSrc, stlExporterDest);
await copyFile(gltfExporterSrc, gltfExporterDest);
await copyFile(stlLoaderSrc, stlLoaderDest);
await copyFile(gltfLoaderSrc, gltfLoaderDest);
const humanDataSrc = path.join(projectRoot, 'assets', 'human_data');
const humanDataDest = path.join(distDir, 'assets', 'human_data');
await mkdir(humanDataDest, { recursive: true });
const humanDataFiles = await readdir(humanDataSrc);
await Promise.all(
  humanDataFiles.map((file) => copyFile(path.join(humanDataSrc, file), path.join(humanDataDest, file)))
);
humanDataFiles.forEach((file) => {
  console.log(`Copied ${path.join(humanDataSrc, file)} -> ${path.join(humanDataDest, file)}`);
});

console.log(`Copied ${srcHtml} -> ${destHtml}`);
console.log(`Copied ${srcCss} -> ${destCss}`);
console.log(`Copied ${pickrJsSrc} -> ${pickrJsDest}`);
console.log(`Copied ${pickrCssSrc} -> ${pickrCssDest}`);
console.log(`Copied ${driverCssSrc} -> ${driverCssDest}`);
console.log(`Copied ${driverJsSrc} -> ${driverJsDest}`);
iconFiles.forEach((file) => {
  console.log(`Copied ${path.join(iconDir, file)} -> ${path.join(destIconDir, file)}`);
});
imgFiles.forEach((file) => {
  console.log(`Copied ${path.join(imgDir, file)} -> ${path.join(destImgDir, file)}`);
});
console.log(`Copied ${stlExporterSrc} -> ${stlExporterDest}`);
console.log(`Copied ${gltfExporterSrc} -> ${gltfExporterDest}`);
console.log(`Copied ${stlLoaderSrc} -> ${stlLoaderDest}`);
console.log(`Copied ${gltfLoaderSrc} -> ${gltfLoaderDest}`);
console.log(`Copied ${threeModuleSrc} -> ${threeModuleDest}`);
console.log(`Copied ${threeCoreSrc} -> ${threeCoreDest}`);
console.log(`Copied ${orbitSrc} -> ${orbitDest}`);
console.log(`Copied ${viewHelperSrc} -> ${viewHelperDest}`);
console.log(`Copied ${effectComposerSrc} -> ${effectComposerDest}`);
console.log(`Copied ${renderPassSrc} -> ${renderPassDest}`);
console.log(`Copied ${outlinePassSrc} -> ${outlinePassDest}`);
console.log(`Copied ${passSrc} -> ${passDest}`);
console.log(`Copied ${shaderPassSrc} -> ${shaderPassDest}`);
console.log(`Copied ${maskPassSrc} -> ${maskPassDest}`);
console.log(`Copied ${copyShaderSrc} -> ${copyShaderDest}`);
console.log(`Copied ${bufferGeometryUtilsSrc} -> ${bufferGeometryUtilsDest}`);
console.log(`Copied ${line2Src} -> ${line2Dest}`);
console.log(`Copied ${lineSegments2Src} -> ${lineSegments2Dest}`);
console.log(`Copied ${lineSegmentsGeometrySrc} -> ${lineSegmentsGeometryDest}`);
console.log(`Copied ${lineMaterialSrc} -> ${lineMaterialDest}`);
console.log(`Copied ${lineGeometrySrc} -> ${lineGeometryDest}`);
