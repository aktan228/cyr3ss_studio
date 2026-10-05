"""Send raw UTF-8 bpy code to the user's Blender socket server.

Uses only Python's standard library. No JSON-RPC, no scene deletion.
"""
import argparse
import datetime
import json
from pathlib import Path
import socket
import time

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8181)
    parser.add_argument('--wait', type=int, default=180)
    args = parser.parse_args()
    project = Path(__file__).resolve().parents[2]
    stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
    output = project / 'design' / ('blender-socket-' + stamp)
    public = project / 'public' / 'models' / ('socket-' + stamp)
    output.mkdir(parents=True, exist_ok=False)
    source = (Path(__file__).parent / 'build_assets.py').read_text(encoding='utf-8')
    source = source.replace(
        'BASE=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))',
        'BASE=' + repr(str(project)))
    source = source.replace("OUT=os.path.join(BASE,'design','blender-assets-v1')", 'OUT=' + repr(str(output)))
    source = source.replace("PUBLIC=os.path.join(BASE,'public','models','v1')", 'PUBLIC=' + repr(str(public)))
    source = source.replace(
        'bpy.ops.wm.read_factory_settings(use_empty=True)\nscene=bpy.context.scene',
        "scene=bpy.data.scenes.new('CYR3S / Socket " + stamp + "')\nbpy.context.window.scene=scene")
    # Keep rendering separate so the socket task does not block the UI for previews.
    source = source.replace(';bpy.ops.render.render(write_still=True)', '')
    source = source.replace("filepath=os.path.join(OUT,'CYR3S_assets_v1.blend'))",
                            "filepath=os.path.join(OUT,'CYR3S_assets_v1.blend'),copy=True)")
    if 'read_factory_settings' in source or 'open_mainfile' in source:
        raise RuntimeError('Unsafe scene reset in payload')
    source += "\nfor a in bpy.context.screen.areas:\n if a.type=='VIEW_3D':\n  a.spaces.active.region_3d.view_distance=35\n  a.spaces.active.region_3d.view_location=(15,0,0)\n"
    source += "\nwith open(os.path.join(OUT,'complete.json'),'w') as f:json.dump({'scene':scene.name,'blend':os.path.join(OUT,'CYR3S_assets_v1.blend'),'assets':stats,'originalFilePreserved':True},f,indent=2)\n"
    payload = "import traceback\ntry:\n" + '\n'.join(' '+line for line in source.splitlines())
    payload += "\nexcept Exception:\n with open(" + repr(str(output / 'error.txt')) + ", 'w') as f:f.write(traceback.format_exc())\n raise\n"
    (output / 'payload.py').write_text(payload, encoding='utf-8')
    print('Payload:', output / 'payload.py', flush=True)
    print('Bytes:', len(payload.encode('utf-8')), flush=True)
    with socket.create_connection((args.host, args.port), timeout=10) as connection:
        connection.settimeout(15)
        connection.sendall(payload.encode('utf-8'))
        # Server reads raw bytes; EOF marks the end without closing the reply stream.
        connection.shutdown(socket.SHUT_WR)
        try:
            reply = connection.recv(65536).decode('utf-8', errors='replace')
            print('Server reply:', reply, flush=True)
        except socket.timeout:
            print('No immediate reply; checking completion file.', flush=True)
    deadline = time.monotonic() + args.wait
    while time.monotonic() < deadline:
        if (output / 'error.txt').exists():
            raise RuntimeError((output / 'error.txt').read_text())
        if (output / 'complete.json').exists():
            report = json.loads((output / 'complete.json').read_text())
            for asset in report['assets']:
                path = public / (asset['asset'] + '.glb')
                with path.open('rb') as stream:
                    header = stream.read(12)
                if header[:4] != b'glTF' or int.from_bytes(header[8:12], 'little') != path.stat().st_size:
                    raise RuntimeError('Invalid GLB: ' + str(path))
            print(json.dumps(report, indent=2), flush=True)
            return
        time.sleep(1)
    raise TimeoutError('No verified completion yet. Check ' + str(output))

if __name__ == '__main__':
    main()
