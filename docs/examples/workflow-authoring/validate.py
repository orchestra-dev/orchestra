# /// script
# dependencies = ["jsonschema==4.25.1"]
# ///
import argparse
import json
from pathlib import Path

from jsonschema import Draft202012Validator, ValidationError


def unique_keys(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"Duplicate JSON key {key!r}")
        obj[key] = value
    return obj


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
    parser = argparse.ArgumentParser(description="Check workflow shape and local graph references.")
    parser.add_argument("definition", type=Path)
    args = parser.parse_args()
    schema_path = Path(__file__).with_name("workflow-v1.schema.json")
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(schema)
    try:
        candidate = json.loads(args.definition.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)
        Draft202012Validator(schema).validate(candidate)
        check_graph(candidate)
    except ValidationError as error:
        parser.exit(1, f"{error.json_path}: {error.message}\n")
    except (ValueError, OSError) as error:
        parser.exit(1, f"{error}\n")
    print("Workflow shape and local references are valid.")


if __name__ == "__main__":
    main()
