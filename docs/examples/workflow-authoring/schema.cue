package orchestra

workflow: #Workflow

// The interpreter operations and approval guard exercised by this trial.
#Workflow: {
	type:        "workflow"
	references!: {[string]: string}
	_role:       or([for name, _ in references {name}])
	value!: {
		steps!: {[string]: #Wait | #Invoke}
		#Wait:  {operation!: "wait"}
		#Invoke: {
			operation!:     "invoke"
			contract_role!: _role
		}
		_step: or([for name, _ in steps {name}])
		rules!: [string]: {
			inputs!:  [..._step]
			outputs!: [..._step]
			when!: {
				predicate_role!: _role
				stance_role!:    _role
				subject:         "expected"
			}
			required_action!: string
		}
	}
}
