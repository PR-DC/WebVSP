/**
 * @file Anthropometric source arrays and the human mesh generator.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#pragma once

#include "geometry.h"

namespace webvsp::human {

/**
 * Packed principal components and mean positions for a reference population.
 */
struct Population {
  std::vector<float> coefficients;
  std::vector<float> joint_mean;
  std::vector<float> joint_components;
  std::vector<float> surface_mean;
  std::vector<float> surface_components;
};

/**
 * Two reference populations plus shared joint mapping and half-surface topology.
 */
struct Assets {
  Population male, female;
  std::vector<std::int32_t> joint_indices;
  std::vector<std::int32_t> half_triangles;
};

/**
 * The fitted human surface, volume, and indexed skeleton lines.
 */
struct HumanMesh {
  Mesh surface;
  double volume = 0;
  std::vector<float> skeleton_positions;
  std::vector<std::uint32_t> skeleton_indices;
};

/**
 * Loads anthropometric data and generates the posed human surface and skeleton.
 */
struct HumanGenerator {

  /// Installs the decoded source arrays once. Returns false when lengths or indices are invalid.
  static bool init_human_data(Assets assets);

  /// Generates the surface and posed skeleton from the renderer's packed parameters.
  static HumanMesh generate_human_mesh(std::span<const float> anthropometric, std::span<const float> pose);
};

}  // namespace webvsp::human
