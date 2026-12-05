from .pricing import calculate_price


def create_order(price, quantity):
    return {"price": price, "quantity": quantity, "total": calculate_price(price, quantity)}
