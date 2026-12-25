from compare_plans import address_of, compare, differences, edited_settings, read_code, report

SECRET = "123456789012-do-not-print"
LAMBDA = "module.api.aws_lambda_function.api"


def plan(unknown=None, **settings):
    after = {"reserved_concurrent_executions": 2, **settings}
    change = {"actions": ["create"], "after": after, "after_unknown": unknown or {}}
    return {"resource_changes": [{"address": LAMBDA, "type": "aws_lambda_function", "mode": "managed", "change": change}]}


def code(tmp_path, name, text, extra=None):
    folder = tmp_path / name / "infra/modules/api"
    folder.mkdir(parents=True)
    (tmp_path / name / "infra/app").mkdir()
    (folder / "main.tf").write_text(text)
    for file, content in (extra or {}).items():
        (tmp_path / name / "infra/app" / file).write_text(content)
    return read_code(tmp_path / name)


def test_a_value_that_differs_between_identical_plans_is_made_up():
    before = {"arn": "a", "memory": 1}, {"arn": "b", "memory": 1}
    after = {"arn": "c", "memory": 2}, {"arn": "d", "memory": 2}
    assert differences(before, after) == {("memory",)}


def test_a_made_up_value_deep_inside_does_not_hide_the_setting_next_to_it():
    before = {"origin": [{"id": "a", "port": 80}]}, {"origin": [{"id": "b", "port": 80}]}
    after = {"origin": [{"id": "c", "port": 81}]}, {"origin": [{"id": "d", "port": 81}]}
    assert differences(before, after) == {("origin", "port")}


def test_a_setting_that_starts_or_stops_being_made_up_is_a_change():
    fixed, made_up = ({"region": "x"}, {"region": "x"}), ({"region": "a"}, {"region": "b"})
    assert differences(made_up, fixed) == differences(fixed, made_up) == {("region",)}


def test_unset_and_empty_are_the_same():
    assert differences(({"aliases": None},) * 2, ({"aliases": []},) * 2) == set()
    assert differences(({"aliases": None},) * 2, ({"aliases": ["x"]},) * 2) == {("aliases",)}


BLOCK = """resource "a" "b" {
  policy = jsonencode({
    Action = "one"
  })
  first {
    id = 1
  }
  second {
    id = 1
    env = {
      NAME = 1
    }
  }
}"""


def test_finds_the_settings_whose_code_was_edited():
    assert edited_settings(BLOCK, BLOCK) == set()
    assert edited_settings(BLOCK, BLOCK.replace('"one"', '"two"')) == {("policy",)}
    assert edited_settings(BLOCK, BLOCK.replace("NAME = 1", "NAME = 2")) == {("second", "env", "NAME")}
    assert edited_settings(BLOCK, BLOCK.replace("  first {\n    id = 1", "  first {\n    id = 2")) == {("first", "id")}
    assert edited_settings(BLOCK, BLOCK.replace("\n  first {", "\n  count = 2\n  first {")) == {("count",)}


def test_an_edit_the_plans_hide_is_named_even_next_to_one_they_show(tmp_path):
    text = 'resource "aws_lambda_function" "api" {\n  memory = 1\n  role = a\n  kms = b\n  layers = c\n  same = d\n}\n'
    old = code(tmp_path, "old", text)
    new = code(tmp_path, "new", text.replace("1", "2").replace("a\n", "x\n").replace("b\n", "y\n").replace("c\n", "z\n"))
    # The role is made up, the key stays empty, and the layers are only known after an apply.
    before, after = (
        [plan(memory=memory, role=role, kms=None, unknown={"layers": True}) for role in ("made-up-1", "made-up-2")]
        for memory in (1, 2)
    )
    changes, by_hand = compare(before, after, old, new)
    assert [c["address"] for c in changes] == [LAMBDA]
    assert by_hand == [f"`{LAMBDA}`: kms", f"`{LAMBDA}`: layers", f"`{LAMBDA}`: role"]


def test_a_longer_name_that_realigns_its_neighbours_is_one_edit(tmp_path):
    old = code(tmp_path, "old", 'resource "a" "b" {\n  x = 1\n}\n')
    new = code(tmp_path, "new", 'resource "a" "b" {\n  x        = 1\n  long_one = 2\n}\n')
    [(key, before)], [(_, after)] = old[0].items(), new[0].items()
    assert edited_settings(before, after) == {("long_one",)}


def test_never_prints_a_value(tmp_path):
    old = code(tmp_path, "old", f'locals {{\n  x = "{SECRET}"\n}}\n', {"notes.txt": SECRET})
    new = code(tmp_path, "new", f'locals {{\n  x = "{SECRET}2"\n}}\n', {"notes.txt": SECRET + "2"})
    text = report(*compare([plan(env=SECRET)] * 2, [plan(env=SECRET + "2")] * 2, old, new))
    assert f"- change `{LAMBDA}`: env" in text
    assert "- `infra/modules/api/main.tf`: `locals`" in text
    assert "- `infra/app/notes.txt`" in text
    assert SECRET not in text


def test_reads_blocks_and_ignores_comments(tmp_path):
    one = code(tmp_path, "one", '# a\nresource "a" "b" {}\n\ndata "c" "d" {\n  # why\n  x = 1\n}\n')
    two = code(tmp_path, "two", 'resource "a" "b" {}\ndata "c" "d" {\n  x = 1\n}\n')
    assert one == two
    assert {header for _, header in one[0]} == {'resource "a" "b"', 'data "c" "d"'}


def test_code_it_cannot_read_is_never_dropped(tmp_path):
    blocks, _ = code(tmp_path, "odd", 'locals { x = 1 }\nresource "a" "b" {}\n')
    assert blocks[("infra/modules/api/main.tf", "text outside a block")] == "locals { x = 1 }"


def test_a_block_belongs_to_the_module_its_folder_names():
    assert address_of("infra/modules/web/main.tf", 'resource "aws_s3_bucket" "site"') == "module.web.aws_s3_bucket.site"
    assert address_of("infra/app/main.tf", 'resource "aws_s3_bucket" "site"') == "aws_s3_bucket.site"
    assert address_of("infra/app/main.tf", 'data "aws_s3_bucket" "site"') is None
