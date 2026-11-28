import "@typespec/json-schema";
using JsonSchema;

@minLength(1)
scalar Name extends string;
scalar StepKey extends Name;
scalar CapabilityRole extends Name;

@extension("propertyNames", #{ minLength: 1 })
model NamedMap<T> is Record<T>;

model WaitStep {
  operation: "wait";
}

model InvokeStep {
  operation: "invoke";
  contract_role: CapabilityRole;
}

@oneOf
union Step { WaitStep, InvokeStep }

model Rule {
  inputs: StepKey[];
  outputs: StepKey[];
  when: {
    predicate_role: Name;
    stance_role: Name;
    subject: "expected";
  };
  required_action: Name;
}

@jsonSchema("urn:orchestra:workflow-authoring:v1")
model Workflow {
  type: "workflow";
  value: {
    steps: NamedMap<Step>;
    rules: NamedMap<Rule>;
  };
  references: NamedMap<Name>;
}

@jsonSchema("urn:orchestra:trial:sample")
model ObservationSample {
  observed_at: utcDateTime;
  elapsed: duration;
  amount: decimal;
}
