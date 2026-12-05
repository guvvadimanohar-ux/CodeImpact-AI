from .invoices import generate_invoice


def send_receipt(price, quantity):
    invoice = generate_invoice(price, quantity)
    return {"message": "Receipt generated", "amount": invoice["grand_total"]}
