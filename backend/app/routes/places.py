from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.place import Place, Product

router = APIRouter(prefix="/api/places", tags=["Places & Malls"])


class ProductCreate(BaseModel):
    name: str
    price: float
    category_tag: str = "General"


class PlaceCreate(BaseModel):
    name: str
    category: str
    description: str | None = None
    distance_km: float = 1.5
    delivery_mins: int = 25
    pos_x: float = 0.0
    pos_z: float = 0.0
    color_hex: str = "#0284c7"
    products: list[ProductCreate] = []


def seed_initial_places_if_empty(db: Session):
    if db.query(Place).count() > 0:
        return

    initial_data = [
        {
            "name": "Nexus Mega Mall",
            "category": "mall",
            "description": "Electronics, Fashion & Lifestyle Hub",
            "distance_km": 1.8,
            "delivery_mins": 25,
            "pos_x": -14.0,
            "pos_z": -10.0,
            "color_hex": "#0284c7",
            "products": [
                {"name": "Wireless Noise-Cancelling Headphones", "price": 2499, "category_tag": "Electronics"},
                {"name": "Smart Fitness Watch Pro", "price": 1899, "category_tag": "Electronics"},
                {"name": "Classic Denim Jacket", "price": 1599, "category_tag": "Fashion"},
                {"name": "Running Sneakers Air", "price": 2199, "category_tag": "Footwear"},
            ],
        },
        {
            "name": "Elante Grand Galleria",
            "category": "mall",
            "description": "Tech Gadgets, Bags & Home Essentials",
            "distance_km": 2.4,
            "delivery_mins": 30,
            "pos_x": 15.0,
            "pos_z": -8.0,
            "color_hex": "#6366f1",
            "products": [
                {"name": "4K Ultra HD Action Camera", "price": 4999, "category_tag": "Tech"},
                {"name": "Minimalist Laptop Backpack", "price": 1299, "category_tag": "Accessories"},
                {"name": "Mechanical RGB Keyboard", "price": 2799, "category_tag": "Tech"},
            ],
        },
        {
            "name": "Saffron Royal Dining",
            "category": "restaurant",
            "description": "Authentic North Indian & Thali Kitchen",
            "distance_km": 1.1,
            "delivery_mins": 18,
            "pos_x": -8.0,
            "pos_z": 14.0,
            "color_hex": "#ea580c",
            "products": [
                {"name": "Special Rajma Chawal Bowl", "price": 180, "category_tag": "Main Course"},
                {"name": "Paneer Tikka & Garlic Naan Platter", "price": 320, "category_tag": "Platter"},
                {"name": "Kaju Katli Gift Box (500g)", "price": 480, "category_tag": "Sweets"},
            ],
        },
        {
            "name": "Skyline Wood-Fired Bistro",
            "category": "restaurant",
            "description": "Artisan Pizzas, Coffee & Desserts",
            "distance_km": 0.9,
            "delivery_mins": 15,
            "pos_x": 14.0,
            "pos_z": 13.0,
            "color_hex": "#d97706",
            "products": [
                {"name": "Farmhouse Wood-Fired Pizza", "price": 399, "category_tag": "Pizza"},
                {"name": "Hazelnut Cold Coffee", "price": 160, "category_tag": "Beverages"},
                {"name": "Belgian Chocolate Truffle Pastry", "price": 190, "category_tag": "Desserts"},
            ],
        },
    ]

    for item in initial_data:
        prods = item.pop("products")
        place = Place(**item)
        db.add(place)
        db.flush()
        for p in prods:
            db.add(Product(place_id=place.id, **p))
    db.commit()


@router.get("")
def list_places(db: Session = Depends(get_db)):
    seed_initial_places_if_empty(db)
    places = db.query(Place).all()
    result = []
    for pl in places:
        result.append(
            {
                "id": pl.id,
                "name": pl.name,
                "category": pl.category,
                "description": pl.description,
                "distance_km": pl.distance_km,
                "delivery_mins": pl.delivery_mins,
                "pos_x": pl.pos_x,
                "pos_z": pl.pos_z,
                "color_hex": pl.color_hex,
                "products": [
                    {
                        "id": pr.id,
                        "name": pr.name,
                        "price": pr.price,
                        "category_tag": pr.category_tag,
                    }
                    for pr in pl.products
                ],
            }
        )
    return result


@router.post("")
def create_place(payload: PlaceCreate, db: Session = Depends(get_db)):
    place = Place(
        name=payload.name,
        category=payload.category.lower(),
        description=payload.description,
        distance_km=payload.distance_km,
        delivery_mins=payload.delivery_mins,
        pos_x=payload.pos_x,
        pos_z=payload.pos_z,
        color_hex=payload.color_hex,
    )
    db.add(place)
    db.flush()
    for p in payload.products:
        db.add(Product(place_id=place.id, name=p.name, price=p.price, category_tag=p.category_tag))
    db.commit()
    db.refresh(place)
    return {"message": "Naya hub database mein add ho gaya hai", "id": place.id}