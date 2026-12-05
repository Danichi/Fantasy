"""UV-space skin albedo, pore/crease normal and regional roughness maps.

Preserves the CC0 complexion; added relief is authored, not a claimed skin scan.
"""

import numpy as np
from PIL import Image, ImageFilter


def paint_skin(src, tex, vertices, faces, uvs, material):
    from dora_surfaces import save_map, connect_pbr

    size = 4096
    source = (
        Image.open(src / "skin.png").convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    )
    pixels = np.asarray(source, dtype=np.float32) / 255
    # Color stays separate from micro-relief; freckles do not become pits.
    rgb = np.where(pixels <= 0.04045, pixels / 12.92, ((pixels + 0.055) / 1.055) ** 2.4)
    rgb *= np.array([0.72, 0.52, 0.36], dtype=np.float32)
    pos = np.zeros((size, size, 3), dtype=np.float32)
    valid = np.zeros((size, size), dtype=bool)
    for face, tf in faces:
        for k in range(1, len(face) - 1):
            ids = [0, k, k + 1]
            uv = np.array([uvs[tf[j]] for j in ids]) * np.array([size - 1, -(size - 1)]) + np.array(
                [0, size - 1]
            )
            lo = np.maximum(0, np.floor(uv.min(0)).astype(int))
            hi = np.minimum(size - 1, np.ceil(uv.max(0)).astype(int))
            if np.any(hi < lo):
                continue
            yy, xx = np.mgrid[lo[1] : hi[1] + 1, lo[0] : hi[0] + 1]
            a, b, c = uv
            den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(den) < 1e-5:
                continue
            w0 = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / den
            w1 = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / den
            w2 = 1 - w0 - w1
            mask = (w0 >= -0.001) & (w1 >= -0.001) & (w2 >= -0.001)
            xyz = (
                w0[:, :, None] * vertices[face[0]]
                + w1[:, :, None] * vertices[face[k]]
                + w2[:, :, None] * vertices[face[k + 1]]
            )
            tile = pos[lo[1] : hi[1] + 1, lo[0] : hi[0] + 1]
            tile[mask] = xyz[mask]
            valid[lo[1] : hi[1] + 1, lo[0] : hi[0] + 1] |= mask
    x, y, z = pos[:, :, 0], pos[:, :, 1], pos[:, :, 2]
    front = valid & (y < -0.075)
    cheeks = (
        np.exp(-(((abs(x) - 0.047) / 0.035) ** 2) - ((z - 1.557) / 0.023) ** 2)
        + 0.6 * np.exp(-((x / 0.023) ** 2) - ((z - 1.568) / 0.022) ** 2)
    ) * front
    blend = np.clip(cheeks * 0.24, 0, 0.34)[:, :, None]
    rgb = rgb * (1 - blend) + np.array([0.37, 0.10, 0.045], dtype=np.float32) * blend
    # Soft, irregular sun freckles concentrate across nose and cheekbones.
    # Cell jitter and Gaussian edges avoid the old square, dark pepper pattern.
    gx = np.floor(x * 460)
    gz = np.floor(z * 460)
    rand = np.mod(np.sin(gx * 127.1 + gz * 311.7) * 43758.5453, 1)
    rand2 = np.mod(np.sin(gx * 269.5 + gz * 183.3) * 21111.17, 1)
    fx = np.mod(x * 460, 1) - (0.20 + 0.60 * rand)
    fz = np.mod(z * 460, 1) - (0.20 + 0.60 * rand2)
    radius = 0.18 + 0.24 * rand2
    dots = np.exp(-3 * ((fx / radius) ** 2 + (fz / radius) ** 2)) * (rand > 0.67)
    distribution = np.exp(-(((z - 1.568) / 0.039) ** 2)) * np.clip(1 - (abs(x) / 0.09) ** 4, 0, 1)
    strength = dots * distribution * front * (0.12 + 0.34 * rand2)
    rgb = (
        rgb * (1 - strength[:, :, None])
        + np.array([0.065, 0.026, 0.012], dtype=np.float32) * strength[:, :, None]
    )
    mole = np.exp(-(((x + 0.052) / 0.0012) ** 2) - ((z - 1.517) / 0.0012) ** 2) * front * 0.5
    rgb = (
        rgb * (1 - mole[:, :, None])
        + np.array([0.055, 0.018, 0.007], dtype=np.float32) * mole[:, :, None]
    )
    color_map = save_map(tex / "dora-skin-albedo-4k.jpg", rgb, True)
    del rgb, pixels, gx, gz, rand, rand2, fx, fz, dots, strength, mole

    rng = np.random.default_rng(1681)
    # Pore cavities are in the normal map only, over the photograph's fine detail.
    seed = np.uint8((rng.random((size, size), dtype=np.float32) > 0.975) * 255)
    pits = (
        np.asarray(Image.fromarray(seed).filter(ImageFilter.GaussianBlur(0.65)), dtype=np.float32)
        / 255
    )
    photo = np.asarray(source.convert("L"), dtype=np.float32) / 255
    blurred = (
        np.asarray(source.convert("L").filter(ImageFilter.GaussianBlur(2)), dtype=np.float32) / 255
    )
    relief = 0.5 + 0.30 * (photo - blurred) - 0.34 * pits
    # Shallow forehead and smile creases, localized in physical face coordinates.
    creases = np.zeros((size, size), dtype=np.float32)
    for level in [1.614, 1.624, 1.634]:
        line = level + 0.0015 * np.cos(x * 45)
        creases += np.exp(-(((z - line) / 0.00024) ** 2)) * np.exp(-((x / 0.054) ** 6))
    for k in range(3):
        dx = abs(x) - 0.052
        line = 1.574 - 0.003 * k + dx * (0.20 - k * 0.20)
        creases += (
            0.55 * np.exp(-(((z - line) / 0.00022) ** 2)) * np.exp(-(((dx - 0.008) / 0.012) ** 4))
        )
    relief -= 0.065 * creases * front
    # Subtle pore scale changes across the T-zone; no painted lighting.
    nose = np.exp(-((x / 0.021) ** 2) - ((z - 1.561) / 0.023) ** 2) * front
    forehead = np.exp(-((x / 0.055) ** 4) - ((z - 1.623) / 0.027) ** 2) * front
    lips = np.exp(-((x / 0.029) ** 4) - ((z - 1.524) / 0.009) ** 2) * front
    roughness = np.clip(
        0.62 + 0.10 * (blurred - 0.5) + 0.06 * pits - 0.14 * nose - 0.055 * forehead - 0.10 * lips,
        0.40,
        0.74,
    )
    rough_map = save_map(tex / "dora-skin-roughness-4k.png", roughness)
    # Positive tangent Y corresponds to increasing V, upwards in the stored image.
    dy, dx = np.gradient(relief)
    normal = np.stack([-dx * 2.5, dy * 2.5, np.ones_like(relief)], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    normal_map = save_map(tex / "dora-skin-normal-4k.png", normal * 0.5 + 0.5)
    connect_pbr(material, color_map, normal_map, rough_map, 1, 0.65)
    print("DORA_SKIN_PBR", size, size, "albedo / pore normal / regional roughness", flush=True)
