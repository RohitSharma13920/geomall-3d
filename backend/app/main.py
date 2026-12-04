from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.routes import auth, places

Base.metadata.create_all(bind=engine)

app = FastAPI(title="GeoMall 3D API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(places.router)


@app.get("/")
def health_check():
    return {"status": "online", "app": "GeoMall 3D API"}