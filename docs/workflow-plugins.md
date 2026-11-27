# How Delivery releases candidate B

Jim wants to ship candidate B. Delivery requires a reviewer to cite the owner's approval of the exact candidate being released. When Jim opens the work item, the only approval anyone has found is for A.

![Run 42 pins Delivery's workflow revision. Its open review visit and the agent's claim both point to candidate B. The reviewer's decision cites the agent's reading of the owner's Teams reply. A worker resumes the run and the bound publisher returns a receipt.](diagrams/software-factory/candidate-b-review.svg)

[Download the narrated map and open it in a browser](diagrams/software-factory/candidate-b-review.html) · [Full-size diagram](diagrams/software-factory/candidate-b-review.svg)

## Jim starts a run under Delivery's rules

Jim submits B in the browser as a release request. Delivery's active configuration routes that kind of brief to workflow revision 3. The author published one typed PostgreSQL record whose value contains the local steps, `review` and `release`, and the rule connecting them. Its named references pin the approval predicate, the supporting stance and the `publish@2` capability. The project release binds that capability to a publisher.

Admission writes run 42's first record and start command together. A worker opens a visit to `review` with B as its expected subject. If Delivery activates a release containing revision 4 tomorrow, this visit still uses revision 3. The trial starts with Jim's browser request. Under the proposed event trigger, a matching Teams delivery could supply the brief to this same command under an actor's start grant. Redelivery would recover the same run. [Authored definition](software-factory-model-reference.md#definition-format) · [Admission and triggers](software-factory-model-reference.md#plugin-intake-and-triggers)

## The agent finds an approval. The visit stays open.

Jim asks the project review agent to find the owner's approval. Its search tool calls Orchestra, which checks the run's grant and the effective reader's current source access. The earlier approval is readable, but its claim identifies A. The visit expects B. The agent asks for B's approval. Its runner appends the question to the session log through Orchestra, so Jim can reopen it even if the worker stops.

## The owner supplies the missing evidence

The owner replies in Teams, “I approve candidate B.” The connector submits the exact message revision and observed passage through Orchestra under its own write grant. The storage adapter writes the observation to PostgreSQL with the connector's identity and the source access reference. The reply can resume the investigation when it identifies the pending question. [Evidence access](software-factory-application-model.md#evidence-access)

Through Orchestra, the agent reads the new observation and submits an interpretation. It identifies the claim *the owner approved B*, the observed passage, the agent as interpreter and `supports@1` as its stance. The two dashed arrows into **Candidate B** meet at the same immutable record. That is the comparison the earlier approval failed.

## The reviewer can now explain why B qualifies

The reviewer, a person or a named agent with the required grant, submits the decision. The pure core evaluates the pinned rule against the open visit, the current grant and the cited claim. The shell commits the accepted decision, its assessment and citations, and the wakeup together. From the decision, an authorized reader can follow `assessment → cites → observation → source` all the way to Teams reply v2. The workspace can now say **approved, awaiting transition**. [Evidence records and reference roles](software-factory-model-reference.md#from-message-to-decision)

## Publication has an outcome of its own

The worker consumes the wakeup, records the transition that closes the review visit and opens a visit to `release`. Only then does the shell dispatch B to the pinned publisher. If the response is lost, the attempt stays unresolved while the shell uses the same operation key to reconcile with the provider. A confirmed receipt lets the workspace show the external publication result.

When Jim reopens B, Orchestra starts at run 42. Its pinned definition supplies the possible steps. Its visits and transitions mark the path taken. Selecting the decision follows a citation into the evidence stream. Selecting the publication attempt opens the provider's receipt. Those links work after the workers stop because definitions, occurrences and interpretations share one representation in PostgreSQL. Each is a typed record in a stream, with named references to exact records that the reader can inspect under current permissions. [Runtime and recovery](software-factory-model-reference.md#runtime-contract) · [Core and plugin interfaces](diagrams/software-factory/workflow-plugins.svg)
