"""Validate packaged home-planet geometry and embedded image references."""
import json, struct, sys
from pathlib import Path

path = Path(sys.argv[1])
data = path.read_bytes()
magic, version, length = struct.unpack_from('<III', data)
assert (magic, version, length) == (0x46546C67, 2, len(data))
jl, kind = struct.unpack_from('<II', data, 12)
assert kind == 0x4E4F534A
g = json.loads(data[20:20+jl])
bl, kind = struct.unpack_from('<II', data, 20+jl)
assert kind == 0x004E4942
binary = data[28+jl:]
assert len(binary) == bl
assert g['buffers'][0]['byteLength'] <= bl
assert len(g['scenes']) == 1
assert len(g['meshes']) == 3, 'Only terrain and two logo meshes should be exported'
triangles = 0
for mesh in g['meshes']:
    for p in mesh['primitives']:
        assert p.get('mode', 4) == 4
        assert {'POSITION', 'NORMAL'} <= p['attributes'].keys()
        ac = g['accessors'][p['indices']]
        triangles += ac['count']//3
        pos = g['accessors'][p['attributes']['POSITION']]
        view = g['bufferViews'][ac['bufferView']]
        offset = view.get('byteOffset', 0)+ac.get('byteOffset', 0)
        fmt, size = {5121:('B',1),5123:('H',2),5125:('I',4)}[ac['componentType']]
        assert max(x[0] for x in struct.iter_unpack('<'+fmt, binary[offset:offset+ac['count']*size])) < pos['count']
for view in g['bufferViews']:
    assert view.get('byteOffset',0)+view['byteLength'] <= g['buffers'][0]['byteLength']
dimensions = []
for im in g['images']:
    view = g['bufferViews'][im['bufferView']]
    offset = view.get('byteOffset',0)
    png = binary[offset:offset+view['byteLength']]
    assert png[:8] == b'\x89PNG\r\n\x1a\n'
    dimensions.append(struct.unpack_from('>II', png, 16))
assert dimensions == [(2048,1024)]*3
terrain = next(m for m in g['materials'] if m['name'].startswith('V3 stratified'))
assert terrain['normalTexture']['index'] < len(g['textures'])
for key in ('baseColorTexture','metallicRoughnessTexture'):
    assert terrain['pbrMetallicRoughness'][key]['index'] < len(g['textures'])
terrain_mesh = next(m for m in g['meshes'] if m['name'].startswith('V3 real'))
assert all('TEXCOORD_0' in p['attributes'] for p in terrain_mesh['primitives'])
print(json.dumps({'valid': True, 'file': str(path), 'bytes': len(data), 'meshes':len(g['meshes']), 'triangles':triangles, 'embeddedMapDimensions':dimensions}, indent=2))
