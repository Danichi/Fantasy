"""Real colour/normal/roughness maps for the reference-led Dora study."""

import bpy
import numpy as np
from PIL import Image


def make_surfaces(src, tex, image_texture, material):
    rng = np.random.default_rng(731)
    n = 1024
    u, v = np.meshgrid(np.arange(n) / n, np.arange(n) / n)
    coarse = (
        np.asarray(
            Image.fromarray(np.uint8(rng.random((40, 40)) * 255)).resize(
                (n, n), Image.Resampling.BICUBIC
            )
        )
        / 255
    )
    fiber = np.sin(u * 2 * np.pi * 384) * np.sin(v * 2 * np.pi * 384) * 0.5 + 0.5
    noise = rng.random((n, n))

    def textured(name, color, kind="wool", repeat=6):
        if kind == "leather":
            h = 0.7 * noise + 0.3 * coarse
            variation = 0.75 + 0.18 * coarse + 0.07 * noise
            rough = 0.56 + 0.22 * coarse
        elif kind == "linen":
            h = 0.65 * fiber + 0.2 * noise + 0.15 * coarse
            variation = 0.74 + 0.12 * fiber + 0.11 * coarse + 0.03 * noise
            rough = 0.8 + 0.15 * noise
        elif kind == "hair":
            h = (
                0.5
                + 0.3 * np.sin(u * 2 * np.pi * 310 + 0.5 * np.sin(v * 17))
                + 0.13 * np.sin(u * 2 * np.pi * 467 + v * 5)
            )
            variation = 0.55 + 0.35 * h + 0.10 * coarse
            rough = 0.62 + 0.18 * coarse
        else:
            h = 0.4 * fiber + 0.35 * noise + 0.25 * coarse
            variation = 0.66 + 0.17 * coarse + 0.12 * fiber + 0.05 * noise
            rough = 0.84 + 0.13 * noise
        m = material(name, color, 0.7)
        nt = m.node_tree
        p = nt.nodes.get("Principled BSDF")
        # Blender 4.3's glTF sheen export does not retain this weight reliably.
        # Keep fabric matte in both renderers; weave normals supply the detail.
        p.inputs["Sheen Weight"].default_value = 0
        p.inputs["Specular IOR Level"].default_value = 0.18 if kind == "hair" else 0.28
        coord = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeVectorMath")
        mapping.operation = "SCALE"
        mapping.inputs[3].default_value = repeat
        nt.links.new(coord.outputs["UV"], mapping.inputs[0])
        base = np.concatenate(
            [variation[:, :, None] * np.array(color), np.ones((n, n, 1))], axis=2
        ).astype("float32")
        # A unique apron map has physical work marks, not a repeated dirt decal.
        if name.startswith("Flour"):
            dust = np.zeros((n, n))
            for i in range(75):
                cx, cy = rng.uniform(0.12, 0.88), rng.uniform(0.18, 0.88)
                rad = rng.uniform(0.006, 0.035)
                dust += np.exp(-((u - cx) ** 2 + (v - cy) ** 2) / (rad * rad)) * rng.uniform(
                    0.05, 0.30
                )
            dust = np.clip(dust * (0.5 + 0.5 * noise), 0, 0.65)
            base[:, :, :3] = (
                base[:, :, :3] * (1 - dust[:, :, None])
                + np.array([0.78, 0.73, 0.61]) * dust[:, :, None]
            )
            base[:, :, :3] *= (0.9 + 0.1 * np.sin(u * 7 + v * 5) ** 2)[:, :, None]
        key = name.split(" •")[0].replace(" ", "-").lower()
        img = image_texture(name + " colour", base.ravel(), n, tex / (key + "-color.png"))
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        nt.links.new(mapping.outputs[0], node.inputs["Vector"])
        nt.links.new(node.outputs[0], p.inputs["Base Color"])
        normal = np.ones((n, n, 4), dtype=np.float32)
        normal[:, :, 0] = 0.5 - np.gradient(h, axis=1) * 0.28
        normal[:, :, 1] = 0.5 - np.gradient(h, axis=0) * 0.28
        normal[:, :, 2] = 1
        img = image_texture(name + " normal", normal.ravel(), n, tex / (key + "-normal.png"), True)
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        nt.links.new(mapping.outputs[0], node.inputs["Vector"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.35 if kind == "hair" else 0.32
        nt.links.new(node.outputs[0], nm.inputs["Color"])
        nt.links.new(nm.outputs[0], p.inputs["Normal"])
        rgba = np.stack([rough, rough, rough, np.ones((n, n))], axis=2).astype("float32")
        img = image_texture(name + " roughness", rgba.ravel(), n, tex / (key + "-rough.png"), True)
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        nt.links.new(mapping.outputs[0], node.inputs["Vector"])
        nt.links.new(node.outputs[0], p.inputs["Roughness"])
        return m

    skin = material("Dora • sun-weathered complexion", (0.5, 0.25, 0.14), 0.63)
    p = skin.node_tree.nodes.get("Principled BSDF")
    p.inputs["Subsurface Weight"].default_value = 0.07
    p.inputs["Subsurface Radius"].default_value = (0.7, 0.3, 0.17)
    p.inputs["Specular IOR Level"].default_value = 0.28
    node = skin.node_tree.nodes.new("ShaderNodeTexImage")
    node.name = "Complexion"
    node.image = bpy.data.images.load(str(src / "skin.png"))
    skin.node_tree.links.new(node.outputs[0], p.inputs["Base Color"])
    return dict(
        skin=skin,
        linen=textured("Ivory gathered linen • blouse", (0.52, 0.44, 0.32), "linen", 9),
        apronmat=textured("Flour marked flax • apron", (0.34, 0.27, 0.18), "linen", 1),
        green=textured("Olive gathered wool • skirt", (0.034, 0.042, 0.020), "wool", 7),
        bodice=textured("Deep petrol teal • bodice", (0.016, 0.039, 0.036), "wool", 7),
        leather=textured("Worn walnut hide • leather", (0.065, 0.027, 0.012), "leather", 3),
        rust=textured("Terracotta wool • scarf", (0.115, 0.033, 0.017), "wool", 7),
        underskirt=textured("Russet wool • underskirt", (0.074, 0.026, 0.013), "wool", 6),
        cloakmat=textured("Brown olive wool • mantle", (0.045, 0.039, 0.023), "wool", 6),
        patchmat=textured("Old russet patch • apron repair", (0.075, 0.039, 0.025), "linen", 3),
        hairmats=[
            material("Natural brown brow hair " + str(i), color, 0.78)
            for i, color in enumerate(
                [
                    (0.025, 0.011, 0.004),
                    (0.030, 0.013, 0.005),
                    (0.033, 0.015, 0.006),
                    (0.022, 0.010, 0.004),
                ]
            )
        ],
        thread=material("Unbleached flax stitching", (0.29, 0.20, 0.10), 0.88),
        brass=material("Aged brass • warm worn edges", (0.29, 0.16, 0.045), 0.5, 0.8),
        darkmetal=material("Granary key iron", (0.055, 0.047, 0.038), 0.48, 0.85),
    )


def paint_skin(src, tex, vertices, faces, uvs):
    """Paint in anatomical UV space; the face geometry and colour remain separate."""
    pixels = np.asarray(Image.open(src / "skin.png").convert("RGB")).astype(np.float32) / 255
    size = pixels.shape[0]
    # Preserve pores and folds in the licensed base while giving all exposed skin
    # the reference's warmer, outdoor complexion.
    linear = np.where(pixels <= 0.04045, pixels / 12.92, ((pixels + 0.055) / 1.055) ** 2.4)
    linear *= np.array([0.72, 0.52, 0.36], dtype=np.float32)
    rgb = np.where(
        linear <= 0.0031308, linear * 12.92, 1.055 * np.maximum(linear, 0) ** (1 / 2.4) - 0.055
    )
    pos = np.zeros((size, size, 3), dtype=np.float32)
    valid = np.zeros((size, size), dtype=bool)
    for face, tf in faces:
        if vertices[face, 2].mean() < 1.46:
            continue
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
    rgb = rgb * (1 - blend) + np.array([0.64, 0.27, 0.17]) * blend
    gx = np.floor(x * 700)
    gz = np.floor(z * 700)
    rand = np.mod(np.sin(gx * 127.1 + gz * 311.7) * 43758.5453, 1)
    rand2 = np.mod(np.sin(gx * 269.5 + gz * 183.3) * 21111.17, 1)
    fx = np.mod(x * 700, 1) - (0.25 + 0.5 * rand)
    fz = np.mod(z * 700, 1) - (0.25 + 0.5 * rand2)
    freckles = (
        (fx * fx + fz * fz < (0.16 + 0.24 * rand2) ** 2)
        & (rand > 0.68)
        & front
        & (abs(x) < 0.084)
        & (z > 1.54)
        & (z < 1.645)
    )
    strength = freckles.astype(float) * (0.25 + 0.30 * rand2)
    rgb = rgb * (1 - strength[:, :, None]) + np.array([0.31, 0.13, 0.06]) * strength[:, :, None]
    mole = np.exp(-(((x + 0.052) / 0.0012) ** 2) - ((z - 1.517) / 0.0012) ** 2) * front * 0.65
    rgb = rgb * (1 - mole[:, :, None]) + np.array([0.22, 0.11, 0.055]) * mole[:, :, None]
    path = tex / "dora-weathered-skin.png"
    Image.fromarray(np.uint8(np.clip(rgb * 255, 0, 255))).save(path)
    return bpy.data.images.load(str(path), check_existing=False)
