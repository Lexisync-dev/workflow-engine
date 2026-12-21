# @workflow/node-definitions

Browser-safe metadata and validation for API consumers. The [registry](src/core/registry.ts) exports `definitions`, `ports(kind, config)`, `outputPorts(kind, config)` and `validateNode`. Keep credentials, network calls and database code out of this package.

When adding a node, extend `PlaygroundKind` in [types](../types/src), add its definition alongside the existing trigger, transformation, flow-control or output definitions, then register it. Match the output port names to the keys emitted by the [handler](../nodes/readme.md). Check invalid settings and edge ports as well as defaults. Drafts may be incomplete until publication.

## Output ports

Use `outputPorts(kind, config)` for ordered descriptors with a stable `id`, display `label` and optional `color`. Use `ports(kind, config)` for just the IDs. Omit config only when creating a new node from defaults. Existing static definitions continue to use their `ports` array.

For configurable branches implement `resolvePorts(config)` and keep `ports` consistent with the default settings. Validate identifiers during draft validation, keep names independent from IDs and emit only selected keys in the executor. See [Switch](../../docs/SWITCH.md). The API catalog serializes default descriptors for definitions with resolvers. Use saved settings to resolve a particular node's actual ports.

## Input ports

Use `inputPorts(kind)` for ordered descriptors. The node catalog at `GET /api/v1/nodes` returns these descriptors as `inputs`. Triggers have no inputs. Other definitions default to one required `in` port. Set `inputs` on a definition to provide stable IDs and labels. Each port accepts one wire unless it specifies `multiple: true`, as Merge and Append do. All declared inputs must be wired for publication. Active values reach the executor in `ctx.inputs` with the target ID in `port`. Select by ID and define how skipped branches behave. See [Join](../../docs/JOIN.md).

Edges with no `targetPort` resolve to `in`. The builder includes a named handle in the edge ID, so one source can feed two inputs on the same target. Test validation, draft round trips, editor operations, published execution and History with the same graph.
