/**
 * @file Task instructions shared by the tool reference and automation catalog.
 * @license LGPL-3.0-or-later
 */

// Components use project type IDs. A blank list means the tool operates on the
// application, workspace or entire project. The localized examples are shared
// with the Info inspector through help.example.<tool> dictionary entries.
export const tools = {
  workspace: {
    title: 'Workspace and Info',
    description: 'Open panels from the sidebar. Info keeps inspecting until you press Escape or click its icon again. It intercepts clicks so you can inspect a destructive action safely.',
    commands: ['listTools', 'describeTool', 'describeField', 'describeControl', 'describeCommand', 'searchHelp', 'startTutorial'],
    related: ['settings', 'notifications', 'model', 'render']
  },
  render: {
    title: 'Render a model',
    description: 'Render keeps the Design viewport, grid and navigation. Open Scene to browse Cameras and Area lights. Current view follows the viewport. The plus button beside Cameras saves the current framing and render settings. The plus button beside Area lights adds a source. Select a row to edit it or use the eye to switch a light on or off. Select a saved camera to keep the shot fixed while orbiting. Update stores the name, lens and output settings. Select a camera or rectangular light in 3D and drag the same arrows and rotation balls used in Design. Each drag updates the saved object on release. Fit includes the cameras and lights. All cameras share the area lights. Use the camera icon on the bottom-right toolbar to show or hide the preview over the scene. Click the image to enlarge it or shrink it again. Start render uses fast progressive shading by default. Path tracing adds reflected light and can take over a minute to compile. Pause preserves samples. Stop returns to preview. Save PNG captures the visible result at the chosen pixel dimensions without guides. Choose Clear glass in the component material or set transmission and refractive index directly. Use the camera frame and Aim at surface to place a shot. Pick a focus point, set a nonzero aperture and render multiple perspective samples. Import a Radiance HDR panorama or rotate a procedural sky. Save a lighting setup to reuse the area lights and environment. Choose transparent background with shadows only for compositing. Custom sizes are in pixels. A positive noise threshold can end the render early. Output exports all saved cameras as a ZIP of PNGs or a single looping APNG around the current target.',
    commands: ['fitToVisible', 'setCameraMode', 'setViewAxis', 'saveRenderCamera', 'recallRenderCamera', 'removeRenderCamera'],
    related: ['view', 'model', 'settings']
  },
  notifications: {
    title: 'Notifications',
    description: 'Review recent failures and warnings after a rejected edit or file operation. Closing the panel preserves the list. Clearing the list does not undo model changes.',
    commands: [], related: ['boolean', 'files']
  },
  settings: {
    title: 'Display and language settings',
    description: 'Choose the camera projection, grid, axes, interface colors and display language. These preferences affect the workspace independently of the materials saved on components.',
    commands: ['setGridVisible', 'setOriginVisible', 'setTheme', 'setLanguage', 'setCameraMode'], related: ['view', 'appearance']
  },
  view: {
    title: 'Viewport and camera',
    description: 'Navigate the current scene and inspect its scale. Fit frames visible geometry. A camera change preserves component coordinates and the orientation of the model axes.',
    commands: ['fitToVisible', 'resetView', 'centerToVisible', 'setViewAxis'], related: ['section-view', 'settings', 'transform']
  },
  'section-view': {
    title: 'Section view',
    description: 'Move and rotate a clipping plane through the viewport. The cut is temporary. Exported meshes and physical properties still use the complete geometry.',
    commands: [], related: ['view', 'boolean', 'sections']
  },
  model: {
    title: 'Model tree and selection',
    description: 'Choose a component type before adding it. Use the tree or viewport to select an existing component. A tool with an active picking field receives the selection. Tree IDs remain stable across renames.',
    commands: ['addGeometry', 'getGeometry', 'getGeometryState', 'removeGeometry', 'renameGeometry', 'setGeometryVisible', 'selectGeometry', 'undo', 'redo'],
    related: ['transform', 'appearance', 'files']
  },
  files: {
    title: 'Projects, imports and exports',
    description: 'Save a WVSP project to retain editable parameters. Loading replaces the current project. STL and GLB exports use visible output geometry and the export scale. Mesh imports create external geometry.',
    commands: ['saveSnapshot', 'loadSnapshot', 'getSnapshot', 'applySnapshot', 'exportStl', 'exportGlb', 'checkBuildability'],
    related: ['model', 'solver', 'prop-import']
  },
  solver: {
    title: 'Finite element results',
    description: 'Load a DAT or BDF deck together with its matching PCH results. Choose a table before selecting a component. Result scales and filters affect this view independently of the parametric model.',
    commands: [], related: ['files', 'view']
  },
  appearance: {
    title: 'Material, display and tessellation',
    description: 'Choose a drawing mode or inherit it from the parent. Wire color and shading affect appearance. Sampling divisions change the triangles used for display, Boolean operations and physical calculations.',
    commands: ['setDisplayMode'], related: ['colors', 'model', 'mass'], components: '*'
  },
  colors: {
    title: 'Color picker',
    description: 'Open a material or wire swatch before picking a color. The active swatch determines which property receives the result. Material opacity also affects transparency.',
    commands: [], related: ['appearance', 'settings'], components: '*'
  },
  transform: {
    title: 'Move, rotate, scale and mirror',
    description: 'Place the selected component relative to its parent. Rotation uses the local reference point. Scale changes physical dimensions, including local shell thickness. Symmetry creates instances included in mass totals.',
    commands: [], related: ['model', 'wing', 'mass'], components: '*'
  },
  surface: {
    title: 'Surface type and thickness',
    description: 'Choose construction in Design. A thin skin uses local thickness for mass and inertia without adding triangles. A native thin wall uses station dimensions to form an inner surface. Use a preset only to intentionally share skin inputs.',
    commands: ['getComponentMassSettings', 'setComponentMassSettings', 'analyzeMassProperties'],
    related: ['mass', 'cog', 'sections', 'boolean'], components: '*'
  },
  mass: {
    title: 'Component mass and inertia',
    description: 'Set the distributed source on the Mass tab. Density uses material volume, mass per area uses surface area and assigned mass supplies a total. A separate point mass and its centroidal inertia move with the component.',
    commands: ['getComponentMassSettings', 'setComponentMassSettings', 'setTargetMass', 'analyzeMassProperties'],
    related: ['surface', 'cog', 'transform'], components: '*'
  },
  cog: {
    title: 'Mass properties and center of gravity',
    description: 'Choose complete, selected or individual results. Complete includes hidden components. Pick in the tree or viewport. A Boolean contributes through its result. Check unresolved inputs before using the centroidal tensor.',
    commands: ['analyzeMassProperties', 'getComponentMassSettings'], related: ['mass', 'surface', 'boolean']
  },
  boolean: {
    title: 'Boolean operations',
    description: 'Pick the target first. Union, intersection and subtraction require two closed solids. Trim keeps the outside or inside of a closed tool without closing the cut. Cap fills simple boundary loops. Thicken needs one surface and positive thickness. The result owns its density and its editable inputs.',
    commands: ['setBoolean', 'getFaceSource', 'removeGeometry', 'setComponentMassSettings'],
    related: ['primitives', 'surface', 'mass', 'notifications'], components: ['boolean']
  },
  wing: {
    title: 'Wing planform',
    description: 'Plan span measures the modeled side before symmetry. Editing it in Design scales every panel span proportionally. Editing either end chord redistributes chords along the span. Plan angles propagate to each panel.',
    commands: [], related: ['panels', 'airfoil', 'control-surfaces', 'transform'], components: ['wing']
  },
  panels: {
    title: 'Wing panels',
    description: 'Choose the panel before changing its local span, chords or angles. Splitting introduces another editable segment. The sum of panel spans determines the plan span. Keep panel endpoints and airfoil stations consistent in snapshots.',
    commands: [], related: ['wing', 'airfoil', 'control-surfaces'], components: ['wing']
  },
  'control-surfaces': {
    title: 'Wing control surfaces',
    description: 'Choose an enabled surface on a wing. Span limits are fractions measured from root to tip, with the end after the start. Chord fractions control the moving portion. Deflection rotates it about the hinge. Check clearance at both ends.',
    commands: [], related: ['wing', 'panels', 'surface'], components: ['wing']
  },
  fuselage: {
    title: 'Fuselage design',
    description: 'Length sets the scale for normalized station positions. Cross sections define the loft and the design surface setting governs construction. Check station order after changing proportions.',
    commands: [], related: ['sections', 'skinning', 'surface'], components: ['fuselage']
  },
  sections: {
    title: 'Body cross sections',
    description: 'Choose the active station before editing its position, dimensions or profile family. Adjacent stations determine the loft. A wall setting on an individual fuselage station overrides its current local gauge.',
    commands: [], related: ['fuselage', 'airfoil', 'skinning', 'revolution'], components: ['fuselage', 'bor', 'rocket-body']
  },
  skinning: {
    title: 'Loft continuity and tangents',
    description: 'Select a station, a side and the continuity order. C0 matches position, C1 adds tangent continuity and C2 adds curvature continuity. Enable an override before entering a tangent or curvature. Symmetry and equality link edits.',
    commands: [], related: ['sections', 'fuselage'], components: ['fuselage']
  },
  airfoil: {
    title: 'Airfoil and section profiles',
    description: 'Select the station and family first. Only parameters used by that family affect the profile. Blade, wing and body profiles have separate storage. A thickness ratio describes shape independently of material skin thickness.',
    commands: [], related: ['wing', 'sections', 'blade', 'curves'], components: ['wing', 'prop', 'fuselage', 'bor', 'rocket-body']
  },
  rocket: {
    title: 'Rocket body and nose',
    description: 'Choose a nose family before adjusting its profile. Nose length is a fraction of total length. Stations define the body radius and wall thickness. Keep stations ordered and the wall within the local radius.',
    commands: [], related: ['surface', 'curves', 'sections'], components: ['rocket-body']
  },
  primitives: {
    title: 'Primitive shapes and pod',
    description: 'Choose a shape and edit its local dimensions. A sphere uses a radius, cylinders and cones use a diameter and ellipsoids use three semi-axes. Disks and planes are open sheets. A pod uses length divided by fineness ratio for maximum diameter.',
    commands: ['setPrimitiveShape'], related: ['boolean', 'surface', 'transform'],
    components: ['box', 'sphere', 'cylinder', 'cone', 'disk', 'plane', 'ellipsoid', 'pod']
  },
  duct: {
    title: 'Duct',
    description: 'Set the closed spine dimensions before editing the section swept around it. Chord sets profile size. Thickness and camber are chord ratios. Check the inside surface at tight bends.',
    commands: [], related: ['airfoil', 'section-view'], components: ['duct']
  },
  revolution: {
    title: 'Body of revolution',
    description: 'Set the revolution diameter and angle, then edit the generating section. Check the profile near the axis for overlap after changing the diameter.',
    commands: [], related: ['sections', 'section-view'], components: ['bor']
  },
  'prop-import': {
    title: 'Import propeller geometry',
    description: 'Select an existing propeller. Import one OpenVSP BEM, QBlade BLD or APC PE0 geometry file. Include referenced PLR and AFL files in the same QBlade selection. Verify diameter and blade count before replacing the blade data.',
    commands: [], related: ['propeller', 'blade', 'airfoil'], components: ['prop']
  },
  propeller: {
    title: 'Propeller design',
    description: 'Choose blades, disk or both. Diameter sets the radius scale. Blade count distributes copies about the shaft. Pitch can be controlled by the angle at three quarters radius or by feather. Rotation changes azimuth.',
    commands: [], related: ['prop-import', 'blade', 'fold'], components: ['prop']
  },
  blade: {
    title: 'Blade distributions and sections',
    description: 'Select a radial distribution or individual section. The radius fraction locates a section along the blade. Section transforms act locally. Rebuilding thickness from profiles replaces the edited distribution.',
    commands: [], related: ['propeller', 'airfoil', 'curves', 'fold'], components: ['prop']
  },
  fold: {
    title: 'Blade folding',
    description: 'Position the fold hinge relative to the propeller. Azimuth and elevation determine its direction. Folding rotates the blade around that line, so the same angle can give different clearances.',
    commands: [], related: ['propeller', 'blade'], components: ['prop']
  },
  human: {
    title: 'Human dimensions',
    description: 'Choose the reference population and adjust measurements or percentiles. Stature and body mass affect proportions. With automatic density, volume and mass determine the resulting density.',
    commands: [], related: ['pose', 'mass', 'view'], components: ['human']
  },
  pose: {
    title: 'Human pose',
    description: 'Select the starting posture before fine adjustments. Left and right refer to the human model. Disable symmetry for independent limbs. Pose affects the modeled envelope and mass distribution.',
    commands: [], related: ['human', 'cog'], components: ['human']
  },
  image: {
    title: 'Reference image',
    description: 'Choose an image and set its physical dimensions. Keeping aspect ratio links width and height. Placement and rotation use the same transform controls as other components.',
    commands: [], related: ['transform', 'view'], components: ['image']
  },
  curves: {
    title: 'Curve editor',
    description: 'Select the owning distribution or profile first. Each point has a coordinate and ordinate in that curve’s convention. Interpolation determines the shape between points. Zooming changes the editing view.',
    commands: [], related: ['blade', 'airfoil', 'rocket'], components: ['wing', 'fuselage', 'rocket-body', 'bor', 'prop']
  }
};
