# How Delivery releases candidate B

Jim wants to ship candidate B. Delivery requires a reviewer to cite the owner's approval of the exact candidate being released. When Jim opens the work item, the only approval anyone has found is for A.

```mermaid
flowchart LR
    B(["Candidate B"])
    subgraph run["Run 42"]
        v5["Visit 5 · review"] -- expected --> B
        d8["Decision 8"] -- visit --> v5
        d8 -- cites --> i4
        t10["Transition 10"] -- consumes --> v5
        t10 -- decision --> d8
        v11["Visit 11 · release"] -- openedBy --> t10
        op["Operation · publish@2"] --> at["Attempt · receipt"]
    end
    subgraph evidence["Teams connection"]
        o9["Observation 9 · reply v2"]
    end
    i4["Interpretation 4 · supports"] -- observation --> o9
    i4 -- subject --> B
```

## Jim starts a run

Jim asks Delivery to run its release workflow on B. Delivery's current configuration lists workflow revision 3 and binds its `publish@2` capability to a provider. Revision 3 has two steps, `review` and `release`, and a rule `approved` between them that needs an interpretation supporting *owner approved* about the expected subject. Admission appends run 42's first records and opens visit 5 at `review`, expecting B. If Delivery publishes revision 4 tomorrow, run 42 keeps revision 3. [What a workflow revision holds](workflow-domain-model.md#what-a-workflow-revision-holds) · [Configuration](workflow-domain-model.md#configuration)

## The agent finds an approval, but for A

Jim asks the review agent to find the owner's approval. Its search tool goes through Orchestra, which checks Jim's grant and the source's current access. The earlier approval is readable, but its interpretation is about A, and the visit expects B. The agent asks for B's approval. The question is a step record of run 42, so Jim can reopen it after the worker stops. [Working with an agent](agents-and-evidence.md#working-with-an-agent-in-orchestra)

## The owner supplies the evidence

The owner replies in Teams, "I approve candidate B." The connector submits the message revision and passage as an observation, recorded by the connector's actor, with an access set that names the Teams message. The agent reads it and submits an interpretation: the observation supports *owner approved* about B. The interpretation's subject and the visit's expected subject are the same record. [Evidence access](agents-and-evidence.md#evidence-access) · [From message to decision](records.md#from-message-to-decision)

## The reviewer decides, and the run moves

The reviewer, a person or an agent holding the approver role, submits a decision citing the interpretation. The core checks the visit is open, the subject is the one the visit expects, the grant is current and the evidence satisfies the rule. One append commits the decision, the transition that consumes visit 5, and visit 11 at `release` with its outbox row. From the decision, a reader can follow `cites → observation → source` to the Teams reply. [Appending](records.md#appending)

## Publication has an outcome of its own

A worker takes run 42's due work. It appends an operation under its key, calls the provider bound to `publish@2`, and appends an attempt with the receipt. If the reply is lost, the attempt is unresolved, and a retry reconciles under the same operation key. [Workflow runtime contract](records.md#workflow-runtime-contract)

When Jim reopens B, every link above still works after the agent and the provider stop, because the definitions, the occurrences and the evidence are all typed records joined by references to exact records.
