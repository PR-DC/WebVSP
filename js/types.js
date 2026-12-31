/**
 * @file WebVSP types module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {typeof import('three')} THREE */

/** @typedef {import('./ui/geometry-browser-panel.js').GeometryState} GeometryState */

/** @typedef {import('./geometry/geometry-types.js').GeometryType} GeometryType */

/**
 * Geometry display style. Solid draws filled surfaces, wireframe draws tessellation edges, and shaded-wire draws both.
 * @typedef {'solid' | 'wireframe' | 'shaded-wire'} DisplayMode
 */

/**
 * Projection used by the viewport or a saved camera.
 * @typedef {'perspective' | 'orthographic'} CameraMode
 */

/**
 * @typedef {'dark' | 'light'} ThemeName
 */

/**
 * Red, green, and blue channels in the normalized 0 to 1 RGB range.
 * @typedef {object} ColorRgb
 * @property {number} r Red channel.
 * @jsonConstraint r {"minimum":0,"maximum":1}
 * @property {number} g Green channel.
 * @jsonConstraint g {"minimum":0,"maximum":1}
 * @property {number} b Blue channel.
 * @jsonConstraint b {"minimum":0,"maximum":1}
 */

/**
 * Shading parameters for a component surface.
 * @typedef {object} GeometryMaterial
 * @property {string} name Editable material label.
 * @property {ColorRgb} ambient Material response to ambient light.
 * @property {ColorRgb} diffuse Base surface color in directional lighting.
 * @property {ColorRgb} specular Reflective highlight color.
 * @property {ColorRgb} emissive Color emitted independently of the scene lights.
 * @property {number} alpha Opacity from 0 (transparent) to 1 (opaque).
 * @jsonConstraint alpha {"minimum":0,"maximum":1}
 * @property {number} shininess Phong highlight exponent. Higher values produce a smaller highlight.
 * @jsonConstraint shininess {"minimum":0}
 * @property {number} [roughness] Render microfacet roughness from polished to matte. Defaults to an estimate from shininess.
 * @jsonConstraint roughness {"minimum":0,"maximum":1}
 * @property {number} [metalness] Metallic fraction. Defaults to 0.88 on metal presets and zero elsewhere.
 * @jsonConstraint metalness {"minimum":0,"maximum":1}
 * @property {number} [transmission] Light transmitted through glass, independent of alpha. Defaults to zero.
 * @jsonConstraint transmission {"minimum":0,"maximum":1}
 * @property {number} [ior] Refractive index for dielectric surfaces. Defaults to 1.5.
 * @jsonConstraint ior {"minimum":1,"maximum":2.333}
 */

/**
 * Component surface material and wireframe color.
 * @typedef {object} GeometryAppearance
 * @property {string} wireColor Wireframe color in #RRGGBB notation.
 * @jsonConstraint wireColor {"pattern":"^#[0-9A-Fa-f]{6}$"}
 * @property {GeometryMaterial} material Surface shading values.
 */

/**
 * NACA 6-series thickness family. Use standard for the conventional section or a for the modified 6A section.
 * @typedef {'standard' | 'a'} SixSeriesVariant
 */

/**
 * Optional project skin preset.
 * @typedef {object} MassSettings
 * @property {string} [material] Descriptive name of the optional mass preset, independent of display material.
 * @property {number} [shellThickness] Preset in model lengths. Zero (default) means unset.
 * @jsonConstraint shellThickness {"minimum":0}
 * @property {number} [density] Preset density in mass per cubic model length. Defaults to zero.
 * @jsonConstraint density {"minimum":0}
 */

/**
 * Component mass inputs and cached geometry measurements. The six local inertia entries
 * are used only in specified mode. Off-diagonal values are signed tensor entries.
 * @typedef {object} MassProps
 * @property {'auto' | 'solid' | 'shell' | 'specified' | 'excluded'} [construction] Auto follows the design. Solid and shell are legacy input values migrated on load. Specified uses pointMass and the local centroidal tensor alone.
 * @property {'density' | 'area' | 'assigned'} [massSource] Distributed mass from density (default), mass per area or assigned mass.
 * @property {number} [assignedMass] Total distributed mass over all copies, excluding the point. Defaults to zero.
 * @jsonConstraint assignedMass {"minimum":0}
 * @property {number} [shellThickness] Local shell thickness before scaling. Zero (default) is unset.
 * @jsonConstraint shellThickness {"minimum":0}
 * @property {boolean} [usePreset] Use project shell thickness and density. Defaults to false.
 * @property {'mid' | 'outer' | 'inner'} [shellReference] Mesh at mid-plane (default), outer or inner face.
 * @property {boolean} [flipNormal] Reverse the direction of a one-sided shell offset.
 * @property {'none' | 'x' | 'y' | 'z'} [taperAxis] Linear interpolation from local minimum to maximum. Defaults to none.
 * @property {number} [endThickness] End thickness for a tapered shell in local length units. Zero permits a tapered edge.
 * @jsonConstraint endThickness {"minimum":0}
 * @property {number} density Mass per cubic model length for solids and finite skins.
 * @property {number} massArea Mass per unit surface area for shell geometry.
 * @property {boolean} shell Compatibility flag for shell construction. Older files with shell enabled use massArea.
 * @property {number} priority Mass-model precedence value recorded by the editor.
 * @property {number} pointMass Nonnegative concentrated mass added once per component, including when symmetry is enabled.
 * @property {number} cgX Point mass X coordinate in component-local length units before the component transform.
 * @property {number} cgY Point mass Y coordinate in component-local length units before the component transform.
 * @property {number} cgZ Point mass Z coordinate in component-local length units before the component transform.
 * @property {number} ixx XX mass moment of inertia in mass × length squared.
 * @property {number} iyy YY mass moment of inertia in mass × length squared.
 * @property {number} izz ZZ mass moment of inertia in mass × length squared.
 * @property {number} ixy XY cross term of inertia in mass × length squared.
 * @property {number} ixz XZ cross term of inertia in mass × length squared.
 * @property {number} iyz YZ cross term of inertia in mass × length squared.
 * @property {number} mass Cached mass in project mass units, recomputed on load.
 * @property {number} volume Validated mesh volume in cubic model lengths. This cached field is independent of analytical skin thickness.
 * @property {number} area Surface area in squared model length units.
 */

/**
 * Copies of a component reflected in coordinate planes or repeated about a coordinate axis.
 * @typedef {object} SymmetryParams
 * @property {boolean} planarXY Reflect across XY, negating Z.
 * @property {boolean} planarXZ Reflect across XZ, negating Y.
 * @property {boolean} planarYZ Reflect across YZ, negating X.
 * @property {'none' | 'x' | 'y' | 'z'} axialAxis Axis for evenly spaced rotational copies. Use none to disable.
 * @property {number} axialCount Number of positions in one full axial pattern, including the original. The editor starts at 2.
 * @jsonConstraint axialCount {"type":"integer","minimum":1}
 */

/**
 * Component translation, rotation, uniform scale, and symmetry. Rotations are degrees.
 * @typedef {object} XFormParams
 * @property {number} xLoc X translation in model length units.
 * @property {number} yLoc Y translation in model length units.
 * @property {number} zLoc Z translation in model length units.
 * @property {number} xRot Rotation about X in degrees.
 * @property {number} yRot Rotation about Y in degrees.
 * @property {number} zRot Rotation about Z in degrees.
 * @property {number} rotOriginX Local X coordinate of the rotation origin in model length units.
 * @property {number} scale Uniform scale factor. Use 1 to retain the nominal dimensions.
 * @jsonConstraint scale {"exclusiveMinimum":0}
 * @property {SymmetryParams} symmetry Plane reflections and axial repetition.
 */

/**
 * @typedef {object} GeometryRender
 * @property {boolean} [booleanInput] Exclude construction inputs from assembly mass and exports even when shown.
 * @property {string} [booleanError] Transient evaluation failure. Visible failed results block mesh export.
 * @property {THREE.Group} group
 * @property {THREE.Group} pivot
 * @property {THREE.Mesh} mesh
 * @property {Map<string, GeometryRenderPart>} [parts] Separately named meshes owned by this component, such as wing control surfaces.
 * @property {THREE.MeshPhongMaterial | THREE.MeshBasicMaterial} [baseMaterial]
 * @property {THREE.MeshBasicMaterial} [wireMaterial]
 * @property {THREE.LineSegments} [wire]
 * @property {THREE.Object3D[]} [sectionWires]
 * @property {Float32Array[]} [sectionRows]
 * @property {THREE.Object3D[]} [sectionInnerWires]
 * @property {Float32Array[]} [sectionInnerRows]
 * @property {THREE.LineSegments} [sectionBox]
 * @property {THREE.Object3D[]} [skinGuides]
 * @property {Float32Array[]} [skinGuideRows]
 * @property {boolean} [skinGuidesEnabled]
 * @property {number | null} [activeSectionIndex]
 * @property {boolean} [activeSectionEnabled]
 * @property {number | null} [activeSectionBoxIndex]
 * @property {boolean} [activeSectionBoxEnabled]
 * @property {DisplayMode | null} [displayMode]
 * @property {THREE.Object3D[]} symmetry
 * @property {string} [wireColor]
 * @property {GeometryMaterial} [materialParams]
 * @property {'lit' | 'unlit'} [materialMode]
 * @property {THREE.Texture | null} [texture]
 * @property {string | null} [textureSrc]
 */

/**
 * One separately named mesh below a component's transform and appearance.
 * @typedef {object} GeometryRenderPart
 * @property {string} id Stable sub-element identifier.
 * @property {string} label Exported part name.
 * @property {THREE.Mesh} mesh Shaded or wireframe part mesh.
 * @property {THREE.LineSegments} [wire] Optional shaded-wire overlay.
 */

/**
 * Profile family as accepted by the mesh generator. Choose the family before setting its shape parameters.
 * @typedef {'four_series' | 'four_digit_mod' | 'five_digit' | 'five_digit_mod' | 'six_series' | 'one_six_series' | 'sixteen_series' | 'biconvex' | 'wedge' | 'cst_airfoil' | 'vkt_airfoil' | 'point' | 'circle' | 'ellipse' | 'super_ellipse' | 'rectangle' | 'rounded_rectangle' | 'general_fuse' | 'file_fuse' | 'edit_curve' | 'ac25_773' | 'af_file'} AirfoilType
 */

/**
 * Two-dimensional point in a saved profile. The interpretation depends on the profile family.
 * @typedef {object} ProfilePoint
 * @property {number} x First profile coordinate (chordwise for an airfoil).
 * @property {number} z Second profile coordinate (vertical for an airfoil).
 */

/**
 * Airfoil or blade profile definition. Optional settings apply only to the selected profile family.
 * @typedef {object} AirfoilParams
 * @property {AirfoilType} type Profile family. Irrelevant families’ optional fields are retained but do not influence the selected profile.
 * @property {number} [thickness] Maximum thickness divided by chord.
 * @property {number} [camber] Camber parameter. For conventional cambered profiles this is camber divided by chord. Families such as NACA 6-series use it as a mean-line input.
 * @property {number} [camberLoc] Chord fraction of maximum camber, measured aft from the leading edge.
 * @property {boolean} [sharpTE] Close the trailing edge to a sharp point.
 * @property {number} [superEllipseN] Exponent shaping the superellipse. A value of 2 gives an ellipse.
 * @property {number} [roundedRectRadius] Corner-radius parameter of the rounded-rectangle family.
 * @property {number} [thickLoc] Chord fraction of maximum thickness for modified NACA profiles.
 * @property {number} [leRadiusIndex] Leading-edge radius index of the modified NACA profile.
 * @property {number} [sixSeries] Numeric NACA 6-series designation as chosen in the editor.
 * @property {number} [sixSeriesA] NACA 6-series mean-line parameter a.
 * @property {SixSeriesVariant} [sixSeriesVariant] Conventional or 6A thickness distribution.
 * @property {number} [wedgeZCamber] Peak parabolic camber offset at midchord, expressed as a fraction of chord.
 * @property {boolean} [wedgeSymmetric] Mirror the upper wedge settings onto the lower surface.
 * @property {number} [wedgeThickLocLow] Chord fraction of the lower wedge peak thickness.
 * @property {number} [wedgeFlatUp] Chord fraction extending the upper flat region aft of maximum thickness.
 * @property {number} [wedgeFlatLow] Chord fraction extending the lower flat region aft of maximum thickness.
 * @property {number} [wedgeUForeUp] Stored upper-surface forward control. The current wedge generator does not apply it.
 * @property {number} [wedgeUForeLow] Stored lower-surface forward control. The current wedge generator does not apply it.
 * @property {number} [wedgeDuUp] Stored upper-surface control interval. The current wedge generator does not apply it.
 * @property {number} [wedgeDuLow] Stored lower-surface control interval. The current wedge generator does not apply it.
 * @property {number} [vktEpsilon] Von Kármán–Trefftz thickness parameter epsilon.
 * @property {number} [vktKappa] Von Kármán–Trefftz camber parameter kappa.
 * @property {number} [vktTau] Von Kármán–Trefftz trailing-edge angle parameter tau.
 * @property {number | null} [cstDegreeUpper] Bernstein polynomial degree of the upper CST surface.
 * @property {number | null} [cstDegreeLower] Bernstein polynomial degree of the lower CST surface.
 * @property {number[] | null} [cstUpper] Upper surface CST coefficients ordered from leading edge to trailing edge.
 * @property {number[] | null} [cstLower] Lower surface CST coefficients ordered from leading edge to trailing edge.
 * @property {number} [generalFuseMaxWidthLoc] Vertical station of maximum width for the general fuselage profile.
 * @property {number} [generalFuseCornerRadius] Corner-rounding parameter for the general fuselage profile.
 * @property {number} [generalFuseTopTanAngle] Upper tangent direction in degrees for the general fuselage profile.
 * @property {number} [generalFuseBottomTanAngle] Lower tangent direction in degrees for the general fuselage profile.
 * @property {number} [generalFuseTopStrength] Top tangent strength for the general fuselage profile.
 * @property {number} [generalFuseBottomStrength] Bottom tangent strength for the general fuselage profile.
 * @property {number} [generalFuseUpperStrength] Upper-side tangent strength for the general fuselage profile.
 * @property {number} [generalFuseLowerStrength] Lower-side tangent strength for the general fuselage profile.
 * @property {CurveType} [editCurveType] Interpolation or control-point mode for an editable section.
 * @property {ProfilePoint[] | null} [editCurvePoints] Embedded editable profile points in the section’s local 2D coordinates.
 * @property {'left' | 'right'} [cockpitSide] Side used by the AC 25.773 cockpit-visibility profile.
 * @property {string | null} [fileName] Original imported filename for display. The file path is not needed to reconstruct the geometry.
 * @property {ProfilePoint[] | null} [filePoints] Embedded point sequence for a file-supplied profile. Preserve the perimeter ordering produced by the WebVSP importer.
 */

/**
 * Profile families available for cross sections. Shape-family values match AirfoilType.
 * @typedef {AirfoilType} CrossSectionType
 */

/**
 * Fuselage or body-of-revolution profile. Width and height are model lengths; airfoil-family settings use chord fractions.
 * @typedef {object} CrossSectionParams
 * @property {CrossSectionType} type Profile family used to construct the cross section.
 * @property {number} width Total horizontal size of the local profile in model length units.
 * @property {number} height Total vertical size in model length units.
 * @property {number} [thickness] Maximum thickness divided by chord.
 * @property {number} [camber] Camber parameter. For conventional cambered profiles this is camber divided by chord. Families such as NACA 6-series use it as a mean-line input.
 * @property {number} [camberLoc] Chord fraction of maximum camber, measured aft from the leading edge.
 * @property {boolean} [sharpTE] Close the trailing edge to a sharp point.
 * @property {number} [superEllipseN] Exponent shaping the superellipse. A value of 2 gives an ellipse.
 * @property {number} [roundedRectRadius] Corner-radius parameter of the rounded-rectangle family.
 * @property {number} [thickLoc] Chord fraction of maximum thickness for modified NACA profiles.
 * @property {number} [leRadiusIndex] Leading-edge radius index of the modified NACA profile.
 * @property {number} [sixSeries] Numeric NACA 6-series designation as chosen in the editor.
 * @property {number} [sixSeriesA] NACA 6-series mean-line parameter a.
 * @property {SixSeriesVariant} [sixSeriesVariant] Conventional or 6A thickness distribution.
 * @property {number} [wedgeZCamber] Peak parabolic camber offset at midchord, expressed as a fraction of chord.
 * @property {boolean} [wedgeSymmetric] Mirror the upper wedge settings onto the lower surface.
 * @property {number} [wedgeThickLocLow] Chord fraction of the lower wedge peak thickness.
 * @property {number} [wedgeFlatUp] Chord fraction extending the upper flat region aft of maximum thickness.
 * @property {number} [wedgeFlatLow] Chord fraction extending the lower flat region aft of maximum thickness.
 * @property {number} [wedgeUForeUp] Stored upper-surface forward control. The current wedge generator does not apply it.
 * @property {number} [wedgeUForeLow] Stored lower-surface forward control. The current wedge generator does not apply it.
 * @property {number} [wedgeDuUp] Stored upper-surface control interval. The current wedge generator does not apply it.
 * @property {number} [wedgeDuLow] Stored lower-surface control interval. The current wedge generator does not apply it.
 * @property {number} [vktEpsilon] Von Kármán–Trefftz thickness parameter epsilon.
 * @property {number} [vktKappa] Von Kármán–Trefftz camber parameter kappa.
 * @property {number} [vktTau] Von Kármán–Trefftz trailing-edge angle parameter tau.
 * @property {number | null} [cstDegreeUpper] Bernstein polynomial degree of the upper CST surface.
 * @property {number | null} [cstDegreeLower] Bernstein polynomial degree of the lower CST surface.
 * @property {number[] | null} [cstUpper] Upper surface CST coefficients ordered from leading edge to trailing edge.
 * @property {number[] | null} [cstLower] Lower surface CST coefficients ordered from leading edge to trailing edge.
 * @property {number} [generalFuseMaxWidthLoc] Vertical station of maximum width for the general fuselage profile.
 * @property {number} [generalFuseCornerRadius] Corner-rounding parameter for the general fuselage profile.
 * @property {number} [generalFuseTopTanAngle] Upper tangent direction in degrees for the general fuselage profile.
 * @property {number} [generalFuseBottomTanAngle] Lower tangent direction in degrees for the general fuselage profile.
 * @property {number} [generalFuseTopStrength] Top tangent strength for the general fuselage profile.
 * @property {number} [generalFuseBottomStrength] Bottom tangent strength for the general fuselage profile.
 * @property {number} [generalFuseUpperStrength] Upper-side tangent strength for the general fuselage profile.
 * @property {number} [generalFuseLowerStrength] Lower-side tangent strength for the general fuselage profile.
 * @property {CurveType} [editCurveType] Interpolation or control-point mode for an editable section.
 * @property {ProfilePoint[] | null} [editCurvePoints] Embedded editable profile points in the section’s local 2D coordinates.
 * @property {'left' | 'right'} [cockpitSide] Side used by the AC 25.773 cockpit-visibility profile.
 * @property {string | null} [fileName] Original imported filename for display. The file path is not needed to reconstruct the geometry.
 * @property {ProfilePoint[] | null} [filePoints] Embedded point sequence for a file-supplied profile. Preserve the perimeter ordering produced by the WebVSP importer.
 * @jsonConstraint width {"minimum":0}
 * @jsonConstraint height {"minimum":0}
 */

/**
 * Plan-level wing settings. Explicit wing sections and airfoils take precedence over their seed values when present.
 * @typedef {object} WingParams
 * @property {number} span Spanwise length in model units. A mirrored semispan produces twice that total span.
 * @property {number} rootChord Root-edge chord length in model units.
 * @property {number} tipChord Tip-edge chord length in model units.
 * @property {number} sweep Sweep angle in degrees. Positive angles move the panel tip aft.
 * @property {number} dihedral Dihedral angle in degrees, positive for an upward panel.
 * @property {number} twist Panel twist angle in degrees.
 * @property {number} twistLoc Chord fraction of the twist pivot.
 * @property {number} camber Camber parameter. For conventional cambered profiles this is camber divided by chord. Families such as NACA 6-series use it as a mean-line input.
 * @property {number} camberLoc Chord fraction of maximum camber, measured aft from the leading edge.
 * @property {number} thickness Maximum thickness divided by chord.
 * @property {boolean} sharpTE Close the trailing edge to a sharp point.
 * @property {boolean} [solid] Close the root and tip so the wing is a solid surface.
 * @property {number} chordDivs Number of chordwise or profile sampling divisions used by the mesh.
 * @jsonConstraint chordDivs {"type":"integer","minimum":3}
 * @property {number} spanDivs Default spanwise tessellation count used when seeding a new wing panel.
 * @jsonConstraint spanDivs {"type":"integer","minimum":1}
 * @jsonConstraint span {"exclusiveMinimum":0}
 * @jsonConstraint rootChord {"exclusiveMinimum":0}
 * @jsonConstraint tipChord {"minimum":0}
 * @jsonConstraint twistLoc {"minimum":0,"maximum":1}
 */

/**
 * One root-to-tip wing panel. A mirrored wing has the corresponding panel on the opposite side.
 * @typedef {object} WingSection
 * @property {string} id Stable identifier for use by the editor.
 * @jsonConstraint id {"minLength":1}
 * @property {string} name Name shown in the editor.
 * @property {number} span Spanwise length in model units. A mirrored semispan produces twice that total span.
 * @property {number} rootChord Root-edge chord length in model units.
 * @property {number} tipChord Tip-edge chord length in model units.
 * @property {number} sweep Sweep angle in degrees. Positive angles move the panel tip aft.
 * @property {number} sweepLoc Primary sweep-reference chord fraction saved by the editor. The current mesh uses the sweep angle at the leading edge.
 * @property {number} secSweepLoc Secondary sweep-reference chord fraction saved by the editor. The current mesh uses the sweep angle at the leading edge.
 * @property {number} dihedral Dihedral angle in degrees, positive for an upward panel.
 * @property {number} twist Panel twist angle in degrees.
 * @property {number} twistLoc Chord fraction of the twist pivot.
 * @property {number} sectUTess Longitudinal subdivisions for this panel or the segment following this station.
 * @jsonConstraint sectUTess {"type":"integer","minimum":1}
 * @jsonConstraint span {"exclusiveMinimum":0}
 * @jsonConstraint rootChord {"exclusiveMinimum":0}
 * @jsonConstraint tipChord {"minimum":0}
 * @jsonConstraint twistLoc {"minimum":0,"maximum":1}
 * @jsonConstraint sweepLoc {"minimum":0,"maximum":1}
 * @jsonConstraint secSweepLoc {"minimum":0,"maximum":1}
 */

/**
 * @typedef {'span' | 'rootChord' | 'tipChord' | 'sweep' | 'sweepLoc' | 'secSweepLoc' | 'dihedral' | 'twist' | 'twistLoc'} WingSectionNumericKey
 */

/**
 * Ordered wing panels plus the section editor state.
 * @typedef {object} WingSectionState
 * @property {WingSection[]} sections Section records in mesh order.
 * @jsonConstraint sections {"minItems":1}
 * @property {number} activeIndex Zero-based section currently selected in the editor.
 * @jsonConstraint activeIndex {"type":"integer","minimum":0}
 * @property {WingSection | null} clipboard Copied section held by the editor, or null for an empty clipboard.
 */

/**
 * Wing profiles ordered from root to tip. The number of profiles is the number of panels plus one.
 * @typedef {object} AirfoilsState
 * @property {AirfoilParams[]} sections Profiles from root to tip, one per panel boundary.
 * @jsonConstraint sections {"minItems":2}
 * @property {number} activeIndex Zero-based section currently selected in the editor.
 * @jsonConstraint activeIndex {"type":"integer","minimum":0}
 */

/**
 * A separately rendered and exported movable region cut from a wing trailing edge.
 * Span positions are fractions of the complete modeled semispan, before symmetry.
 * Chord fractions are the control-surface chord divided by the local wing chord.
 * @typedef {object} WingControlSurface
 * @property {number} [shellThickness] Override wing skin gauge in local model lengths. Zero or omitted inherits the wing gauge.
 * @jsonConstraint shellThickness {"minimum":0}
 * @property {string} id Stable sub-element identifier used by the editor and mesh exports.
 * @jsonConstraint id {"minLength":1}
 * @property {string} name Part name shown in the editor and written to named mesh exports.
 * @property {'aileron' | 'flap' | 'elevator' | 'rudder' | 'spoiler' | 'custom'} kind Semantic surface kind; geometry is controlled by the remaining fields.
 * @property {boolean} enabled Whether this surface cuts the wing and is emitted as a separate part.
 * @property {number} spanStart Inboard edge as a semispan fraction.
 * @property {number} spanEnd Outboard edge as a semispan fraction.
 * @property {number} rootChordFraction Surface chord divided by local wing chord at the inboard edge.
 * @property {number} tipChordFraction Surface chord divided by local wing chord at the outboard edge.
 * @property {boolean} gapEnabled Whether to create physical clearance around the hinge and spanwise edges.
 * @property {number} gap Full clearance between the surface and fixed wing, in model length units.
 * @property {number} deflection Rotation about the three-dimensional hinge line in degrees. Positive deflection moves a horizontal wing trailing edge downward.
 * @jsonConstraint spanStart {"minimum":0,"maximum":1}
 * @jsonConstraint spanEnd {"minimum":0,"maximum":1}
 * @jsonConstraint rootChordFraction {"exclusiveMinimum":0,"maximum":1}
 * @jsonConstraint tipChordFraction {"exclusiveMinimum":0,"maximum":1}
 * @jsonConstraint gap {"minimum":0}
 * @jsonConstraint deflection {"minimum":-90,"maximum":90}
 */

/**
 * Ordered control-surface sub-elements plus the editor selection.
 * @typedef {object} WingControlSurfaceState
 * @property {WingControlSurface[]} surfaces Control surfaces in editor and export order.
 * @property {number} activeIndex Zero-based selected surface, or -1 while the list is empty.
 * @jsonConstraint activeIndex {"type":"integer","minimum":-1}
 */

/**
 * Overall fuselage scaling and circumferential resolution.
 * @typedef {object} FuselageDesignParams
 * @property {number} length Total length multiplier applied to normalized X station positions, in model length units.
 * @property {number} chordDivs Number of chordwise or profile sampling divisions used by the mesh.
 * @property {'open' | 'solid' | 'thin'} [surfaceType] Fuselage construction mode. Thin uses the station wall thicknesses and closes the wall around the open bore.
 * @jsonConstraint chordDivs {"type":"integer","minimum":3}
 * @jsonConstraint length {"exclusiveMinimum":0}
 */

/**
 * Rocket body design parameters. Nose profiles use normalized axial and radial coordinates,
 * where the profile starts at the tip (0, 0) and ends at the body radius (1, 1).
 * @typedef {object} RocketBodyDesignParams
 * @property {number} length Total rocket-body length in model length units.
 * @property {number} chordDivs Profile sampling divisions used by the mesh.
 * @property {number} noseU Nose perimeter subdivisions used by the generated nose.
 * @property {'conical' | 'ogive' | 'elliptical' | 'parabolic' | 'power' | 'haack' | 'none' | 'custom'} noseProfile Nose profile family.
 * @property {number} noseLengthFrac Nose length as a fraction of total body length.
 * @property {number} parabolicK Parabolic shape parameter from 0 (conical limit) to 1 (full parabola).
 * @property {number} powerExponent Exponent used by the power-law nose profile.
 * @property {'linear' | 'smooth' | 'cubic'} blendMode Radius/thickness interpolation between stations.
 * @property {CurveType} customNoseCurveType Interpolation/control-point mode for the custom nose profile.
 * @property {RocketNosePoint[]} customNosePoints Custom normalized axial-radius points.
 * @jsonConstraint length {"exclusiveMinimum":0}
 * @jsonConstraint chordDivs {"type":"integer","minimum":3}
 * @jsonConstraint noseLengthFrac {"exclusiveMinimum":0,"maximum":1}
 * @jsonConstraint parabolicK {"minimum":0,"maximum":1}
 * @jsonConstraint powerExponent {"exclusiveMinimum":0}
 * @jsonConstraint customNoseCurveType {"$ref":"#/definitions/CurveType"}
 * @jsonConstraint customNosePoints {"minItems":2}
 */

/**
 * One normalized point in a custom rocket nose profile.
 * @typedef {object} RocketNosePoint
 * @property {number} x Axial position from 0 at the tip to 1 at the shoulder.
 * @property {number} radius Radius from 0 at the tip to 1 at the shoulder.
 * @jsonConstraint x {"minimum":0,"maximum":1}
 * @jsonConstraint radius {"minimum":0,"maximum":1}
 */

/**
 * Dimensions of a rectangular solid along X, Y, and Z.
 * @typedef {object} BoxDesignParams
 * @property {number} length Longitudinal length along local X in model units.
 * @property {number} breadth Transverse dimension along local Y in model units.
 * @property {number} height Total vertical size in model length units.
 * @jsonConstraint length {"exclusiveMinimum":0}
 * @jsonConstraint breadth {"exclusiveMinimum":0}
 * @jsonConstraint height {"exclusiveMinimum":0}
 */

/**
 * Solid sphere centered at (radius, 0, 0) along the local X axis.
 * @typedef {object} SphereDesignParams
 * @property {number} radius Sphere radius in model length units. Defaults to 1.
 * @jsonConstraint radius {"exclusiveMinimum":0}
 */

/**
 * Dimensions of a closed solid cylinder along X with a circular cross-section.
 * @typedef {object} CylinderDesignParams
 * @property {number} length Longitudinal length along local X in model units.
 * @property {number} diameter Full diameter in model length units.
 * @jsonConstraint length {"exclusiveMinimum":0}
 * @jsonConstraint diameter {"exclusiveMinimum":0}
 */

/**
 * Axisymmetric cone with a circular base.
 * @typedef {object} ConeDesignParams
 * @property {number} height Total vertical size in model length units.
 * @property {number} diameter Full diameter in model length units.
 * @jsonConstraint height {"exclusiveMinimum":0}
 * @jsonConstraint diameter {"exclusiveMinimum":0}
 */

/**
 * Diameter of a circular disk.
 * @typedef {object} DiskDesignParams
 * @property {number} diameter Full diameter in model length units.
 * @jsonConstraint diameter {"exclusiveMinimum":0}
 */

/**
 * Rectangular surface centered at the local origin in the XZ plane, with zero thickness.
 * @typedef {object} PlaneDesignParams
 * @property {number} width Positive extent along local X in model units.
 * @property {number} height Positive extent along local Z in model units.
 * @jsonConstraint width {"exclusiveMinimum":0}
 * @jsonConstraint height {"exclusiveMinimum":0}
 */

/**
 * Three semi-axis lengths of an ellipsoid.
 * @typedef {object} EllipsoidDesignParams
 * @property {number} aRadius Semi-axis length along local X.
 * @property {number} bRadius Semi-axis length along local Y.
 * @property {number} cRadius Semi-axis length along local Z.
 * @jsonConstraint aRadius {"exclusiveMinimum":0}
 * @jsonConstraint bRadius {"exclusiveMinimum":0}
 * @jsonConstraint cRadius {"exclusiveMinimum":0}
 */

/**
 * Pod length and fineness ratio.
 * @typedef {object} PodDesignParams
 * @property {number} length Longitudinal length along local X in model units.
 * @property {number} fineRatio Pod fineness ratio, length divided by maximum diameter.
 * @jsonConstraint length {"exclusiveMinimum":0}
 * @jsonConstraint fineRatio {"exclusiveMinimum":0}
 */

/**
 * Revolution placement of a single section around the longitudinal axis.
 * @typedef {object} BorDesignParams
 * @property {number} diameter Diameter of the revolution path for the profile.
 * @property {number} angle Clocking angle about the body’s longitudinal axis, in degrees.
 * @jsonConstraint diameter {"minimum":0}
 */

/**
 * Display units for stature and other lengths in the human editor.
 * @typedef {'mm' | 'cm' | 'm' | 'in' | 'ft' | 'yd'} HumanLengthUnit
 */

/**
 * Mass scales supported by legacy anthropometric records.
 * @typedef {'g' | 'kg' | 'tonne' | 'lbm' | 'slug' | 'lbfsec2in'} HumanMassUnit
 */

/**
 * Anthropometric reference dataset used to generate the Human component.
 * @typedef {'male' | 'female'} HumanGender
 */

/**
 * Pose preset identifier tracked by the editor. The joint fields supply the saved geometry.
 * @typedef {'standing' | 'sitting'} HumanPresetPose
 */

/**
 * Human body dimensions, demographic inputs, and mass settings.
 * @typedef {object} HumanAnthropometricParams
 * @property {HumanLengthUnit} [lengthUnit] Stature scale in legacy human records. Defaults to m.
 * @property {HumanMassUnit} [massUnit] Body mass scale in legacy human records. Defaults to kg.
 * @property {HumanGender} gender Anthropometric dataset selection.
 * @property {number} stature Standing height in the selected lengthUnit. The editor clamps it to the equivalent of 1500 to 2000 mm.
 * @property {number} staturePct Stature percentile as a fraction. The editor clamps it to 0.05 to 0.95.
 * @property {number} bmi Body mass index in kg/m².
 * @property {number} bmiPct BMI percentile as a fraction. The editor clamps it to 0.05 to 0.95.
 * @property {number} mass Body mass in the selected massUnit.
 * @property {number} volume Computed body volume, in cubic metres. The editor converts it for display.
 * @property {boolean} autoDensity Automatically use body dimensions to calculate density in the Human mass editor.
 * @property {number} age Age in years used by the anthropometric model, clamped to 18 to 80.
 * @property {number} sitFrac Sitting height divided by stature, clamped to 0.4 to 0.6.
 * @property {boolean} showSkeleton Show the skeletal guide in the viewport.
 */

/**
 * Human joint rotations in degrees. Lt and Rt suffixes refer to the subject’s left and right sides.
 * @typedef {object} HumanPoseParams
 * @property {HumanPresetPose} presetPose Name of the last selected standing or sitting preset.
 * @property {boolean} rlSym Use the right-side angles on both sides. Supply independent Lt values when false.
 * @property {number} wristRt Wrist rotation on the right, in degrees. The editor clamps it to -90 to 90 degrees.
 * @property {number} forearmRt Forearm rotation on the right, in degrees. The editor clamps it to -90 to 90 degrees.
 * @property {number} elbowRt Elbow flexion on the right, in degrees. The editor clamps it to 0 to 150 degrees.
 * @property {number} shoulderAbadRt Shoulder abduction/adduction on the right, in degrees. The editor clamps it to -40 to 170 degrees.
 * @property {number} shoulderFeRt Shoulder flexion/extension on the right, in degrees. The editor clamps it to -30 to 180 degrees.
 * @property {number} shoulderIeRt Shoulder internal/external rotation on the right, in degrees. The editor clamps it to -30 to 100 degrees.
 * @property {number} hipAbadRt Hip abduction/adduction on the right, in degrees. The editor clamps it to -45 to 45 degrees.
 * @property {number} hipFeRt Hip flexion/extension on the right, in degrees. The editor clamps it to -15 to 130 degrees.
 * @property {number} kneeRt Knee flexion on the right, in degrees. The editor clamps it to 0 to 140 degrees.
 * @property {number} ankleRt Ankle flexion on the right, in degrees. The editor clamps it to -15 to 15 degrees.
 * @property {number} wristLt Wrist rotation on the left, in degrees. The editor clamps it to -90 to 90 degrees.
 * @property {number} forearmLt Forearm rotation on the left, in degrees. The editor clamps it to -90 to 90 degrees.
 * @property {number} elbowLt Elbow flexion on the left, in degrees. The editor clamps it to 0 to 150 degrees.
 * @property {number} shoulderAbadLt Shoulder abduction/adduction on the left, in degrees. The editor clamps it to -40 to 170 degrees.
 * @property {number} shoulderFeLt Shoulder flexion/extension on the left, in degrees. The editor clamps it to -30 to 180 degrees.
 * @property {number} shoulderIeLt Shoulder internal/external rotation on the left, in degrees. The editor clamps it to -30 to 100 degrees.
 * @property {number} hipAbadLt Hip abduction/adduction on the left, in degrees. The editor clamps it to -45 to 45 degrees.
 * @property {number} hipFeLt Hip flexion/extension on the left, in degrees. The editor clamps it to -15 to 130 degrees.
 * @property {number} kneeLt Knee flexion on the left, in degrees. The editor clamps it to 0 to 140 degrees.
 * @property {number} ankleLt Ankle flexion on the left, in degrees. The editor clamps it to -15 to 15 degrees.
 * @property {number} back Back flexion angle in degrees. The editor clamps it to -15 to 45 degrees.
 * @property {number} waist Waist rotation angle in degrees. The editor clamps it to -15 to 45 degrees.
 * @property {number} nod Head nod angle in degrees. The editor clamps it to -40 to 50 degrees.
 * @property {number} rotateHead Head swivel angle in degrees. The editor clamps it to -80 to 80 degrees.
 */

/**
 * Shape and dimensions of the duct spine in its cross-flow plane.
 * @typedef {object} DuctSpineParams
 * @property {number} width Horizontal diameter of the spine in model units.
 * @property {number} height Vertical diameter of the spine in model units.
 * @property {number} shape Vertical position of the widest spine station as a fraction of half the spine height, from -1 to 1.
 * @jsonConstraint shape {"minimum":-1,"maximum":1}
 * @jsonConstraint width {"exclusiveMinimum":0}
 * @jsonConstraint height {"exclusiveMinimum":0}
 */

/**
 * Profile swept around the duct spine.
 * @typedef {object} DuctAirfoilParams
 * @property {number} chord Chord length in model units.
 * @property {number} thickness Maximum thickness divided by chord.
 * @property {number} camber Camber parameter. For conventional cambered profiles this is camber divided by chord. Families such as NACA 6-series use it as a mean-line input.
 * @property {number} camberLoc Chord fraction of maximum camber, measured aft from the leading edge.
 * @property {boolean} invert Invert the section airfoil orientation.
 * @jsonConstraint chord {"exclusiveMinimum":0}
 */

/**
 * Duct centerline shape, swept section, and tessellation.
 * @typedef {object} DuctDesignParams
 * @property {DuctSpineParams} spine Cross-flow centerline profile.
 * @property {DuctAirfoilParams} airfoil Airfoil profile parameters at this station.
 * @property {number} chordDivs Number of chordwise or profile sampling divisions used by the mesh.
 * @jsonConstraint chordDivs {"type":"integer","minimum":3}
 */

/**
 * Propeller representation. Blades shows individual blades, disk shows the actuator disk, and both shows both forms.
 * @typedef {'blades' | 'both' | 'disk'} PropMode
 */

/**
 * Curve representation. Linear interpolates segments, pchip uses shape-preserving cubic interpolation, cedit uses editable cubic Bézier controls, and approx_cedit represents an approximated editable cubic curve.
 * @typedef {'linear' | 'pchip' | 'cedit' | 'approx_cedit'} CurveType
 */

/**
 * A radial coordinate and its corresponding blade-curve value.
 * @typedef {object} CurvePoint
 * @property {number} r Normalized radial coordinate. A value of 1 is the blade tip.
 * @jsonConstraint r {"minimum":0,"maximum":1}
 * @property {number} value Curve ordinate in the units of the particular radial distribution.
 */

/**
 * Radial distribution used by the propeller mesh generator.
 * @typedef {object} Curve
 * @property {CurveType} type Curve representation used to interpret its point sequence.
 * @property {CurvePoint[]} points Control points sorted by radius; cubic editable curves use one start point followed by groups of three.
 * @jsonConstraint points {"minItems":2}
 */

/**
 * Radial distributions for blade geometry. The value units depend on the quantity.
 * @typedef {object} PropCurves
 * @property {Curve} chord Local chord divided by the propeller tip radius.
 * @property {Curve} twist Local blade twist in degrees.
 * @property {Curve} rake Blade axial rake displacement normalized by radius.
 * @property {Curve} skew Blade circumferential skew displacement normalized by radius.
 * @property {Curve} sweep Local blade sweep distribution.
 * @property {Curve} axial Additional axial displacement normalized by radius.
 * @property {Curve} tangential Additional tangential displacement normalized by radius.
 * @property {Curve} thickness Local thickness-to-chord ratio.
 * @property {Curve} cli Airfoil ideal lift-coefficient distribution (dimensionless).
 */

/**
 * Local transformation of one propeller airfoil before placing it on the blade.
 * @typedef {object} PropSectionTransform
 * @property {number} deltaX Local chordwise translation as a fraction of chord.
 * @property {number} deltaY Local airfoil height translation as a fraction of chord.
 * @property {number} theta Section rotation in degrees.
 * @property {number} scale Multiplier for the section profile before placement.
 * @property {number} shiftLE Chordwise leading-edge shift parameter.
 * @jsonConstraint scale {"exclusiveMinimum":0}
 */

/**
 * Profile and placement at one normalized blade radius.
 * @typedef {object} PropSection
 * @property {string} id Stable identifier for use by the editor.
 * @jsonConstraint id {"minLength":1}
 * @property {string} name Name shown in the editor.
 * @property {number} radiusFrac Station radius divided by tip radius.
 * @jsonConstraint radiusFrac {"minimum":0,"maximum":1}
 * @property {number} sectUTess Longitudinal subdivisions for this panel or the segment following this station.
 * @jsonConstraint sectUTess {"type":"integer","minimum":1}
 * @property {AirfoilParams} airfoil Airfoil profile parameters at this station.
 * @property {PropSectionTransform} transform Local profile translation, rotation, scaling and leading-edge shift.
 */

/**
 * Ordered blade profile stations plus the section editor state.
 * @typedef {object} PropSectionState
 * @property {PropSection[]} sections Section records in mesh order.
 * @jsonConstraint sections {"minItems":2}
 * @property {number} activeIndex Zero-based section currently selected in the editor.
 * @jsonConstraint activeIndex {"type":"integer","minimum":0}
 * @property {PropSection | null} clipboard Copied section held by the editor, or null for an empty clipboard.
 */

/**
 * Propeller disk and blade layout settings.
 * @typedef {object} PropDesignParams
 * @property {number} diameter Full diameter in model length units.
 * @property {number} numBlades Number of equally spaced blades.
 * @jsonConstraint numBlades {"type":"integer","minimum":1}
 * @property {number} rotate Overall blade clocking angle in degrees.
 * @property {number} beta34 Blade angle at 75% radius in degrees when useBeta34 is enabled.
 * @property {number} feather Collective blade pitch offset in degrees.
 * @property {boolean} useBeta34 Derive collective pitch from beta34 at 75% radius.
 * @property {number} precone Blade precone angle in degrees.
 * @property {number} construct Chord fraction of the blade construction axis.
 * @property {number} featherAxis Chord fraction of the pitch rotation axis.
 * @property {number} featherOffset Pitch-axis offset parameter.
 * @property {boolean} reverse Reverse the handedness of the propeller.
 * @property {boolean} cylindricalSections Wrap blade sections on cylinders around the propeller axis.
 * @property {PropMode} propMode Choose blade geometry, a disk, or both.
 * @property {number} afLimit Inboard airfoil transition radius as a fraction of the propeller radius.
 * @property {number} chordDivs Number of chordwise or profile sampling divisions used by the mesh.
 * @jsonConstraint chordDivs {"type":"integer","minimum":4}
 * @jsonConstraint diameter {"exclusiveMinimum":0}
 * @jsonConstraint construct {"minimum":0,"maximum":1}
 * @jsonConstraint afLimit {"minimum":0,"maximum":1}
 */

/**
 * Blade folding angle, pivot, and axis orientation.
 * @typedef {object} PropMoreParams
 * @property {number} foldAngle Rotation about the blade fold axis in degrees.
 * @property {number} radFoldAxis Radial fold pivot position normalized by propeller radius.
 * @property {number} axialFoldAxis Axial fold pivot offset normalized by propeller radius.
 * @property {number} offsetFoldAxis Transverse fold pivot offset normalized by propeller radius.
 * @property {number} azimuthFoldDir Fold axis azimuth in degrees.
 * @property {number} elevationFoldDir Fold axis elevation in degrees.
 * @jsonConstraint radFoldAxis {"minimum":0,"maximum":1}
 * @jsonConstraint axialFoldAxis {"minimum":-1,"maximum":1}
 * @jsonConstraint offsetFoldAxis {"minimum":-1,"maximum":1}
 * @jsonConstraint azimuthFoldDir {"minimum":-90,"maximum":90}
 * @jsonConstraint elevationFoldDir {"minimum":-90,"maximum":90}
 */

/**
 * Tangent and curvature controls on one longitudinal side of a fuselage station.
 * @typedef {object} SkinControl
 * @property {number} angle Angle in degrees. Its reference and effect depend on the owning profile or control.
 * @property {number} slew Skin tangent’s circumferential deflection in degrees.
 * @property {number} strength Tangent magnitude control of the longitudinal surface fit.
 * @property {number} curvature Second-derivative control of the longitudinal surface fit.
 * @property {boolean} angleSet Use the supplied angle instead of the computed angle.
 * @property {boolean} slewSet Use the supplied slew instead of the computed slew.
 * @property {boolean} strengthSet Use the supplied tangent strength instead of the computed strength.
 * @property {boolean} curvatureSet Use the supplied curvature instead of the computed curvature.
 */

/**
 * Per-quantity links between the incoming and outgoing skin controls of a station.
 * @typedef {object} SkinEquality
 * @property {boolean} angle Enforce the same angle on both sides.
 * @property {boolean} slew Enforce the same slew on both sides.
 * @property {boolean} strength Enforce the same tangent strength on both sides.
 * @property {boolean} curvature Enforce the same curvature on both sides.
 */

/**
 * Surface control at one cardinal side of a station.
 * @typedef {object} SkinSide
 * @property {number} continuity Continuity order across the station: 0 for position, 1 for tangent, and 2 for curvature.
 * @jsonConstraint continuity {"type":"integer","minimum":0,"maximum":2}
 * @property {SkinControl} left Longitudinal skin control on the incoming side of the station.
 * @property {SkinControl} right Longitudinal skin control on the outgoing side of the station.
 * @property {SkinEquality} equal Per-quantity links between the two segment controls.
 */

/**
 * Fuselage station surface controls and symmetry links between cardinal sides.
 * @typedef {object} SkinningParams
 * @property {boolean} allSym Link all four cardinal points to a common skin setting.
 * @property {boolean} tbSym Link top and bottom skin settings.
 * @property {boolean} rlSym Link right and left cardinal skin controls.
 * @property {SkinSide} top Skin controls at the top cardinal point.
 * @property {SkinSide} right Skin controls at the right cardinal point.
 * @property {SkinSide} bottom Skin controls at the bottom cardinal point.
 * @property {SkinSide} left Skin controls at the left cardinal point.
 */

/**
 * A positioned cross-section station with profile and fuselage skinning.
 * @typedef {object} XSec
 * @property {string} id Stable identifier for use by the editor.
 * @jsonConstraint id {"minLength":1}
 * @property {string} name Name shown in the editor.
 * @property {number} xLoc Longitudinal station position as a fraction of the fuselage length.
 * @property {number} [radius] Axisymmetric rocket station radius in model units.
 * @property {number} [wallThickness] Inward radial wall thickness in model units, used only when the fuselage surface type is Thin wall.
 * @jsonConstraint wallThickness {"minimum":0}
 * @property {number} yLoc Transverse offset as a fraction of the fuselage length.
 * @property {number} zLoc Vertical offset as a fraction of the fuselage length.
 * @property {number} sectUTess Longitudinal subdivisions for this panel or the segment following this station.
 * @jsonConstraint sectUTess {"type":"integer","minimum":1}
 * @property {CrossSectionParams} shape Cross-section family, dimensions, and family-specific profile fields.
 * @property {SkinningParams} skinning Surface controls at this cross-section station.
 */

/**
 * Ordered section stations. Body of revolution uses one station; fuselage uses a longitudinal sequence.
 * @typedef {object} XSecState
 * @property {XSec[]} sections Section records in mesh order.
 * @jsonConstraint sections {"minItems":1}
 * @property {number} activeIndex Zero-based section currently selected in the editor.
 * @jsonConstraint activeIndex {"type":"integer","minimum":0}
 * @property {XSec | null} clipboard Copied section held by the editor, or null for an empty clipboard.
 */

/**
 * Embedded reference image and the dimensions of its plane in model space.
 * @typedef {object} ImageGeometryData
 * @property {string | null} src Embedded image data URL, or null to leave the image plane without a texture. WebVSP embeds image files as base64.
 * @property {string | null} fileName Original imported filename for display. The file path is not needed to reconstruct the geometry.
 * @property {number} width Plane width in model length units.
 * @jsonConstraint width {"exclusiveMinimum":0}
 * @property {number} height Plane height in model length units.
 * @jsonConstraint height {"exclusiveMinimum":0}
 * @property {boolean} keepAspect Lock the source image aspect ratio when resizing the plane in the editor.
 * @property {number | null} imageAspect Source pixel width divided by source pixel height, or null before loading an image.
 */

/**
 * Flattened triangle mesh imported from STL or GLB. The project contains the mesh data.
 * A standalone specified load uses empty positions and indices and no file name.
 * @typedef {object} ExternalGeometryData
 * @property {'stl' | 'glb'} format Format of the original imported file. Geometry is embedded as triangles for both formats.
 * @property {string | null} fileName Original imported filename for display. The file path is not needed to reconstruct the geometry.
 * @property {number[]} positions Flat sequence of X, Y, Z vertex coordinates in model units.
 * @property {number[]} indices Zero-based vertex indices grouped in triples. An empty array uses consecutive triples of vertices.
 * @jsonConstraint indices {"items":{"type":"integer","minimum":0}}
 */

/**
 * Wing plan, panel shapes, and root-to-tip airfoils.
 * @typedef {object} WingGeometryData
 * @property {WingParams} [plan] Plan-level tessellation and seed values.
 * @property {WingSectionState} [sections] Section records in mesh order.
 * @property {AirfoilsState} [airfoils] Wing airfoils indexed by the adjoining wing stations.
 * @property {WingControlSurfaceState} [controlSurfaces] Separately meshed trailing-edge sub-elements and their editor state.
 */

/**
 * Fuselage design parameters and station sequence.
 * @typedef {object} FuselageGeometryData
 * @property {FuselageDesignParams} [design] Overall fuselage scaling and circumferential resolution.
 * @property {XSecState} [xsecs] Ordered cross-section stations.
 */

/**
 * Rectangular solid definition.
 * @typedef {object} BoxGeometryData
 * @property {BoxDesignParams} [design] Dimensions of a rectangular solid along X, Y, and Z.
 */

/**
 * Sphere with a single editable radius.
 * @typedef {object} SphereGeometryData
 * @property {SphereDesignParams} [design] Equal radii on all three axes.
 */

/**
 * Closed solid-cylinder definition.
 * @typedef {object} CylinderGeometryData
 * @property {CylinderDesignParams} [design] Closed solid cylinder along X with a circular cross-section.
 */

/**
 * Conical solid definition.
 * @typedef {object} ConeGeometryData
 * @property {ConeDesignParams} [design] Axisymmetric cone with a circular base.
 */

/**
 * Circular disk definition.
 * @typedef {object} DiskGeometryData
 * @property {DiskDesignParams} [design] Diameter of a circular disk.
 */

/**
 * Rectangular plane with material and shell mass settings.
 * @typedef {object} PlaneGeometryData
 * @property {PlaneDesignParams} [design] Width and height in the local XZ plane.
 */

/**
 * Ellipsoid definition.
 * @typedef {object} EllipsoidGeometryData
 * @property {EllipsoidDesignParams} [design] Three semi-axis lengths of an ellipsoid.
 */

/**
 * Streamlined pod definition.
 * @typedef {object} PodGeometryData
 * @property {PodDesignParams} [design] Pod length and fineness ratio.
 */

/**
 * Body of revolution generated from one revolved profile.
 * @typedef {object} BorGeometryData
 * @property {BorDesignParams} [design] Revolution placement of a single section around the longitudinal axis.
 * @property {XSecState} [xsecs] Ordered cross-section stations.
 */

/**
 * One axial station in a rocket profile.
 * @typedef {object} RocketStation
 * @property {string} id Stable station identifier.
 * @property {number} x Axial position from 0 at the nose tip to 1 at the aft end. The first editable station is the nose shoulder.
 * @property {number} radius Station outer radius in model units.
 * @property {number} thickness Wall thickness at this station in model units.
 * @property {number} tessellation Longitudinal subdivisions after this station.
 * @property {CrossSectionParams} shape Cross-section profile and dimensions at this station.
 */

/**
 * Ordered body stations forming the rocket's longitudinal profile. The generated
 * nose is not stored here; it is created from RocketBodyDesignParams before the
 * first station so XSec edits never modify the nose curve.
 * @typedef {object} RocketProfileState
 * @property {RocketStation[]} stations Ordered longitudinal radius stations.
 * @property {number} activeIndex Selected station index.
 * @property {'open' | 'closed'} endCap Whether the aft station is open or capped.
 */

/**
 * Rocket body geometry with an integrated longitudinal nose profile.
 * @typedef {object} RocketBodyGeometryData
 * @property {RocketBodyDesignParams} [design] Body length, tessellation, and nose-profile settings.
 * @property {RocketProfileState} [profile] Dedicated longitudinal rocket profile.
 */

/**
 * Human body model and joint pose.
 * @typedef {object} HumanGeometryData
 * @property {HumanAnthropometricParams} [anthropometric] Body dimensions and mass parameters.
 * @property {HumanPoseParams} [pose] Joint rotations and pose editor settings.
 */

/**
 * Duct geometry definition.
 * @typedef {object} DuctGeometryData
 * @property {DuctDesignParams} [design] Duct centerline shape, swept section, and tessellation.
 */

/**
 * Mesh operation on ordered geometry tree children. The first child is the
 * target and the second is the tool. Cap and thicken use only the target.
 * @typedef {object} BooleanParams
 * @property {'union' | 'subtract' | 'intersect' | 'trim' | 'trimInside' | 'cap' | 'thicken'} operation Solid combination, surface trimming, boundary closure or wall creation.
 * @property {number} thickness Physical wall width in model length units, centered on the source surface. Must be positive for thicken and zero otherwise.
 * @jsonConstraint thickness {"minimum":0}
 * @property {boolean} suppressed Pass only the first input through, retaining all source parameters.
 */

/**
 * Propeller layout, radial distributions, blade sections, and folding.
 * @typedef {object} PropGeometryData
 * @property {PropDesignParams} design Propeller disk and blade layout settings.
 * @property {PropCurves} curves Radial distributions for the blade geometry.
 * @property {PropSectionState} sections Section records in mesh order.
 * @property {PropMoreParams} more Fold axis and folding parameters.
 */

/**
 * Parameters for the geometry node with the matching tree ID. Include only the component block for that node type.
 * @typedef {object} WvspGeometryData
 * @property {GeometryType} [type] Optional explicit kind. When present it must match the corresponding tree node.
 * @property {XFormParams} [xform] Optional full component transformation. Omitting it uses the geometry type’s placement defaults.
 * @property {GeometryAppearance} [appearance] Optional component colors and shading. Omitting it uses the default material.
 * @property {'solid' | 'shell'} [surfaceType] Optional design for closed geometry. Shell uses the skin thickness in massProps without adding triangles. Native wing and fuselage end caps remain in their own design settings. Open sheets always use a skin.
 * @property {MassProps} [massProps] Optional component mass and geometry measurements.
 * @property {BooleanParams} [boolean] Construction history for a Boolean result. Only the result contributes to the model. The original components remain editable as ordered children.
 * @property {WingGeometryData} [wing] Parameters for a wing node.
 * @property {FuselageGeometryData} [fuselage] Parameters for a fuselage node.
 * @property {RocketBodyGeometryData} [rocketBody] Parameters for a rocket-body node.
 * @property {BoxGeometryData} [box] Parameters for a box node.
 * @property {SphereGeometryData} [sphere] Parameters for a sphere node.
 * @property {CylinderGeometryData} [cylinder] Parameters for a cylinder node.
 * @property {ConeGeometryData} [cone] Parameters for a cone node.
 * @property {DiskGeometryData} [disk] Parameters for a disk node.
 * @property {PlaneGeometryData} [plane] Parameters for a plane node.
 * @property {EllipsoidGeometryData} [ellipsoid] Parameters for a ellipsoid node.
 * @property {PodGeometryData} [pod] Parameters for a pod node.
 * @property {BorGeometryData} [bor] Parameters for a bor node.
 * @property {HumanGeometryData} [human] Parameters for a human node.
 * @property {DuctGeometryData} [duct] Parameters for a duct node.
 * @property {PropGeometryData} [prop] Parameters for a prop node.
 * @property {ImageGeometryData} [image] Parameters for a image node.
 * @property {ExternalGeometryData} [external] Parameters for a external node.
 */

/**
 * Optional rendering controls for version 1 projects.
 * @typedef {object} RenderOptions
 * @property {number} [width] Custom output width in pixels. Defaults to 1920.
 * @property {number} [height] Custom output height in pixels. Defaults to 1080.
 * @property {'free' | '16:9' | '4:3' | '1:1' | '9:16'} [aspect] Ratio used to couple custom size edits. Defaults to free.
 * @property {'preset' | 'color' | 'transparent' | 'environment'} [background] Backdrop behind the model. Defaults to preset.
 * @property {string} [backdrop] Solid sRGB background in #RRGGBB notation. Defaults to white.
 * @property {boolean} [shadow] Receive only shadows on the enabled ground plane. Defaults to false.
 * @property {number} [rotation] Environment rotation about world Z in degrees. Defaults to zero.
 * @property {number} [brightness] Environment intensity multiplier. Defaults to one.
 * @property {string} [hdr] Name in renderEnvironments or empty for procedural lighting.
 * @property {number} [aperture] Lens diameter in model units. Zero disables depth of field.
 * @property {number} [focus] Perspective focal distance in model units. Zero focuses at the target.
 * @property {number} [noise] Stop at this percentage RMS image change across two successive measurements. Zero disables adaptive stopping.
 * @jsonConstraint width {"type":"integer","minimum":16,"maximum":4096}
 * @jsonConstraint height {"type":"integer","minimum":16,"maximum":4096}
 * @jsonConstraint backdrop {"pattern":"^#[0-9a-fA-F]{6}$"}
 * @jsonConstraint rotation {"minimum":-360,"maximum":360}
 * @jsonConstraint brightness {"minimum":0,"maximum":100}
 * @jsonConstraint aperture {"minimum":0}
 * @jsonConstraint focus {"minimum":0}
 * @jsonConstraint noise {"minimum":0,"maximum":10}
 */

/**
 * Embedded Radiance panorama shared by camera and lighting presets.
 * @typedef {object} RenderEnvironment
 * @property {string} name Unique file label.
 * @property {string} data Base64 Radiance RGBE (.hdr) image, up to 16 MiB decoded and 4096 by 2048 pixels.
 * @jsonConstraint name {"minLength":1,"maxLength":160}
 * @jsonConstraint data {"minLength":1,"maxLength":22369624}
 */

/**
 * Named lighting rig. Applying one replaces the current project emitters in a single undo step.
 * @typedef {object} RenderPreset
 * @property {string} name Unique lighting setup name.
 * @property {RenderLight[]} lights Independent emitter placements.
 * @property {'studio' | 'day' | 'sunset'} light Base lighting environment.
 * @property {RenderOptions} options Environment brightness, rotation, panorama and backdrop settings.
 * @jsonConstraint name {"minLength":1,"maxLength":80}
 */

/**
 * Named camera and its render settings. The current model supplies the visible surfaces and materials.
 * @typedef {object} RenderCamera
 * @property {string} name Unique nonblank camera name in this project.
 * @property {number[]} position Eye position in world X, Y, Z model units. Must differ from target.
 * @property {number[]} target Orbit center in world X, Y, Z model units.
 * @property {number[]} up Nonzero camera up direction in world coordinates.
 * @property {CameraMode} projection Perspective or orthographic lens.
 * @property {number} fov Vertical field of view in degrees. Also defines the unzoomed orthographic span at the target.
 * @property {number} zoom Positive magnification relative to that span.
 * @property {'viewport' | 'hd' | 'full' | 'square' | 'portrait' | 'custom'} resolution Canvas pixels or fixed 1280 × 720, 1920 × 1080, 1080 × 1080 or 1080 × 1920 pixels. Custom uses options.width and options.height.
 * @property {'studio' | 'path'} engine Progressive shaded rendering with soft shadows or GPU path tracing.
 * @property {'studio' | 'day' | 'sunset'} light Lighting environment.
 * @property {number} exposure Brightness in stops relative to the environment.
 * @property {boolean} floor Whether to include a ground plane below the model.
 * @property {RenderOptions} [options] Optional custom output, lighting, focus and sampling settings.
 * @property {number} samples Target samples per pixel before the render stops.
 * @jsonConstraint name {"minLength":1,"maxLength":80,"pattern":"\\S"}
 * @jsonConstraint position {"minItems":3,"maxItems":3}
 * @jsonConstraint target {"minItems":3,"maxItems":3}
 * @jsonConstraint up {"minItems":3,"maxItems":3}
 * @jsonConstraint fov {"minimum":10,"maximum":120}
 * @jsonConstraint zoom {"exclusiveMinimum":0}
 * @jsonConstraint exposure {"minimum":-4,"maximum":4}
 * @jsonConstraint samples {"type":"integer","minimum":1,"maximum":4096}
 */

/**
 * Rectangular emitter shared by all project cameras. The front faces the target along local negative Z.
 * @typedef {object} RenderLight
 * @property {string} name Unique nonblank light name within the project.
 * @property {number[]} position Center in world X, Y, Z model units. Must differ from target.
 * @property {number[]} target Point in world X, Y, Z model units defining the direction of emission.
 * @property {number[]} up Nonzero direction defining the vertical edge and roll.
 * @property {string} color Emitted sRGB color in six-digit hexadecimal notation with a leading #.
 * @property {number} intensity Radiance multiplier from 0 through 1000. New lights use 12.
 * @property {number} width Positive horizontal size in model units.
 * @property {number} height Positive vertical size in model units.
 * @property {boolean} enabled Include the emitter in preview, rendering and named camera exports.
 * @jsonConstraint name {"minLength":1,"maxLength":80,"pattern":"\\S"}
 * @jsonConstraint position {"minItems":3,"maxItems":3}
 * @jsonConstraint target {"minItems":3,"maxItems":3}
 * @jsonConstraint up {"minItems":3,"maxItems":3}
 * @jsonConstraint color {"pattern":"^#[a-fA-F0-9]{6}$"}
 * @jsonConstraint intensity {"minimum":0,"maximum":1000}
 * @jsonConstraint width {"exclusiveMinimum":0}
 * @jsonConstraint height {"exclusiveMinimum":0}
 */

/**
 * Versioned WebVSP project. The geometry tree provides hierarchy, names, visibility, and rendering overrides.
 * @typedef {object} WvspFile
 * @property {1} version Native project format version, currently 1.
 * @property {GeometryState} tree Hierarchy and editor metadata for the project.
 * @property {Record<string, WvspGeometryData>} geometries Component parameter records keyed by the matching tree-node ID.
 * @property {DisplayMode} [displayMode] Overall drawing mode used when a tree node and its ancestors inherit.
 * @property {MassSettings} [massSettings] Optional skin preset.
 * @property {RenderCamera[]} [renderCameras] Named render setups in menu order. Missing or empty means no saved cameras. Opening a project does not override the current view.
 * @property {RenderEnvironment[]} [renderEnvironments] Embedded HDR images shared by name across shots and presets.
 * @property {RenderPreset[]} [renderPresets] Reusable project lighting rigs.
 * @property {RenderLight[]} [renderLights] Rectangular light sources shared by all cameras. Missing or empty uses only the chosen environment.
 * @property {number} [exportScale] Output coordinate units represented by one model length unit in mesh exports and physical-property reports.
 * @jsonConstraint exportScale {"exclusiveMinimum":0}
 */

/**
 * @typedef {object} WasmApi
 * @property {() => Promise<void>} default
 * @property {( crossSectionType: string, chordDivs: number, camber: number, camberLoc: number, thickness: number, sharpTE: boolean, superN: number, roundedRadius: number, filePoints: Float32Array ) => Float32Array} build_cross_section_points
 * @property {( crossSectionType: string, chordDivs: number, shapeParams: Float32Array, filePoints: Float32Array ) => Float32Array} build_cross_section_points_full
 * @property {( airfoilTypes: Uint32Array, airfoilParams: Float32Array, airfoilFilePoints: Float32Array, airfoilFilePointCounts: Uint32Array, airfoilCount: number, chordDivs: number, sectionParams: Float32Array, sectionCount: number, spanDivs: Uint32Array ) => { positions: Float32Array; indices: Uint32Array }} generate_wing_mesh_with_sections
 * @property {( xsecTypes: Uint32Array, xsecShapeParams: Float32Array, xsecFilePoints: Float32Array, xsecFilePointCounts: Uint32Array, xsecCount: number, chordDivs: number, xsecParams: Float32Array, spanDivs: Uint32Array, skinValues: Float32Array, skinFlags: Uint32Array ) => { positions: Float32Array; indices: Uint32Array; skinDefaults?: Float32Array; skinGuides?: Float32Array; }} generate_fuselage_mesh_with_sections
 * @property {( stations: Float32Array, stationCount: number, chordDivs: number, closedEnd: boolean ) => { positions: Float32Array; indices: Uint32Array }} generate_rocket_body
 * @property {( types: Uint32Array, shape: Float32Array, stations: Float32Array, stationCount: number, chordDivs: number, closedEnd: boolean, filePoints: Float32Array, filePointCounts: Uint32Array, profiles: Float32Array, profilePointCounts: Uint32Array ) => { positions: Float32Array; indices: Uint32Array }} generate_rocket_body_sections
 * @property {( length: number, breadth: number, height: number ) => { positions: Float32Array; indices: Uint32Array }} generate_box_mesh
 * @property {(radius: number) => { positions: Float32Array; indices: Uint32Array }} generate_sphere_mesh
 * @property {( length: number, diameter: number ) => { positions: Float32Array; indices: Uint32Array }} generate_cylinder_mesh
 * @property {(height: number, diameter: number) => { positions: Float32Array; indices: Uint32Array }} generate_cone_mesh
 * @property {(diameter: number) => { positions: Float32Array; indices: Uint32Array }} generate_disk_mesh
 * @property {( aRadius: number, bRadius: number, cRadius: number ) => { positions: Float32Array; indices: Uint32Array }} generate_ellipsoid_mesh
 * @property {(length: number, fineRatio: number) => { positions: Float32Array; indices: Uint32Array }} generate_pod_mesh
 * @property {( crossSectionType: number, xsecShapeParams: Float32Array, xsecFilePoints: Float32Array, xsecFilePointCount: number, chordDivs: number, width: number, height: number, diameter: number, angle: number ) => { positions: Float32Array; indices: Uint32Array }} generate_bor_mesh
 * @property {( spineShape: number, spineWidth: number, spineHeight: number, chord: number, thickness: number, camber: number, camberLoc: number, invert: boolean, chordDivs: number ) => { positions: Float32Array; indices: Uint32Array }} generate_duct_mesh
 * @property {( sectionTypes: Uint32Array, sectionParams: Float32Array, sectionAirfoilParams: Float32Array, sectionFilePoints: Float32Array, sectionFilePointCounts: Uint32Array, sectionCount: number, chordDivs: number, curveTypes: Uint32Array, curvePointCounts: Uint32Array, curvePoints: Float32Array, propParams: Float32Array ) => { positions: Float32Array; indices: Uint32Array; loftVertexCount: number }} generate_prop_mesh
 * @property {(curveType: number, points: Float32Array, r: number) => number} evaluate_curve_value
 * @property {(curveType: number, points: Float32Array, r: number) => number} evaluate_curve_deriv
 * @property {( anthropometric: Float32Array, pose: Float32Array ) => { positions: Float32Array; indices: Uint32Array; volume: number; skeletonPositions: Float32Array; skeletonIndices: Uint32Array; }} generate_human_mesh
 * @property {( maleCoeffs: Float32Array, femaleCoeffs: Float32Array, maleSkelVerts: Float32Array, femaleSkelVerts: Float32Array, maleSkelPcs: Float32Array, femaleSkelPcs: Float32Array, maleHalfVerts: Float32Array, femaleHalfVerts: Float32Array, maleHalfPcs: Float32Array, femaleHalfPcs: Float32Array, skelIndex: Int32Array, halfTris: Int32Array ) => boolean} init_human_data
 */

export {};
