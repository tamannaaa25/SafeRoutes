import asyncio
import json
from datetime import datetime
from typing import Dict, List, Set, Optional, Any
from fastapi import WebSocket

class WebSocketConnection:
    def __init__(self, websocket: WebSocket, role: str = "citizen", user_id: Optional[int] = None):
        self.websocket = websocket
        self.role = role.lower()
        self.user_id = user_id

class ConnectionManager:
    """
    Thread-safe & asyncio-compatible WebSocket Connection Manager for SafeRoutes 2.0.
    Handles role-based subscription (authority, citizen, ambulance) and real-time event broadcasting.
    """
    def __init__(self):
        self.active_connections: List[WebSocketConnection] = []
        self._lock = asyncio.Lock()
        self.loop: Optional[asyncio.AbstractEventLoop] = None

    def set_loop(self, loop: asyncio.AbstractEventLoop):
        self.loop = loop

    async def connect(self, websocket: WebSocket, role: str = "citizen", user_id: Optional[int] = None) -> WebSocketConnection:
        if self.loop is None:
            try:
                self.loop = asyncio.get_running_loop()
            except Exception:
                pass
        await websocket.accept()
        conn = WebSocketConnection(websocket=websocket, role=role, user_id=user_id)
        async with self._lock:
            self.active_connections.append(conn)
        return conn

    async def disconnect(self, websocket: WebSocket):
        async with self._lock:
            self.active_connections = [c for c in self.active_connections if c.websocket != websocket]

    async def broadcast(self, event_type: str, data: Any, target_roles: Optional[List[str]] = None):
        """
        Broadcasts an event message to all connected clients or clients with specific roles.
        target_roles: e.g. ['authority', 'ambulance'] or None for all.
        """
        message = {
            "event": event_type,
            "data": data,
            "timestamp": datetime.utcnow().isoformat()
        }
        text_payload = json.dumps(message, default=str)

        # Snapshot current connections under lock
        async with self._lock:
            snapshot = list(self.active_connections)

        dead_connections = []
        for conn in snapshot:
            if target_roles is None or conn.role in [r.lower() for r in target_roles] or conn.role == "authority":
                try:
                    await conn.websocket.send_text(text_payload)
                except Exception:
                    dead_connections.append(conn.websocket)

        if dead_connections:
            async with self._lock:
                self.active_connections = [c for c in self.active_connections if c.websocket not in dead_connections]

    def broadcast_sync(self, event_type: str, data: Any, target_roles: Optional[List[str]] = None):
        """
        Safely dispatches a broadcast from synchronous route functions into the running event loop.
        Uses asyncio.run_coroutine_threadsafe when called from worker threads.
        """
        if self.loop and self.loop.is_running():
            try:
                try:
                    current_loop = asyncio.get_running_loop()
                    if current_loop == self.loop:
                        self.loop.create_task(self.broadcast(event_type, data, target_roles))
                        return
                except RuntimeError:
                    pass
                asyncio.run_coroutine_threadsafe(self.broadcast(event_type, data, target_roles), self.loop)
                return
            except Exception as e:
                print(f"[WebSocket] broadcast_sync threadsafe error: {e}")

        # Fallback if self.loop was not set yet
        try:
            loop = asyncio.get_running_loop()
            self.loop = loop
            loop.create_task(self.broadcast(event_type, data, target_roles))
        except RuntimeError:
            try:
                loop = asyncio.get_event_loop()
                if loop.is_running():
                    self.loop = loop
                    loop.create_task(self.broadcast(event_type, data, target_roles))
                else:
                    loop.run_until_complete(self.broadcast(event_type, data, target_roles))
            except Exception as e:
                print(f"[WebSocket] broadcast_sync fallback error: {e}")

# Global Singleton Manager
manager = ConnectionManager()
