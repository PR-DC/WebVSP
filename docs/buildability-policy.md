# Buildability policies

The `buildability` command evaluates explicit component relationships against the same generated and transformed triangle meshes used by the editor. A policy is a JSON file so one model can carry several independently named fit requirements.

Use component IDs from `webvsp list-components model.wvsp`:

```json
{
  "schema": "webvsp-buildability-policy-1",
  "requirements": [
    {
      "id": "equipment-in-tube",
      "relation": "inside",
      "subject": "equipment",
      "container": "tube",
      "region": "cavity",
      "clearance": 0.01
    },
    {
      "id": "antenna-not-in-tank",
      "relation": "not-inside",
      "subject": "antenna",
      "container": "tank",
      "region": "solid"
    }
  ]
}
```

Run the policy and write its full evidence report with:

```sh
webvsp buildability model.wvsp --policy requirements.json --out buildability.json
```

Status 0 means every requirement passed. Status 1 means a requirement failed, the model or policy could not be read, or the renderer could not evaluate it. Status 2 means the command arguments are invalid.

## Requirement fields

- `id` is a non-empty identifier unique within the policy.
- `relation` is `inside` or `not-inside`.
- `subject` is the component being checked.
- `container` defines the target region and must be a different component.
- `region` is `solid`, `envelope`, or `cavity`; it defaults to `solid`.
- `clearance` is the minimum distance from the subject surface to the actual container wall mesh in output length units. It defaults to zero and applies only to `inside`.

`inside` rejects surface contact even when clearance is zero. A positive clearance additionally rejects a gap smaller than the requested value. Every visible subject symmetry instance must pass against at least one visible container instance.

`not-inside` is the logical containment check: no subject instance may be fully contained by a container instance. It does not promise that the two components are disjoint, so it cannot have a clearance value.

## Regions

- `solid` is the volume occupied by a closed, watertight container mesh. Use it for a part embedded in a solid region.
- `envelope` is the convex outer envelope of the container vertices. It supports outer fit checks when the container is hollow or open, but intentionally fills concavities.
- `cavity` is inside the convex envelope and outside the container's watertight solid material. This is the tube or hollow-shell case. The subject must not touch or cross the wall, and `clearance` measures its nearest separation from that wall.

Because `envelope` and `cavity` use a convex outer envelope, split a strongly concave passage into multiple container components and requirements when one convex envelope would include space that is not part of the intended passage.

The CLI uses the project's `exportScale` by default. `--scale` overrides it, and every policy clearance is interpreted in those scaled output units. Reports record the effective scale, normalized policy, component topology, per-instance evidence, and failure codes.
