# Orchestra research and trials

The [architecture overview](../../README.md#architecture) records the design these investigations inform.

| Question | Reports and evidence |
| --- | --- |
| Which workflow and agent runtimes fit the contract? | [Workflow engine trials](workflow-engine-comparison.md) · [Engine fixtures](workflow-engine-trials.zip) · [Agent harnesses and session recovery](agent-harnesses.md) |
| Which storage and deployment options fit? | [Database architectures and workload trials](storage-architecture-trials.md) · [Storage fixtures](storage-architecture-fixtures.zip) · [Scheduler comparison](deployment-options.md) · [SpacetimeDB concurrency](spacetimedb.md) |
| How does storage grow? | [Stream and evidence workload worksheet](stream-workload-estimate.xlsx) · [Production precedents for record graphs](record-graph-at-scale.md) · [Table sizes and writer measurements](record-growth-observations.json) |
| What survives a shard move or restore? | [Cross-writer approval fixture](approval-shard-move-trial.zip) · [StackGres restore observations](stackgres-restore-trial.json) |
| Where did the model come from? | [Factory foundations](../software-factory-foundations.md) · [Architecture research](software-factory-architecture.md) · [Model provenance](software-factory-model-provenance.md) · [Evidence models](evidence-models.md) |
| How do projects define workflows and gather evidence? | [Workflow type authoring](workflow-type-authoring.md) · [Version transitions](version-transitions.md) · [Evidence gathering](knowledge-gathering.md) · [Configurable factories](configurable-software-factories.md) · [Open-source factories](open-source-software-factories.md) |
| Which talks informed the research? | [AI Engineer presentation survey](ai-engineer-full-survey.md) · [Survey workbook](ai-engineer-presentation-survey.xlsx) · [Factory talk guide](ai-engineer-software-factory-talks.md) |
