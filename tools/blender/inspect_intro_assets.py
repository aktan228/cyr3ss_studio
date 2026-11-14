"""Read downloaded scenes in a separate Blender process without saving them."""
import bpy
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
result = []
for path in sorted((root / 'assets/downloads').rglob('*.blend')):
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    scene = {'file': str(path.relative_to(root)), 'objects': [], 'images': []}
    for obj in bpy.data.objects:
        item = {'name': obj.name, 'type': obj.type, 'location': list(obj.location),
                'scale': list(obj.scale), 'dimensions': list(obj.dimensions),
                'modifiers': [{'name': m.name, 'type': m.type} for m in obj.modifiers]}
        if obj.type == 'MESH':
            item.update(vertices=len(obj.data.vertices), polygons=len(obj.data.polygons),
                        materials=[m.name if m else None for m in obj.data.materials],
                        uv=[uv.name for uv in obj.data.uv_layers])
        scene['objects'].append(item)
    for image in bpy.data.images:
        scene['images'].append({'name': image.name, 'path': image.filepath,
                                'size': list(image.size), 'packed': bool(image.packed_file)})
    result.append(scene)
out = root / 'assets/downloads/blender-inspection.json'
out.write_text(json.dumps(result, indent=2), encoding='utf-8')
print('INSPECTION_SAVED', out, flush=True)
