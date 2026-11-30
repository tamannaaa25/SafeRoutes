import os
import sys
import json
import asyncio
from datetime import datetime
from typing import Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

current_dir = os.path.dirname(os.path.abspath(__file__))
parent_dir = os.path.dirname(current_dir)
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)
if parent_dir not in sys.path:
    sys.path.insert(0, parent_dir)

try:
    from database import engine, Base
    from services.websocket_manager import manager
    from services.auth_service import decode_access_token
    from routes import (
        health, datasets, analytics, ai,
        auth, reports, complaints, emergency,
        routes as route_nav, weather, ai_damage, budget, authority
    )
except ImportError:
    from backend.database import engine, Base
    from backend.services.websocket_manager import manager
    from backend.services.auth_service import decode_access_token
    from backend.routes import (
        health, datasets, analytics, ai,
        auth, reports, complaints, emergency,
        routes as route_nav, weather, ai_damage, budget, authority
    )

app = FastAPI(
    title="SafeRoutes 2.0 – Smart Road Safety & Emergency Management API",
    description="Full-stack intelligent road safety platform providing role-based authentication, citizen hazard reporting, emergency SOS dispatch, safer route recommendations, AI damage detection, and repair budget management.",
    version="2.0.0"
)

# Production CORS configuration
cors_origins_env = os.getenv("CORS_ORIGINS", "*").strip()
if cors_origins_env == "*" or not cors_origins_env:
    allow_origins = ["*"]
else:
    allow_origins = [o.strip() for o in cors_origins_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure uploads directory exists and mount static route
uploads_dir = os.path.join(parent_dir, "uploads")
os.makedirs(uploads_dir, exist_ok=True)
os.makedirs(os.path.join(uploads_dir, "hazards"), exist_ok=True)
os.makedirs(os.path.join(uploads_dir, "complaints"), exist_ok=True)
os.makedirs(os.path.join(uploads_dir, "damage"), exist_ok=True)
app.mount("/uploads", StaticFiles(directory=uploads_dir), name="uploads")

@app.on_event("startup")
async def startup_event():
    # Initialize WebSocket manager with active event loop
    try:
        manager.set_loop(asyncio.get_running_loop())
    except Exception as e:
        print(f"Warning: WebSocket event loop initialization: {e}")

    # Automatically provision all tables in the database if they do not exist
    try:
        Base.metadata.create_all(bind=engine)
    except Exception as e:
        print(f"Warning: Database auto-migration skipped or failed: {e}")

    # Ensure demo accounts and standard SafeRoutes 2.0 tables are initialized
    try:
        try:
            from migrate_v2 import migrate_and_seed_v2
        except ImportError:
            from backend.migrate_v2 import migrate_and_seed_v2
        migrate_and_seed_v2()
    except Exception as e:
        print(f"Note: Safe demo accounts migration check: {e}")

    # Seed demonstration data ONLY if explicitly enabled via environment variable
    if os.getenv("SEED_DEMO_DATA", "").lower() in ("true", "1", "yes"):
        try:
            from database import SessionLocal
            from models import Dataset
            from seed_db import seed_database
            db = SessionLocal()
            try:
                if db.query(Dataset).count() == 0:
                    print("SEED_DEMO_DATA=true and database is empty. Initializing baseline demonstration dataset...")
                    seed_database()
            finally:
                db.close()
        except Exception as seed_err:
            print(f"Note: Safe demo data initialization skipped: {seed_err}")

# SafeRoutes 1.0 Core Routers
app.include_router(health.router, prefix="/api")
app.include_router(datasets.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(ai.router, prefix="/api")

# SafeRoutes 2.0 Extended Modular Routers
app.include_router(auth.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(complaints.router, prefix="/api")
app.include_router(emergency.router, prefix="/api")
app.include_router(route_nav.router, prefix="/api")
app.include_router(weather.router, prefix="/api")
app.include_router(ai_damage.router, prefix="/api")
app.include_router(budget.router, prefix="/api")
app.include_router(authority.router, prefix="/api")

# SafeRoutes 2.0 Real-Time WebSocket Endpoint
@app.websocket("/ws")
@app.websocket("/api/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: Optional[str] = Query(None),
    role: Optional[str] = Query("citizen")
):
    """
    Real-time bidirectional WebSocket connection.
    Authenticates via JWT token query param or falls back to public citizen role.
    Delivers instant events: new SOS, ambulance updates, hazard verification, and weather alerts.
    """
    user_id = None
    resolved_role = (role or "citizen").lower()

    if token:
        try:
            payload = decode_access_token(token)
            if payload:
                user_id = payload.get("user_id")
                resolved_role = payload.get("role", resolved_role).lower()
        except Exception as e:
            print(f"[WebSocket] Auth token decode warning: {e}")

    conn = await manager.connect(websocket, role=resolved_role, user_id=user_id)
    try:
        # Send connection confirmation handshake
        await websocket.send_text(json.dumps({
            "event": "connected",
            "data": {
                "role": resolved_role,
                "user_id": user_id,
                "message": "SafeRoutes 2.0 Live WebSocket Connected",
                "connected_at": datetime.utcnow().isoformat()
            }
        }))

        while True:
            # Keep alive and receive heartbeat / client messages
            msg_text = await websocket.receive_text()
            if msg_text == "ping":
                await websocket.send_text(json.dumps({"event": "pong", "time": datetime.utcnow().isoformat()}))
    except WebSocketDisconnect:
        await manager.disconnect(websocket)
    except Exception:
        await manager.disconnect(websocket)

@app.get("/")
def root():
    return {
        "service": "SafeRoutes 2.0 Smart Road Safety Platform",
        "status": "operational",
        "version": "2.0.0",
        "docs_url": "/docs",
        "health_check": "/api/health",
        "database_status": "/api/database/status"
    }

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    host = os.getenv("HOST", "0.0.0.0")
    uvicorn.run("main:app", host=host, port=port, reload=False)
