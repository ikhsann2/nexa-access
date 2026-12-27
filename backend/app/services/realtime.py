import asyncio
import json
import uuid
from collections import defaultdict

from fastapi import WebSocket


class Hub:
    """Pesan real-time untuk satu proses API. Klien juga menarik data berkala sebagai cadangan."""

    def __init__(self):
        self.loop: asyncio.AbstractEventLoop | None = None
        self.sockets: dict[uuid.UUID, set[WebSocket]] = defaultdict(set)

    def add(self, user_id, ws):
        self.sockets[user_id].add(ws)

    def remove(self, user_id, ws):
        self.sockets[user_id].discard(ws)
        if not self.sockets[user_id]:
            self.sockets.pop(user_id, None)

    async def _send(self, user_id, text):
        for ws in list(self.sockets.get(user_id, ())):
            try:
                await ws.send_text(text)
            except Exception:
                self.remove(user_id, ws)

    def publish(self, user_id: uuid.UUID, event: str, **data):
        if self.loop and self.loop.is_running() and user_id in self.sockets:
            asyncio.run_coroutine_threadsafe(self._send(user_id, json.dumps({"event": event, **data}, default=str)), self.loop)


hub = Hub()
