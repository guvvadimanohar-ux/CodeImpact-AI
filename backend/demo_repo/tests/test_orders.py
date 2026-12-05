from demo_repo.services.invoices import generate_invoice
from demo_repo.services.orders import create_order


def test_order_total():
    assert create_order(100, 2)["total"] == 200


def test_invoice_total():
    assert round(generate_invoice(100, 2)["grand_total"], 2) == 236
