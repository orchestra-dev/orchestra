# Ontologies as guardrails for agents

## Question

What does ontology practice for agents change in Orchestra's five-entity model before code depends on it? The answer feeds [#57](https://github.com/JimLundin/orchestra/issues/57), which settles the names of Project, Stream, Record, Reference and Reservation and how the model represents a record address. It also bears on [#7](https://github.com/JimLundin/orchestra/issues/7), which covers reading current state.

## Sources

Frank Coyle (UC Berkeley) gave "Ontologies as Guardrails for Agents" at the AI Engineer Code Summit in San Francisco. The AI Engineer channel published the recording on 2026-11-29. [Video](https://www.youtube.com/watch?v=438fSpJ-FjE)

The Code Summit recording isn't on [ai.engineer](https://ai.engineer/talks) yet: its talk index (`/api/data/talks`, 1,530 talks on 2026-11-29) has no entry for that video. YouTube refused caption requests from the devbox. The digest rests on these sources:

- Coyle, [Why Agentic Systems Need Ontologies](https://ai.engineer/talks/Sir59K8ZDPU-ontologies-for-agentic-systems), AI Engineer World's Fair 2026, 21 minutes, with the edited transcript ai.engineer publishes. It is an earlier version of the same argument and covers most of the Code Summit chapters. Timestamps below link into this recording.
- The Code Summit video's description and chapter list, read 2026-11-29.
- Coyle, [Guardrails to Keep Agents On-Track](https://dev.to/frank_coyle_969c2658e185c/guardrails-to-keep-agents-on-track-5deb), dev.to, 2026-11-05, which previews the Code Summit talk.
- Coyle, [Your Agent Needs a Schema, Not a Better Prompt](https://dev.to/dailycontext/your-agent-needs-a-schema-not-a-better-prompt-53bm), dev.to, 2026-11-11, the written form of the Code Summit argument.
- W3C [SHACL](https://www.w3.org/TR/shacl/), [PROV-O](https://www.w3.org/TR/prov-o/), [JSON-LD 1.1](https://www.w3.org/TR/json-ld11/), [RDF 1.2 Concepts](https://www.w3.org/TR/rdf12-concepts/) and the [OWL 2 overview](https://www.w3.org/TR/owl2-overview/).

| Code Summit chapter | Start | Covered by |
| --- | --- | --- |
| Why language models need guardrails, loops and computability | [3:23](https://www.youtube.com/watch?v=438fSpJ-FjE&t=203s) | World's Fair transcript and both posts |
| Inside an agent tool loop, where guardrails fit | [7:27](https://www.youtube.com/watch?v=438fSpJ-FjE&t=447s) | World's Fair transcript and both posts |
| Claude Code hooks | [11:31](https://www.youtube.com/watch?v=438fSpJ-FjE&t=691s) | Title only |
| Defining terms before building an ontology | [13:27](https://www.youtube.com/watch?v=438fSpJ-FjE&t=807s) | World's Fair transcript (top-down and bottom-up modelling) |
| Reusing existing ontologies | [16:21](https://www.youtube.com/watch?v=438fSpJ-FjE&t=981s) | World's Fair transcript |
| OntoExplorer | [18:33](https://www.youtube.com/watch?v=438fSpJ-FjE&t=1113s) | Title only |
| RDFS and OWL reasoning | [20:28](https://www.youtube.com/watch?v=438fSpJ-FjE&t=1228s) | World's Fair transcript |
| Validation, policy and provenance | [24:16](https://www.youtube.com/watch?v=438fSpJ-FjE&t=1456s) | World's Fair transcript for Pydantic, the November post for SHACL. SPARQL appears only in the post's refund example. |

## What the talk argues

The model proposes an action and the ontology decides whether it may happen. A prompt rule is advice that the model follows most of the time. An ontology states what can exist in the domain and how things relate. A program checks it on every call. (Post of 2026-11-11.)

The guardrail sits between the agent's decision and the side effect:

1. The agent proposes the action as structured data, for example JSON-LD.
2. A validator such as pySHACL checks it against the shapes, with no model call.
3. If the action conforms, it executes.
4. If not, the validation report goes back to the agent as a tool result. The report names the shape that failed, the field and a message a person wrote.

"Action rejected" tells the agent nothing. "A refund must reference exactly one delivered order; order 8812 has status Shipped" lets it correct itself or escalate. (Both posts.)

One artifact does three jobs. The ontology generates the agent's tool descriptions and entity definitions, so it supplies context. Its rules are declarative and versioned, so a rule change is a reviewed diff. Each rejection names a shape, a field and a time, so counting violations by shape across a test suite shows where the agent misunderstands the domain. (Post of 2026-11-11.)

His example is a SHACL shape on `ex:Refund` with a property shape on `ex:forOrder`. It uses `sh:class ex:DeliveredOrder`, `sh:minCount 1`, `sh:maxCount 1` and `sh:message`. A SPARQL constraint inside the same shape checks that the amount is at most the order total. He advises starting with the agent action that would hurt most and writing three shapes for it. (Post of 2026-11-11.)

The World's Fair transcript adds the material below.

He defines an ontology with Gruber's phrase, "a formal specification of a shared conceptualization": entities, their properties and their relationships. Experts can model a domain top-down, and observed customer interactions can add entities bottom-up. He advises reusing vocabularies that already exist, naming schema.org, FOAF, Dublin Core and DBpedia. [3:49](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=229s), [5:23](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=323s), [8:03](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=483s)

RDFS and OWL "sit on the side" of the graph and add inference and constraints. RDFS `domain` and `range` let a system infer from "Bob teaches Scooter" that Bob is a teacher and Scooter a student. An OWL transitive property derives ancestors. A functional property such as "has father" allows one value, so two stated fathers are inferred to be the same individual. [9:19](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=559s), [10:29](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=629s), [11:53](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=713s)

In the agent loop the model only proposes a tool call. After the tool runs, a validator that knows the domain checks the result. A reasonable result continues the loop. An unreasonable one goes back to the model or to a person. His summary is "Pydantic at the door, ontology at the ledger": Pydantic checks parameter types, and the ontology checks business correctness. Agents should have no side effects until the ontology has checked their output, because loops can drift, run forever and burn tokens. [13:13](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=793s), [16:15](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=975s), [17:43](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=1063s)

His examples of errors an ontology catches and a prompt doesn't are a second refund on the same order, a payout sent to the support desk instead of the buyer (caught by declaring customer and support rep disjoint), and an invented status such as "probably shipped" (caught by an enumeration of paid, shipped and refunded). [18:59](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=1139s)

## What it means for Orchestra

### Orchestra already stores a typed graph

A `Reference` row is a triple. Its subject is the source record address, its predicate is `role` and its object is the target record address. `ordinal` adds slot order, which RDF lacks. A `Claim` record already reifies a domain statement. It references its subject snapshot, a predicate revision and an object snapshot when one applies. [From message to decision](../records.md#from-message-to-decision) RDF 1.2 adds triple terms so that one statement can be the object of another. Orchestra gets the same effect by making the claim a record that an interpretation references.

The evidence chain follows the PROV-O starting-point terms closely:

| Orchestra | PROV-O |
| --- | --- |
| Observation, claim, interpretation, decision | `prov:Entity` |
| Agent session, attempt, provider operation | `prov:Activity` |
| Actor, whether a person, a named agent or a connector | `prov:Agent` |
| `interpretation.observation`, `assessment.cites` | `prov:wasDerivedFrom`, with qualified roles through `prov:qualifiedDerivation` and `prov:hadRole` |
| `recorded_by`, `interpreter` | `prov:wasAttributedTo` |
| Delegation | `prov:actedOnBehalfOf` |
| Attempt that read a source, attempt whose output is a record | `prov:used`, `prov:wasGeneratedBy` |

The model needs no new entity for this. A PROV-O export of a decision's citation chain is a mapping from roles to these properties. It would let an auditor read provenance with standard tools. Add the mapping table to [records.md](../records.md) if the export is wanted.

### Declare role shapes in the type record

Orchestra's core already accepts or refuses each command, so the guardrail has a place. The gap is where the rules live. A type record's JSON Schema checks `Record.value`, but the core's code enforces "required role counts, target types, candidate and visit identity". [Consistency at the write boundary](../records.md#consistency-at-the-write-boundary)

The proposal is for each type revision to declare one shape per outgoing role. The fields follow SHACL property shapes:

| Role shape field | SHACL counterpart | Example for `assessment.cites` |
| --- | --- | --- |
| `role` | `sh:path` | `cites` |
| `target_types` | `sh:class` | interpretation type revisions |
| `min`, `max` | `sh:minCount`, `sh:maxCount` | 1, unbounded |
| `slots` | none | `ordered` or `distinct` |
| `message` | `sh:message` | "An assessment cites at least one interpretation." |

The core then has one checker for every type, and the workflow publication check can reuse it. A reviewer can read the rule in the type record. This changes the `Record` row in [records.md](../records.md#record-definitions) and the type profile in [workflow-domain-model.md](../workflow-domain-model.md#authoring-and-publication).

Some constraints depend on state. Coyle's `DeliveredOrder` is a class that depends on the order's status. Orchestra has the same kind of constraint: a decision must reference a live visit, an expected snapshot and a current grant. A static shape can't express these. They need the current-state read that [#7](https://github.com/JimLundin/orchestra/issues/7) leaves open. Keep them as named core checks that report in the same format, and let a role shape name the check.

### Door and ledger in Orchestra

Coyle's split maps onto checks Orchestra already has. The door is the type revision's JSON Schema over `Record.value`. The ledger is the core's check of references against history before the shell commits. His three example errors each land on an existing entity:

| Coyle's error | Orchestra's guard |
| --- | --- |
| Second refund on the same order | A `Reservation` in the order's stream under a `refund` namespace. The database refuses the second holder. This is the operation-key pattern in [the workflow runtime contract](../records.md#workflow-runtime-contract). |
| Payout to the support desk instead of the buyer | A role shape whose `target_types` admits only the buyer's type, or a core check that the target is the order's customer |
| Invented status | An `enum` in the type's JSON Schema |

His rule that agents have no side effects until checked already holds. An agent submits records through the core's commands, and an external effect starts only as an operation after an accepted decision. [Working with an agent](../agents-and-evidence.md#working-with-an-agent-in-orchestra)

### Return refusals as reports

Authoring already returns "the field that needs repair". [Authoring and publication](../workflow-domain-model.md#authoring-and-publication) Apply that rule to every core command. A refusal names the type revision, the role or value path, the offending target address, the check and the message. These fields match SHACL's `sh:sourceShape`, `sh:resultPath`, `sh:focusNode`, `sh:value` and `sh:resultMessage`. The agent runner returns the report to the model as the tool result.

The session port can record each refusal as a session log entry. Counting refusals by type and role then shows where an agent misreads the domain, which is Coyle's evals point. The design for this goes in [agents-and-evidence.md](../agents-and-evidence.md#working-with-an-agent-in-orchestra).

### Generate submit tools from types

An agent definition pins tool contracts. [Working with an agent](../agents-and-evidence.md#working-with-an-agent-in-orchestra) The submit tools for interpretations, assessments, decisions and questions can be generated from the type revisions and their role shapes. The tool description then matches the check, and a type change reaches the tool with the next agent definition revision.

### Make the record address one typed value

The second concern in [#57](https://github.com/JimLundin/orchestra/issues/57) is the stream and record UUID pair, which the model writes as two loose columns under five different names. The API already writes the address as a path, `streams/<stream-uuid>/records/<record-uuid>`. Under a deployment base URL that path is an IRI, and JSON-LD 1.1 uses IRIs as node identifiers. Each record becomes a node with an `@id`, each role a property and each reference an edge.

The ontology view supports one composite address type in every layer: a composite type or column pair with fixed suffixes in SQL, one branded type in TypeScript and one string form in the API. The columns would then read as `source`, `target`, `type` and `holder`, each an address. Role names can read as predicates from source to target, such as `cites`, `consumes` and `opened_by`, so that an exported triple reads as a sentence.

### Naming

Coyle advises reusing existing vocabularies over inventing terms. [GLOSSARY.md](../../GLOSSARY.md) already defines terms before the design uses them. Dublin Core terms such as `dcterms:creator` and `dcterms:format` fit the document store's revision manifest. Where a term means the same thing as a W3C term, the glossary can adopt it or cite it. These are options for #57 to shape, not decisions:

| Current | Option | Reason |
| --- | --- | --- |
| type record schema plus core role checks | "shape" for the role declarations | SHACL's word for a declarative constraint on a node or property |
| `Reference.role` | keep `role`, or "predicate" | `role` matches `prov:hadRole`. "Predicate" is the RDF word but clashes with workflow predicates. |
| `recorded_by`, `interpreter` | `attributed_to` | Matches `prov:wasAttributedTo` |
| `Record` | keep | "Entity" from PROV-O would clash with the five core entities |

### What not to adopt

Coyle presents RDFS and OWL inference as guardrails. Orchestra should take the constraints and leave out the inference. His own functional-property example shows why: with two stated fathers, OWL doesn't report an error. It infers that the two are one individual. [11:53](https://www.youtube.com/watch?v=Sir59K8ZDPU&t=713s) OWL also doesn't treat a missing fact as false. Orchestra needs a closed reading, where a second target in a one-slot role or a missing citation is a refusal. SHACL validates the data as it stands, and `sh:closed` rejects properties a shape doesn't declare.

Inference also writes facts no one recorded. In Orchestra, every fact a decision relies on is a record with a recorder and a citation. A derived classification such as "Bob is a teacher" would be a record an actor or the core appends, or a read model rebuilt from history under [#7](https://github.com/JimLundin/orchestra/issues/7).

Keep PostgreSQL as the store. Orchestra needs no RDF store or SPARQL endpoint. JSON-LD and PROV-O exports are mappings over the five tables. A pySHACL check over an exported graph can be a test oracle for the core's checker if the two ever disagree.

## Answer

The talks support the five entities as they stand. A Reference is a typed edge, and a Claim is a reified statement. For [#57](https://github.com/JimLundin/orchestra/issues/57) it adds the following:

1. Make the record address one typed value whose string form is an IRI.
2. Declare role shapes in type records, so the core runs one checker against data that people can read.
3. Return every refusal as a report that names the shape, role, target and message.
4. Name things after SHACL, PROV-O and Dublin Core where the meaning matches.
5. Read the existing split as door and ledger: JSON Schema on the value, role shapes, reservations and core checks against history.

State-dependent checks stay in the core and wait on [#7](https://github.com/JimLundin/orchestra/issues/7).
