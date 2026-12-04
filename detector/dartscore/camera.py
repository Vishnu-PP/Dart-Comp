"""Open a USB camera with auto-exposure/WB/focus locked for stable diffing."""

from __future__ import annotations

import cv2

from .config import CameraCfg


def open_camera(cam: CameraCfg) -> "cv2.VideoCapture":
    # CAP_DSHOW tends to expose exposure/focus controls on Windows webcams.
    cap = cv2.VideoCapture(cam.index, cv2.CAP_DSHOW)
    if not cap.isOpened():
        cap = cv2.VideoCapture(cam.index)
    if not cap.isOpened():
        raise RuntimeError(f"could not open camera index {cam.index}")

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, cam.width)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, cam.height)

    # Lock the camera so it doesn't re-meter between frames (false motion).
    # 0.25 is the OpenCV magic value for "manual exposure" on many drivers.
    cap.set(cv2.CAP_PROP_AUTO_EXPOSURE, 0.25 if not cam.auto_exposure else 0.75)
    if cam.exposure is not None:
        cap.set(cv2.CAP_PROP_EXPOSURE, cam.exposure)
    cap.set(cv2.CAP_PROP_AUTO_WB, 0 if not cam.auto_white_balance else 1)
    cap.set(cv2.CAP_PROP_AUTOFOCUS, 0 if not cam.autofocus else 1)
    if cam.focus is not None:
        cap.set(cv2.CAP_PROP_FOCUS, cam.focus)

    # Drain a few frames so the locked settings take effect before use.
    for _ in range(5):
        cap.read()
    return cap


def read_frame(cap: "cv2.VideoCapture"):
    ok, frame = cap.read()
    if not ok or frame is None:
        raise RuntimeError("camera returned no frame")
    return frame
