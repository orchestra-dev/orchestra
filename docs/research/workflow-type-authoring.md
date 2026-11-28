# Authoring Orchestra types in TypeSpec

Could a plugin author declare workflow and evidence types in a richer language while the browser and agents keep submitting JSON? TypeSpec is worth a further trial. It can express the release workflow in named types, but its stock JSON Schema emitter does not meet Orchestra's v1 admission rules. [TypeSpec trial source](../examples/workflow-authoring/workflow-trial.tsp) · [Current authoring profile](../software-factory-model-reference.md#which-schema-features-orchestra-admits)

The language choice concerns the people defining reusable types. For the agent composing a workflow, the deciding test is whether it can discover an allowed capability, connect existing steps and repair a rejected edit using the feedback from the core. [Builder and agent authoring contract](../software-factory-model-reference.md#how-people-and-agents-compose-a-workflow)

## What the release example tells us

The author declares a `WaitStep` and an `InvokeStep`. Each has a literal `operation` field. Only `InvokeStep` requires a `CapabilityRole`. A union names the two alternatives, and a reusable map type requires nonempty keys. A workflow using these types still writes `{"operation":"invoke","contract_role":"publish"}`. [TypeSpec models](https://typespec.io/docs/language-basics/models/) · [Unions](https://typespec.io/docs/language-basics/unions/) · [Release workflow](../examples/workflow-authoring/release.json)

I compiled the trial source with `@typespec/compiler` and `@typespec/json-schema` 1.18.0, then checked the same inputs against the emitted Draft 2020-12 schema and Orchestra's current schema. The emitter's `seal-object-schemas` option closes models to extra fields. [Emitter options](https://typespec.io/docs/emitters/json-schema/reference/emitter/)

```sh
tsp compile workflow-trial.tsp --emit @typespec/json-schema \
  --option @typespec/json-schema.file-type=json \
  --option @typespec/json-schema.seal-object-schemas=true
```

| Input | Current schema | TypeSpec defaults | TypeSpec with sealed models |
| --- | --- | --- | --- |
| Existing release workflow | Accept | Accept | Accept |
| Invoke step missing `contract_role` | Reject | Reject | Reject |
| Empty step key | Reject | Reject | Reject |
| Wait step with an extra `operaton` field | Reject | Accept | Reject |
| Rule targeting a missing step | Accept | Accept | Accept |

Orchestra's graph check catches the missing step. Schema admission is a separate check. Both emitter configurations use `unevaluatedProperties` for maps, which profile v1 rejects. The sealed configuration also uses it to close models. Adopting TypeSpec would require either an emitter that targets v1 or a new, tested profile. [Local checker](../examples/workflow-authoring/validate.py) · [Profile v1](../examples/workflow-authoring/schema-profile-v1.json)

## Which types Orchestra owns

TypeSpec supplies `utcDateTime`, `duration` and `decimal`. In the evidence sample the emitter represented the first two as strings with `date-time` and `duration` formats. It emitted a plain string for the decimal, so the generated schema accepted `"banana"` as an amount. Orchestra could specify a decimal string encoding once and parse it when accepting evidence of that type. [Built-in scalars](https://typespec.io/docs/standard-library/built-in-data-types/) · [Trial source](../examples/workflow-authoring/workflow-trial.tsp)

I would give type authors a shared Orchestra library. `StepKey` and `CapabilityRole` both encode as nonempty strings. A rule's step key must resolve within its own workflow revision. The publisher resolves a capability role through the workflow's named references, checks the target kind and access, and pins the exact record. A plugin could reuse those types and rely on the same checks as the browser. [Placement in the core model](../workflow-domain-model.md#what-publication-writes)

Smithy 2 is another candidate. It defines timestamps, blobs and arbitrary-precision decimals, and it lets map types constrain their string keys. Its specification marks the `@discriminated` trait for flat tagged unions as unstable and makes implementation support optional. Preserving the existing `operation` field would be the first test for a Smithy toolchain. [Smithy simple types](https://smithy.io/2.0/spec/simple-types.html) · [Maps](https://smithy.io/2.0/spec/aggregate-types.html#map) · [Discriminated unions](https://smithy.io/2.0/spec/protocol-traits.html#discriminated-trait)
