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

A team can publish another workflow, evidence type or scoring policy as versioned data. The five entities describe how the factory represents them. The field review still has open decisions, including how a record identifies the principal that submitted it and how the factory resolves current access to a cited source. [Field guide](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/software-factory-model-reference.md#field-guide) · [ERD](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/diagrams/software-factory/core-erd.png)

## Isolation between workflows

**Requirement.** A company can configure many workflows. A burst, repeated failure or pause in one must leave unrelated workflows able to start and finish within their service targets. This applies even when both use the same project. Independent run histories protect their state. Protecting their ability to make progress also requires admission and scheduling rules.

**Proposed boundary.** Give each configured workflow a stable identity within its project. For example, the Operations release can direct build requests to workflow revision `ci-v4` and name `Operations/ci` as the allocation to charge. The release can cite an isolation policy stored as a typed record. Runs pin their workflow revision. Runs on `ci-v3` and `ci-v4` still charge the same allocation, so upgrading CI while the previous revision is retrying gives CI no extra capacity. Two projects that use the same workflow definition can set different allocations.

```text
Operations project                       Shared pool of 8 worker slots
  CI       ── 100 ready tasks ─────────► 6 running, 94 waiting
  Payroll  ──   2 ready tasks ─────────► 2 running
```

In this example, payroll needs two slots even if CI gets there first. The scheduler caps CI at six and can launch payroll from its own queue. The numbers illustrate a policy choice. To offer a minimum across a company, the factory must check that the available capacity covers the promised allocations and enforce them wherever the workflows compete for a scarce resource. Each run still orders its own writes. No company-wide stream needs to order unrelated runs.

| Disturbance | Behavior the factory should guarantee |
| --- | --- |
| CI submits work faster than workers can complete it. | Bound CI's admitted backlog and in-flight work. Schedule eligible payroll work within its configured service target even while CI's backlog grows upstream. |
| A CI provider keeps failing or a CI workflow revision is faulty. | Charge retries to CI. Back off or pause CI while payroll keeps running. To fix CI for future runs, activate a project release that changes the CI route and retains the payroll route. |
| Two workflows intentionally rely on the same service, quota or evidence. | Account for shared capacity where requests reach the dependency. Preserve access checks. An unavailable prerequisite can delay its dependents, while workflows with independent prerequisites can continue. |

**Acceptance test.** Put CI and payroll in the same project. Measure payroll admission delay and completion time at a representative load. Saturate CI, force its provider to fail and then pause CI. Verify payroll still meets its targets, the CI backlog stays bounded, and resuming CI preserves its committed history. Set numeric targets and capacity allocations against the company's workload before claiming that isolation holds.

Physical placement is open. A project-local database, Kubernetes placement or replicated SQLite can be evaluated against this test. A project-level shard alone still leaves multiple workflows sharing resources inside it. Host failures and shared-service outages need explicit availability and recovery targets of their own. [Data locality proposal](software-factory-locality.md)
