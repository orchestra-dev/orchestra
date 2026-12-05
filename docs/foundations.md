# Foundations

This is what Orchestra is built on. The other documents build on it, and when they disagree, this one wins and the other one changes. [The model](model.md) describes the building blocks these essentials are expressed in.

## What Orchestra is for

People direct agents, and agents do work alongside people. Orchestra makes that work governed and explainable:

- A project decides who may act and how its work proceeds.
- Anyone reviewing an outcome can follow it back to the exact evidence it relied on, long after the agent that produced it has stopped.

## The essentials

### 1. History is the source of truth

Everything Orchestra knows is a record of something that happened or was asserted. A record never changes. A correction, a revocation or a new version is a new record. Nothing is deleted.

Records belong to histories. A history orders its own records. A project, a procedure, a run of that procedure and a source of evidence each have a history of their own.

### 2. Records link to exact records

A record says what it relates to by linking to other records. Each link has a meaning, such as *cites*, *answers* or *is about*. A link always points at one exact record. It never points at "the latest version" or at something that could change underneath it. That exactness is what makes a decision explainable: the evidence it cites is the evidence it saw.

### 3. Meaning is described in the same terms

What kinds of records exist, what they must contain and what their links mean is itself described by records. Orchestra doesn't hard-code a fixed set of tables. It describes its own kinds of record the same way it describes anything else, and a project can describe its own kinds the same way.

Changing what something means adds a new version of its description. Records written earlier keep the version they were written under.

### 4. Current state is read from history

The current state of anything, such as whether a grant holds, which procedure a project runs or whether a step is still open, is the newest relevant record in its history. Orchestra keeps no second copy that could disagree with the history. A view built for convenience, such as an inbox, can lag behind and can be rebuilt. No decision about authority or access relies on one.

### 5. Every record has an author

A person, an agent and a connector are each an actor with a lasting identity. Every record names the actor that recorded it. People and agents act through the same commands under the same rules. An agent can therefore do anything a person can when it holds the same authority, and is held to the same checks.

### 6. Authority is checked when an actor acts

A project grants roles to actors, and a procedure names the role each decision needs. When an actor acts, Orchestra checks the authority they hold at that moment. A revocation takes effect for the next action.

An actor can give another a mandate to act on its behalf, limited to roles it holds. An act on behalf names both actors. Orchestra checks the authority of the actor being represented, as the mandate limits it, and it checks both actors when a rule asks who acted. Acting on behalf never adds to what the represented actor could do in person.

### 7. Access follows the source

Whether someone may read a piece of evidence is decided by the system it came from, at the moment they ask. Anything derived from protected material, such as an agent's reasoning after it read a message, needs the same access as that material. An actor working under a mandate reads only what both it and the actor it represents may read. Orchestra withholds material when access is denied or can't be confirmed, and tells the reader which source withheld it.

### 8. Work follows a pinned procedure

A project publishes procedures. A procedure is a set of steps and the rules for moving between them. A step either waits for a decision or asks an outside system to do something. A run follows one exact version of its procedure from start to end, even if the project publishes a newer one meanwhile.

A decision answers one open step and cites its evidence. Orchestra accepts it only if:

- the decider holds the required role;
- the step is still open;
- the evidence is about the exact thing the step expects.

An accepted decision moves the run in the same act.

### 9. Evidence keeps its chain

Evidence has three parts:

- an **observation**: what a source said, captured exactly;
- an **interpretation**: a reading of an observation as supporting or contesting a claim about something;
- a **decision**: cites the interpretations or observations it relied on.

From any decision, a reader can walk the chain back to the source, subject to access at each step.

### 10. Agents leave a complete trail

An agent's work is recorded as it happens: what it was asked, what it was told, each call to a model, each tool call and result, and each refusal. That record is the agent's session. An agent can stop and resume from it, and a reviewer can inspect it after the agent is gone.

### 11. Outside effects are recorded, never assumed

Before Orchestra asks an outside system to act, it records the request under a stable identity. Afterwards it records what came back. If the answer is lost, the request stays unresolved until it is reconciled under the same identity. Orchestra never assumes an outside system acted exactly once.

### 12. The core decides; everything else is replaceable

A small core makes every decision about validity, authority, citation and progress, and depends on nothing outside itself. Everything else sits behind a contract the core defines and can be replaced on its own, without changing the core's decisions:

- where history is kept;
- how a source checks access;
- how an outside system performs an effect;
- how an agent reaches a model.

## What these essentials rule out

- A status, permission or current value stored apart from the history that justifies it.
- A link that can silently change what it points at.
- An agent acting with authority or access a person in its place wouldn't have.
- A decision Orchestra can't explain after the people and agents involved have gone.

## Open questions

- How a procedure says where it starts, when a run is finished, and how parallel branches join.
- How an event from outside, such as a message, starts a run.
- How a published set of types is pinned and shared between projects. [Taxonomy, ontology and data model](meaning.md#what-remains-open)
