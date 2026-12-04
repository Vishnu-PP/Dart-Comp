"""Calibration: click 5 board points, save a pixel->board-mm homography.

Usage:
    python calibrate.py                 # live camera (index from config.json)
    python calibrate.py --camera 1      # pick a camera index
    python calibrate.py --image shot.jpg  # calibrate from a still (testing)

Click, in the order prompted on screen:
    1) outer edge of 20 (top)   2) outer edge of 6 (right)
    3) outer edge of 3 (bottom) 4) outer edge of 11 (left)
    5) bull centre
Keys:  u = undo last click   r = restart   s = save   q = quit
Aim where the dart *tip* would land (the board surface), not the rim lip.
"""

from __future__ import annotations

import argparse
import sys

import cv2
import numpy as np

from dartscore.config import Config
from dartscore.geometry import CALIBRATION_POINTS, score_point
from dartscore.homography import apply_homography, reprojection_error, solve_homography

WIN = "Dart-Comp calibration"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--camera", type=int, default=None)
    ap.add_argument("--image", type=str, default=None)
    ap.add_argument("--config", type=str, default=None)
    args = ap.parse_args()

    cfg = Config.load(args.config) if args.config else Config.load()
    if args.camera is not None:
        cfg.camera.index = args.camera

    cap = None
    if args.image:
        base = cv2.imread(args.image)
        if base is None:
            print(f"could not read image {args.image}", file=sys.stderr)
            return 2
    else:
        from dartscore.camera import open_camera, read_frame

        cap = open_camera(cfg.camera)
        base = read_frame(cap)

    clicks: list[tuple[int, int]] = []

    def on_mouse(event, x, y, flags, _):
        if event == cv2.EVENT_LBUTTONDOWN and len(clicks) < len(CALIBRATION_POINTS):
            clicks.append((x, y))

    cv2.namedWindow(WIN)
    cv2.setMouseCallback(WIN, on_mouse)

    while True:
        frame = base.copy() if cap is None else _grab(cap, base)
        _draw(frame, clicks)
        cv2.imshow(WIN, frame)
        key = cv2.waitKey(30) & 0xFF
        if key == ord("q"):
            break
        if key == ord("u") and clicks:
            clicks.pop()
        if key == ord("r"):
            clicks.clear()
        if key == ord("s"):
            if len(clicks) < len(CALIBRATION_POINTS):
                print("click all points first", file=sys.stderr)
                continue
            if _save(cfg, clicks):
                break

    cv2.destroyAllWindows()
    if cap is not None:
        cap.release()
    return 0


def _grab(cap, fallback):
    ok, f = cap.read()
    return f if ok and f is not None else fallback


def _draw(frame, clicks):
    done = len(clicks)
    for i, (x, y) in enumerate(clicks):
        cv2.drawMarker(frame, (x, y), (0, 255, 0), cv2.MARKER_CROSS, 18, 2)
        cv2.putText(frame, str(i + 1), (x + 8, y - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2)
    label = CALIBRATION_POINTS[done][0] if done < len(CALIBRATION_POINTS) else "all set -- press 's' to save"
    cv2.rectangle(frame, (0, 0), (frame.shape[1], 30), (0, 0, 0), -1)
    cv2.putText(frame, f"Click: {label}", (10, 21), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)


def _save(cfg: Config, clicks) -> bool:
    targets = [mm for _, mm in CALIBRATION_POINTS]
    h = solve_homography(clicks, targets)
    err = reprojection_error(h, clicks, targets)
    # Sanity: the bull click should map near the origin.
    bull = apply_homography(h, clicks[-1])
    print(f"reprojection error: {err:.2f} mm   bull maps to ({bull[0]:+.1f}, {bull[1]:+.1f}) mm")
    if err > 8.0:
        print("  that's high -- re-click more carefully (edges of the scoring area). Not saved.", file=sys.stderr)
        return False
    cfg.homography = [list(map(float, row)) for row in h]
    cfg.calibration_error_mm = round(err, 2)
    cfg.save()
    # Show a couple of mapped sample scores so the user can sanity-check.
    spec = cfg.board_spec()
    mid = apply_homography(h, clicks[0])  # the top edge click -> should be ~D20 area
    print(f"  saved config.json. Top-edge click scores: {score_point(*mid, spec=spec).label()}")
    return True


if __name__ == "__main__":
    raise SystemExit(main())
