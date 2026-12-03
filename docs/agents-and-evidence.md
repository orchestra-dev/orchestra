# Orchestra application model

## Working with an agent in Orchestra

Jim opens the Delivery project, chooses its review agent and asks it to find the owner's approval of candidate B. The agent works inside run 42. It finds the owner's approval of A and asks for the approval of B. Jim can close the browser and return to the pending question. When the owner replies in Teams, the agent reads the observation and submits an interpretation that the reply supports the claim that the owner approved B. [How Delivery releases candidate B](release-example.md)

Each model call and each tool call is a step record in the run's stream, so the run's stream is the authoritative session log: inputs, model responses, tool calls, results, errors and refusals. A reviewer can open the tool result behind an interpretation, inspect the call and the source revision it read, and see where the agent used it, after the agent stops. A question suspends the session, and the answer resumes it from its stored steps, even on a fresh worker. When the core refuses a submission, the agent receives the refusal report as its tool result, and the step records it. [Refusal reports](records.md#types)

A model turn can draw on anything in its context, so each step record names an access set covering everything the session has read so far. Once the agent reads a Finance message, every later step in that session needs Finance access to view. Records the agent submits through the core's commands, such as an interpretation or a decision, carry the run's access, and quote a source only by citing it.

| What has an identity? | Why it matters |
| --- | --- |
| The named agent | An actor, so it holds grants and is recorded as the recorder of what it submits. Each revision of the agent's actor fixes its instructions, model and tools, and a session pins the revision it starts with. |
| The run | The workflow it pins decides what can advance the work. It keeps the result and its citations after the session ends. |

## People and agents as actors

A person, a named agent and a connector are each an actor with a stable identity. People and agents use the same commands to start a run, ask or answer a question, submit evidence and decide a visit, so a change to a rule applies to both. The workflow's rule names the role allowed to decide it, and the project grants that role to actors. A named agent with the grant can approve B in its own right, and the decision records the agent as its recorder.

| Situation | What the service checks and records |
| --- | --- |
| Jim submits a finding in the browser. | Authenticate Jim, check his grant and record Jim as the recorder. |
| The review agent submits the same finding through a tool. | Authenticate the agent, check its grant and record the agent. The finding has the same shape and citation rules. |

An agent acting on someone else's authority, with a delegation the core checks, comes later.

## Evidence access

A Finance employee posts a Teams message. The connector records it. Later, a review asks to read it. The core needs three facts.

| Question | How the model answers it |
| --- | --- |
| Where did the evidence come from? | The observation's `source` names the connection, its locator names the message and its revision, and its `author` names the source author when known. |
| Who put it in the log? | The record's recorder is the connector's actor, checked against the connector's grant at append. |
| Who can read it now? | Its access set names the Teams connection and the message's resource key. |

Before disclosing a record, the core checks the reader's grant on the run and every reference in the record's access set through the source access port, which asks the authority's provider whether the reader can read the resource now. A denial, or an authority that doesn't answer in time, withholds the material, including snippets and quoted text. The reader learns which source withheld it. The shell may cache an allow for no longer than the provider declares and never caches a denial or Orchestra's own grants. The core reads grants by their state key from the history, never from a projection. [State keys and current state](records.md#state-keys-and-current-state)
