import unittest
from pathlib import Path

from jsonschema import Draft202012Validator, SchemaError, ValidationError

from validate import admit_schema, read_json


class SchemaAdmissionTests(unittest.TestCase):
    folder = Path(__file__).parent
    profile = read_json(folder / "schema-profile-v1.json")
    dialect = profile["$schema"]

    def check(self, body):
        admit_schema({"$schema": self.dialect, **body}, self.profile)

    def test_workflow_fixture(self):
        Draft202012Validator.check_schema(self.profile)
        admit_schema(read_json(self.folder / "workflow-v1.schema.json"), self.profile)

    def test_keyword_names_inside_data(self):
        self.check({
            "properties": {"$ref": {"const": {"$ref": "a literal value"}}},
            "enum": [{"$schema": "an instance field"}],
        })

    def test_unknown_or_unsupported_keywords(self):
        for body in (
            {"minLenght": 2},
            {"properties": {"role": {"format": "uri"}}},
            {"items": {"$dynamicRef": "#step"}},
            {"additionalProperties": {"$id": "urn:another:base"}},
            {"oneOf": [{"$schema": self.dialect}]},
            {"$defs": {"unused": {"pattern": "abc"}}},
        ):
            with self.subTest(body=body), self.assertRaises(ValidationError):
                self.check(body)

    def test_requires_pinned_dialect_and_standard_syntax(self):
        for body in ({}, {"$schema": "https://json-schema.org/draft/2019-09/schema"}):
            with self.subTest(body=body), self.assertRaises(ValidationError):
                admit_schema(body, self.profile)
        with self.assertRaises(SchemaError):
            self.check({"minLength": -1})

    def test_local_reference_targets(self):
        self.check({"$defs": {"open": True}, "additionalProperties": {"$ref": "#/$defs/open"}})
        with self.assertRaises(ValidationError):
            self.check({"$ref": "https://example.org/schemas/step"})
        with self.assertRaisesRegex(ValueError, "Undefined local schema reference"):
            self.check({"$defs": {"unused": {"properties": {"step": {"$ref": "#/$defs/missing"}}}}})
        with self.assertRaisesRegex(ValueError, "Cyclic schema reference"):
            self.check({"$defs": {"a": {"items": {"$ref": "#/$defs/b"}}, "b": {"$ref": "#/$defs/a"}}})


if __name__ == "__main__":
    unittest.main()
