# Example: releasing candidate B

Jim wants to ship candidate B. Delivery's procedure requires a reviewer to cite the owner's approval of the exact candidate being released. When Jim starts, the only approval anyone has found is for candidate A. This example follows the review through the model. [The model](model.md) · [Features](features.md)

```mermaid
flowchart LR
    B(["Candidate B"])
    subgraph run["Run 42"]
        s5["Step: review"] -- expects --> B
        d8["Decision"] -- answers --> s5
        d8 -- cites --> i4
        t10["Transition"] -- closes --> s5
        t10 -- authorized by --> d8
        s11["Step: release"] -- opened by --> t10
        rq["Request: publish"] --> oc["Outcome: receipt"]
    end
    subgraph source["Teams messages"]
        o9["Observation: owner's reply"]
    end
    i4["Interpretation: supports"] -- reads --> o9
    i4 -- is about --> B
    i4 -- claims --> ap(["Relation: owner approved"])
```

## Jim starts a run

Delivery's current configuration names version 3 of its release procedure. Version 3 has two steps, `review` and `release`. A rule between them says that someone with the approver role may move the run on, given evidence that the owner *approved* the subject the step expects.

Jim starts run 42 on candidate B. The run's first record pins configuration and procedure version 3, so a version 4 published tomorrow doesn't affect it. A step record opens `review`, expecting candidate B.

## The agent finds an approval, but for A

Jim asks the review agent to find the owner's approval. The agent works under Jim's mandate, so each of its session steps names Jim as well as the agent, and it may read only what both Jim and the agent may read. Each search and each answer it reads is a session step in run 42, and its later steps carry the access of what it read. It finds an interpretation that the owner approved candidate A. The step expects B, so that evidence can't satisfy the rule. The agent asks for B's approval. The question is a session step, so it survives the agent stopping.

## The owner supplies the evidence

The owner replies in Teams: "I approve candidate B." The connector records an observation of that exact message in the Teams history. The connector is its author, and its access is the message's own. The agent reads it and records an interpretation: this observation *supports* the claim that the owner *approved* candidate B. "Approved" is a relation from Delivery's ontology, and candidate B is the exact record the step expects.

## The reviewer decides, and the run moves

The reviewer, a person or an agent holding the approver role, records a decision answering the `review` step and citing the interpretation. The core accepts it because:

- the reviewer's grant is current;
- the step is still open;
- the evidence claims the rule's relation about the exact subject the step expects.

In the same act, a transition closes `review` and opens `release`.

## The release has an outcome of its own

The `release` step asks an outside system to publish B. A request record goes first, under a stable identity. The receipt comes back as an outcome record. If the answer is lost, the request reads as unresolved until it is reconciled under the same identity.

## Afterwards

Months later, anyone with access can open candidate B's release and follow decision → interpretation → observation back to the owner's message. They can see which procedure version governed the run, who decided, and under which grant. All of it is still there after the agent, the reviewer's session and the outside system have gone, because every step was an attributed record with exact links.
