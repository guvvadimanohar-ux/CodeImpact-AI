from demo_repo.services.inventory import available_stock, check_stock


def test_stock_available():
    assert check_stock(10) is True


def test_stock_unavailable():
    assert check_stock(150) is False


def test_available_stock():
    assert available_stock() == 100
