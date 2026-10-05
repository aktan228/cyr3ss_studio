"""Raw UTF-8 socket client; accepts OK only as receipt, polls real completion."""
import socket,time,json,datetime,struct
from pathlib import Path
base=Path(__file__).resolve().parents[2];stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
out=base/'design'/('mechanical-v2-'+stamp);out.mkdir()
public=base/'public'/'models'/('mechanical-v2-'+stamp);public.mkdir()
body='OUT='+repr(str(out))+'\nPUBLIC='+repr(str(public))+'\n'+(Path(__file__).parent/'mechanical_planet_v2.py').read_text(encoding='utf-8')
payload='import traceback\ntry:\n'+'\n'.join(' '+line for line in body.splitlines())+'\nexcept Exception:\n with open('+repr(str(out/'error.txt'))+',"w")as f:f.write(traceback.format_exc())\n raise\n'
(out/'payload.py').write_text(payload,encoding='utf-8');print('OUTPUT',out,flush=True)
with socket.create_connection(('127.0.0.1',8181),timeout=10)as s:
 s.sendall(payload.encode());s.shutdown(socket.SHUT_WR);s.settimeout(15)
 try:print(s.recv(1024).decode(),flush=True)
 except socket.timeout:pass
last='';deadline=time.monotonic()+900
while time.monotonic()<deadline:
 if (out/'error.txt').exists():raise RuntimeError((out/'error.txt').read_text())
 if (out/'complete.json').exists():break
 if (out/'progress.txt').exists():
  message=(out/'progress.txt').read_text()
  if message!=last:print(message,flush=True);last=message
 time.sleep(2)
else:raise TimeoutError(str(out))
report=json.loads((out/'complete.json').read_text());data=Path(report['glb']).read_bytes()
assert struct.unpack_from('<III',data)==(0x46546c67,2,len(data))
jl=struct.unpack_from('<I',data,12)[0];g=json.loads(data[20:20+jl])
assert len(g['scenes'])==1 and len(g['meshes'])==report['meshes']
assert not any('dish' in n.get('name','').lower() for n in g['nodes'])
assert sum(g['accessors'][p['indices']]['count']//3 for m in g['meshes'] for p in m['primitives'])==report['triangles']
report['bytes']=len(data);report['exportVerified']=True
(out/'verified.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2),flush=True)
