package orchestra

workflow: {
	type: "workflow"
	value: {
		steps: {
			review:  {operation: "wait"}
			release: {operation: "invoke", contract_role: "publish"}
		}
		rules: approved: {
			inputs:  ["review"]
			outputs: ["release"]
			when: {
				predicate_role: "approval"
				stance_role:    "support"
				subject:        "expected"
			}
			required_action: "approve"
		}
	}
	references: {
		publish:  "engineering/capabilities/publish@2"
		approval: "engineering/predicates/owner-approved@1"
		support:  "shared/stances/supports@1"
	}
}
