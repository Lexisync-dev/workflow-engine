# @workflow/node-definitions

Browser-safe metadata and validation shared by the React Flow editor and API. The [registry](src/core/registry.ts) exports `definitions`, `ports(kind)` and `validateNode`. Keep credentials, network calls and database code out of this package.

When adding a node, extend `PlaygroundKind` in [types](../types/src), add its definition alongside the existing trigger, transformation, flow-control or output definitions, then register it. Match the output port names to the keys emitted by the [handler](../nodes/readme.md). Check invalid settings and edge ports as well as defaults. Drafts may be incomplete until publication.
