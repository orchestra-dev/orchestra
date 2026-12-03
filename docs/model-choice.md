# Choosing the model

Orchestra holds everything as typed records in histories, joined by exact links, with the types themselves described as records. This document asks whether that is the right model, or whether a tabular data model, or another one, would serve the goals better. It is an argument for review, not a settled decision.

## What the model must do

These requirements come from [Foundations](foundations.md). Each is a test any candidate model must pass.

1. **Provenance per statement.** Every fact says who recorded it, when, and under which meaning.
2. **Exact citation.** A decision points at exactly what it relied on, and that can never change underneath it.
3. **Nothing is lost.** Corrections and revocations add to the record. What was believed at any point stays recoverable.
4. **Meaning defined at runtime.** A customer's kinds of thing and the relations between them are proposed by an agent, reviewed by a person and used the same day, without anyone changing the system.
5. **Meaning that changes safely.** Splitting, merging or tightening a kind never rewrites what was recorded under the old meaning.
6. **Heterogeneous, link-heavy data.** Evidence is messages, documents, claims and decisions about each other. Most of what matters is in the relations, not in columns.
7. **Access per record.** Two records of the same kind can have different readers, because their sources do.
8. **Current state is cheap and certain.** Authority and progress are decided from current state, which must agree with history.
9. **People can query it.** Reports, inboxes and analysis must be possible without heroics.

## The candidates

### A. Tables: one per kind of thing

Each kind is a table, each fact a column, each relation a foreign key or a join table.

- **Strengths:**
  - The most familiar model.
  - Excellent for querying, aggregating and reporting (requirement 9).
  - Constraints are declared once and enforced everywhere.
  - Current state is just the row (requirement 8).
- **Weaknesses:**
  - Meaning lives outside the data, in the schema and documentation. Adding a kind or a relation is a schema change (fails requirement 4).
  - Changing a kind is a migration that rewrites old rows to the new meaning (fails requirement 5).
  - Rows are updated in place. History, authorship and exact citation must be added to every table by convention: audit columns, version tables, temporal tables (strains requirements 1 to 3).
  - A relation is a column or a join table with no meaning of its own (strains requirement 6).
  - Per-row access is possible but external to the model.
- **The usual escape is a generic table of entities, attributes and values.** It brings runtime kinds back, but loses everything tables were chosen for: constraints, types and readable queries. It is the well-known anti-pattern for good reason.

### B. Triples: subject, predicate, object

Every fact is a three-part statement, and the ontology is written in the same form, as in RDF and OWL.

- **Strengths:**
  - Meaning lives in the data, so runtime kinds come for free (requirement 4).
  - Rich standards exist for ontologies and for checking shapes.
  - Ideal for link-heavy data (requirement 6).
- **Weaknesses:**
  - The unit is a single statement, too small for provenance. Saying who asserted a statement, when, and citing exactly that statement needs reification or named graphs, which double the model's complexity (strains requirements 1 and 2).
  - Change and history are not native (strains requirements 3 and 5).
  - Access per statement is impractical.
  - The open-world reasoning of OWL suits inference, but Orchestra must *refuse* invalid records, which is closed-world checking.

### C. Documents: one self-contained object per thing

Each thing is a nested document, as in a document database or JSON files.

- **Strengths:**
  - Flexible shapes (requirement 4).
  - Natural for heterogeneous content.
- **Weaknesses:**
  - Relations are embedded ids with no meaning and no check (fails requirement 6).
  - Documents are updated in place, with the same history problems as tables.
  - Nothing describes what a document should be unless a separate schema system is added.

### D. Typed records in histories, with exact links (the current model)

Each fact is a record: the unit of assertion, with an author, a time, an access, a type version and links. Types and relations are records too.

- **Strengths:**
  - Provenance, exactness and history are properties of the unit itself rather than conventions on top (requirements 1 to 3).
  - Runtime meaning is native, because describing a kind is recording a record (requirement 4).
  - Change is additive by construction (requirement 5).
  - Relations have meaning (requirement 6).
  - Access sits on the unit (requirement 7).
  - Current state is defined as the newest record under an identity (requirement 8).
- **Weaknesses:**
  - **Querying is harder (requirement 9).** Questions that are one line against a table become walks over histories and links.
  - **Checking falls to the model.** Constraints must be enforced by the core from the descriptions, not declared once to a mature system.
  - **It is less familiar,** so the people who build on it need to learn it.
  - **It risks becoming a platform inside a platform.** If everything is described, the description mechanism must itself be designed, versioned and debugged. It can grow until it rivals the problem it was built to solve.

## The trade

The comparison comes down to one question: what is the unit of truth?

- **Tables** make the *current fact* the unit. They are best when facts are stable, kinds are known in advance and history is secondary.
- **Triples** make the *single statement* the unit. They are best when meaning is open-ended and inference matters more than accountability.
- **Records** make the *attributed assertion* the unit: someone said this, at this time, under this meaning, about these exact things.

Orchestra's purpose is to make decisions explainable, accountable and checkable against evidence whose meaning is still being worked out. That is a description of attributed assertions. The goals favour D, and they favour it because of requirements 1 to 5, which the other models can only meet by adding a second model on top of the first.

The weakness of D is reading, and it is answered by the model itself. Views are derived from histories and can take any shape, so a view can be a table. The model keeps the truth, and tables serve the questions.

## Recommendation

Keep typed records in histories with exact links as the model of record. Treat tables as views: derived, rebuildable and shaped for each question, so reports, inboxes and analysis get tabular convenience without owning the truth.

Guard against the platform-inside-a-platform risk by keeping the described part small and the fixed part honest:

- **Fixed types change only with Orchestra.** The types the core acts on are fixed and few, and they change only when Orchestra changes.
- **Customers extend; they don't redefine.** A customer extends the fixed types and adds their own. They never redefine what the core acts on.
- **Describing a type stays simple.** A description says what a kind means, what it holds, how it may link and what state it sets. Anything richer must earn its place against a real need.

## How to test this

Model two cases in both D and A, and compare them on the requirements above:

1. **The candidate B release review.** [Example](example.md)
2. **A customer ontology emerging from evidence.** An agent proposes "supplier", "component" and *supplies* from a set of messages. A person approves them. A month later "supplier" is split into "manufacturer" and "distributor".

The second case is where the models differ most. If A can handle the split without rewriting history or losing what earlier records meant, the case for D is weaker than this document argues.
