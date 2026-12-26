import collections
import hashlib
import json
import sys

spec = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "openapi.json"))
schemas = spec.get("components", {}).get("schemas", {})
problems, shapes = [], collections.defaultdict(list)


def is_ref(node):
    return isinstance(node, dict) and "$ref" in node


def fp(node):
    return hashlib.md5(json.dumps(node, sort_keys=True).encode()).hexdigest()[:8]


def scan(node, root, path=""):
    """Flag every inline object/enum and fingerprint shapes to detect duplicates."""
    if isinstance(node, dict):
        if is_ref(node):
            return
        if (node.get("type") == "object" and "properties" in node) or "enum" in node:
            if path:
                problems.append(f"{root}{path}")
            shapes[fp(node)].append(f'{root}{path or " (top level)"}')
        for key, value in node.items():
            scan(value, root, f"{path}/{key}")
    elif isinstance(node, list):
        for index, value in enumerate(node):
            scan(value, root, f"{path}/{index}")


for name, schema in schemas.items():
    scan(schema, f"components/{name}")
for path, operations in spec.get("paths", {}).items():
    scan(operations, f"path {path}")

print(f"{len(problems)} inline definitions")
for problem in problems:
    print("  inline:", problem)

dupes = {key: value for key, value in shapes.items() if len(value) > 1}
print(f"{len(dupes)} duplicate shapes")
for occurrences in dupes.values():
    print("  duplicated:", " | ".join(occurrences))

print(f'\ncomponents/schemas ({len(schemas)}): {", ".join(sorted(schemas))}')
sys.exit(1 if problems or dupes else 0)
