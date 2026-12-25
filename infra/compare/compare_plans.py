"""Says how two versions of the app stack's code differ (ADR-019).

Each version is planned twice with made-up AWS answers. A value that differs
between two plans of the same code was made up by Terraform, so it's ignored.
Prints only names, never values, the same as plan_summary.py.
"""

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from plan_summary import reasons_to_stop  # noqa: E402

CODE_DIRS = ("infra/app", "infra/modules")
BLOCK = re.compile(r"^(\w+(?: \"[^\"]+\")*) \{(?:\}|\n.*?^\})[ \t]*$", re.M | re.S)


def _same(*values):
    # Unset and an empty list mean the same thing to AWS.
    texts = {json.dumps(None if v in ([], {}) else v, sort_keys=True) for v in values}
    return len(texts) == 1


def differences(before, after, path=()):
    """Compares two pairs of plans and returns the paths that changed."""
    values = (*before, *after)
    if all(isinstance(v, dict) for v in values):
        parts = [(key, [v.get(key) for v in values]) for key in sorted(set().union(*values))]
    elif all(isinstance(v, list) for v in values) and len({len(v) for v in values}) == 1:
        parts = [(None, [v[i] for v in values]) for i in range(len(values[0]))]
    else:
        made_up = not _same(*before) and not _same(*after)
        return set() if made_up or _same(*values) else {path}
    return {
        found
        for key, (b1, b2, a1, a2) in parts
        for found in differences((b1, b2), (a1, a2), path if key is None else (*path, key))
    }


def _settings(text, indent):
    """The code of each setting at this indentation, by name."""
    found, name = {}, None
    for line in text.splitlines():
        if start := re.match(rf'{indent}([\w"-]+)', line):
            name = start[1].strip('"')
        elif not line.startswith(indent) and re.search(r"[{}]$", line):
            name = None  # where the block around these settings starts or ends
        if name and line.strip():
            found[name] = found.get(name, "") + line + "\n"
    return found


def edited_settings(old, new, path=()):
    """The settings whose code differs between two versions of a block."""
    indent = "  " * (len(path) + 1)
    before, after = _settings(old, indent), _settings(new, indent)
    found = set()
    for name in before.keys() | after.keys():
        a, b = before.get(name, ""), after.get(name, "")
        if a == b:
            continue
        opens = [re.match(rf"{indent}[^\n(]*\{{\n", text) for text in (a, b)]
        inner = edited_settings(a, b, (*path, name)) if all(opens) else set()
        found |= inner or {(*path, name)}
    return found


def read_code(root):
    """Every block in the .tf files without its comments, and every other file.
    Text outside a block that this can't read counts as a block of its own."""
    blocks, files = {}, {}
    for folder in CODE_DIRS:
        for path in sorted((Path(root) / folder).rglob("*")):
            name = path.relative_to(root)
            if not path.is_file() or ".terraform" in name.parts:
                continue
            if path.suffix != ".tf":
                files[str(name)] = path.read_bytes()
                continue
            text = re.sub(r"^\s*(#|//).*\n?", "", path.read_text(), flags=re.M)
            text = re.sub(r"(?<=\S) +", " ", text)  # terraform fmt lines up the = signs
            for match in BLOCK.finditer(text):
                key = (str(name), match[1])
                blocks[key] = blocks.get(key, "") + match[0]
            if rest := BLOCK.sub("", text).strip():
                blocks[(str(name), "text outside a block")] = rest
    return blocks, files


def address_of(file, header):
    """The plan's address for a resource block. Modules are named after their folder."""
    kind, *labels = re.findall(r'[^\s"]+', header)
    if kind != "resource":
        return None
    folder = Path(file).parts[1:-1]
    module = f"module.{folder[1]}." if folder[0] == "modules" else ""
    return module + ".".join(labels)


def _resources(plan):
    return {r["address"]: r for r in plan["resource_changes"] if r["mode"] == "managed"}


def _without_index(address):
    return re.sub(r"\[[^\]]*\]", "", address)


def compare(before_plans, after_plans, before_code, after_code):
    """Returns the changed resources, in the plan format plan_summary.py reads,
    and what was edited without a visible effect, so it has to be read by hand."""
    before, after = [_resources(p) for p in before_plans], [_resources(p) for p in after_plans]
    (old_blocks, old_files), (new_blocks, new_files) = before_code, after_code

    changes, visible = [], {}
    for address in sorted(before[0].keys() | after[0].keys()):
        resource = after[0].get(address) or before[0][address]
        old = [p[address]["change"]["after"] for p in before if address in p]
        new = [p[address]["change"]["after"] for p in after if address in p]
        block = re.sub(r"\[[^\]]*\]", "", address)
        if not old or not new:
            actions = ["create"] if new else ["delete"]
            changes.append({**resource, "change": {"actions": actions, "before": None, "after": None}})
            visible[block] = {()}
        elif changed := differences(old, new):
            # Only the real changes, so made-up values can't look like one.
            merged = {**old[0], **{path[0]: new[0].get(path[0]) for path in changed}}
            changes.append({**resource, "change": {"actions": ["update"], "before": old[0], "after": merged}})
            visible.setdefault(block, set()).update(changed)

    def shows(address, path):
        return any(path[: len(p)] == p or p[: len(path)] == path for p in visible.get(address, ()))

    by_hand = []
    for file, header in sorted(old_blocks.keys() | new_blocks.keys()):
        old, new = old_blocks.get((file, header)), new_blocks.get((file, header))
        if old == new:
            continue
        address = address_of(file, header)
        if old and new and address and (paths := edited_settings(old, new)):
            by_hand += [f"`{address}`: {'.'.join(path)}" for path in sorted(paths) if not shows(address, path)]
        elif not address or not shows(address, ()):
            by_hand.append(f"`{file}`: `{header}`")
    by_hand += [
        f"`{name}`"
        for name in sorted(old_files.keys() | new_files.keys())
        if old_files.get(name) != new_files.get(name)
    ]
    return changes, by_hand


def report(changes, by_hand):
    lines = ["### What this changes in the app stack", ""]
    words = {"create": "add", "delete": "remove", "update": "change"}
    for resource in changes:
        change = resource["change"]
        line = f"- {words[change['actions'][0]]} `{resource['address']}`"
        if change["actions"] == ["update"]:
            old, new = change["before"], change["after"]
            line += ": " + ", ".join(sorted(k for k in old.keys() | new.keys() if old.get(k) != new.get(k)))
        lines.append(line)
    if not changes:
        lines.append("No difference found.")

    stops = [(r["address"], reasons) for r in changes if (reasons := reasons_to_stop(r))]
    if stops:
        lines += ["", "### After the merge, GitHub will stop and leave this to my laptop", ""]
        lines += [f"- `{address}` {' and '.join(dict.fromkeys(reasons))}" for address, reasons in stops]
    if by_hand:
        lines += ["", "### Read these in the code", "", "These were edited, and the list above may not show what they do.", ""]
        lines += [f"- {item}" for item in by_hand]
    lines += [
        "",
        "This compares code and never looks at AWS, so it can't tell an update from a delete and "
        "recreate, or see a change made by hand. The real plan comes after the merge and waits for my approval.",
    ]
    return "\n".join(lines)
