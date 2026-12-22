import sys
from joints import *
at=lambda q:[round(float(v),4)+0. for v in (Q[q]-a_([0,G0,0]))*S]
L=["import { RigSpec } from '../kit/body';","","// The scanned wolf's skeleton, standing square: 36 joints, named as Old Greyjaw's","// simpler one is, plus what makes the difference in motion: a second joint in the","// loins and in the neck, shoulder blades, ear tips, a fifth tail joint. Written by","// tools/rig-wolf (the mesh is bound to these exact places: do not edit by hand).","// +Z forward, +X left, soles on y = 0, metres.","","export const SCAN_RIG = new RigSpec(["]
for q in NAMES: L.append(f"  {{ name: '{q}', "+(f"parent: '{PAR[q]}', " if PAR[q] else '')+f"at: [{', '.join(repr(v) for v in at(q))}] }},")
eye=[]
for p in ((-.19,.273,.924),(-.278,.273,.817)): v=(R_['head'].T@(a_(p)-M['head'])+Q['head']-a_([0,G0,0]))*S; eye.append([round(float(x),4) for x in v])
L+=["]);","","/** Where its eyes are (left, right), for the looks that light them. */",f"export const SCAN_EYES: [number, number, number][] = {eye};",""]; s='\n'.join(L).replace('36 joints',f'{len(NAMES)} joints'); open(sys.argv[1],'w').write(s); print(len(NAMES),eye)
