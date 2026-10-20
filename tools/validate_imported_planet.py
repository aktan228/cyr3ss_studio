"""Check the imported web model without Blender or additional dependencies."""
import json
import struct
from pathlib import Path

root = Path(__file__).resolve().parents[1]
path = root / 'public/models/planet-imported.glb'
data = path.read_bytes()
magic, version, length = struct.unpack_from('<4sII', data)
assert magic == b'glTF' and version == 2 and length == len(data)
json_length, chunk_type = struct.unpack_from('<II', data, 12)
assert chunk_type == 0x4e4f534a
gltf = json.loads(data[20:20 + json_length])
assert all('uri' not in item for item in gltf['buffers'])
assert all('bufferView' in item and 'uri' not in item for item in gltf['images'])
assert len(gltf['meshes']) == 3
assert {node.get('name') for node in gltf['nodes']} >= {
    'Imported_Planet', 'Imported_Orbital_Rings', 'Imported_Orbital_Debris'
}
triangles = 0
primitives = 0
for mesh in gltf['meshes']:
    for primitive in mesh['primitives']:
        primitives += 1
        assert primitive.get('mode', 4) == 4
        assert 'POSITION' in primitive['attributes'] and 'NORMAL' in primitive['attributes']
        triangles += gltf['accessors'][primitive['indices']]['count'] // 3
assert primitives == 3 and triangles == 172612
assert any('COLOR_0' in p['attributes'] for m in gltf['meshes'] for p in m['primitives'])
assert len(gltf['images']) == 3
assert any('normalTexture' in m and 'emissiveTexture' in m for m in gltf['materials'])
print(json.dumps({'bytes':len(data),'triangles':triangles,'primitives':primitives,'embeddedImages':len(gltf['images'])}))
