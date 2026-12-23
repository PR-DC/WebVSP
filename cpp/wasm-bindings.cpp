/**
 * @file Exposes geometry buffers and design curves through Emscripten.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "sections.h"
#include "human-mesh.h"

#include <emscripten/bind.h>
#include <emscripten/val.h>

#include <algorithm>
#include <array>
#include <unordered_set>

namespace {
using emscripten::val;
using namespace webvsp;

/**
 * Creates a typed array owned by JavaScript so it survives WASM memory growth.
 * @tparam T Element type of the native buffer.
 * @param buffer Native data to copy in its original order.
 * @return JavaScript-owned typed array with the copied elements.
 */
template<class T>
val copy_buffer(const std::vector<T>& buffer) {
  return val(emscripten::typed_memory_view(buffer.size(), buffer.data())).template call<val>("slice");
}

/**
 * Creates the unique line-index pairs used by Shaded Wireframe. Mesh generators
 * can hide construction edges while the triangle topology remains unchanged.
 * @param mesh Source triangle mesh and its optional hidden edge pairs.
 * @return Consecutive vertex-index pairs for line rendering.
 */
std::vector<std::uint32_t> shaded_wire_indices(const Mesh& mesh) {
  const auto edge_key = [](std::uint32_t first, std::uint32_t second) {
    const auto low = std::min(first, second);
    const auto high = std::max(first, second);
    return (static_cast<std::uint64_t>(low) << 32) | high;
  };
  std::unordered_set<std::uint64_t> hidden;
  hidden.reserve(mesh.hidden_wire_edges.size() / 2);
  for(std::size_t offset = 0; offset + 1 < mesh.hidden_wire_edges.size(); offset += 2) {
    hidden.insert(edge_key(mesh.hidden_wire_edges[offset], mesh.hidden_wire_edges[offset + 1]));
  }

  std::unordered_set<std::uint64_t> emitted;
  emitted.reserve(mesh.indices.size());
  std::vector<std::uint32_t> result;
  result.reserve(mesh.indices.size() * 2);
  const auto add_edge = [&](std::uint32_t first, std::uint32_t second) {
    const auto key = edge_key(first, second);
    if(!hidden.contains(key) && emitted.insert(key).second) {
      result.insert(result.end(), {first, second});
    }
  };
  for(std::size_t offset = 0; offset + 2 < mesh.indices.size(); offset += 3) {
    const std::array triangle{mesh.indices[offset], mesh.indices[offset + 1], mesh.indices[offset + 2]};
    add_edge(triangle[0], triangle[1]);
    add_edge(triangle[1], triangle[2]);
    add_edge(triangle[2], triangle[0]);
  }
  return result;
}

/**
 * Converts native mesh buffers to the shape expected by the renderer.
 * @param mesh Native mesh whose buffers are copied.
 * @return Object containing typed position, triangle, and optional shaded-wire index arrays.
 */
val mesh_object(Mesh mesh) {
  auto result = val::object();
  result.set("positions", copy_buffer(mesh.positions));
  result.set("indices", copy_buffer(mesh.indices));
  if(!mesh.hidden_wire_edges.empty()) {
    result.set("wireIndices", copy_buffer(shaded_wire_indices(mesh)));
  }
  result.set("loftVertexCount", mesh.loft_vertex_count);
  return result;
}

/**
 * Converts XY pairs and calls the corresponding curve operation.
 * @param type Packed shape or interpolation identifier.
 * @param points JavaScript array of flattened X and Y control coordinates.
 * @param x Query coordinate on the X axis.
 * @param derivative Whether to evaluate the derivative instead of the ordinate.
 * @return Requested curve ordinate or slope at X.
 */
float sample_curve(std::uint32_t type, const val& points, float x, bool derivative) {
  const auto coordinates = emscripten::convertJSArrayToNumberVector<float>(points);
  return evaluate_curve(type, coordinates, x, derivative);
}

}  // namespace

/**
 * Registers the geometry, rig and curve functions on the WebAssembly module.
 */
EMSCRIPTEN_BINDINGS(webvsp_geometry) {
  /**
   * Copies and validates the anthropometric model assets used for lazy reference setup.
   * @param male_coefficients Measurement-to-component coefficients for the male reference population.
   * @param female_coefficients Measurement-to-component coefficients for the female reference population.
   * @param male_joint_mean Packed mean joint coordinates for the male reference population.
   * @param female_joint_mean Packed mean joint coordinates for the female reference population.
   * @param male_joint_components Packed joint principal components for the male reference population.
   * @param female_joint_components Packed joint principal components for the female reference population.
   * @param male_surface_mean Packed mean surface coordinates for the male reference population.
   * @param female_surface_mean Packed mean surface coordinates for the female reference population.
   * @param male_surface_components Packed surface principal components for the male reference population.
   * @param female_surface_components Packed surface principal components for the female reference population.
   * @param joint_indices Signed map from reference joint data to skeleton order.
   * @param half_triangles Indexed triangle faces for the reference half-surface.
   * @return True when the asset bundle is accepted for the first time.
   */
  emscripten::function("init_human_data", +[](const val& male_coefficients, const val& female_coefficients,
    const val& male_joint_mean, const val& female_joint_mean, const val& male_joint_components,
    const val& female_joint_components, const val& male_surface_mean, const val& female_surface_mean,
    const val& male_surface_components, const val& female_surface_components,
    const val& joint_indices, const val& half_triangles) {
    using emscripten::convertJSArrayToNumberVector;
    return human::init_human_data({
      {convertJSArrayToNumberVector<float>(male_coefficients),
        convertJSArrayToNumberVector<float>(male_joint_mean),
        convertJSArrayToNumberVector<float>(male_joint_components),
        convertJSArrayToNumberVector<float>(male_surface_mean),
        convertJSArrayToNumberVector<float>(male_surface_components)},
      {convertJSArrayToNumberVector<float>(female_coefficients),
        convertJSArrayToNumberVector<float>(female_joint_mean),
        convertJSArrayToNumberVector<float>(female_joint_components),
        convertJSArrayToNumberVector<float>(female_surface_mean),
        convertJSArrayToNumberVector<float>(female_surface_components)},
      convertJSArrayToNumberVector<std::int32_t>(joint_indices),
      convertJSArrayToNumberVector<std::int32_t>(half_triangles)
    });
  });
  /**
   * Builds the fitted and posed human model for the renderer.
   * @param anthropometric Packed population, stature, BMI, body proportions, age, and output scale.
   * @param pose Packed joint pose settings.
   * @return Surface mesh, volume, and indexed skeleton line buffers.
   */
  emscripten::function("generate_human_mesh", +[](const val& anthropometric, const val& pose) {
    const auto inputs = emscripten::convertJSArrayToNumberVector<float>(anthropometric);
    const auto angles = emscripten::convertJSArrayToNumberVector<float>(pose);
    auto mesh = human::generate_human_mesh(inputs, angles);
    auto result = mesh_object(std::move(mesh.surface));
    result.set("volume", mesh.volume);
    result.set("skeletonPositions", copy_buffer(mesh.skeleton_positions));
    result.set("skeletonIndices", copy_buffer(mesh.skeleton_indices));
    return result;
  });
  /**
   * Exposes the box surface generator to JavaScript.
   * @param length Extent along X.
   * @param breadth Extent along Y.
   * @param height Extent along Z.
   * @return Object with copied position and triangle index buffers.
   */
  emscripten::function("generate_box_mesh", +[](float length, float breadth, float height) {
    return mesh_object(generate_box_mesh(length, breadth, height));
  });
  /**
   * Exposes the cone surface generator to JavaScript.
   * @param height Distance from base to tip along X.
   * @param diameter Base diameter.
   * @return Object with copied position and triangle index buffers.
   */
  emscripten::function("generate_cone_mesh", +[](float height, float diameter) {
    return mesh_object(generate_cone_mesh(height, diameter));
  });
  /**
   * Exposes the disk surface generator to JavaScript.
   * @param diameter Full diameter in model units.
   * @return Object with copied position and triangle index buffers.
   */
  emscripten::function("generate_disk_mesh", +[](float diameter) {
    return mesh_object(generate_disk_mesh(diameter));
  });
  /**
   * Exposes the ellipsoid surface generator to JavaScript.
   * @param a Longitudinal semiaxis.
   * @param b Lateral semiaxis.
   * @param c Vertical semiaxis.
   * @return Object with copied position and triangle index buffers.
   */
  emscripten::function("generate_ellipsoid_mesh", +[](float a, float b, float c) {
    return mesh_object(generate_ellipsoid_mesh(a, b, c));
  });
  /**
   * Exposes the streamlined pod generator to JavaScript.
   * @param length Overall longitudinal length in model units.
   * @param fineness Ratio used to obtain the maximum radius as length divided by fineness.
   * @return Object with copied position and triangle index buffers.
   */
  emscripten::function("generate_pod_mesh", +[](float length, float fineness) {
    return mesh_object(generate_pod_mesh(length, fineness));
  });
  /**
   * Exposes the closed duct generator to JavaScript.
   * @param shape Spine shoulder position.
   * @param width Full lateral spine dimension.
   * @param height Full vertical spine dimension.
   * @param chord Section chord length.
   * @param thickness Thickness-to-chord ratio.
   * @param camber Maximum camber-to-chord ratio.
   * @param camber_loc Chord fraction at maximum camber.
   * @param invert Whether to reverse the section orientation.
   * @param divisions Number of chordwise subdivisions.
   * @return Object with copied position and triangle index buffers.
   */
  emscripten::function("generate_duct_mesh", +[](float shape, float width, float height, float chord,
    float thickness, float camber, float camber_loc, bool invert, std::uint32_t divisions) {
    return mesh_object(generate_duct_mesh(shape, width, height, chord, thickness, camber, camber_loc, invert, divisions));
  });
  /**
   * Samples a named profile using the supplied renderer controls.
   * @param name Profile identifier used by the model format.
   * @param divisions Requested subdivision count.
   * @param camber Maximum camber-to-chord ratio.
   * @param camber_loc Chord fraction at maximum camber.
   * @param thickness Thickness-to-chord or height-to-width ratio.
   * @param sharp Whether the airfoil trailing edge closes.
   * @param exponent Superellipse shape exponent.
   * @param radius Rounded-profile corner radius.
   * @param input Optional embedded file or edit-curve point coordinates.
   * @return JavaScript typed array of alternating planar coordinates.
   */
  emscripten::function("build_cross_section_points", +[](const std::string& name, std::uint32_t divisions,
    float camber, float camber_loc, float thickness, bool sharp, float exponent, float radius, const val& input) {
    std::vector<Point> file;
    if(name == "af_file" || name == "cst_airfoil" || name == "file_fuse" || name == "edit_curve") {
      const auto coordinates = emscripten::convertJSArrayToNumberVector<float>(input);
      if(coordinates.size() % 2 == 0) {
        file.reserve(coordinates.size() / 2);
        for(std::size_t i = 1; i < coordinates.size(); i += 2) {
          file.push_back({coordinates[i - 1], coordinates[i]});
        }
      }
    }
    const std::array<float, 6> params{camber, camber_loc, thickness, sharp ? 1.0f : 0.0f, exponent, radius};
    auto profile = build_profile(name, divisions, read_profile_params(params), file);
    std::vector<float> coordinates;
    coordinates.reserve(profile.size() * 2);
    for(const auto& [x, z] : profile) {
      append(coordinates, {x, z});
    }
    return copy_buffer(coordinates);
  });
  /**
   * Samples a named profile using the complete packed cross-section controls.
   * @param name Profile identifier used by the model format.
   * @param divisions Requested subdivision count.
   * @param input Packed 32-value cross-section controls.
   * @param file_input Optional embedded file or edit-curve point coordinates.
   * @return JavaScript typed array of alternating planar coordinates.
   */
  emscripten::function("build_cross_section_points_full", +[](const std::string& name, std::uint32_t divisions,
    const val& input, const val& file_input) {
    const auto parameters = emscripten::convertJSArrayToNumberVector<float>(input);
    const auto coordinates = emscripten::convertJSArrayToNumberVector<float>(file_input);
    std::vector<Point> file;
    if(coordinates.size() % 2 == 0) {
      file.reserve(coordinates.size() / 2);
      for(std::size_t i = 1; i < coordinates.size(); i += 2) {
        file.push_back({coordinates[i - 1], coordinates[i]});
      }
    }
    auto profile = align_anisotropic(build_profile(name, divisions, read_profile_params(parameters), file));
    const auto policy = section_node_policy(name);
    const auto count = std::max(static_cast<std::size_t>(divisions) + 1,
      section_required_count(profile, policy));
    profile = resample_section(std::move(profile), count, policy);
    std::vector<float> result;
    result.reserve(profile.size() * 2);
    for(const auto& [x, z] : profile) {
      append(result, {x, z});
    }
    return copy_buffer(result);
  });
  /**
   * Copies the packed wing definition and lofts the wing in WebAssembly.
   * @param types Packed profile types in station order.
   * @param shape Packed per-section profile settings.
   * @param file Flattened embedded profile coordinates.
   * @param counts Embedded point counts by airfoil.
   * @param profiles Number of airfoil stations.
   * @param chord Requested number of chordwise divisions.
   * @param sections Packed wing panels.
   * @param section_count Number of stations or panels described by the supplied arrays.
   * @param subdivisions Spanwise subdivision counts by panel.
   * @param solid Whether to close the root and tip profiles.
   * @return Object with copied position and triangle index buffers.
   */
  emscripten::function("generate_wing_mesh_with_sections", +[](const val& types, const val& shape,
    const val& file, const val& counts, std::uint32_t profiles, std::uint32_t chord,
    const val& sections, std::uint32_t section_count, const val& subdivisions, bool solid) {
    auto mesh = generate_wing_mesh(emscripten::convertJSArrayToNumberVector<std::uint32_t>(types),
      emscripten::convertJSArrayToNumberVector<float>(shape), emscripten::convertJSArrayToNumberVector<float>(file),
      emscripten::convertJSArrayToNumberVector<std::uint32_t>(counts), profiles, chord,
      emscripten::convertJSArrayToNumberVector<float>(sections), section_count,
      emscripten::convertJSArrayToNumberVector<std::uint32_t>(subdivisions), solid);
    return mesh_object(std::move(mesh));
  });
  /**
   * Copies a planar profile and revolves it about the X axis.
   * @param type Packed shape or interpolation identifier.
   * @param shape Packed per-section profile settings.
   * @param points Optional flattened file coordinates.
   * @param count Number of file points.
   * @param chord Requested number of profile subdivisions.
   * @param width Full lateral dimension in model units.
   * @param height Full vertical dimension in model units.
   * @param diameter Diameter in model units.
   * @param angle Rotation of the input profile in its plane before the revolution, in degrees.
   * @return Object with copied position and triangle index buffers.
   */
  emscripten::function("generate_bor_mesh", +[](std::uint32_t type, const val& shape, const val& points,
    std::uint32_t count, std::uint32_t chord, float width, float height, float diameter, float angle) {
    auto mesh = generate_body_of_revolution(type, emscripten::convertJSArrayToNumberVector<float>(shape),
      emscripten::convertJSArrayToNumberVector<float>(points), count, chord, width, height, diameter, angle);
    return mesh_object(std::move(mesh));
  });
  /**
   * Copies the packed station and skinning inputs and lofts the fuselage.
   * @param types Packed profile types in station order.
   * @param shape Packed per-section profile settings.
   * @param file Flattened embedded profile coordinates.
   * @param counts Embedded point counts by station.
   * @param sections Number of fuselage stations.
   * @param chord Requested number of perimeter subdivisions.
   * @param dimensions Packed station dimensions and placement.
   * @param subdivisions Longitudinal subdivision counts by span.
   * @param values Packed station skinning values.
   * @param flags Packed station skinning flags and continuity.
   * @param solid Whether to close both fuselage ends.
   * @return Mesh buffers with default skinning values and diagnostic guide curves.
   */
  emscripten::function("generate_fuselage_mesh_with_sections", +[](const val& types, const val& shape,
    const val& file, const val& counts, std::uint32_t sections, std::uint32_t chord, const val& dimensions,
    const val& subdivisions, const val& values, const val& flags, bool solid) {
    auto mesh = generate_fuselage(emscripten::convertJSArrayToNumberVector<std::uint32_t>(types),
      emscripten::convertJSArrayToNumberVector<float>(shape), emscripten::convertJSArrayToNumberVector<float>(file),
      emscripten::convertJSArrayToNumberVector<std::uint32_t>(counts), sections, chord,
      emscripten::convertJSArrayToNumberVector<float>(dimensions), emscripten::convertJSArrayToNumberVector<std::uint32_t>(subdivisions),
      emscripten::convertJSArrayToNumberVector<float>(values), emscripten::convertJSArrayToNumberVector<std::uint32_t>(flags),
      solid);
    auto result = mesh_object(std::move(mesh));
    if(!mesh.defaults.empty()) {
      result.set("skinDefaults", copy_buffer(mesh.defaults));
      result.set("skinGuides", copy_buffer(mesh.guides));
    }
    return result;
  });
  /**
   * Generates a true axisymmetric rocket body from longitudinal station triples.
   * @param stations Packed X/outer-radius/inner-radius station triples.
   * @param count Number of station triples.
   * @param chord Circumferential tessellation count.
   * @param closed Whether to cap the aft end with a disc or annulus.
   * @return Indexed rocket mesh buffers.
   */
  emscripten::function("generate_rocket_body", +[](const val& stations, std::uint32_t count, std::uint32_t chord, bool closed) {
    return mesh_object(generate_rocket_body(emscripten::convertJSArrayToNumberVector<float>(stations), count, chord, closed));
  });
  /**
   * Generates a Rocket Body using the shared cross-section profile kernel.
   * @param types Cross-section type IDs.
   * @param shape Packed 32-value cross-section parameter records.
   * @param stations Packed X/width/height/thickness records.
   * @param count Number of station records.
   * @param chord Circumferential tessellation count.
   * @param closed Whether to close the aft end.
   * @param file Flattened embedded profile coordinates.
   * @param counts Embedded profile point counts by station.
   * @param profiles Flattened normalized perimeter profiles by station.
   * @param profile_counts Normalized profile point counts by station.
   * @return Indexed shaped rocket mesh buffers.
   */
  emscripten::function("generate_rocket_body_sections", +[](const val& types, const val& shape,
    const val& stations, std::uint32_t count, std::uint32_t chord, bool closed,
    const val& file, const val& counts, const val& profiles, const val& profile_counts) {
    return mesh_object(generate_rocket_body_sections(
      emscripten::convertJSArrayToNumberVector<std::uint32_t>(types),
      emscripten::convertJSArrayToNumberVector<float>(shape),
      emscripten::convertJSArrayToNumberVector<float>(stations), count, chord, closed,
      emscripten::convertJSArrayToNumberVector<float>(file),
      emscripten::convertJSArrayToNumberVector<std::uint32_t>(counts),
      emscripten::convertJSArrayToNumberVector<float>(profiles),
      emscripten::convertJSArrayToNumberVector<std::uint32_t>(profile_counts)));
  });
  /**
   * Copies the packed blade sections, design settings and curves, then builds the propeller.
   * @param types Packed profile types in station order.
   * @param controls Packed per-section blade controls.
   * @param shape Packed per-section profile settings.
   * @param points Flattened embedded airfoil coordinates.
   * @param counts Embedded point counts by section.
   * @param section_count Number of stations or panels described by the supplied arrays.
   * @param chord_divs Requested number of chordwise or perimeter subdivisions.
   * @param curve_types Interpolation mode for each propeller design curve.
   * @param curve_counts Number of control points for each design curve.
   * @param curve_points Flattened control coordinates for the design curves.
   * @param parameters Packed propeller design controls.
   * @return Object with copied position and triangle index buffers.
   */
  emscripten::function("generate_prop_mesh", +[](const val& types, const val& controls, const val& shape,
    const val& points, const val& counts, std::uint32_t section_count, std::uint32_t chord_divs,
    const val& curve_types, const val& curve_counts, const val& curve_points, const val& parameters) {
    return mesh_object(generate_propeller(emscripten::convertJSArrayToNumberVector<std::uint32_t>(types),
      emscripten::convertJSArrayToNumberVector<float>(controls), emscripten::convertJSArrayToNumberVector<float>(shape),
      emscripten::convertJSArrayToNumberVector<float>(points), emscripten::convertJSArrayToNumberVector<std::uint32_t>(counts),
      section_count, chord_divs, emscripten::convertJSArrayToNumberVector<std::uint32_t>(curve_types),
      emscripten::convertJSArrayToNumberVector<std::uint32_t>(curve_counts),
      emscripten::convertJSArrayToNumberVector<float>(curve_points), emscripten::convertJSArrayToNumberVector<float>(parameters)));
  });
  /**
   * Evaluates a design curve exposed to JavaScript.
   * @param type Packed interpolation mode.
   * @param points JavaScript array of flattened X and Y control coordinates.
   * @param x Query coordinate on the X axis.
   * @return Curve ordinate at X.
   */
  emscripten::function("evaluate_curve_value", +[](std::uint32_t type, const val& points, float x) {
    return sample_curve(type, points, x, false);
  });
  /**
   * Evaluates the slope of a design curve exposed to JavaScript.
   * @param type Packed interpolation mode.
   * @param points JavaScript array of flattened X and Y control coordinates.
   * @param x Query coordinate on the X axis.
   * @return Derivative with respect to X.
   */
  emscripten::function("evaluate_curve_deriv", +[](std::uint32_t type, const val& points, float x) {
    return sample_curve(type, points, x, true);
  });
}
