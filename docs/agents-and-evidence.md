# Orchestra application model

## Working with an agent in Orchestra

Jim opens the Delivery project, chooses its review agent and asks, "What's missing before we can release B?" The app opens the work item and shows the conversation with the agent. The runner starts a session using the project's published agent definition. The agent reads the release criteria, finds a passing check for A and asks Jim for the check on B. He can close the browser, return to the pending question and supply the result. The agent can now submit a finding with citations to the criterion and the check on B. The app shows who can take the release decision under this workflow.

The user can inspect the evidence behind a result, add instructions, answer a specific question or stop the agent. An instruction to investigate a different revision creates a new brief revision. The run records which revision each attempt addressed. The page can show what the agent is doing now and recover open questions, results and decisions from the work history when the user returns.

From a finding, an authorized reviewer can open the cited tool result, inspect the call and the source revision it read, then see where the agent used it in the conversation. The app reads the full committed session log, including user inputs, model responses, tool calls, results and errors. Exact references connect those entries to the work item, attempt, evidence and decision. The reviewer can still inspect the record while the runner is offline. Any agent runner provider must therefore write each of these entries through the session port, which records them in storage. Its own checkpoints are its private state. The evidence access rules also cover sensitive content quoted in a tool response or transcript. How a session record carries the access of the protected content it derived from is open. [#11](https://github.com/JimLundin/orchestra/issues/11)

A question suspends a turn. The browser commits the user's answer against that question. The resumed session keeps the same session, attempt and submission identities, even on a fresh runner process. A repeated request for an external effect uses the original operation key to recover its receipt. When the provider outcome is uncertain, the attempt stays unresolved. A stop request prevents the stopped attempt from publishing further results. Before resuming, the runner checks access to protected context again.

| What has an identity? | Why it matters |
| --- | --- |
| The named agent | Its actor identity carries project grants. A person can ask the same agent to work on several items. |
| The agent definition | A published revision specifies instructions, model selection and available tool contracts. Each attempt pins the revision it starts with. Changing the definition affects new attempts. |
| The agent session | The runner hosts the conversation and executes model turns and tool calls. A session waiting for Jim's answer can release compute. A resumed session still acts under current grants. |
| The workflow run | Its pinned release determines which steps and decisions can advance the work. A run can call several agents or wait on a person. It retains the result and its citations after an agent session ends. |

Orchestra runs project agents so that a user can assign work and follow it to a decision without any other agent application. The user can complete the work above entirely in Orchestra. An organization may also allow agents that it runs elsewhere to act through an approved MCP interface, as an optional route. The project can expose particular commands and bind an external identity to an actor. The external agent acts under its own grants or a recorded delegation. Each call goes through the same authorization and evidence checks as actions from the app. [Actor model](#people-and-agents-as-actors) · [Agent runner](stack.md#capabilities-and-plugins)

## People and agents as actors

A person and an agent can each be an actor in Orchestra. For example, Jim can start an investigation and ask a review agent for a finding. The review agent can also start an investigation under its own project grant and ask Jim for evidence. Both use the same commands to open a run, ask or answer a question, submit a finding, and decide a visit when the workflow permits it. A change to a review rule therefore applies to people and agents alike. The workflow names the role eligible to act. How a rule names its eligible role is open. [#6](https://github.com/JimLundin/orchestra/issues/6) The project grants that role to particular actors. If the workflow accepts that role for release review, a named agent with the grant can approve B in its own right. The decision records the agent as the approver.

Give a named agent a stable actor identity that survives a new session, a change of model or a restarted host. Use the existing actor stream for that identity. At each consequential action, record the exact actor revision and grant the service used. A provider session or worker attempt can explain how an agent did assigned work. An agent starting work on its own has an actor identity before there is a run or attempt.

| Situation | What the service checks and records |
| --- | --- |
| Jim submits a finding in the browser. | Authenticate Jim, check his project grant and record Jim as the actor. |
| The review agent submits the same kind of finding through a tool. | Authenticate the agent, check its grant and record the agent as the actor. The finding has the same shape and citation requirements. |
| The agent investigates on Jim's behalf. | Retain the agent as the actor and reference Jim and the specific delegation separately. Check the requested action against the delegation and current grants. Opening protected source material also requires access for the effective reader. A reviewer can then tell this action from an approval the agent gives on its own authority. |

Suppose a visit asks for a review of B and the only passing check concerns A. Either actor can identify the gap and cite A. The same check on the expected revision prevents an approval for A from closing the visit for B. For a policy that requires independent review, record enough about the actor and delegation to check independence. For example, Jim submitting and his delegated agent reviewing can represent the same authority. [Decision write rules](records.md#from-message-to-decision)

## Evidence access

A Finance employee posts a Teams message. The Office 365 connector records it. Later, a review workflow asks to read it on behalf of another employee. The core needs three distinct facts.

| Question | How the model answers it |
| --- | --- |
| Where did the evidence come from? | The observation identifies the source connection, the message and the captured revision. It records the source author when known. |
| Who put it in the log? | At append, the core checks the connector's grant to write to the stream. The shell stamps a `recorded_by` reference to the authenticated connector's actor record. That reference survives a change of host. |
| Who can use it now? | The observation's existing `access_ref` identifies the authority and protected resource whose current permissions apply. For this message, the reference identifies the Office 365 connection and source item. The `access_ref` format and its resolver are open. [#11](https://github.com/JimLundin/orchestra/issues/11) |

Give consumers one evidence access contract. A consumer can search for evidence or read an exact record under an effective identity. The core checks both the run's grant and the effective identity's current access to the resource. For delegated work, that identity is the employee on whose behalf the run acts. A scheduled workflow can use its own explicitly granted service identity. The connector's collection grant alone authorizes neither reader. Reading the current grant from the append-only history is open. [#7](https://github.com/JimLundin/orchestra/issues/7)

For the first source connector, perform a live access check under the effective reader's identity before disclosing the captured revision. Treat a denied grant, an inaccessible revision or an unavailable authority as grounds to withhold protected material, including snippets, summaries and quoted text in a transcript. A revoked grant also applies on resume. A restored copy of an earlier grant cannot reauthorize access. The Teams connector still needs a live-tenant revocation test. [Microsoft Graph delegated access](https://learn.microsoft.com/en-us/graph/auth/auth-concepts#delegated-access-access-on-behalf-of-a-user)
