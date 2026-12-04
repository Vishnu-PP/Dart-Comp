"""Load/save detector config (calibration + camera + detection settings)."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

from .geometry import BoardSpec

DEFAULT_PATH = Path(__file__).resolve().parent.parent / "config.json"


@dataclass
class CameraCfg:
    index: int = 0            # USB camera index (0, 1, ...)
    width: int = 1280
    height: int = 720
    # Lock these once so frame-differencing isn't fooled by the camera
    # re-metering between frames. null = leave the camera's own setting.
    auto_exposure: bool = False
    exposure: float | None = None       # camera-specific units
    auto_white_balance: bool = False
    autofocus: bool = False
    focus: float | None = None


@dataclass
class DetectCfg:
    # Frame-diff pixel threshold and the min blob area (px) that counts as a dart.
    diff_threshold: int = 25
    min_blob_area: int = 120
    max_blob_area: int = 40000
    # Scene must be this still (mean abs diff) for this many frames before we read.
    settle_frames: int = 6
    settle_threshold: float = 1.2
    # Below this score->confidence, the app asks for a one-tap confirm.
    confidence_auto: float = 0.75


@dataclass
class Config:
    homography: list[list[float]] | None = None   # 3x3, pixels -> board mm
    board: dict = field(default_factory=lambda: BoardSpec().as_dict())
    camera: CameraCfg = field(default_factory=CameraCfg)
    detect: DetectCfg = field(default_factory=DetectCfg)
    server_url: str = "http://localhost:5180"
    calibration_error_mm: float | None = None

    # --- convenience ---
    def board_spec(self) -> BoardSpec:
        return BoardSpec.from_dict(self.board)

    def H(self) -> np.ndarray:
        if self.homography is None:
            raise RuntimeError("not calibrated yet -- run calibrate.py")
        return np.asarray(self.homography, dtype=float)

    def save(self, path: Path | str = DEFAULT_PATH) -> None:
        Path(path).write_text(json.dumps(_to_jsonable(self), indent=2))

    @staticmethod
    def load(path: Path | str = DEFAULT_PATH) -> "Config":
        p = Path(path)
        if not p.exists():
            return Config()
        raw = json.loads(p.read_text())
        cam = CameraCfg(**{**asdict(CameraCfg()), **raw.get("camera", {})})
        det = DetectCfg(**{**asdict(DetectCfg()), **raw.get("detect", {})})
        return Config(
            homography=raw.get("homography"),
            board={**BoardSpec().as_dict(), **raw.get("board", {})},
            camera=cam,
            detect=det,
            server_url=raw.get("server_url", "http://localhost:5180"),
            calibration_error_mm=raw.get("calibration_error_mm"),
        )


def _to_jsonable(cfg: Config) -> dict[str, Any]:
    return {
        "homography": cfg.homography,
        "board": cfg.board,
        "camera": asdict(cfg.camera),
        "detect": asdict(cfg.detect),
        "server_url": cfg.server_url,
        "calibration_error_mm": cfg.calibration_error_mm,
    }
