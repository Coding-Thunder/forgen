import io
from typing import Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps

MAX_PROCESSING_DIM = 1600
MAX_DECODED_PIXELS = 25_000_000


def _decode_rgb_image(raw_bytes: bytes, max_pixels: int = MAX_DECODED_PIXELS) -> np.ndarray:
    Image.MAX_IMAGE_PIXELS = max_pixels
    with Image.open(io.BytesIO(raw_bytes)) as img:
        if img.width * img.height > max_pixels:
            raise ValueError("Image exceeds maximum allowed pixel count.")
        normalized = ImageOps.exif_transpose(img).convert("RGB")
        return np.array(normalized, dtype=np.uint8)


def _resize_bounded(rgb: np.ndarray, max_dim: int = MAX_PROCESSING_DIM) -> np.ndarray:
    h, w = rgb.shape[:2]
    largest = max(h, w)
    if largest <= max_dim:
        return rgb
    scale = max_dim / float(largest)
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))
    return cv2.resize(rgb, (new_w, new_h), interpolation=cv2.INTER_AREA)


def _tile_texture(texture_rgb: np.ndarray, out_size: Tuple[int, int], repeat_x: int, repeat_y: int) -> np.ndarray:
    out_w, out_h = out_size
    tile_w = max(16, out_w // max(1, repeat_x))
    tile_h = max(16, out_h // max(1, repeat_y))
    resized_tile = cv2.resize(texture_rgb, (tile_w, tile_h), interpolation=cv2.INTER_AREA)
    reps_y = int(np.ceil(out_h / float(tile_h)))
    reps_x = int(np.ceil(out_w / float(tile_w)))
    tiled = np.tile(resized_tile, (reps_y, reps_x, 1))
    return tiled[:out_h, :out_w]


def composite_surface(
    room_bytes: bytes,
    product_bytes: bytes,
    target_surface: str = "floor",
    repeat_scale: int = 4,
    blend_strength: float = 0.88,
) -> Tuple[bytes, dict]:
    """
    Applies a product texture onto the room's primary floor or wall plane using
    perspective homography warping, luminance lighting preservation, and soft
    mask feathering so the product's actual colour and pattern remain faithful.
    """
    room_rgb = _resize_bounded(_decode_rgb_image(room_bytes))
    product_rgb = _resize_bounded(_decode_rgb_image(product_bytes), max_dim=1024)

    h, w = room_rgb.shape[:2]
    plane_w = max(256, w)
    plane_h = max(256, h)

    repeats = max(1, min(int(repeat_scale), 12))
    tiled = _tile_texture(product_rgb, (plane_w, plane_h), repeats, repeats)

    src_pts = np.array(
        [[0, 0], [plane_w - 1, 0], [plane_w - 1, plane_h - 1], [0, plane_h - 1]],
        dtype=np.float32,
    )

    if target_surface == "wall":
        dst_pts = np.array(
            [
                [w * 0.08, h * 0.08],
                [w * 0.92, h * 0.08],
                [w * 0.92, h * 0.62],
                [w * 0.08, h * 0.62],
            ],
            dtype=np.float32,
        )
    else:
        # Default perspective trapezoid representing a floor plane.
        dst_pts = np.array(
            [
                [w * 0.16, h * 0.56],
                [w * 0.84, h * 0.56],
                [w * 1.04, h * 1.0],
                [-w * 0.04, h * 1.0],
            ],
            dtype=np.float32,
        )

    homography = cv2.getPerspectiveTransform(src_pts, dst_pts)
    warped = cv2.warpPerspective(
        tiled,
        homography,
        (w, h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT_101,
    )

    # Build soft feathered polygon mask inside room bounds.
    mask = np.zeros((h, w), dtype=np.float32)
    poly = np.clip(dst_pts, [0, 0], [w - 1, h - 1]).astype(np.int32)
    cv2.fillConvexPoly(mask, poly, 1.0)
    feather_k = max(5, (min(w, h) // 40) | 1)
    mask = cv2.GaussianBlur(mask, (feather_k, feather_k), 0)

    # Preserve room illumination/shadows by modulating warped texture with room luminance.
    room_lab = cv2.cvtColor(room_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    room_luma = room_lab[:, :, 0] / 255.0
    mean_luma = float(np.mean(room_luma[mask > 0.2])) if np.any(mask > 0.2) else 0.5
    mean_luma = max(mean_luma, 0.15)
    light_gain = np.clip(room_luma / mean_luma, 0.55, 1.28)[:, :, None]

    relit_texture = np.clip(warped.astype(np.float32) * light_gain, 0, 255)
    strength = float(np.clip(blend_strength, 0.1, 1.0))
    alpha = (mask * strength)[:, :, None]

    composited = np.clip(
        relit_texture * alpha + room_rgb.astype(np.float32) * (1.0 - alpha),
        0,
        255,
    ).astype(np.uint8)

    output_buf = io.BytesIO()
    Image.fromarray(composited).save(output_buf, format="PNG", optimize=True)

    metadata = {
        "pipeline": "surface_composite_opencv_v1",
        "targetSurface": target_surface,
        "width": int(w),
        "height": int(h),
        "repeatScale": repeats,
        "blendStrength": round(strength, 2),
        "approximate": True,
    }
    return output_buf.getvalue(), metadata
