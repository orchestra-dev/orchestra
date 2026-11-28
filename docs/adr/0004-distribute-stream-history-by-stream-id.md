# Distribute stream history by stream ID

Use the stable stream UUID as the distribution key for stream history. Keep a stream's append counter and records on the same writable shard. Many streams share a shard, and one writer can own many shards. Two runs in the same project can write on different hosts. Each run still commits its events in order.

In the Citus trial, moving shard groups split 512 streams from one project across two writers. The stream's outgoing references followed its history. [Placement measurements](../verification/README.md#capacity)

The project owns its stream names and release selection. A shared reservation has one owner wherever the participating runs execute. After a shard move, a reviewer must still be able to open an authorized citation by its original record UUID. The approval trial moved a run shard between two writer guests, resumed the waiting workflow and reopened its cited evidence. [Trial results](../verification/approval-shard-move-trial.zip) · [Ownership and cross-stream operations](../storage.md#record-addresses-and-transactions)
