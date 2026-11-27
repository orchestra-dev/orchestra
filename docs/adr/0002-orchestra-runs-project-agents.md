# Orchestra runs project agents

Users direct their work in Orchestra. A project defines an agent's instructions, model and tools, and Orchestra starts its sessions, executes its tool calls and carries its work across questions and interruptions.

This gives users a way to assign work and follow it to a decision even when they have no other agent application. An approved MCP interface is an optional route for an independently operated agent to use project commands under its own grants or a delegation.

PostgreSQL holds the runner's committed log alongside the workflow and evidence records. Users must be able to inspect the evidence for a decision through Orchestra after the runner has stopped. This makes PostgreSQL storage and application access to the log requirements for any runtime we adopt.
