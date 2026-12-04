from sqlalchemy import Column, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship
from app.database import Base


class Place(Base):
    __tablename__ = "places"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    category = Column(String, nullable=False)  # "mall" ya "restaurant"
    description = Column(String, nullable=True)
    distance_km = Column(Float, default=1.5)
    delivery_mins = Column(Integer, default=25)
    pos_x = Column(Float, default=0.0)
    pos_z = Column(Float, default=0.0)
    color_hex = Column(String, default="#0284c7")

    products = relationship("Product", back_populates="place", cascade="all, delete-orphan")


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    place_id = Column(Integer, ForeignKey("places.id"), nullable=False)
    name = Column(String, nullable=False)
    price = Column(Float, nullable=False)
    category_tag = Column(String, default="General")

    place = relationship("Place", back_populates="products")