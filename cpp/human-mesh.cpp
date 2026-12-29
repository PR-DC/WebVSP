/**
 * @file Reconstructs, poses and scales the parametric human surface and skeleton.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#include "human-mesh.h"
#include "human-rig.h"

#include <algorithm>

namespace webvsp::human {
namespace {

constexpr std::size_t half_vertex_count = 2943, half_triangle_count = 5768;
constexpr std::size_t source_joint_count = 17, component_count = 200, variable_count = 6;
constexpr std::array<int, joint_count> parents{
  -1, 0, 1, 0, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18, 22, 22, 3, 18, 14
};

/**
 * Shared reference geometry, joints, and skin attachment cached for mesh generation.
 */
struct Reference {
  std::array<bool, half_vertex_count> centerline;
  std::vector<Weights> weights;
  std::vector<std::uint32_t> triangles;
};

std::optional<Assets> data;
std::optional<Reference> reference;

using Scores = std::array<double, component_count>;

/**
 * Reconstructs reference landmarks and surfaces from population data and measurements.
 */
struct PopulationModel {

  /**
   * Checks that a population's packed model arrays have the expected sizes.
   * @param population Reference data for one population.
   * @return True when the array dimensions match the rig and surface model.
   */
  static bool has_expected_dimensions(const Population& population) {
    return population.coefficients.size() == component_count * variable_count
      && population.joint_mean.size() == source_joint_count * 3
      && population.joint_components.size() == source_joint_count * 3 * component_count
      && population.surface_mean.size() == half_vertex_count * 3
      && population.surface_components.size() == half_vertex_count * 3 * component_count;
  }

  /**
   * Refuses corrupted source assets before constructing spatial indices.
   * @param population Reference data for one population.
   * @return True if the population arrays contain only finite numbers.
   */
  static bool has_finite_values(const Population& population) {
    const auto finite = [](float value) { return std::isfinite(value); };
    return std::ranges::all_of(population.coefficients, finite)
      && std::ranges::all_of(population.joint_mean, finite)
      && std::ranges::all_of(population.joint_components, finite)
      && std::ranges::all_of(population.surface_mean, finite)
      && std::ranges::all_of(population.surface_components, finite);
  }

  /**
   * Reads an input slot with a fallback for missing or nonfinite data.
   * @param input Packed input values.
   * @param index Zero-based slot to read.
   * @param fallback Value used when the slot cannot be read.
   * @return A finite supplied value or the fallback.
   */
  static double finite_value(std::span<const float> input, std::size_t index, double fallback) {
    return index < input.size() && std::isfinite(input[index]) ? input[index] : fallback;
  }

  /**
   * Decodes one limb from the packed pose inputs.
   * @param values Packed pose inputs.
   * @param start First slot of the limb.
   * @return Limb angles and offsets in the rig's input order.
   */
  static LimbPose read_limb(std::span<const float> values, std::size_t start) {
    return {
      PopulationModel::finite_value(values, start, 0), PopulationModel::finite_value(values, start + 1, 0), PopulationModel::finite_value(values, start + 2, 15),
      PopulationModel::finite_value(values, start + 3, 0), PopulationModel::finite_value(values, start + 4, 0), PopulationModel::finite_value(values, start + 5, 0),
      PopulationModel::finite_value(values, start + 6, 0.5), PopulationModel::finite_value(values, start + 7, 2.5),
      PopulationModel::finite_value(values, start + 8, 0), PopulationModel::finite_value(values, start + 9, 0)
    };
  }

  /**
   * Projects the measurement variables onto the population's principal components.
   * @param population Reference model used for projection.
   * @param variables Normalized anthropometric measurements.
   * @return Principal-component scores for one reference population.
   */
  static Scores component_scores(const Population& population, const std::array<double, variable_count>& variables) {
    Scores scores{};
    for(std::size_t component = 0; component < scores.size(); ++component) {
      for(std::size_t v = 0; v < variables.size(); ++v) {
        scores[component] += static_cast<double>(population.coefficients[component * variable_count + v]) * variables[v];
      }
    }
    return scores;
  }

  /**
   * Expands the component scores from coordinate-major source arrays.
   * @param points Destination positions.
   * @param mean Reference mean coordinates.
   * @param components Coordinate-major principal components.
   * @param scores Weights for the principal components.
   */
  static void reconstruct(std::span<Vec3> points, std::span<const float> mean, std::span<const float> components,
      const Scores& scores) {
    for(std::size_t i = 0; i < points.size(); ++i) {
      std::array<double, 3> coordinates{};
      for(std::size_t axis = 0; axis < coordinates.size(); ++axis) {
        const auto coordinate = i * 3 + axis;
        double displacement = 0;
        for(std::size_t j = 0; j < scores.size(); ++j) {
          displacement += static_cast<double>(components[coordinate * component_count + j]) * scores[j];
        }
        coordinates[axis] = mean[coordinate] + displacement;
      }
      points[i] = {coordinates[0], coordinates[1], coordinates[2]};
    }
  }

  /**
   * Expands mirrored coordinates using the sign in the input joint mapping.
   * @param source Joint positions before mirroring.
   * @param mapping Zero-based source indices whose sign indicates reflection in Y.
   * @return Full joint array in the rig's order.
   */
  static Joints expand_joints(std::span<const Vec3> source, std::span<const std::int32_t> mapping) {
    Joints result;
    for(std::size_t i = 0; i < result.size(); ++i) {
      const auto index = mapping[i];
      const auto point = source[std::abs(index)];
      result[i] = index < 0 ? point.set_refy() : point;
    }
    return result;
  }

  /**
   * Builds the average reference positions from the two population means.
   * @param points Destination reference points.
   * @param male Packed male mean coordinates.
   * @param female Packed female mean coordinates.
   */
  static void reference_points(std::span<Vec3> points, std::span<const float> male, std::span<const float> female) {
    for(std::size_t i = 0; i < points.size(); ++i) {
      const auto base = i * 3;
      points[i] = {
        (static_cast<double>(male[base]) + female[base]) * 0.5,
        (static_cast<double>(male[base + 1]) + female[base + 1]) * 0.5,
        (static_cast<double>(male[base + 2]) + female[base + 2]) * 0.5
      };
    }
  }

  /**
   * Prepares the shared attachment on the average of the two reference populations.
   * @param assets Population models and shared mesh topology.
   * @return A reference mesh and its precomputed skin attachment.
   */
  static Reference make_reference(const Assets& assets) {
    Reference result;
    std::vector<Vec3> vertices(half_vertex_count * 2);
    PopulationModel::reference_points(std::span(vertices).first(half_vertex_count), assets.male.surface_mean, assets.female.surface_mean);
    for(std::size_t i = 0; i < half_vertex_count; ++i) {
      result.centerline[i] = assets.male.surface_mean[i * 3 + 1] == 0;
      vertices[i + half_vertex_count] = result.centerline[i] ? vertices[i] : vertices[i].set_refy();
    }

    std::vector<std::uint32_t> welded(assets.half_triangles.begin(), assets.half_triangles.end());
    welded.reserve(assets.half_triangles.size() * 2);
    result.triangles = welded;
    result.triangles.reserve(welded.capacity());
    for(std::size_t i = 0; i < assets.half_triangles.size(); i += 3) {
      const auto a = assets.half_triangles[i];
      const auto b = assets.half_triangles[i + 1];
      const auto c = assets.half_triangles[i + 2];
      Geometry::append(result.triangles, {static_cast<std::uint32_t>(a + half_vertex_count),
        static_cast<std::uint32_t>(c + half_vertex_count), static_cast<std::uint32_t>(b + half_vertex_count)});
      for(const auto index : {c, b, a}) {
        welded.push_back(result.centerline[index] ? index : index + half_vertex_count);
      }
    }
    std::array<Vec3, source_joint_count> source_joints{};
    PopulationModel::reference_points(source_joints, assets.male.joint_mean, assets.female.joint_mean);
    result.weights = Skinning::attach_surface(vertices, welded, PopulationModel::expand_joints(source_joints, assets.joint_indices), parents);
    return result;
  }

  /**
   * Computes the oriented volume contribution of a triangular face.
   * @param a First triangle vertex.
   * @param b Second triangle vertex.
   * @param c Third triangle vertex.
   * @return Signed volume of the tetrahedron formed with the origin.
   */
  static double signed_tetrahedron_volume(Vec3 a, Vec3 b, Vec3 c) {
    return (a.x * b.y * c.z + b.x * c.y * a.z + c.x * a.y * b.z
      - c.x * b.y * a.z - b.x * a.y * c.z - a.x * c.y * b.z) / 6;
  }

  /**
   * Accumulates volume from indexed, oriented surface triangles.
   * @param vertices Surface vertex coordinates in index order.
   * @param indices Triangle indices grouped in triples.
   * @return Enclosed surface volume in cubic coordinate units.
   */
  static double surface_volume(std::span<const Vec3> vertices, std::span<const std::uint32_t> indices) {
    double total = 0;
    for(std::size_t i = 0; i < indices.size(); i += 3) {
      total += PopulationModel::signed_tetrahedron_volume(vertices[indices[i]], vertices[indices[i + 1]], vertices[indices[i + 2]]);
    }
    return std::abs(total);
  }

  /**
   * Packs points for transfer to the renderer.
   * @param vertices Surface vertex coordinates in index order.
   * @return Consecutive X, Y and Z coordinates.
   */
  static std::vector<float> position_buffer(std::span<const Vec3> vertices) {
    std::vector<float> result;
    result.reserve(vertices.size() * 3);
    for(const auto point : vertices) {
      Geometry::append(result, {static_cast<float>(point.x), static_cast<float>(point.y), static_cast<float>(point.z)});
    }
    return result;
  }
};

}  // namespace

/**
 * Validates and stores model assets for lazy construction of the reference attachment.
 * @param assets Reference populations, joint mapping and half-surface topology.
 * @return True when the asset bundle is accepted for the first time.
 */
bool HumanGenerator::init_human_data(Assets assets) {
  if(data || !PopulationModel::has_expected_dimensions(assets.male) || !PopulationModel::has_expected_dimensions(assets.female)
    || !PopulationModel::has_finite_values(assets.male) || !PopulationModel::has_finite_values(assets.female)
    || assets.joint_indices.size() != joint_count || assets.half_triangles.size() != half_triangle_count * 3) {
    return false;
  }
  if(!std::ranges::all_of(assets.joint_indices, [](int index) {
    return index > -static_cast<int>(source_joint_count) && index < static_cast<int>(source_joint_count);
  }) || !std::ranges::all_of(assets.half_triangles, [](int index) {
    return index >= 0 && index < static_cast<int>(half_vertex_count);
  })) {
    return false;
  }
  data.emplace(std::move(assets));
  return true;
}

/**
 * Reconstructs the human surface from measurements and applies the requested pose.
 * @param anthropometric Packed population, stature in millimetres, BMI, body proportions, age, and output scale.
 * @param pose Packed joint pose inputs in renderer order.
 * @return Indexed surface, volume, and the posed skeleton buffers.
 */
HumanMesh HumanGenerator::generate_human_mesh(std::span<const float> anthropometric, std::span<const float> pose) {
  const auto stature = PopulationModel::finite_value(anthropometric, 1, 1755);
  if(!data || std::abs(stature) < 1e-6) {
    return {};
  }
  if(!reference) {
    reference.emplace(PopulationModel::make_reference(*data));
  }
  const auto requested_scale = PopulationModel::finite_value(anthropometric, 5, 1);
  const auto scale = requested_scale > 0 ? requested_scale : 1;
  const auto bmi = PopulationModel::finite_value(anthropometric, 2, 20);
  const auto age = PopulationModel::finite_value(anthropometric, 4, 30);
  const auto& population = PopulationModel::finite_value(anthropometric, 0, 0) > 0.5 ? data->female : data->male;
  const auto scores = PopulationModel::component_scores(population,
    {std::max(stature / scale, 1.0), bmi, PopulationModel::finite_value(anthropometric, 3, 0.51), age, bmi * age, 1});

  std::array<Vec3, source_joint_count> source_joints{};
  PopulationModel::reconstruct(source_joints, population.joint_mean, population.joint_components, scores);
  const auto rest_joints = PopulationModel::expand_joints(source_joints, data->joint_indices);
  const auto right = PopulationModel::read_limb(pose, 1);
  auto rig = SkeletonPose::pose_rig(rest_joints, {
    right, PopulationModel::finite_value(pose, 0, 1) > 0.5 ? right : PopulationModel::read_limb(pose, 11),
    PopulationModel::finite_value(pose, 21, 0), PopulationModel::finite_value(pose, 22, 0), PopulationModel::finite_value(pose, 23, 0), PopulationModel::finite_value(pose, 24, 0)
  });

  std::vector<Vec3> vertices(half_vertex_count * 2);
  PopulationModel::reconstruct(std::span(vertices).first(half_vertex_count), population.surface_mean, population.surface_components, scores);
  for(std::size_t i = 0; i < half_vertex_count; ++i) {
    vertices[i + half_vertex_count] = vertices[i].set_refy();
  }
  Skinning::deform_surface(vertices, reference->weights, rig.bones);
  for(std::size_t i = 0; i < half_vertex_count; ++i) {
    if(reference->centerline[i]) {
      vertices[i + half_vertex_count] = vertices[i];
    }
  }
  const auto volume = PopulationModel::surface_volume(vertices, reference->triangles) * scale * scale * scale;

  // Keep source units for skinning and anchor the final geometry at the waist.
  Mat4 center, unit_conversion;
  center.translate(rest_joints[waist_joint].mul(-1));
  unit_conversion.scale(scale);
  center.post_mult(unit_conversion);
  rig.waist.affine_inverse();
  center.mat_mult(rig.waist);
  center.xform_vecs(vertices);
  center.xform_vecs(rig.joints);

  std::vector<std::uint32_t> skeleton_indices;
  skeleton_indices.reserve((joint_count - 1) * 2);
  for(std::uint32_t i = 1; i < joint_count; ++i) {
    Geometry::append(skeleton_indices, {static_cast<std::uint32_t>(parents[i]), i});
  }
  return {{PopulationModel::position_buffer(vertices), reference->triangles}, volume,
    PopulationModel::position_buffer(rig.joints), std::move(skeleton_indices)};
}

}  // namespace webvsp::human
