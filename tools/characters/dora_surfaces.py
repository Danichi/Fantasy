"""Scanned CC0 cloth/leather PBR surfaces, with character-specific color and wear."""

import bpy
import numpy as np
from PIL import Image
from dora_skin import paint_skin


def load_map(path, noncolor=False):
    image = bpy.data.images.load(str(path), check_existing=True)
    image.colorspace_settings.name = "Non-Color" if noncolor else "sRGB"
    return image


def save_map(path, data, color=False):
    """Store numerical data linearly; albedo alone is encoded as sRGB."""
    data = np.asarray(data, dtype=np.float32)
    if color:
        data = np.where(
            data <= 0.0031308, data * 12.92, 1.055 * np.maximum(data, 0) ** (1 / 2.4) - 0.055
        )
    image = Image.fromarray(np.uint8(np.clip(data * 255 + 0.5, 0, 255)))
    if path.suffix == ".jpg":
        image.save(path, quality=95, subsampling=0)
    else:
        image.save(path)
    return load_map(path, not color)


def connect_pbr(mat, color, normal, roughness, repeat=1, normal_strength=0.7):
    """Use glTF-supported Mapping nodes, keeping all PBR channels aligned."""
    nt = mat.node_tree
    p = nt.nodes.get("Principled BSDF")
    uv = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.vector_type = "POINT"
    mapping.inputs["Scale"].default_value = (repeat, repeat, 1)
    nt.links.new(uv.outputs["UV"], mapping.inputs["Vector"])
    for image, socket in [(color, "Base Color"), (roughness, "Roughness"), (normal, "Normal")]:
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = image
        node.extension = "REPEAT"
        nt.links.new(mapping.outputs["Vector"], node.inputs["Vector"])
        if socket == "Normal":
            convert = nt.nodes.new("ShaderNodeNormalMap")
            convert.inputs["Strength"].default_value = normal_strength
            nt.links.new(node.outputs["Color"], convert.inputs["Color"])
            nt.links.new(convert.outputs["Normal"], p.inputs[socket])
        else:
            nt.links.new(node.outputs["Color"], p.inputs[socket])


def make_surfaces(src, tex, image_texture, material):
    rng = np.random.default_rng(731)
    n = 2048
    u, v = np.meshgrid(np.arange(n, dtype=np.float32) / n, 1 - np.arange(n, dtype=np.float32) / n)
    sources = {}
    # Originals remain unmodified, including 16-bit linear roughness data.
    for kind, asset in [
        ("linen", "rough_linen"),
        ("wool", "poly_wool_herringbone"),
        ("leather", "brown_leather"),
    ]:
        root = src / "materials"
        albedo = (
            np.asarray(
                Image.open(root / (asset + "-Diffuse.jpg")).convert("RGB").resize((n, n)),
                dtype=np.float32,
            )
            / 255
        )
        linear = np.where(albedo <= 0.04045, albedo / 12.92, ((albedo + 0.055) / 1.055) ** 2.4)
        luminance = linear @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
        variation = np.clip(luminance / max(float(np.median(luminance)), 0.01), 0.22, 1.8)
        normal = (
            np.asarray(
                Image.open(root / (asset + "-nor_gl.png")).convert("RGB").resize((n, n)),
                dtype=np.float32,
            )
            / 255
        )
        source_rough = Image.open(root / (asset + "-Rough.png"))
        denominator = 65535 if source_rough.mode.startswith("I") else 255
        rough = np.asarray(source_rough.resize((n, n)), dtype=np.float32) / denominator
        rough = np.clip(
            (0.28 + 0.46 * rough) if kind == "leather" else (0.58 + 0.35 * rough), 0.28, 0.95
        )
        sources[kind] = (
            variation,
            save_map(tex / (asset + "-normal.png"), normal),
            save_map(tex / (asset + "-roughness.png"), rough),
        )

    def textured(name, color, kind="wool", repeat=1.8):
        variation, normal, roughness = sources[kind]
        base = variation[:, :, None] * np.asarray(color, dtype=np.float32)
        # Local apron work marks: brushed flour, damp hem grime and worn edges.
        # These masks live in the garment's unique UVs, not in a repeated tile.
        if name.startswith("Flour"):
            flour = np.zeros((n, n), dtype=np.float32)
            for i in range(22):
                cx, cy = rng.uniform(0.16, 0.84), rng.uniform(0.25, 0.78)
                sx, sy = rng.uniform(0.012, 0.045), rng.uniform(0.025, 0.09)
                flour += np.exp(-(((u - cx) / sx) ** 2) - ((v - cy) / sy) ** 2) * rng.uniform(
                    0.04, 0.16
                )
            flour = np.clip(flour, 0, 0.35)
            base = (
                base * (1 - flour[:, :, None])
                + np.array([0.70, 0.65, 0.52], dtype=np.float32) * flour[:, :, None]
            )
            hem = np.exp(-(((v - 0.04) / 0.12) ** 2)) * (0.5 + 0.5 * np.sin(u * 19 + v * 4) ** 2)
            edge = np.exp(-(((np.minimum(u, 1 - u)) / 0.015) ** 2))
            base *= (1 - 0.24 * hem + 0.08 * edge)[:, :, None]
        if kind == "leather":
            wear = np.exp(-(((np.minimum.reduce([u, 1 - u, v, 1 - v])) / 0.025) ** 2))
            base *= (1 + 0.24 * wear)[:, :, None]
        key = name.split(" •")[0].replace(" ", "-").lower()
        color_map = save_map(tex / (key + "-albedo.jpg"), base, True)
        m = material(name, color, 0.8)
        p = m.node_tree.nodes.get("Principled BSDF")
        p.inputs["Sheen Weight"].default_value = 0
        p.inputs["Specular IOR Level"].default_value = 0.24
        connect_pbr(m, color_map, normal, roughness, repeat, 0.5 if kind == "leather" else 0.8)
        return m

    skin = material("Dora • sun-weathered complexion", (0.5, 0.25, 0.14), 0.6)
    p = skin.node_tree.nodes.get("Principled BSDF")
    p.inputs["Subsurface Weight"].default_value = 0.08
    p.inputs["Subsurface Radius"].default_value = (0.7, 0.3, 0.17)
    p.inputs["Specular IOR Level"].default_value = 0.28
    return dict(
        skin=skin,
        linen=textured("Ivory gathered linen • blouse", (0.52, 0.44, 0.32), "linen", 3.5),
        apronmat=textured("Flour marked flax • apron", (0.34, 0.27, 0.18), "linen", 1),
        green=textured("Olive gathered wool • skirt", (0.034, 0.042, 0.020), "wool", 2.6),
        bodice=textured("Deep petrol teal • bodice", (0.016, 0.039, 0.036), "wool", 1.6),
        leather=textured("Worn walnut hide • leather", (0.065, 0.027, 0.012), "leather", 1.2),
        rust=textured("Terracotta wool • scarf", (0.115, 0.033, 0.017), "wool", 1.6),
        underskirt=textured("Russet wool • underskirt", (0.074, 0.026, 0.013), "wool", 2.4),
        cloakmat=textured("Brown olive wool • mantle", (0.045, 0.039, 0.023), "wool", 1.5),
        patchmat=textured("Old russet patch • apron repair", (0.075, 0.039, 0.025), "linen", 0.7),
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
