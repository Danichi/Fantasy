"""Authored static approval pose; no paid service or runtime rig dependency."""

import numpy as np
from mathutils import Vector


def arm_pose(vertices, groups):
    v = vertices.copy()

    def joint(name):
        ids = {i for f, uv in groups[name] for i in f}
        return Vector(vertices[list(ids)].mean(axis=0))

    for side, sign in [("l", 1), ("r", -1)]:
        shoulder = joint("joint-" + side + "-shoulder")
        elbow = joint("joint-" + side + "-elbow")
        wrist = joint("joint-" + side + "-hand")
        target_elbow = Vector((sign * 0.245, -0.012 if sign > 0 else 0.004, 1.11))
        target_wrist = Vector((0.242, -0.045, 0.875)) if sign > 0 else Vector((-0.17, -0.16, 1.045))
        upper = np.array(
            (elbow - shoulder).rotation_difference(target_elbow - shoulder).to_matrix()
        )
        lower = np.array(
            (wrist - elbow).rotation_difference(target_wrist - target_elbow).to_matrix()
        )
        x = vertices[:, 0] * sign
        mask = (x > 0.12) & (vertices[:, 2] > 0.78) & (vertices[:, 2] < 1.46)
        ids = np.where(mask)[0]
        p = vertices[ids]
        a = (p - np.array(shoulder)) @ upper.T + np.array(shoulder)
        b = (p - np.array(elbow)) @ lower.T + np.array(target_elbow)
        t = np.clip((p[:, 0] * sign - abs(elbow.x) + 0.032) / 0.064, 0, 1)
        t = t * t * (3 - 2 * t)
        posed = a * (1 - t[:, None]) + b * t[:, None]
        w = np.clip((p[:, 0] * sign - 0.12) / 0.07, 0, 1)
        w = w * w * (3 - 2 * w)
        v[ids] = p * (1 - w[:, None]) + posed * w[:, None]
    return v


def settle_pose(collection):
    """A small weight shift and head tilt, applied consistently to all layers."""
    import math

    for o in collection.objects:
        if o.type != "MESH":
            continue
        data = np.empty(len(o.data.vertices) * 3, dtype=np.float32)
        o.data.vertices.foreach_get("co", data)
        local = data.reshape(-1, 3).astype(float)
        m = np.array(o.matrix_world)
        world = local @ m[:3, :3].T + m[:3, 3]
        z = world[:, 2]
        world[:, 0] += 0.013 * np.sin(np.clip(z / 1.7, 0, 1) * math.pi * 1.15)
        weight = np.clip((z - 1.42) / 0.11, 0, 1)
        weight = weight * weight * (3 - 2 * weight)
        angle = weight * math.radians(-3)
        px, pz = world[:, 0].copy(), world[:, 2] - 1.42
        world[:, 0] = px * np.cos(angle) + pz * np.sin(angle)
        world[:, 2] = 1.42 - px * np.sin(angle) + pz * np.cos(angle)
        inv = np.linalg.inv(m)
        result = (world @ inv[:3, :3].T + inv[:3, 3]).astype(np.float32)
        o.data.vertices.foreach_set("co", result.ravel())
        o.data.update()
