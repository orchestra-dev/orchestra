# Software factory application model

The structural baseline is **Workflow** and **Evidence**. A workflow definition specifies the allowed steps and rules. A run pins the revision it follows and records its actual path. Evidence records what a source supplied and how someone interpreted it. A decision connects the two by citing the exact evidence used for a particular visit. A project supplies configuration for workflows in which several teams can participate.

## Five entities in the current design

| Entity | Responsibility |
| --- | --- |
| Project | Names the configuration scope in which a run starts. The project's activation selects a release. |
| Stream | Gives a history a stable identity and a project-unique name. A workflow's revisions occupy one stream. Each execution has its own run stream with its own append order. |
| Record | Identifies one immutable revision or occurrence in a stream. Its pinned type defines its local properties and reference roles. |
| Reference | Connects one exact record to another in a named role. An assessment can cite an interpretation held in a different stream. |
| Reservation | Gives one record exclusive use of a value under a named rule and scope, such as one completion command per visit. |

A team can publish another workflow, evidence type or scoring policy as versioned data. The five entities also represent the actors, grants and source observations used below. [Field guide](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/software-factory-model-reference.md#field-guide) · [ERD](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/diagrams/software-factory/core-erd.png)

## Independent compute and a shared log

An Office 365 connector and a workflow worker can run on different nodes. The connector appends a source observation to an evidence stream. The workflow worker can then find and cite that observation by its record ID. Each stream orders its own appends. Together the streams form the collective log. A workflow definition names the capabilities it needs, and deployment configuration binds those capabilities to workers. Moving a connector to another node preserves the workflow definition and existing citations.

```text
Office 365 connector on node A ── appends ──► Evidence stream
                                                   ▲
                                                   │ authorized read of message revision 7
                                                   │
                                  Review worker on node B ── appends decision ──► Run stream
```

If node A stops, the review worker can use revision 7 while the log is available and it can verify access. A step waiting for a new reply waits for the connector to resume, or follows the workflow's timeout rule. A worker using a different source can continue if its own dependencies are available. On restart, the connector resumes from its last durable checkpoint. A repeated delivery of the same source revision resolves to the existing record. [Connector checkpoints and replay](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/research/knowledge-gathering.md#what-survives-in-the-knowledge-graph)

## Evidence access

A Finance employee posts a Teams message. The Office 365 connector records it. Later, a review workflow asks to read it on behalf of another employee. The factory needs three distinct facts.

| Question | How the model answers it |
| --- | --- |
| Where did the evidence come from? | The observation identifies the source connection, the message and the captured revision. It records the source author when known. |
| Who put it in the log? | At append, the factory checks the connector's grant to write to the stream. It stamps a `recorded_by` reference to the authenticated connector's actor record. That reference survives a change of host. |
| Who can use it now? | The observation's existing `access_ref` identifies the authority and protected resource whose current permissions apply. For this message, the reference identifies the Office 365 connection and source item. |

Give consumers one evidence access contract. A consumer can search for evidence or read an exact record under an effective identity. The factory checks both the run's grant and the effective identity's current access to the resource. For delegated work, that identity is the employee on whose behalf the run acts. A scheduled workflow can use its own explicitly granted service identity. The connector's collection grant alone authorizes neither reader.

The source connection's configuration selects how to check access. A live check consults the source authority. A synchronized permission view can lag a revocation, so its policy must specify how old the view may be. The factory withholds content when the check denies access or the available permission data is too old for that policy. The same check covers subscriptions, search snippets, citations and summaries that would reveal that content. The decision can retain its citation even when a reader can no longer open the message. [Evidence retrieval and source permissions](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/research/knowledge-gathering.md#what-survives-in-the-knowledge-graph)

This proposal uses existing record roles and `access_ref`. It adds an authorization check at the evidence boundary. A first design test is to collect a message, stop its connector, read the committed revision as an authorized user, then revoke that user's source access. With an independent, current permission check, the first read succeeds and the next search and direct read withhold the message. If the stopped connector was the only way to verify access, the first read must also wait or withhold the content.
