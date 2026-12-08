from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime, timedelta, timezone
from jose import JWTError, jwt
from passlib.context import CryptContext


# =====================================
# FASTAPI
# =====================================

app = FastAPI(
    title="SOLESTOCK - Shoe Inventory API",
    description="Shoe Inventory Management System",
    version="1.0.0"
)


# =====================================
# CORS
# =====================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =====================================
# JWT CONFIGURATION
# =====================================

SECRET_KEY = "rahasia_super_aman_ganti_dengan_key_acak"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)

security = HTTPBearer()


# =====================================
# MODEL ITEM
# =====================================

class Item(BaseModel):
    name: str = Field(..., min_length=1)
    Uk: int = Field(..., ge=35, le=42)
    description: Optional[str] = ""
    price: float = Field(..., ge=0)
    stock: int = Field(default=0, ge=0)
    reject: int = Field(default=0, ge=0)


# =====================================
# MODEL LOGIN
# =====================================

class LoginRequest(BaseModel):
    username: str
    password: str


# =====================================
# SIMULASI DATABASE
# =====================================

users_db = {
    "admin": {
        "username": "admin",
        # Password: agung123
        "hashed_password":
            "$2b$12$CIbJ.ODZfx3Q/iimd6jhaOZWTrlcRjfR2ZHGe2GaW1Jkksl2BhOXq",
        "role": "admin",
    }
}

items_db = {}


# =====================================
# VERIFY PASSWORD
# =====================================

def verify_password(
    plain_password: str,
    hashed_password: str
) -> bool:
    try:
        return pwd_context.verify(
            plain_password,
            hashed_password
        )
    except Exception:
        return False


# =====================================
# CREATE JWT TOKEN
# =====================================

def create_access_token(
    data: dict,
    expires_delta: Optional[timedelta] = None
):
    to_encode = data.copy()

    expire = (
        datetime.now(timezone.utc)
        + (
            expires_delta
            or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
        )
    )

    to_encode.update({"exp": expire})

    return jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


# =====================================
# GET CURRENT USER
# =====================================

def get_current_user(
    credentials: HTTPAuthorizationCredentials =
        Depends(security)
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token tidak valid atau telah kedaluwarsa.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        username = payload.get("sub")
        role = payload.get("role")

        if not username or not role:
            raise credentials_exception

    except JWTError:
        raise credentials_exception

    user = users_db.get(username)

    if user is None:
        raise credentials_exception

    return user


# =====================================
# ROOT
# =====================================

@app.get("/")
async def root():
    return {
        "message": "SOLESTOCK API is running",
        "authentication": "JWT",
        "version": "1.0.0"
    }


# =====================================
# LOGIN
# POST /login
# =====================================

@app.post("/login")
async def login(request: LoginRequest):
    user = users_db.get(request.username)

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Username atau password salah"
        )

    if not verify_password(
        request.password,
        user["hashed_password"]
    ):
        raise HTTPException(
            status_code=401,
            detail="Username atau password salah"
        )

    access_token = create_access_token({
        "sub": user["username"],
        "role": user["role"],
    })

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": ACCESS_TOKEN_EXPIRE_MINUTES * 60
    }


# =====================================
# CEK USER LOGIN
# GET /me
# =====================================

@app.get("/me")
async def get_me(
    current_user: dict = Depends(get_current_user)
):
    return {
        "username": current_user["username"],
        "role": current_user["role"]
    }


# =====================================
# CREATE - POST
# POST /items/{item_id}
# WAJIB JWT
# =====================================

@app.post("/items/{item_id}", status_code=201)
async def create_item(
    item_id: int,
    item: Item,
    current_user: dict = Depends(get_current_user)
):
    if item_id in items_db:
        raise HTTPException(
            status_code=409,
            detail="Item already exists"
        )

    items_db[item_id] = item.model_dump()

    return {
        "message": (
            f"Item created successfully by "
            f"{current_user['username']}"
        ),
        "item_id": item_id,
        "item": items_db[item_id]
    }


# =====================================
# READ ALL - GET
# GET /items
# TIDAK WAJIB JWT
# =====================================

@app.get("/items")
async def read_all_items():
    return [
        {
            "item_id": item_id,
            "item": item
        }
        for item_id, item in items_db.items()
    ]


# =====================================
# READ BY ID - GET
# GET /items/{item_id}
# TIDAK WAJIB JWT
# =====================================

@app.get("/items/{item_id}")
async def read_item(item_id: int):
    if item_id not in items_db:
        raise HTTPException(
            status_code=404,
            detail="Item tidak ditemukan"
        )

    return {
        "item_id": item_id,
        "item": items_db[item_id]
    }


# =====================================
# UPDATE - PUT
# PUT /items/{item_id}
# WAJIB JWT
# =====================================

@app.put("/items/{item_id}")
async def update_item(
    item_id: int,
    item: Item,
    current_user: dict = Depends(get_current_user)
):
    if item_id not in items_db:
        raise HTTPException(
            status_code=404,
            detail="Item not found"
        )

    items_db[item_id] = item.model_dump()

    return {
        "message": (
            f"Item updated successfully by "
            f"{current_user['username']}"
        ),
        "item_id": item_id,
        "item": items_db[item_id]
    }


# =====================================
# DELETE
# DELETE /items/{item_id}
# WAJIB JWT
# =====================================

@app.delete("/items/{item_id}")
async def delete_item(
    item_id: int,
    current_user: dict = Depends(get_current_user)
):
    if item_id not in items_db:
        raise HTTPException(
            status_code=404,
            detail="Item not found"
        )

    deleted_item = items_db.pop(item_id)

    return {
        "message": (
            f"Item deleted successfully by "
            f"{current_user['username']}"
        ),
        "deleted_item": deleted_item
    }