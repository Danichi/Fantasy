# Fantasy 3D skills

Project-scoped skills for the character and world asset workflow. Original
instructions, scripts and licenses are retained under `skills/`.
`skills.lock.json` records upstream commits and file checksums. Review upstream
changes before updating; these copies do not update themselves.

| Skill | Use |
| --- | --- |
| [blender-image-to-3d](skills/blender-image-to-3d/SKILL.md) | Reference measurements, modelling stages, material/bake review, rigging and game export. |
| [blender-modeler](skills/blender-modeler/SKILL.md) | Targeted geometry work and measured, multi-view refinement. |
| [blender-skill](skills/blender-skill/SKILL.md) | Headless inspection, rendering, baking, conversion and optimization. |
| [huggingface-spaces](skills/huggingface-spaces/SKILL.md) | Hosted generation apps and remote GPU access. |
| [huggingface-zerogpu](skills/huggingface-zerogpu/SKILL.md) | ZeroGPU compatibility, allocation and quotas. |
| [huggingface-gradio](skills/huggingface-gradio/SKILL.md) | Interfaces and API calls for hosted models. |

## Workflow in this workspace

Blender 4.3.2 is available at `/usr/bin/blender`. Use Cycles on the CPU for
headless renders. The installed Blender build has no OpenImageDenoise support.
The headless skill has a small local `--no-denoise` option; the exact change is
recorded in [the compatibility patch](patches/blender-skill-no-denoise.patch)
and the lock file's `localPatch.installedOverrides`. Other upstream files are
unchanged. Example from the repository root:

```sh
python .agents/skills/blender-skill/scripts/info.py /path/to/model.glb --skip-uv-overlap-check --json
python .agents/skills/blender-skill/scripts/render.py /path/to/model.glb -o /tmp/model-preview.png --cycles --no-denoise --light studio --fast
```

The UV overlap check is quadratic; skip that scan for large assets while
retaining the other topology, UV and material checks. Approximate intersection
findings require visual review. Do not automatically weld or recalculate normals
on the approved character to silence warnings.

Keep Dora's art approval model separate from runtime NPCs. Use her existing
builder and source as the starting point; reference comparisons must use the
actual supplied concept, with unseen surfaces documented as inferred. Production
retopology, rigging, LODs and cast rollout remain separate work after art approval.
The user's instructions and existing authorization take precedence over generic
permission prompts in upstream skills.

## Hugging Face CLI

The CLI and Pillow are installed in the isolated environment at
`/workspace/work/3d-skill-tools/.venv`. No model weights, GPU instance or paid
service was installed or activated. The account check returned **not logged in**.
When hosted generation is needed, use browser login with a private workspace
credential directory; never put credentials in this repository or in chat:

```sh
HF_HOME=/workspace/work/3d-skill-tools/hf-home /workspace/work/3d-skill-tools/.venv/bin/hf auth login
HF_HOME=/workspace/work/3d-skill-tools/hf-home /workspace/work/3d-skill-tools/.venv/bin/hf auth whoami
```

To recreate that environment, use `uv venv` and install the pinned packages from
`tool-requirements.txt` with `uv pip install --python <venv>/bin/python -r`.
Use a cache directory under `/workspace/work` or `/tmp` if the home directory is
read-only. Check current account access and free GPU quotas before generation.
Paid services require explicit user authorization.

## Installation verification

- Blender Modeler's basic geometry tests and setup tests passed.
- Game Skills inspected all 425 mesh objects in Dora's source: zero hard failures,
  with 504 cleanup warnings retained in the audit summary. This does not certify
  the dense, unrigged study as a production NPC.
- The headless inspector loaded the portable GLB and checked geometry, textures
  and materials; the quadratic UV overlap scan was explicitly skipped.
- A CPU Cycles render verifies the patched render path on the actual asset.

See [Dora's skill audit](../docs/art-bible/progress/dora/skill-audit.json) and
[CPU render](../docs/art-bible/progress/dora/skill-preview.png).
