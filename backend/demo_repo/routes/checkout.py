from fastapi import APIRouter

from demo_repo.services.invoices import generate_invoice
from demo_repo.services.orders import create_order

router = APIRouter()


@router.post("/checkout")
def checkout(price: float, quantity: int):
    return create_order(price, quantity)


@router.get("/invoice")
def invoice(price: float, quantity: int):
    return generate_invoice(price, quantity)
