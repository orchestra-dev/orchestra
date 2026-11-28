# /// script
# dependencies = ["jsonschema==4.25.1", "referencing==0.37.0"]
# ///
import argparse
import json
from graphlib import CycleError, TopologicalSorter
from pathlib import Path

from jsonschema import Draft202012Validator, SchemaError, ValidationError
from referencing import Registry
from referencing.jsonschema import DRAFT202012


def unique_keys(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"Duplicate JSON key {key!r}")
        obj[key] = value
    return obj


def invalid_constant(token):
    raise ValueError(f"Invalid JSON constant {token!r}")


def read_json(path):
    return json.loads(
        path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys, parse_constant=invalid_constant
    )


def local_targets(schema, definitions):
    pending = [DRAFT202012.create_resource(schema)]
    targets = set()
    while pending:
        resource = pending.pop()
        node = resource.contents
        if isinstance(node, dict) and "$ref" in node:
            # The profile has already restricted the URI to one root definition.
            name = node["$ref"].removeprefix("#/$defs/")
            if name not in definitions:
                raise ValueError(f"Undefined local schema reference {node['$ref']!r}")
            targets.add(name)
        pending.extend(resource.subresources())
    return targets


def admit_schema(schema, profile):
    Draft202012Validator(profile, registry=Registry()).validate(schema)
    Draft202012Validator.check_schema(schema)
    definitions = schema.get("$defs", {})
    local_targets({key: value for key, value in schema.items() if key != "$defs"}, definitions)
    dependencies = {
        name: local_targets(definition, definitions) for name, definition in definitions.items()
    }
    try:
        TopologicalSorter(dependencies).prepare()
    except CycleError as error:
        raise ValueError(f"Cyclic schema reference: {' -> '.join(error.args[1])}") from error


def check_graph(candidate):
    steps = candidate["value"]["steps"]
    roles = candidate["references"]
    for key, step in steps.items():
        if step["operation"] == "invoke" and step["contract_role"] not in roles:
            raise ValueError(f"Step {key!r}: unknown capability role {step['contract_role']!r}")

    for key, rule in candidate["value"]["rules"].items():
        for endpoint in rule["inputs"] + rule["outputs"]:
            if endpoint not in steps:
                raise ValueError(f"Rule {key!r}: unknown step {endpoint!r}")
        for field in ("predicate_role", "stance_role"):
            role = rule["when"][field]
            if role not in roles:
                raise ValueError(f"Rule {key!r}: unknown {field} {role!r}")


def main():
    parser = argparse.ArgumentParser(description="Check an Orchestra workflow or admit a schema.")
    inputs = parser.add_mutually_exclusive_group(required=True)
    inputs.add_argument("definition", type=Path, nargs="?")
    inputs.add_argument("--check-schema", type=Path, metavar="SCHEMA")
    args = parser.parse_args()
    try:
        profile = read_json(Path(__file__).with_name("schema-profile-v1.json"))
        schema = read_json(args.check_schema or Path(__file__).with_name("workflow-v1.schema.json"))
        admit_schema(schema, profile)
        if args.check_schema:
            print(f"Schema meets {profile['$id']}.")
            return
        candidate = read_json(args.definition)
        Draft202012Validator(schema, registry=Registry()).validate(candidate)
        check_graph(candidate)
    except (SchemaError, ValidationError) as error:
        parser.exit(1, f"{error.json_path}: {error.message}\n")
    except (ValueError, OSError) as error:
        parser.exit(1, f"{error}\n")
    print("Workflow shape and local references are valid.")


if __name__ == "__main__":
    main()
