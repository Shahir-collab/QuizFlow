from __future__ import annotations

import json
import threading
import time
from typing import Any, Dict, Optional

from .config import get_settings


class CacheStore:
    """Unified cache and rate-limiter supporting Redis with seamless in-memory fallback."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._memory: Dict[str, tuple[Any, float]] = {}
        self._redis = None
        settings = get_settings()
        if settings.REDIS_URL:
            try:
                import redis

                client = redis.from_url(settings.REDIS_URL, decode_responses=True)
                client.ping()
                self._redis = client
            except Exception:
                self._redis = None

    def get(self, key: str) -> Optional[Any]:
        if self._redis is not None:
            raw = self._redis.get(key)
            if raw is None:
                return None
            try:
                return json.loads(raw)
            except Exception:
                return raw
        with self._lock:
            item = self._memory.get(key)
            if not item:
                return None
            value, expires_at = item
            if expires_at and time.time() > expires_at:
                self._memory.pop(key, None)
                return None
            return value

    def set(self, key: str, value: Any, ttl_seconds: int = 300) -> None:
        if self._redis is not None:
            self._redis.setex(key, ttl_seconds, json.dumps(value))
            return
        with self._lock:
            expires_at = time.time() + ttl_seconds if ttl_seconds > 0 else 0.0
            self._memory[key] = (value, expires_at)

    def delete(self, key: str) -> None:
        if self._redis is not None:
            self._redis.delete(key)
            return
        with self._lock:
            self._memory.pop(key, None)

    def check_rate_limit(
        self, bucket: str, limit: int, window_seconds: int
    ) -> tuple[bool, int]:
        """Returns (allowed, remaining)."""
        now = int(time.time())
        window_key = f"rl:{bucket}:{now // window_seconds}"
        if self._redis is not None:
            count = self._redis.incr(window_key)
            if count == 1:
                self._redis.expire(window_key, window_seconds)
            remaining = max(0, limit - int(count))
            return int(count) <= limit, remaining
        with self._lock:
            item = self._memory.get(window_key)
            if not item or (item[1] and time.time() > item[1]):
                self._memory[window_key] = (1, time.time() + window_seconds)
                return True, max(0, limit - 1)
            count = int(item[0]) + 1
            self._memory[window_key] = (count, item[1])
            return count <= limit, max(0, limit - count)


cache = CacheStore()
