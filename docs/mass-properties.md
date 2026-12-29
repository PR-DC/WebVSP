# Mass properties

Use **Mass** to describe a component and the bottom-right **Center of gravity** tool to choose the scope. The Mass tab, viewport, automation, CLI and CSV share one calculation. In a project without declared units, **L** and **M** stand for one model length and mass unit. A component with a missing input appears in the partial-result list. Click its name to open the Mass tab.

## Set up a skin

1. In **Project units and skin preset**, declare the units used by the model. Changing the declaration reinterprets existing numbers. For a conversion of output coordinates alone, use the analysis scale.
2. Choose **Recommended** or **Shell**. Set a positive local thickness. Zero means unset. The editor never derives gauge or material density from the visual material, chord or section profile.
3. Choose the mass source. Density uses mass per cubic model length. Mass per area fixes the mass of each square of skin. Assigned mass fixes the total distributed mass over all copies. A separate point mass is additional.
4. For an optional common preset, set material name, thickness and density. Both numeric values start at zero. With both units declared the preset accepts kg/m³. Otherwise it accepts model mass per cubic model length. The preview shows the corresponding mass per area. Check **Use project skin** on each participating skin. Clearing the checkbox restores local values. Mass per area and assigned mass remain authoritative when selected.
5. Choose the reference surface. The default middle surface centers the layer. An outer reference places the material half a thickness opposite the normal. An inner reference shifts it along the normal. Inspect the orange normal arrow and reverse it if necessary. Open sheets follow triangle winding. Inconsistent orientations require review.
6. For a linear taper, choose a local axis and set the thickness at its positive end. The starting gauge applies at the minimum coordinate and the end gauge may be zero. A control surface inherits the wing skin. A positive thickness in **Control Surfaces** overrides that gauge.

**Apply thickness to selected skins** sets a uniform local thickness on each checked analytical skin in one undo step. This clears those components’ taper and preset switches. Explicit station walls and control-surface overrides are unchanged.

## Construction and scope

| Component | Recommended calculation |
| --- | --- |
| Plane, disk, open wing or open fuselage | Finite shell. Each surface triangle contributes once. |
| Closed wing or solid fuselage | Validated mesh volume. Select Shell to use the skin without generated closing faces. |
| Wing controls | Fixed and deflected faces contribute to one wing row. Generated cut caps close solids and carry no analytical skin. |
| Thin-wall fuselage, rocket body | Actual material between the station-defined walls. The exterior envelope includes the bore. A rim closes the wall at an open tail. Two discs close a capped tail. All-zero station thickness is unresolved. |
| Box, cylinder, cone, pod, sphere, ellipsoid, duct | Validated mesh volume, with an optional shell override. |
| Body of revolution | Closed volume or an open shell, depending on the profile. |
| Propeller | Blade skins. Combined display excludes the actuator disk. Disk-only display is excluded unless explicitly assigned a physical model. |
| Human | With automatic density, the anthropometric mass is spread uniformly over the posed volume. Undeclared mass units assume kilograms for this input. Use Solid for manual density. |
| STL and GLB | Weld coincident seams and inspect edge counts, winding and connected regions. Confirm the construction for ambiguous imports. Separate mixed solids and sheets before analysis. |
| Image, axes, grid, selection guides | Excluded. |

The complete model includes hidden components. Individual and selected results use the listed components. A parent geometry contributes its own material once. Component overlaps are additive. Edge checks cannot detect every intersection, nested region or double skin. Use explicit wall geometry for thick sections, tight bends or corners where independent facet prisms would overlap or leave gaps.

**Add load** creates a standalone specified mass. Enter local XYZ relative to the component origin, and optionally its own centroidal tensor in local axes. The editor rotates the tensor into model axes. It checks principal moments for nonnegativity and the triangle inequalities. Inconsistent input stays visible in the arithmetic for reconciliation and marks the result partial. An additional point on an ordinary component contributes no intrinsic inertia. Each point is counted once after symmetry. Duplicate a load explicitly to represent another installation.

## Calculation and export

Each facet contributes material volume equal to its area times gauge. The layer adds a normal-direction position variance of thickness squared divided by 12. For a plate in XZ this increases Ixx and Izz while leaving Iyy unchanged. Linear taper uses triangle quadrature exact through degree three. Uniform physical scaling by a factor s multiplies thickness by s. With fixed density, mass scales by s³ and inertia by s⁵. Mass per area gives s² and s⁴. Assigned mass gives constant mass and s². Changing output length units alone preserves mass and multiplies inertia by the square of the length conversion.

The tensor uses signed matrix entries in model XYZ axes. For component mass m and displacement d from the scope center to the component center, the X shift is m(dy² + dz²) and the XY shift is −m dx dy. Zero mass has no center or gyration radii. Principal moments and axes come from the combined tensor.

**Export model CSV** uses the whole model even while viewing a single component. **Export selection CSV** recomputes the center and all shifts for just the checked parts. Files are UTF-8 with a BOM, explicit units and stable English headers. Decimal-comma mode uses semicolons. The CLI defaults to visible geometry.

| Column group | Meaning |
| --- | --- |
| `mass_pct`, `mass`, `cg`, `first` | Mass share, component mass and center, and mass times center coordinates. |
| `offset`, `radius_sq` | Signed displacement and squared perpendicular distance to each axis through the scope center. |
| `own_I`, `shift_I`, `at_model_cg_I` | Own tensor in model axes, parallel-axis term and sum about the scope center. Each group has XX, YY, ZZ, XY, XZ and YZ. |
| `gyration` | Square root of diagonal inertia divided by mass about each row’s own center. |
| Remaining columns | Construction, reference face, thickness, density, mass per area, area, material volume, point mass and review notes. Variable thickness appears as a range in the note. |

The last row is MODEL, SELECTION or VISIBLE. Tensor blocks and first moments are sums. Center and gyration radii are recalculated. A PARTIAL note identifies a subtotal that needs review. Older mass-per-area shells keep their mass and surface-only inertia until a gauge is supplied. Unresolved density-based skins contribute no distributed mass.

See the [model format](model-format.md) for CLI commands and the [property reference](model-properties.md) for saved fields.
