/**
 * @file Shared perimeter normalization and interpolation for wing and body meshes.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#pragma once

#include "profile.h"

namespace webvsp {

inline constexpr float section_epsilon = 1.0e-6f;
inline constexpr std::size_t shape_parameter_stride = 32;

/**
 * Node classes used to keep section correspondence stable during lofting.
 */
enum class SectionNodePolicy { none, landmarks, symmetric_landmarks, structural, symmetric_structural };

/// Perimeter samples that require distinct shading on their incoming and outgoing faces.
using SectionCorners = std::vector<std::uint32_t>;

/**
 * Hard edges along a loft. Source vertices stay in section order for the
 * editor wires. Only the outgoing face of each corner uses a separate index.
 */
struct LoftCreases {
  void add_row(std::uint32_t start, const SectionCorners& from, const SectionCorners& to = {}, float t = 0);
  void split(Mesh& mesh, std::uint32_t columns, std::size_t copies = 1) const;

 private:
  std::vector<std::uint32_t> vertices;
};

/**
 * One interpolated point on an indexed section perimeter.
 */
struct SectionSample {
  std::size_t index = 0;
  float t = 0;
};

/**
 * Fuselage triangles and the editor's skinning defaults and diagnostic guides.
 */
struct FuselageMesh : Mesh {
  std::vector<float> defaults;
  std::vector<float> guides;
};

/**
 * Aligns profile seams, preserves landmarks and builds lofts from ordered cross sections.
 */
struct Sections {

  /// Returns the mathematical signed area of a perimeter.
  static float section_area(std::span<const Point> points);

  /// Scales the chord to unit length, aligning the seam and matching the reference winding.
  static std::vector<Point> align_chord(std::vector<Point> points, float reference_area);

  /// Scales the axes independently around the vertical center and aligns the seam.
  static std::vector<Point> align_anisotropic(std::vector<Point> points, float reference_area = 0);

  /// Resamples a section to the requested number of points, keeping its seam.
  /// Every non-degenerate closed profile retains its four in-plane extrema;
  /// structural profiles additionally retain polygon corners and line/arc
  /// junctions.
  /// @param points Ordered section perimeter, optionally closed by repeating the seam.
  /// @param count Requested count including the seam.
  /// @param policy Node correspondence policy for the profile family.
  /// @param anchor_fractions Shared normalized perimeter anchors used for loft correspondence.
  /// @return Resampled perimeter with the requested sample count.
  static std::vector<Point> resample_section(std::vector<Point> points, std::size_t count,
    SectionNodePolicy policy = SectionNodePolicy::none, std::span<const float> anchor_fractions = {});

  /// Resolves the node correspondence policy for a named profile family.
  static SectionNodePolicy section_node_policy(std::string_view name);

  /// Resolves the node correspondence policy for a packed profile type.
  static SectionNodePolicy section_node_policy(std::uint32_t type);

  /// Finds sharp corners in a normalized profile before any sweep, twist, or scaling.
  static SectionCorners section_corners(std::uint32_t type, std::span<const Point> profile, bool wrap = false);

  /// Appends a coincident row of vertices and returns its first index.
  static std::uint32_t copy_vertices(Mesh& mesh, std::uint32_t start, std::uint32_t count);

  /// Returns normalized perimeter positions of the section's mandatory nodes.
  static std::vector<float> section_anchor_fractions(std::span<const Point> points, SectionNodePolicy policy);

  /** Returns the minimum closed-ring size needed to retain mandatory nodes. */
  static std::size_t section_required_count(std::span<const Point> points, SectionNodePolicy policy);

  /// Tests whether endpoints match to the section tolerance.
  static bool same_point(Point a, Point b);

  /// Reads a section profile identified by the renderer's packed type ID.
  static std::vector<Point> read_section_profile(std::uint32_t type, std::uint32_t divisions,
    std::span<const float> parameters, std::span<const float> coordinates);

  /// Returns top, right, bottom, and left samples on a section.
  static std::array<SectionSample, 4> section_cardinals(std::span<const Point> points, Point center, std::uint32_t type,
    float width, float height, const ProfileParams& shape);

  /// Loft fuselage stations using cubic or quintic skin interpolation.
  static FuselageMesh generate_fuselage(std::span<const std::uint32_t> types, std::span<const float> shape,
    std::span<const float> file_points, std::span<const std::uint32_t> file_counts,
    std::uint32_t section_count, std::uint32_t chord_divs, std::span<const float> dimensions,
    std::span<const std::uint32_t> subdivision, std::span<const float> values, std::span<const std::uint32_t> flags,
    bool solid);

  /**
   * Revolves an ordered set of longitudinal rocket stations around the X axis.
   * @param stations Packed X/outer-radius/inner-radius triples in increasing X order.
   * @param station_count Number of packed stations.
   * @param chord_divs Circumferential tessellation count.
   * @param closed_end Whether to cap the aft station with a disc or annulus.
   * @return Axisymmetric rocket-body mesh.
   */
  static Mesh generate_rocket_body(std::span<const float> stations, std::uint32_t station_count,
    std::uint32_t chord_divs, bool closed_end);

  /**
   * Revolves shaped rocket stations around the X axis and optionally closes the
   * aft end with a complete disc or a wall-thickness plug.
   * @param types Packed cross-section type IDs for each station.
   * @param shape Packed cross-section parameters, 32 values per station.
   * @param stations Packed X/width/height/wall-thickness/tessellation records.
   * @param station_count Number of packed station records.
   * @param chord_divs Circumferential tessellation count.
   * @param closed_end Whether to close the aft station.
   * @param file_points Flattened embedded planar profile coordinates.
   * @param file_counts Number of embedded profile points for each station.
   * @param profiles Flattened normalized perimeter profiles for each station. A nonzero count overrides generated profiles.
   * @param profile_counts Number of normalized perimeter points for each station.
   * @return Indexed shaped rocket mesh.
   */
  static Mesh generate_rocket_body_sections(std::span<const std::uint32_t> types, std::span<const float> shape,
    std::span<const float> stations, std::uint32_t station_count, std::uint32_t chord_divs, bool closed_end,
    std::span<const float> file_points, std::span<const std::uint32_t> file_counts,
    std::span<const float> profiles, std::span<const std::uint32_t> profile_counts);

  /// Generates a wing from at least two neighboring airfoil profiles.
  static Mesh generate_wing_mesh(std::span<const std::uint32_t> types, std::span<const float> shape,
    std::span<const float> file_points, std::span<const std::uint32_t> file_counts,
    std::uint32_t airfoil_count, std::uint32_t chord_divs, std::span<const float> sections,
    std::uint32_t section_count, std::span<const std::uint32_t> span_divs, bool solid);

  /// Revolves the requested section around the model X axis.
  static Mesh generate_body_of_revolution(std::uint32_t type, std::span<const float> shape,
    std::span<const float> file_points, std::uint32_t file_count, std::uint32_t chord_divs,
    float width, float height, float diameter, float angle);
};

}  // namespace webvsp
