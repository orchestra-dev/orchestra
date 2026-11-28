# Distribute stream history by stream ID

Use the stable stream UUID as the distribution key for stream history. Keep a stream's append counter and records on the same writable shard. Many streams share a shard, and one writer can own many shards. Two runs in the same project can write on different hosts. Each run still commits its events in order.

With a project key, every append in a busy project would use one writer. In the Citus trial, one project's 1,025 streams spread across two writers. A lookup by stream ID touched one shard. Listing the project touched all eight. [Stream placement trial](../software-factory-postgres.md#how-stream-count-affects-shard-count)

The project owns its stream names and release selection. A shared reservation has one owner wherever the participating runs execute. After a shard move, a reviewer must still be able to open an authorized citation by its original record UUID. The approval trial moved a run shard between two writer guests, resumed the waiting workflow and reopened its cited evidence. [Trial results](../software-factory-postgres.md#approval-during-a-live-shard-move) · [Ownership and cross-stream operations](../software-factory-locality.md#where-a-write-must-agree-with-another-owner)
