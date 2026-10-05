"""Send the home-planet payload to Blender and package PBR images into GLB."""
import socket,time,json,struct,datetime
from pathlib import Path
base=Path(__file__).resolve().parents[2]
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
out=base/'design'/('home-ridges-v3-'+stamp);out.mkdir()
public=base/'public'/'models'/('home-ridges-v3-'+stamp);public.mkdir()
body=(Path(__file__).parent/'home_planet_ridges.py').read_text(encoding='utf-8')
body='OUT='+repr(str(out))+'\nPUBLIC='+repr(str(public))+'\n'+body
payload='import traceback\ntry:\n'+'\n'.join(' '+line for line in body.splitlines())+'\nexcept Exception:\n with open('+repr(str(out/'error.txt'))+',"w")as f:f.write(traceback.format_exc())\n raise\n'
(out/'payload.py').write_text(payload,encoding='utf-8')
print('OUTPUT',out,flush=True)
with socket.create_connection(('127.0.0.1',8181),timeout=10)as connection:
 connection.sendall(payload.encode());connection.shutdown(socket.SHUT_WR);connection.settimeout(15)
 try:print('SERVER',connection.recv(65536).decode(),flush=True)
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
report=json.loads((out/'complete.json').read_text());data=Path(report['geometry']).read_bytes();jl=struct.unpack_from('<I',data,12)[0];g=json.loads(data[20:20+jl]);bl=struct.unpack_from('<I',data,20+jl)[0];binary=bytearray(data[28+jl:28+jl+bl])
g.setdefault('images',[]);g.setdefault('textures',[]);g.setdefault('bufferViews',[])
material=next(m for m in g['materials']if m['name']==report['material'])
for role,path in report['maps'].items():
 png=Path(path).read_bytes();binary.extend(b'\0'*((-len(binary))%4));offset=len(binary);binary.extend(png)
 vi=len(g['bufferViews']);g['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(png)})
 ii=len(g['images']);g['images'].append({'bufferView':vi,'mimeType':'image/png','name':Path(path).stem})
 ti=len(g['textures']);g['textures'].append({'source':ii})
 if role=='normal':material['normalTexture']={'index':ti}
 elif role=='color':material.setdefault('pbrMetallicRoughness',{})['baseColorTexture']={'index':ti};material['pbrMetallicRoughness']['baseColorFactor']=[1,1,1,1]
 else:material.setdefault('pbrMetallicRoughness',{})['metallicRoughnessTexture']={'index':ti};material['pbrMetallicRoughness']['roughnessFactor']=1
g['buffers'][0]['byteLength']=len(binary);binary.extend(b'\0'*((-len(binary))%4));j=json.dumps(g,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
packed=struct.pack('<III',0x46546c67,2,28+len(j)+len(binary))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(binary),0x004e4942)+binary
dest=public/'Home_Planet_Ridges_V3.glb';dest.write_bytes(packed);report['packedGlb']=str(dest);report['bytes']=len(packed);report['embeddedImages']=len(g['images'])
(out/'verified.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2),flush=True)
