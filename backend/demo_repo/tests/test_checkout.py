from demo_repo.routes.checkout import checkout


def test_checkout_total():
    assert checkout(100, 2)["total"] == 200
