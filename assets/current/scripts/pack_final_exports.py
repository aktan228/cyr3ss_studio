import json,struct
from pathlib import Path
base=Path(__file__).resolve().parents[2]
out=base/'design'/'planets-v2-20261001-231603'
report=json.loads((out/'verified.json').read_text())
final=json.loads((out/'final-exports.json').read_text())
report['assets']=final['assets'];report['fragmentCount']=final['fragmentCount']
text=(Path(__file__).parent/'refine_planets_socket.py').read_text()
pack=text[text.index('# Package PNG texture images'):text.index('print(json.dumps(report,indent=2)')]
pack=pack.replace('path.write_bytes(result)',"path=path.with_name(path.stem+'.packed.glb');asset['path']=str(path);path.write_bytes(result)")
exec(pack,globals())
print(json.dumps(report,indent=2))
