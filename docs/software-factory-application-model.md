# Software factory application model

## Working with an agent in Orchestra

Jim opens the Delivery project, chooses its review agent and asks, "What's missing before we can release B?" The app opens the work item and shows the conversation with the agent. The runner starts a session using the project's published agent definition. The agent reads the release criteria, finds a passing check for A and asks Jim for the check on B. He can close the browser, return to the pending question and supply the result. The agent can now submit a finding with citations to the criterion and the check on B. The app shows who can take the release decision under this workflow.

The user can inspect the evidence behind a result, add instructions, answer a specific question or stop the agent. An instruction to investigate a different revision creates a new brief revision. The run records which revision each attempt addressed. The page can show what the agent is doing now and recover open questions, results and decisions from the work history when the user returns.

From a finding, an authorized reviewer can open the cited tool result, inspect the call and the source revision it read, then see where the agent used it in the conversation. The app reads the full committed session log from PostgreSQL, including user inputs, model responses, tool calls, results and errors. Exact references connect those entries to the work item, attempt, evidence and decision. The reviewer can still inspect the record while the runner is offline. The evidence access rules also cover sensitive content quoted in a tool response or transcript.

| What has an identity? | Why it matters |
| --- | --- |
| The named agent | Its actor identity carries project grants. A person can ask the same agent to work on several items. |
| The agent definition | A published revision specifies instructions, model selection and available tool contracts. Each attempt pins the revision it starts with. Changing the definition affects new attempts. |
| The agent session | The runner hosts the conversation and executes model turns and tool calls. A session waiting for Jim's answer can release compute. A resumed session still acts under current grants. |
| The workflow run | Its pinned release determines which steps and decisions can advance the work. A run can call several agents or wait on a person. It retains the result and its citations after an agent session ends. |

An organization may also allow agents that it runs elsewhere to act through an approved MCP interface. The project can expose particular commands and bind an external identity to an actor. Each call goes through the same authorization and evidence checks as actions from the app. The user can complete the work above entirely in Orchestra. [Actor model](#people-and-agents-as-actors) · [Agent runner](software-factory-stack.md#running-a-project-agent)

## Five entities in the current design

**Workflow** and **Evidence** supply the record of the work. A workflow definition specifies the allowed steps and rules. A run pins the revision it follows and records its actual path. Evidence records what a source supplied and how someone interpreted it. A decision connects the two by citing the exact evidence used for a particular visit.

| Entity | Responsibility |
| --- | --- |
| Project | Names the configuration scope in which a run starts. The project's activation selects a release. |
| Stream | Gives a history a stable identity and a project-unique name. A workflow's revisions occupy one stream. Each execution has its own run stream with its own append order. |
| Record | Identifies one immutable revision or occurrence in a stream. Its pinned type defines its local properties and reference roles. |
| Reference | Connects one exact record to another in a named role. An assessment can cite an interpretation held in a different stream. |
| Reservation | Gives one record exclusive use of a value under a named rule and scope, such as one completion command per visit. |

A team can publish another workflow, evidence type or scoring policy as versioned data. The five entities also represent the actors, grants and source observations used below. [Field guide](software-factory-model-reference.md#field-guide) · [ERD](diagrams/software-factory/core-erd.png)

The stack proposal compares a PostgreSQL workflow package with a SpacetimeDB module. Both can run connectors and workflow workers on separate hosts. [Technology stack proposal](software-factory-stack.md)

## People and agents as actors

A person and an agent can each be an actor in Orchestra. For example, Jim can start an investigation and ask a review agent for a finding. The review agent can also start an investigation under its own project grant and ask Jim for evidence. Both use the same commands to open a run, ask or answer a question, submit a finding, and decide a visit when the workflow permits it. The workflow names the role eligible to act. The project grants that role to particular actors. If the workflow accepts that role for release review, a named agent with the grant can approve B in its own right. The decision records the agent as the approver.

Give a named agent a stable actor identity that survives a new session, a change of model or a restarted host. Use the existing actor stream for that identity. At each consequential action, record the exact actor revision and grant the service used. A provider session or worker attempt can explain how an agent did assigned work. An agent starting work on its own has an actor identity before there is a run or attempt. [Actor and grant records](software-factory-model-reference.md#what-happened-to-the-28-entities)

| Situation | What the service checks and records |
| --- | --- |
| Jim submits a finding in the browser. | Authenticate Jim, check his project grant and record Jim as the actor. |
| The review agent submits the same kind of finding through a tool. | Authenticate the agent, check its grant and record the agent as the actor. The finding has the same shape and citation requirements. |
| The agent investigates on Jim's behalf. | Retain the agent as the actor and reference Jim and the specific delegation separately. Check the requested action against the delegation and current grants. Opening protected source material also requires access for the effective reader. |

Suppose a visit asks for a review of B and the only passing check concerns A. Either actor can identify the gap and cite A. The same check on the expected revision prevents an approval for A from closing the visit for B. For a policy that requires independent review, record enough about the actor and delegation to check independence. For example, Jim submitting and his delegated agent reviewing can represent the same authority. [Decision write rules](software-factory-model-reference.md#from-message-to-decision)

## Independent compute and a shared log

An Office 365 connector and a workflow worker can run on different nodes. The connector appends a source observation to an evidence stream. The workflow worker can then find and cite that observation by its record ID. Each stream orders its own appends. Together the streams form the collective log. A workflow definition names the capabilities it needs, and deployment configuration binds those capabilities to workers. Moving a connector to another node preserves the workflow definition and existing citations.

```text
Office 365 connector on node A ── appends ──► Evidence stream
                                                   ▲
                                                   │ authorized read of message revision 7
                                                   │
                                  Review worker on node B ── appends decision ──► Run stream
```

If node A stops, the review worker can use revision 7 while the log is available and it can verify access. A step waiting for a new reply waits for the connector to resume, or follows the workflow's timeout rule. A worker using a different source can continue if its own dependencies are available. On restart, the connector resumes from its last durable checkpoint. A repeated delivery of the same source revision resolves to the existing record. [Connector checkpoints and replay](research/knowledge-gathering.md#what-survives-in-the-knowledge-graph)

## Evidence access

A Finance employee posts a Teams message. The Office 365 connector records it. Later, a review workflow asks to read it on behalf of another employee. The factory needs three distinct facts.

| Question | How the model answers it |
| --- | --- |
| Where did the evidence come from? | The observation identifies the source connection, the message and the captured revision. It records the source author when known. |
| Who put it in the log? | At append, the factory checks the connector's grant to write to the stream. It stamps a `recorded_by` reference to the authenticated connector's actor record. That reference survives a change of host. |
| Who can use it now? | The observation's existing `access_ref` identifies the authority and protected resource whose current permissions apply. For this message, the reference identifies the Office 365 connection and source item. |

Give consumers one evidence access contract. A consumer can search for evidence or read an exact record under an effective identity. The factory checks both the run's grant and the effective identity's current access to the resource. For delegated work, that identity is the employee on whose behalf the run acts. A scheduled workflow can use its own explicitly granted service identity. The connector's collection grant alone authorizes neither reader.

The source connection's configuration selects how to check access. A live check consults the source authority. A synchronized permission view can lag a revocation, so its policy must specify how old the view may be. The factory withholds content when the check denies access or the available permission data is too old for that policy. The same check covers subscriptions, search snippets, citations and summaries that would reveal that content. The decision can retain its citation even when a reader can no longer open the message. [Evidence retrieval and source permissions](research/knowledge-gathering.md#what-survives-in-the-knowledge-graph)

### Choosing live or synchronized access

For the first source, use a live check and reuse no earlier permission to disclose content. Keep the choice in the source connection's versioned configuration. Consumers use the same search and read contract in either mode. This decision uses the existing `access_ref` and adds no entity.

For example, Microsoft Graph v1.0 can read an exact Teams channel message on behalf of a work account. Delegated access is limited by both the app's scope and the user's rights. Use that read when a workflow wants to show an employee a captured message. Verify the captured revision against the returned message's `etag` and check its deletion state. If the message has changed, the new response establishes access to the returned revision. Withhold the older text unless its own access can be established. An app-only collector can still ingest in the background. [Get a channel message](https://learn.microsoft.com/en-us/graph/api/chatmessage-get?view=graph-rest-1.0) · [Message version and deletion state](https://learn.microsoft.com/en-us/graph/api/resources/chatmessage?view=graph-rest-1.0) · [Delegated and app-only access](https://learn.microsoft.com/en-us/graph/permissions-overview)

| Decision for a source | Evidence needed |
| --- | --- |
| Use live checks | The source can check the effective reader's access to the requested content. If it is unreachable or throttles the call, report temporary unavailability and withhold the content. |
| Allow a synchronized permission view | Live checks have a measured cost or availability problem. The source owner accepts a specific maximum age for a cached permission. The adapter can establish complete effective permissions for the supported scope, including inherited access and revocations, and can detect gaps or expiry. When that evidence expires, use a live check or withhold the content. |
| Withhold protected content | Neither method establishes permission. Keep the protected observation available for a later authorized read. |

Measure freshness from the last source-confirmed permission state that covers the item and reader. A running poller or a recent message notification alone cannot establish that state. Microsoft documents gaps in notification delivery and resource-specific recovery options. [Microsoft Graph subscription lifecycle](https://learn.microsoft.com/en-us/graph/change-notifications-lifecycle-events)

**First connector trial.** Use a synthetic Teams message, one channel member and one nonmember. Keep the collection worker and the access check independently stoppable.

1. Read and search as both users. Only the member should see the text or a snippet. Stop collection and repeat. A working live check should still permit the member to read the committed revision.
2. Remove the member. Record when the administrator makes the change, when the delegated Graph read first refuses the former member, and what the factory returns on the corresponding attempt. The first interval measures source propagation. Once Graph refuses, the factory must withhold direct reads, search snippets and saved summaries that contain the message. Try an edit or deletion separately to check the older revision.
3. Make the access check unavailable while the collector and log remain available. Verify that the factory reports unavailability and returns no protected text. Measure Graph calls and user-visible latency for a representative search and direct read before considering a synchronized view.

Microsoft's cited documentation establishes the delegated read and message version fields. It gives no end-to-end revocation deadline for this read. The trial has not been run against a tenant. It can qualify the connector and measure observed delay. The source owner's acceptable delay remains a policy decision.
