"""Resize/re-encode embedded GLB images; Blender may retain source PNG bytes."""
from pathlib import Path
from io import BytesIO
from PIL import Image
import json
import struct

root = Path(__file__).resolve().parents[1] / 'public/models/intro'
for path in sorted(root.glob('*.glb')):
    data = path.read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + size])
    binary = data[28 + size:]
    images = {image['bufferView']: image for image in doc.get('images', [])}
    packed = bytearray()
    for i, view in enumerate(doc['bufferViews']):
        chunk = binary[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']]
        if i in images:
            im = Image.open(BytesIO(chunk)).convert('RGB')
            limit = 2048 if path.stem == 'belt-planet' else 512 if path.stem == 'belt-rock' else 1024
            im.thumbnail((limit, limit), Image.Resampling.LANCZOS)
            out = BytesIO()
            im.save(out, format='JPEG', quality=90, optimize=True)
            chunk = out.getvalue()
            images[i]['mimeType'] = 'image/jpeg'
        packed.extend(b'\0' * (-len(packed) % 4))
        view['byteOffset'] = len(packed)
        view['byteLength'] = len(chunk)
        packed.extend(chunk)
    packed.extend(b'\0' * (-len(packed) % 4))
    doc['buffers'][0]['byteLength'] = len(packed)
    encoded = json.dumps(doc, separators=(',', ':')).encode()
    encoded += b' ' * (-len(encoded) % 4)
    result = struct.pack('<4sII', b'glTF', 2, 28 + len(encoded) + len(packed))
    result += struct.pack('<II', len(encoded), 0x4e4f534a) + encoded
    result += struct.pack('<II', len(packed), 0x004e4942) + packed
    path.write_bytes(result)
    print(path.name, len(data), '->', len(result))

manifest = json.loads((root / 'manifest.json').read_text())
for asset in manifest['assets']:
    asset['bytes'] = (root / asset['file']).stat().st_size
(root / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
