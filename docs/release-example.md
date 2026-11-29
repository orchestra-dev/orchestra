# How Delivery releases candidate B

Jim wants to ship candidate B. Delivery requires a reviewer to cite the owner's approval of the exact candidate being released. When Jim opens the work item, the only approval anyone has found is for A.

![Run 42 pins Delivery's workflow revision. Its open review visit and the agent's claim both point to candidate B. The reviewer's decision cites the agent's reading of the owner's Teams reply. The workflow runtime wakes the run, the shell records the transition, and the provider bound to publish@2 returns a receipt.](diagrams/candidate-b-review.svg)

[Download the narrated map and open it in a browser](diagrams/candidate-b-review.html) · [Full-size diagram](diagrams/candidate-b-review.svg)

## Jim starts a run under Delivery's rules

Jim submits B in the browser as a release request. Delivery's active configuration routes that kind of brief to workflow revision 3. The author published one typed record whose value contains the local steps, `review` and `release`, and the rule connecting them. Its named references pin the approval predicate, the supporting stance and the `publish@2` capability. The project release binds that capability to a provider.

Admission writes run 42's first record and start command together. Then the shell opens a visit to `review` with B as its expected subject. If Delivery activates a release containing revision 4 tomorrow, this visit still uses revision 3. The trial starts with Jim's browser request. The event trigger is open. [#6](https://github.com/JimLundin/orchestra/issues/6) Under the proposed design, a matching Teams delivery supplies the brief to this same command under an actor's start grant, and redelivery recovers the same run. [Authored definition](workflow-domain-model.md#what-publication-writes) · [Draft edits and publication](workflow-domain-model.md#authoring-and-publication) · [Admission and triggers](workflow-domain-model.md#admission-and-triggers) · [Capabilities and their providers](stack.md#capabilities-and-plugins)

## The agent finds an approval. The visit stays open.

Jim asks the project review agent to find the owner's approval. Its search tool calls Orchestra, which checks the run's grant and the effective reader's current source access. The earlier approval is readable, but its claim identifies A. The visit expects B. The agent asks for B's approval. Its agent runner appends the question to the session log through the session port, so Jim can reopen it even if the runner process stops. [Working with an agent](agents-and-evidence.md#working-with-an-agent-in-orchestra) · [What a visit records](workflow-domain-model.md#what-execution-writes)

## The owner supplies the missing evidence

The owner replies in Teams, "I approve candidate B." The connector submits the exact message revision and observed passage through Orchestra under its own write grant. The shell appends the observation through the storage port with the connector's identity and an access set that names the Teams message. The reply can resume the investigation when it identifies the pending question. [Evidence access](agents-and-evidence.md#evidence-access) · [How an append commits](records.md#consistency-at-the-write-boundary)

Through Orchestra, the agent reads the new observation and submits an interpretation. It identifies the claim *the owner approved B*, the observed passage, the agent as interpreter and `supports@1` as its stance. The two dashed arrows into **Candidate B** meet at the same immutable record. That is the comparison the earlier approval failed. [Record kinds and reference relations](records.md#from-message-to-decision)

## The reviewer can now explain why B qualifies

The reviewer, a person or a named agent with the required grant, submits the decision. The pure core evaluates the pinned rule against the open visit, the current grant and the cited claim. The shell commits the accepted decision, its assessment and citations, and an outbox record for the wakeup in one transaction. From the decision, an authorized reader can follow `assessment → cites → observation → source` all the way to Teams reply v2. The workspace can now say **approved, awaiting transition**. [People and agents as actors](agents-and-evidence.md#people-and-agents-as-actors) · [Core and shell](stack.md) · [One-transaction rule](records.md#workflow-runtime-contract) · [How the citation is stored](records.md#field-guide)

## Publication has an outcome of its own

The shell reads the outbox and asks the workflow runtime to wake run 42. The core decides the transition, and the shell records it, closing the review visit and opening a visit to `release`. Only then does the shell dispatch B to the provider the release bound to `publish@2`. If the response is lost, the attempt stays unresolved while the shell uses the same operation key to reconcile with the provider. A confirmed receipt lets the workspace show the external publication result. [Workflow runtime and the outbox](records.md#workflow-runtime-contract) · [Operations and attempts](workflow-domain-model.md#lifecycle)

When Jim reopens B, Orchestra starts at run 42. Its pinned definition supplies the possible steps. Its visits and transitions mark the path taken. Selecting the decision follows a citation into the evidence stream. Selecting the publication attempt opens the provider's receipt. Those links work after the agent runner and the providers stop, because definitions, occurrences and interpretations share one representation in storage. Each is a typed record in a stream, with named references to exact records that the reader can inspect under current permissions. [Records, references and write rules](records.md) · [Lifecycle](workflow-domain-model.md#lifecycle)
