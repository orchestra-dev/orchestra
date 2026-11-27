# SpacetimeDB and contention on a run stream

Reviewed SpacetimeDB v2.16.3 on 27 November 2026. The question is how many worker processes can contribute results to the same run while a reader follows it by position. SpacetimeDB can order their commits. PostgreSQL already orders appends to one stream through its stream row. Keep the existing counter as the baseline. Compare queueing and batching under a burst of results before choosing a new store. We verified the PostgreSQL locking behavior locally and inspected the SpacetimeDB release source. We have no comparative throughput measurements. [SpacetimeDB release](https://github.com/clockworklabs/SpacetimeDB/releases/tag/v2.16.3) · [Factory append protocol and PostgreSQL check](../software-factory-model-reference.md#consistency-at-the-write-boundary)

## Many processes appending to one stream

Suppose three workers run checks against the same patch in run 42. The history is committed through position 6. The workers only need the stream for the short operation that publishes their results.

```text
Run 42                 Workers execute in parallel          One append transaction
                       ---------------------------          ----------------------
Test worker            runs tests       -> result A  \
Review worker          reads patch      -> result B  ---->  reserve positions 7, 8, 9
Policy worker          checks policy    -> result C  /      insert A, B, C and commit
```

A consumer that saves position 9 relies on all earlier positions being settled. Giving each worker a number in advance fails if the worker holding 7 stalls while another publishes 9. A design that allocates numbers early must also track gaps and hold the reader's bookmark behind them. In the current model, committing positions and records together gives the reader a complete prefix.

With SpacetimeDB, workers can submit short append reducers directly. The datastore takes a write lock for the mutable transaction. The database orders the reducer calls. Producers can have work in flight concurrently, and a burst of ready results queues at the writer. The current lock also covers other streams in that database. With PostgreSQL, independent processes can submit short transactions directly against run 42's counter. The row lock orders them for that stream. Neither design needs a lock held while the workers run tests, wait for approval or call providers. [Reducer transaction](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/docs/docs/00200-core-concepts/00100-databases/00100-transactions-atomicity.md#L11-L30) · [SpacetimeDB write lock](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/crates/datastore/src/locking_tx_datastore/datastore.rs#L1054-L1082) · [Factory concurrency check](../software-factory-model-reference.md#consistency-at-the-write-boundary)

| When workers compete | What to do in the factory |
| --- | --- |
| Independent observations arrive for the same run. | Append each observation with its subject and source identity. A new observation can still be valid even when an unrelated observation committed since work began. Making every worker match the stream position it saw at start would cause avoidable retries. |
| Two workers both try to complete the same visit. | Check the expected visit, revision and authority at decision time. Reserve one completion in the same transaction. A retry resolves to the existing command. Conflicting completions need an explicit outcome. |
| Many ready results arrive together. | If direct appends queue up, route ready results by stream ID to an append worker. Let it combine a bounded batch into one transaction. Increment the counter by the batch size, insert each record at its assigned position and commit together. Carry the same checks into the batch. Producers must retain unacknowledged inputs or put them in a durable queue. Acknowledge inputs after commit and use stable request IDs so a retry after a crash is safe. |
| One run still exceeds its write budget after batching. | If the workflow can relax total ordering, give independent tasks their own histories. The run records the decisions and joins that cite those results. Consumers that need every task event must then follow more than one history. |

For 32 ready results, batches of eight would require four counter updates and four commits while writing all 32 records. This is an operation count. Waiting to fill a batch adds latency, so cap both batch size and wait. The deciding test is 1, 8 and 32 producers against **the same stream**, with a reader resuming from a saved position. Compare direct appends with bounded batches. Measure queue time, end-to-end append latency and records committed per second. Also check retries and restart during a batch. A separate many-stream test reveals whether a hot run delays unrelated runs.

## One approval, two consumers

Suppose run 42 is waiting for Security to approve spec B. A SpacetimeDB reducer is a server function that runs inside one database transaction. A factory reducer could validate the grant and evidence, advance the stream counter and insert the decision, citations and command. An error would roll back those changes together. The workflow steps and approval policy could remain versioned data evaluated by the reducer. [Reducer transactions](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/docs/docs/00200-core-concepts/00100-databases/00100-transactions-atomicity.md#L11-L30)

| Reader | What it needs after reconnecting | How the factory could supply it |
| --- | --- | --- |
| An operator watching run 42 | The authorized current state of the run and later changes. | Subscribe to a view. Subscription initialization returns a consistent snapshot, and subsequent relevant transaction updates arrive in commit order. |
| A deployment worker that last finished position 7 | Every unprocessed command, including one committed during the outage. | Keep the run records in an ordinary persistent table. Read positions above 7 in order and checkpoint after processing. Reconcile retried external actions by operation identity. |

The TypeScript SDK can restore subscriptions after a connection drops. A restored view tells the operator what is true now. A worker also needs its own durable record of progress. SpacetimeDB's event tables broadcast inserts to subscribers and empty at commit. The internal commit log records those inserts, but later queries of the event table cannot retrieve a missed command. Use retained records for replay. [Subscription semantics](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/docs/docs/00200-core-concepts/00400-subscriptions/00200-subscription-semantics.md#L18-L30) · [Reconnect behavior](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/docs/docs/00200-core-concepts/00600-clients/00300-connection.md#L426-L437) · [Event tables](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/docs/docs/00200-core-concepts/00300-tables/00550-event-tables.md#L10-L14)

## Two runs writing at once

| Situation | PostgreSQL stream-counter design | SpacetimeDB v2.16.3 datastore |
| --- | --- | --- |
| Two writers append to run 42 | Both update the same stream row and take turns. | Both reducers take turns in the database. |
| One writer appends to run 42 and one to run 43 | The second stream committed while the first stream's counter was locked in our check. | Even independent streams in one database share the mutable transaction lock. |
| An append follows a million records | One counter increment assigns the next position. Index work and lock waits still affect latency. | A reducer can use the same counter. Direct indexes offer constant-time lookups for suitable dense integer keys. Our stream IDs are UUIDs. |

The open-source datastore takes a write lock on the database's committed state for each mutable transaction. This makes the time spent inside each reducer relevant to other runs sharing that database. Keep network calls to Teams, CI or a deployment provider outside the append transaction. SpacetimeDB offers procedures for external HTTP calls. The factory still records the operation and reconciles its outcome. [Datastore lock](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/crates/datastore/src/locking_tx_datastore/datastore.rs#L1054-L1082) · [Index types](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/docs/docs/00200-core-concepts/00300-tables/00300-indexes.md#L62-L85) · [Procedures](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/docs/docs/00200-core-concepts/00200-functions/00400-procedures.md#L11-L16)

Our Reservation table also has a composite primary key on scope, namespace and value. Version 2.16.3 documents single-column primary keys and multi-column B-tree indexes. To preserve the reservation guarantee, a prototype could encode the tuple unambiguously into one unique key and test duplicate completion requests. A multi-column lookup index alone does not enforce uniqueness. [Constraint documentation](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/docs/docs/00200-core-concepts/00300-tables/00240-constraints.md#L91-L99)
