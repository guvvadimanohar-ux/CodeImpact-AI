from .orders import create_order


def generate_invoice(price, quantity):
    subtotal = create_order(price, quantity)["total"]
    return {"subtotal": subtotal, "tax": subtotal * 0.18, "grand_total": subtotal * 1.18}
