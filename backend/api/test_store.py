from decimal import Decimal

import pytest
from botocore.exceptions import ClientError

from errors import ApiError
from store import DynamoStore


def _has_float(value) -> bool:
    if isinstance(value, dict):
        return any(_has_float(v) for v in value.values())
    if isinstance(value, list):
        return any(_has_float(v) for v in value)
    return isinstance(value, float)


class FakeTable:
    """Mimics the two boto3 Table calls DynamoStore uses, including paging."""

    def __init__(self, page_size=2):
        self.items, self.page_size = [], page_size

    def put_item(self, Item):
        assert not _has_float(Item), "boto3 rejects floats"
        self.items.append(Item)

    def query(self, KeyConditionExpression, ScanIndexForward, ExclusiveStartKey=None):
        start = ExclusiveStartKey["index"] if ExclusiveStartKey else 0
        page = self.items[start : start + self.page_size]
        result = {"Items": page}
        if start + self.page_size < len(self.items):
            result["LastEvaluatedKey"] = {"index": start + self.page_size}
        return result


class FakeResource:
    def __init__(self, table):
        self.table = table

    def Table(self, name):
        return self.table


def test_floats_become_decimals_and_back():
    table = FakeTable()
    store = DynamoStore("t", FakeResource(table))
    store.put({"userId": "u", "timestamp": "t1", "shoulderToWaist": 1.783})
    assert table.items[0]["shoulderToWaist"] == Decimal("1.783")
    assert store.list_for_user("u")[0]["shoulderToWaist"] == 1.783


def test_floats_inside_the_photos_list_become_decimals_and_back():
    table = FakeTable()
    store = DynamoStore("t", FakeResource(table))
    store.put({"userId": "u", "timestamp": "t1", "photos": [{"waistEdgePx": 577.5}, {"waistEdgePx": 580.0}]})
    assert table.items[0]["photos"][0]["waistEdgePx"] == Decimal("577.5")
    assert store.list_for_user("u")[0]["photos"] == [{"waistEdgePx": 577.5}, {"waistEdgePx": 580.0}]


def test_reads_every_page():
    table = FakeTable(page_size=2)
    store = DynamoStore("t", FakeResource(table))
    for i in range(5):
        store.put({"userId": "u", "timestamp": f"t{i}", "shoulderToWaist": 1.7})
    assert [i["timestamp"] for i in store.list_for_user("u")] == ["t0", "t1", "t2", "t3", "t4"]


class ThrottledTable(FakeTable):
    def __init__(self, code):
        super().__init__()
        self.code = code

    def put_item(self, Item):
        raise ClientError({"Error": {"Code": self.code, "Message": "slow down"}}, "PutItem")

    def query(self, **kwargs):
        raise ClientError({"Error": {"Code": self.code, "Message": "slow down"}}, "Query")


@pytest.mark.parametrize("code", ["ProvisionedThroughputExceededException", "ThrottlingException"])
def test_throttling_becomes_503(code):
    store = DynamoStore("t", FakeResource(ThrottledTable(code)))
    with pytest.raises(ApiError) as err:
        store.put({"userId": "u", "timestamp": "t1"})
    assert err.value.status == 503
    with pytest.raises(ApiError):
        store.list_for_user("u")


def test_other_errors_are_not_disguised_as_503():
    store = DynamoStore("t", FakeResource(ThrottledTable("AccessDeniedException")))
    with pytest.raises(ClientError):
        store.put({"userId": "u", "timestamp": "t1"})
