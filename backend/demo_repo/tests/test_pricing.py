from demo_repo.services.pricing import calculate_price


def test_calculate_price():
    assert calculate_price(100, 2) == 200


def test_zero_quantity():
    assert calculate_price(100, 0) == 0
