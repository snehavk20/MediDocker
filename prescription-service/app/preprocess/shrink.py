"""Shrink images before sending them to the vision model (qwen2.5vl).

Vision-model time grows with the number of pixels, so capping the longest
side is the single biggest speed-up on a CPU-only machine.
"""

import os

import cv2
import numpy as np

# Keep qwen2.5vl loaded in memory between requests (loading is slow).
OLLAMA_KEEP_ALIVE = os.getenv("OLLAMA_KEEP_ALIVE", "30m")


def shrink_image(image_bytes: bytes, max_side: int = 1280) -> bytes:
    try:
        img = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            return image_bytes
        h, w = img.shape[:2]
        scale = max_side / max(h, w)
        if scale < 1:
            img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
        ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 88])
        return buf.tobytes() if ok else image_bytes
    except Exception:  # noqa: BLE001
        return image_bytes


# ─── One vision-model job at a time ───────────────────────────────────────
# On a CPU-only laptop two parallel qwen2.5vl jobs just thrash memory. If a job
# is already running (e.g. one the backend gave up on), fail fast instead of
# queueing behind it.
import threading
from contextlib import contextmanager

_vlm_lock = threading.Lock()


class VisionModelBusy(RuntimeError):
    pass


@contextmanager
def vision_model_slot(wait_seconds: float = 5):
    if not _vlm_lock.acquire(timeout=wait_seconds):
        raise VisionModelBusy(
            "The AI vision model is still busy with a previous image. Please try again in a minute."
        )
    try:
        yield
    finally:
        _vlm_lock.release()
