"""Run blender -b --factory-startup -P tools/saddlery.py in the project root."""
import bpy, bmesh, os, math, random
from mathutils import Vector
from math import sin, cos, pi, exp
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath("public/assets/animals/horse.glb"))
o=bpy.data.objects['Horse']
arm=o.parent
for track in list(arm.animation_data.nla_tracks):
    if track.name!='Walk':
        arm.animation_data.nla_tracks.remove(track)
arm.animation_data.action=None
for act in list(bpy.data.actions):
    if not act.name.startswith('Walk'): bpy.data.actions.remove(act)
arm.data.pose_position='REST'
bpy.context.view_layer.objects.active=o
bm=bmesh.new()
bm.from_mesh(o.data)
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0000005)
bm.to_mesh(o.data)
bm.free()
# Work in metres, with positive z pointing along the shafts, y up.
for v in o.data.vertices:
    x,y,z=v.co*40
    y,z=-y,-z
    def muscle(yy,zz,w,d): return exp(-((y-yy)/w)**2-((z-zz)/d)**2)
    breast=muscle(1.05,.52,.39,.25)
    haunch=muscle(1.12,-.46,.4,.34)
    v.co.x*=1.12+.16*breast+.18*haunch+.06*muscle(.33,.57,.32,.18)
    v.co.y-=(.06*haunch+.05*breast+.04*muscle(1.32,-.22,.17,.44))/40
    if y<.81:
        v.co.x=(.175 if x>0 else -.175)/40+(x-(.175 if x>0 else -.175))*1.29/40
    v.co.z*=1.069
for p in o.data.polygons:p.use_smooth=True
mod=o.modifiers.new('Smooth draft anatomy','SUBSURF')
mod.levels=mod.render_levels=1
bpy.ops.object.modifier_move_to_index(modifier=mod.name,index=0)
bpy.ops.object.modifier_apply(modifier=mod.name)
# Sweep closed straps, brass fittings and tapered strands directly into bone space.
points=[];faces=[];weights=[];ids=[]
def rope(path,r,mat=0,bone='Torso3',sides=7):
    path=list(map(Vector,path))
    offset=len(points)
    up=Vector((1,0,0))
    for i,p in enumerate(path):
        t=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        if abs(t.dot(up))>.96:up=Vector((0,1,0))
        a=t.cross(up).normalized()
        up=a.cross(t).normalized()
        for j in range(sides):
            ang=2*pi*j/sides
            rad=r if isinstance(r,float) else r[i]
            v=p+rad*(a*sin(ang)+up*cos(ang))
            points.append((v.x/40,-v.y/40,-v.z/40));weights.append(bone)
            if i:
                k=offset+i*sides+j
                nxt=offset+i*sides+(j+1)%sides
                faces.append((k-sides,nxt-sides,nxt,k));ids.append(mat)
def band(y,z,w,h,tilt,r,mat,bone):
    rope([(w*sin(a*pi/12),y+h*cos(a*pi/12),z+tilt*cos(a*pi/12)) for a in range(25)],r,mat,bone)
def ring(x,y,z,r,bone):
    rope([(x,y+r*sin(a*pi/8),z+r*cos(a*pi/8)) for a in range(17)],.006,1,bone,5)
# Hames, padded collar, belly cinch, browband and noseband.
for off in [-.025,.023]:
    band(1.205,.622+off,.339,.368,-.125,.047,0,'Torso3')
band(1.215,.687,.339,.371,-.124,.017,1,'Torso3')
for off in [-.016,.016]:band(1.09,.139+off,.302,.308,-.029,.023,0,'Torso2')
band(1.474,1.367,.104,.073,.059,.017,0,'Head')
band(1.687,1.181,.123,.081,.079,.015,0,'Head')
band(1.68,1.174,.125,.082,.08,.005,1,'Head')
for s in [-1,1]:
    rope([(s*.107,1.74,1.071),(s*.151,1.649,1.203),(s*.131,1.54,1.291),(s*.12,1.458,1.389)],.014,0,'Head')
    ring(s*.135,1.46,1.373,.043,'Head')
    ring(s*.144,1.667,1.181,.028,'Head')
    rope([(s*.135,1.46,1.37),(s*.23,1.408,1.033),(s*.366,1.379,.64)],.009,0,'Neck1')
    rope([(s*.368,1.101,.715),(s*.362,1.04,.225),(s*.338,.971,-.29),(s*.302,.99,-.67),(s*.143,1,-.813),(0,1.02,-.839)],.025,0,'Torso')
    for y,z,x in [(1.119,.706,.382),(1.026,.146,.367),(.996,-.421,.344)]:
        ring(s*x,y,z,.058,'Torso')
    for j in range(7):
        t=j/7
        ring(s*(.365+.019*sin(t*3)),1.052+t*.36,.716-.139*t,.009,'Torso3')
    rope([(s*.325,1.08,-.45),(s*.273,1.311,-.405),(s*.12,1.421,-.42),(0,1.43,-.42)],.019,0,'Back')
random.seed(36)
for i in range(48):
    t=random.random();s=random.choice([-1,1]);z=.43+t*.651;y=1.421+.394*t
    rope([(s*.02,y,z),(s*.094,y+.052,z-.076),(s*(.16+.045*random.random()),y-.04,z-.132),(s*(.203+.045*random.random()),y-.12-random.random()*.13,z-.18)], [.015,.025,.017,.001],2,'Neck2' if t>.45 else 'Neck1',4)
for i in range(34):
    x=random.uniform(-.084,.084)
    rope([(x*.45,1.31,-.71),(x,1.28,-.866),(x*1.26,.95,-.96),(x,.65,-.985),(x*1.8,.31+random.random()*.23,-1.06)], [.022,.026,.024,.018,.001],2,'Tail4',4)
g=bpy.data.meshes.new('Coach tack')
g.from_pydata(points,[],faces)
g.update()
a=bpy.data.objects.new('Leather harness',g)
bpy.context.collection.objects.link(a)
a.matrix_world=o.matrix_world.copy()
for n,col,metal in [('Bridle',(.05,.018,.006,1),0),('Brass',(.72,.402,.075,1),.67),('Mane',(.021,.011,.006,1),0)]:
    m=bpy.data.materials.new(n);m.diffuse_color=col;m.metallic=metal;m.roughness=.39;g.materials.append(m)
for p,idx in zip(g.polygons,ids):p.material_index=idx;p.use_smooth=True
for name in sorted(set(weights)):
    a.vertex_groups.new(name=name).add([j for j,n in enumerate(weights) if n==name],1.,'REPLACE')
bpy.ops.object.select_all(action='DESELECT')
a.select_set(True);o.select_set(True)
bpy.ops.object.join()
arm.select_set(True)
arm.data.pose_position='POSE'
bpy.ops.export_scene.gltf(filepath=os.path.abspath("public/assets/kings-road/draught.glb"),export_format='GLB', use_selection=True,export_animation_mode='NLA_TRACKS',export_yup=True)
