# Kafe Siko Kopi, 2 lantai dengan meeting room. Jalankan di Blender 4.2 ke atas (dites di 5.3): tab Scripting, Open, Run Script.
# Skrip ini MENGOSONGKAN scene yang sedang terbuka. Semua ukuran dalam meter.
# Tekstur, langit, dan tanaman dari Poly Haven (CC0) di folder tekstur. Kalau foldernya tidak ada, bahan prosedural yang dipakai.
# Titik (0, 0, 0) = tengah garis depan kavling. Y ke arah belakang.
RENDER_QUALITY = "PREVIEW"  # "PREVIEW" = 64 sampel 1280x720, "FINAL" = 256 sampel 1920x1080
SIGN_TEXT = "SIKO KOPI"
SKY_TURN = 200  # putar langit, dalam derajat

import json
import math
import os
import random
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

random.seed(1745)
D = bpy.data
R = math.radians
HERE = r"C:\semester 5\Praktikum mobile\Demo\blender"
TEKSTUR = os.path.join(HERE, 'tekstur')

# ---------------------------------------------------------------- pembantu dasar


def reset():
    for o in list(D.objects):
        D.objects.remove(o, do_unlink=True)
    for c in list(D.collections):
        D.collections.remove(c)
    for pool in (D.meshes, D.curves, D.lights, D.cameras, D.materials, D.node_groups, D.images):
        for item in list(pool):
            if getattr(item, 'type', '') not in {'RENDER_RESULT', 'COMPOSITING'}:
                pool.remove(item)
    try:
        D.orphans_purge(do_recursive=True)
    except Exception:
        pass


def srgb_to_linear(h):
    h = h.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def set_bsdf_input(bsdf, names, value):
    for n in ([names] if isinstance(names, str) else names):
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return True
    return False


def kelvin(t):
    # Pendekatan Tanner Helland, lalu dilinierkan.
    t /= 100
    r = 255 if t <= 66 else 329.7 * (t - 60) ** -0.1332
    g = 99.47 * math.log(t) - 161.12 if t <= 66 else 288.12 * (t - 60) ** -0.0755
    b = 255 if t >= 66 else (0 if t <= 19 else 138.52 * math.log(t - 10) - 305.04)
    return srgb_to_linear(''.join(f'{int(max(0, min(255, v))):02x}' for v in (r, g, b)))[:3]


COLL = {}


def coll(name, parent=None):
    if name not in COLL:
        c = D.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(c)
        COLL[name] = c
    return COLL[name]


def place_on_z(obj, target_z):
    bpy.context.view_layer.update()
    low = min((obj.matrix_world @ Vector(c)).z for c in obj.bound_box)
    obj.location.z += target_z - low


class Build:
    """Satu mesh dari beberapa bentuk padat, masing-masing dengan materialnya."""

    def __init__(self):
        self.bm = bmesh.new()
        self.mats = []

    def _mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def faces(self, verts, faces, m):
        vs = [self.bm.verts.new(v) for v in verts]
        i = self._mi(m)
        for f in faces:
            self.bm.faces.new([vs[k] for k in f]).material_index = i
        return self

    def box(self, x0, x1, y0, y1, z0, z1, m, mat=None):
        v = [Vector((x, y, z)) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        if mat:
            v = [mat @ p for p in v]
        return self.faces(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)

    def prism(self, pts, a0, a1, m, axis='Y'):
        # pts = (x, z) kalau axis Y, (y, z) kalau axis X, (x, y) kalau axis Z.
        def at(p, a):
            return {'Y': (p[0], a, p[1]), 'X': (a, p[0], p[1]), 'Z': (p[0], p[1], a)}[axis]
        n = len(pts)
        v = [at(p, a0) for p in pts] + [at(p, a1) for p in pts]
        return self.faces(v, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m)

    def lathe(self, prof, m, at=(0, 0, 0), seg=28, mat=None, shell=False):
        # prof = [(jari-jari, z)] dari bawah ke atas, kedua ujungnya ditutup.
        # shell: profilnya melingkar balik ke awal, jadi kulit tipis yang berlubang.
        c = Vector(at)
        rings = []
        for r, z in prof:
            ring = [c + Vector((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)]
            rings.append([self.bm.verts.new(mat @ p if mat else p) for p in ring])
        k = self._mi(m)
        for a, b in list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if shell else []):
            for i in range(seg):
                self.bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i])).material_index = k
        if not shell:
            self.bm.faces.new(rings[0][::-1]).material_index = k
            self.bm.faces.new(rings[-1]).material_index = k
        return self

    def cyl(self, x, y, z0, z1, r, m, r2=None, seg=24):
        return self.lathe([(r, z0), (r if r2 is None else r2, z1)], m, (x, y, 0), seg)

    def rod(self, p0, p1, r0, m, r1=None, seg=8):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        mat = Matrix.Translation(p0) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        return self.lathe([(r0, 0), (r0 if r1 is None else r1, d.length)], m, (0, 0, 0), seg, mat)

    def tube(self, pts, r0, r1, m, seg=8):
        # Satu tabung menerus: cincinnya dibawa sepanjang lengkungan tanpa terpelintir.
        n, side, rings = len(pts) - 1, None, []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, n)] - pts[max(i - 1, 0)]).normalized()
            side = (side - d * side.dot(d)).normalized() if side else d.orthogonal().normalized()
            up, r = d.cross(side), r0 + (r1 - r0) * i / n
            rings.append([self.bm.verts.new(p + (side * math.cos(2 * math.pi * k / seg) + up * math.sin(2 * math.pi * k / seg)) * r) for k in range(seg)])
        mi = self._mi(m)
        for a, b in zip(rings, rings[1:]):
            for k in range(seg):
                self.bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k])).material_index = mi
        self.bm.faces.new(rings[0][::-1]).material_index = mi
        self.bm.faces.new(rings[-1]).material_index = mi
        return self

    def unwrap(self):
        # UV dalam meter, dari enam arah. Bahan berserat: U mengikuti arah seratnya.
        self.bm.normal_update()
        uv = self.bm.loops.layers.uv.new('UVMap')
        grain = ['XYZ'.find(m.get('serat', '-')) for m in self.mats]
        for f in self.bm.faces:
            n = [abs(v) for v in f.normal]
            k = n.index(max(n))
            u, v = [i for i in range(3) if i != k]
            if grain[f.material_index] == v:
                u, v = v, u
            for lp in f.loops:
                p = lp.vert.co
                lp[uv].uv = (p[u], p[v])

    def mesh(self, name, smooth=True, solid=True):
        if solid:
            bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.unwrap()
        me = D.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        if smooth:
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            try:
                me.set_sharp_from_angle(angle=R(38))
            except Exception:
                pass
        me.update()
        return me

    def obj(self, name, c, loc=(0, 0, 0), bevel=0.006, **kw):
        return put(name, self.mesh(name, **kw), c, loc, bevel=bevel)


def put(name, data, c, loc=(0, 0, 0), rot=0.0, bevel=0, parent=None, scale=None):
    o = D.objects.new(name, data)
    o.location = loc
    o.rotation_euler = (0, 0, rot) if isinstance(rot, (int, float)) else rot
    if scale:
        o.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    coll(c).objects.link(o)
    if bevel:
        b = o.modifiers.new('Bevel', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, 2, 'ANGLE', R(40)
    if parent:
        o.parent = parent
    return o


def text_mesh(name, body, size, extrude, m, offset=0.0, align='CENTER'):
    cu = D.curves.new(name, 'FONT')
    cu.body, cu.size, cu.extrude, cu.offset = body, size, extrude, offset
    cu.align_x, cu.align_y, cu.resolution_u = align, 'CENTER', 5
    tmp = D.objects.new(name + '_tmp', cu)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = D.meshes.new_from_object(tmp.evaluated_get(dg))
    me.name = name
    D.objects.remove(tmp, do_unlink=True)
    D.curves.remove(cu)
    me.materials.clear()
    me.materials.append(m)
    return me


# ---------------------------------------------------------------- material


class Nodes:
    def __init__(self, tree):
        self.t = tree

    def __call__(self, kind, at=(0, 0), **kw):
        n = self.t.nodes.new(kind)
        n.location = at
        for k, v in kw.items():
            if k.startswith('i_'):
                n.inputs[k[2:].replace('_', ' ')].default_value = v
            else:
                setattr(n, k, v)
        return n

    def link(self, a, b):
        self.t.links.new(a, b)

    def mix(self, fac, a, b, mode='MIX'):
        n = self.t.nodes.new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', mode
        for s, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
            if hasattr(v, 'links'):
                self.link(v, s)
            else:
                s.default_value = v
        return n.outputs[2]

    def rng(self, src, lo, hi, a=0.3, b=0.7):
        n = self.t.nodes.new('ShaderNodeMapRange')
        for i, v in enumerate((None, a, b, lo, hi)):
            if v is not None:
                n.inputs[i].default_value = v
        self.link(src, n.inputs[0])
        return n.outputs[0]

    def one_minus(self, src):
        n = self.t.nodes.new('ShaderNodeMath')
        n.operation = 'SUBTRACT'
        n.inputs[0].default_value = 1.0
        self.link(src, n.inputs[1])
        return n.outputs[0]


def shade(hexa, f):
    return (*[max(0.004, min(0.92, c * f)) for c in srgb_to_linear(hexa)[:3]], 1)


def base_mat(name, hexa, rough=0.5, metal=0.0):
    m = D.materials.new(name)
    if not m.node_tree:
        m.use_nodes = True
    m.diffuse_color = srgb_to_linear(hexa)
    m.roughness = rough
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    set_bsdf_input(b, 'Base Color', srgb_to_linear(hexa))
    set_bsdf_input(b, 'Roughness', rough)
    set_bsdf_input(b, 'Metallic', metal)
    N = Nodes(m.node_tree)
    co = N('ShaderNodeTexCoord', (-1200, 0)).outputs['Object']
    return m, b, N, co


def bump(N, b, src, strength, dist=0.01):
    n = N('ShaderNodeBump', (-250, -350), i_Strength=strength, i_Distance=dist)
    N.link(src, n.inputs['Height'])
    N.link(n.outputs[0], b.inputs['Normal'])


def ao(N, col, amount, dist=0.6):
    a = N('ShaderNodeAmbientOcclusion', (-500, 300), samples=4, i_Distance=dist)
    dark = N.mix(1.0, col, (1 - amount,) * 3 + (1,), 'MULTIPLY')
    return N.mix(a.outputs['AO'], dark, col)


def foto(key, b, N, hexa, rough, amount=1.0, bumpy=0.6, aoo=0.15, spread=False):
    # Foto Poly Haven, warnanya digeser ke palet kafe: rata-rata foto dibawa ke hexa sebesar amount.
    if not key or key not in FOTO:
        return False
    info, uv = FOTO[key], N('ShaderNodeUVMap', (-1400, 0), uv_map='UVMap')
    mp = N('ShaderNodeMapping', (-1200, 0))
    mp.inputs['Scale'].default_value = (1 / info['meter'],) * 3
    N.link(uv.outputs[0], mp.inputs[0])
    if spread:
        # Tiap papan mengambil bagian kayu yang berbeda.
        i, k = N('ShaderNodeObjectInfo', (-1600, -200)), N('ShaderNodeVectorMath', (-1400, -200), operation='SCALE')
        k.inputs[0].default_value = (3.7, 9.1, 0)
        N.link(i.outputs['Random'], k.inputs['Scale'])
        N.link(k.outputs[0], mp.inputs['Location'])
    tex = {}
    for i, k in enumerate(('warna', 'kasar', 'normal')):
        t = tex[k] = N('ShaderNodeTexImage', (-1000, 300 - i * 300))
        t.image = D.images.load(os.path.join(TEKSTUR, f'{key}_{k}.jpg'), check_existing=True)
        if k != 'warna':
            t.image.colorspace_settings.name = 'Non-Color'
        N.link(mp.outputs[0], t.inputs[0])
    tint = N('ShaderNodeVectorMath', (-700, 300), operation='MULTIPLY')
    tint.inputs[1].default_value = [(w / a) ** amount for w, a in zip(srgb_to_linear(hexa), info['warna'])]
    N.link(tex['warna'].outputs[0], tint.inputs[0])
    N.link(ao(N, tint.outputs[0], aoo), b.inputs['Base Color'])
    r = N('ShaderNodeMath', (-700, 0), operation='ADD', use_clamp=True)
    r.inputs[1].default_value = rough - info['kasar'][0]
    N.link(tex['kasar'].outputs[0], r.inputs[0])
    N.link(r.outputs[0], b.inputs['Roughness'])
    nm = N('ShaderNodeNormalMap', (-700, -300), i_Strength=bumpy)
    N.link(tex['normal'].outputs[0], nm.inputs['Color'])
    N.link(nm.outputs[0], b.inputs['Normal'])
    return True


def mineral(name, hexa, r0, r1, scale, strength, var=0.12, aoo=0.15, dist=0.01, key=None, bumpy=0.6):
    m, b, N, co = base_mat(name, hexa, (r0 + r1) / 2)
    if foto(key, b, N, hexa, (r0 + r1) / 2, bumpy=bumpy, aoo=aoo):
        return m
    big = N('ShaderNodeTexNoise', (-900, 200), i_Scale=scale, i_Detail=4.0)
    fine = N('ShaderNodeTexNoise', (-900, -200), i_Scale=scale * 14, i_Detail=6.0)
    for n in (big, fine):
        N.link(co, n.inputs['Vector'])
    col = N.mix(N.rng(big.outputs[0], 0, 1), shade(hexa, 1 - var), shade(hexa, 1 + var))
    N.link(ao(N, col, aoo), b.inputs['Base Color'])
    N.link(N.rng(fine.outputs[0], r0, r1), b.inputs['Roughness'])
    bump(N, b, fine.outputs[0], strength, dist)
    return m


def wood(name, hexa, axis='Z'):
    m, b, N, co = base_mat(name, hexa, 0.52)
    m['serat'] = axis
    if foto('jati', b, N, hexa, 0.52, bumpy=0.5, aoo=0.10, spread=True):
        return m
    mp = N('ShaderNodeMapping', (-1000, 0))
    mp.inputs['Scale'].default_value = {'X': (0.7, 14, 14), 'Y': (14, 0.7, 14), 'Z': (14, 14, 0.7)}[axis]
    N.link(co, mp.inputs[0])
    n = N('ShaderNodeTexNoise', (-800, 0), i_Scale=2.2, i_Detail=7.0, i_Distortion=0.6)
    N.link(mp.outputs[0], n.inputs['Vector'])
    N.link(N.mix(N.rng(n.outputs[0], 0, 1, 0.32, 0.68), shade(hexa, 0.62), shade(hexa, 1.28)), b.inputs['Base Color'])
    N.link(N.rng(n.outputs[0], 0.60, 0.45), b.inputs['Roughness'])
    bump(N, b, n.outputs[0], 0.12, 0.004)
    return m


def metal(name, hexa, met, r0, r1):
    m, b, N, co = base_mat(name, hexa, (r0 + r1) / 2, met)
    n = N('ShaderNodeTexNoise', (-800, 0), i_Scale=9.0, i_Detail=4.0)
    N.link(co, n.inputs['Vector'])
    N.link(N.rng(n.outputs[0], r0, r1), b.inputs['Roughness'])
    return m


def bricks(name, hexa, mortar, w, h, gap, strength, wall, key=None, amount=1.0):
    m, b, N, co = base_mat(name, hexa, 0.85)
    if foto(key, b, N, hexa, 0.85, amount, 0.9, 0.2):
        return m
    vec = co
    if wall:
        # Dinding tegak: tinggi bata mengikuti Z.
        s, c = N('ShaderNodeSeparateXYZ', (-1100, 0)), N('ShaderNodeCombineXYZ', (-950, 0))
        N.link(co, s.inputs[0])
        N.link(s.outputs[0], c.inputs[0])
        N.link(s.outputs[2], c.inputs[1])
        vec = c.outputs[0]
    t = N('ShaderNodeTexBrick', (-750, 0), i_Scale=1.0, i_Mortar_Size=gap, i_Mortar_Smooth=0.2, i_Bias=0.0, i_Brick_Width=w, i_Row_Height=h)
    t.inputs['Color1'].default_value, t.inputs['Color2'].default_value = shade(hexa, 0.78), shade(hexa, 1.18)
    t.inputs['Mortar'].default_value = srgb_to_linear(mortar)
    N.link(vec, t.inputs['Vector'])
    n = N('ShaderNodeTexNoise', (-750, -350), i_Scale=40.0, i_Detail=5.0)
    N.link(co, n.inputs['Vector'])
    col = N.mix(0.35, t.outputs[0], N.mix(N.rng(n.outputs[0], 0, 1), (0.25, 0.25, 0.25, 1), (0.9, 0.9, 0.9, 1)), 'SOFT_LIGHT')
    N.link(ao(N, col, 0.2), b.inputs['Base Color'])
    bump(N, b, N.one_minus(t.outputs[1]), strength, 0.008)
    return m


def chips(name, hexa, rough, scale, key=None):
    # Butiran batu: kerikil halaman atau teraso.
    m, b, N, co = base_mat(name, hexa, rough)
    if foto(key, b, N, hexa, rough, bumpy=1.0 if rough > 0.6 else 0.2, aoo=0.2):
        return m
    v = N('ShaderNodeTexVoronoi', (-800, 0), i_Scale=scale)
    N.link(co, v.inputs['Vector'])
    bw = N('ShaderNodeRGBToBW', (-600, 100))
    N.link(v.outputs['Color'], bw.inputs[0])
    if rough > 0.6:
        N.link(ao(N, N.mix(bw.outputs[0], shade(hexa, 0.55), shade(hexa, 1.45)), 0.2, 0.3), b.inputs['Base Color'])
        bump(N, b, N.one_minus(v.outputs['Distance']), 0.40, 0.02)
        return m
    chip, dark = N('ShaderNodeMath', (-450, 100), operation='GREATER_THAN'), N('ShaderNodeMath', (-450, -60), operation='LESS_THAN')
    chip.inputs[1].default_value, dark.inputs[1].default_value = 0.72, 0.20
    for n in (chip, dark):
        N.link(bw.outputs[0], n.inputs[0])
    col = N.mix(chip.outputs[0], srgb_to_linear(hexa), shade(hexa, 1.22))
    N.link(N.mix(dark.outputs[0], col, shade(hexa, 0.62)), b.inputs['Base Color'])
    N.link(N.rng(bw.outputs[0], 0.32, 0.42, 0, 1), b.inputs['Roughness'])
    return m


def glass(name, tint='#E9F1EE', rough=0.03):
    # Kaca tipis: tembus pandang, memantul di sudut landai. Tanpa pembiasan dan tanpa bayangan,
    # jadi cahaya hangat dari dalam keluar bersih, di Cycles maupun di viewport.
    m, b, N, _ = base_mat(name, tint, rough, 1.0)
    out = next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')
    tr, lp, mx = N('ShaderNodeBsdfTransparent', (0, -300)), N('ShaderNodeLightPath', (-900, 400)), N('ShaderNodeMixShader', (250, 100))
    tr.inputs[0].default_value = srgb_to_linear(tint)
    face = N('ShaderNodeLayerWeight', (-900, 100), i_Blend=0.5)

    def calc(op, a, v, at):
        n = N('ShaderNodeMath', at, operation=op)
        N.link(a, n.inputs[0])
        if hasattr(v, 'links'):
            N.link(v, n.inputs[1])
        else:
            n.inputs[1].default_value = v
        return n.outputs[0]
    edge = calc('ADD', calc('MULTIPLY', calc('POWER', face.outputs['Facing'], 5.0, (-700, 100)), 0.90, (-500, 100)), 0.045, (-300, 100))
    N.link(calc('MULTIPLY', edge, N.one_minus(lp.outputs['Is Shadow Ray']), (-100, 250)), mx.inputs[0])
    N.link(tr.outputs[0], mx.inputs[1])
    N.link(b.outputs[0], mx.inputs[2])
    N.link(mx.outputs[0], out.inputs[0])
    m.diffuse_color = (*srgb_to_linear(tint)[:3], 0.2)
    for k, v in (('surface_render_method', 'BLENDED'), ('use_transparent_shadow', True)):
        try:
            setattr(m, k, v)
        except Exception:
            pass
    return m


def frosted(name, hexa):
    # Film buram: sebagian tembus, sebagian menyebarkan cahaya.
    m, b, N, _ = base_mat(name, hexa, 0.48)
    out = next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')
    tr, tl = N('ShaderNodeBsdfTransparent', (0, -300)), N('ShaderNodeBsdfTranslucent', (0, -450))
    tr.inputs[0].default_value = tl.inputs[0].default_value = srgb_to_linear(hexa)
    a, z = N('ShaderNodeMixShader', (200, 0), ), N('ShaderNodeMixShader', (400, 0))
    a.inputs[0].default_value, z.inputs[0].default_value = 0.5, 0.45
    N.link(b.outputs[0], a.inputs[1])
    N.link(tl.outputs[0], a.inputs[2])
    N.link(tr.outputs[0], z.inputs[1])
    N.link(a.outputs[0], z.inputs[2])
    N.link(z.outputs[0], out.inputs[0])
    m.diffuse_color = (*srgb_to_linear(hexa)[:3], 0.6)
    for k, v in (('surface_render_method', 'BLENDED'), ('use_transparent_shadow', True)):
        try:
            setattr(m, k, v)
        except Exception:
            pass
    return m


def leafy(name, hexa):
    m, b, N, co = base_mat(name, hexa, 0.48)
    set_bsdf_input(b, ['Subsurface Weight', 'Subsurface'], 0.18)
    set_bsdf_input(b, 'Subsurface Scale', 0.02)
    i = N('ShaderNodeObjectInfo', (-800, 0))
    N.link(N.mix(i.outputs['Random'], shade(hexa, 0.7), shade(hexa, 1.5)), b.inputs['Base Color'])
    return m


def glow(name, k, strength):
    m, b, N, _ = base_mat(name, '#F4E3C8', 0.6)
    set_bsdf_input(b, ['Emission Color', 'Emission'], (*kelvin(k), 1))
    set_bsdf_input(b, 'Emission Strength', strength)
    return m


def plain(name, hexa, rough=0.6, met=0.0):
    return base_mat(name, hexa, rough, met)[0]


M = {}
FOTO = {}


def make_materials():
    path = os.path.join(TEKSTUR, 'info.json')
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            FOTO.update(json.load(f))
    M.update(
        plaster=mineral('Plester gading', '#E5DFD5', 0.85, 0.92, 1.2, 0.05, 0.04, key='plester', bumpy=0.35),
        ceiling=plain('Plafon', '#DEDAD2', 0.9),
        concrete=mineral('Beton ekspos', '#97948E', 0.72, 0.86, 1.6, 0.12, 0.13, 0.3, key='beton'),
        wood=wood('Jati tegak', '#966740', 'Z'),
        wood_x=wood('Jati mendatar X', '#966740', 'X'),
        wood_y=wood('Jati mendatar Y', '#966740', 'Y'),
        steel=metal('Besi charcoal', '#212327', 0.88, 0.36, 0.44),
        inox=metal('Baja tahan karat', '#B9BCC0', 0.95, 0.2, 0.32),
        brick=bricks('Bata terakota', '#9E4F3B', '#B8B0A4', 0.23, 0.075, 0.010, 0.35, True, 'bata', 0.55),
        paving=bricks('Andesit', '#6F6E6C', '#4B4A48', 0.60, 0.30, 0.006, 0.25, False, 'andesit'),
        gravel=chips('Kerikil koral', '#84827D', 0.90, 42.0, 'kerikil'),
        asphalt=mineral('Aspal', '#2D2F34', 0.70, 0.92, 2.2, 0.35, 0.18, 0.1, key='aspal'),
        terrazzo=chips('Teraso krem', '#C9C1B5', 0.36, 65.0, 'teraso'),
        glass=glass('Kaca tempered'),
        soil=mineral('Tanah', '#3B2A20', 0.9, 0.98, 6, 0.5, 0.25),
        bark=mineral('Kulit pohon', '#5B4A3C', 0.85, 0.95, 5, 0.5, 0.25, key='kulit', bumpy=1.0),
        leaf=leafy('Daun ketapang', '#325236'),
        leaf2=leafy('Daun peneduh', '#2C4A2C'),
        leaf3=leafy('Daun semak', '#3C6138'),
        fabric=mineral('Kain sofa', '#6E675E', 0.86, 0.92, 9, 0.18, 0.08, key='kain'),
        fabric2=mineral('Kain kursi rapat', '#4A4D52', 0.86, 0.92, 9, 0.18, 0.08, key='kain'),
        black=plain('Karet hitam', '#1A1A1C', 0.7),
        paper=plain('Kertas', '#EDE7DB', 0.75),
        chalk=plain('Papan tulis', '#25282A', 0.85),
        beans=mineral('Biji kopi', '#3A2417', 0.45, 0.6, 30, 0.6, 0.3),
        pastry=mineral('Roti', '#C08142', 0.55, 0.75, 14, 0.3, 0.2),
        next_door=mineral('Plester tetangga', '#8D877E', 0.88, 0.95, 0.8, 0.05, 0.08, key='plester'),
        line=plain('Marka jalan pudar', '#A9A79F', 0.9),
        halo=glow('LED tanda', 2900, 6.0),
        bulb=glow('Bohlam', 2700, 14.0),
        strip=glow('LED strip', 3000, 3.0),
        bulb_cool=glow('LED meeting', 3800, 10.0),
        frost=frosted('Film buram', '#DDE3E8'),
        screen_ink=glow('Tulisan layar', 6500, 1.6),
        sign=metal('Huruf tanda nama', '#E9DFCB', 0.0, 0.45, 0.55),
        pen_red=plain('Spidol merah', '#B23A2E', 0.4),
        pen_blue=plain('Spidol biru', '#2B5FA8', 0.4),
    )


# ---------------------------------------------------------------- ukuran pokok
SLOPE = math.tan(R(18))
F1, F2, BALK = 0.25, 3.85, 3.83  # muka lantai 1, lantai 2, balkon
C1, C2 = 3.50, 6.95              # plafon lantai 1 dan 2
VOID = (0.50, 2.80, 10.18, 13.80)  # lubang tangga di pelat lantai 2
TV_ = 0.15 / math.cos(R(18))


def roof_z(x):
    return 8.82 - SLOPE * abs(x + 2)  # permukaan atas atap, bubungan di X = -2


def under(x):
    return roof_z(x) - TV_ - 0.017


# ---------------------------------------------------------------- 00 jalan dan sekitar
def road():
    c = '00_Context_Road'
    Build().box(-20, 20, -6.5, -2.5, -0.35, -0.15, M['asphalt']).obj('Jalan aspal', c, bevel=0)
    b = Build()
    for i in range(13):
        b.box(-18.9 + i * 3, -17.4 + i * 3, -4.56, -4.44, -0.155, -0.145, M['line'])
    b.obj('Marka jalan', c, bevel=0)
    b = Build().box(-20, 3.6, -2.5, -2.35, -0.35, 0, M['concrete']).box(6.7, 20, -2.5, -2.35, -0.35, 0, M['concrete'])
    b.prism([(-2.5, -0.35), (-2.35, -0.35), (-2.35, 0), (-2.5, -0.13)], 3.6, 6.7, M['concrete'], 'X')
    b.obj('Kanstin', c, bevel=0.01)
    b = Build()
    for i in range(13):
        b.box(-18.7 + i * 3, -18.2 + i * 3, -2.62, -2.52, -0.155, -0.144, M['steel'])
    b.obj('Lubang drainase', c, bevel=0)
    Build().box(-20, 20, -2.35, 0, -0.35, 0, M['paving']).obj('Trotoar andesit', c, bevel=0)
    Build().box(-20, 20, -6.65, -6.5, -0.35, 0, M['concrete']).box(-20, 20, -9, -6.65, -0.35, -0.01, M['paving']).obj('Tepi seberang', c, bevel=0.01)
    b = Build()
    for s, h in ((-1, 4.6), (1, 2.5)):
        x0, x1 = sorted((s * 7.04, s * 20))
        b.box(x0, x1, 0, 18.2, -0.35, 0.02, M['concrete']).box(x0, x1, 0.02, 0.17, 0.02, 0.95, M['next_door'])
        b.box(x0 + 0.05, x1 - 0.05, 6.5, 18, 0.02, h, M['next_door']).box(x0 + 0.02, x1 - 0.02, 6.45, 18.05, h, h + 0.12, M['steel'])
    b.box(-20, 20, 18.2, 24, -0.35, 3.2, M['next_door'])
    b.obj('Bangunan tetangga', c, bevel=0.01)


# ---------------------------------------------------------------- 01 halaman
def planter(b, x0, x1, y0, y1, z0, z1, t=0.07, m='concrete'):
    b.box(x0, x1, y0, y0 + t, z0, z1, M[m]).box(x0, x1, y1 - t, y1, z0, z1, M[m])
    b.box(x0, x0 + t, y0 + t, y1 - t, z0, z1, M[m]).box(x1 - t, x1, y0 + t, y1 - t, z0, z1, M[m])
    b.box(x0 + t, x1 - t, y0 + t, y1 - t, z0, z1 - 0.05, M['soil'])


# (x0, x1, y0, y1, z dasar, z bibir)
PLANTERS = [(-6.55, -1.80, 1.38, 1.92, 0.05, 0.45), (-6.65, -2.45, 4.66, 4.98, F1, 0.58), (6.28, 6.80, 3.85, 5.85, 0.05, 0.50),
            (6.28, 6.80, 6.30, 7.10, 0.05, 0.50), (6.28, 6.80, 12.55, 13.85, 0.05, 0.50)]
PLANTERS2 = [(-6.88, -6.58, 4.82, 5.80, BALK, 4.21), (2.58, 2.88, 4.82, 5.90, BALK, 4.21), (-3.90, -1.55, 4.75, 5.01, BALK, 4.17)]


def site():
    c = '01_Site_Hardscape'
    b = Build()
    for x0, x1, y0, y1 in ((-6.85, 3.5, 0.08, 4.6), (3.5, 6.85, 3.5, 6.0), (3.0, 3.5, 4.6, 6.0)):
        b.box(x0, x1, y0, y1, -0.35, 0.05, M['gravel'])
    b.obj('Kerikil halaman', c, bevel=0)
    Build().box(-6.85, 3.5, 0, 0.08, -0.35, 0.055, M['concrete']).obj('Batas depan', c)
    Build().box(3.5, 6.85, 0, 3.5, -0.35, 0.05, M['paving']).obj('Pad parkir andesit', c, bevel=0)
    Build().prism([(3.10, 0.05), (3.26, 0.05), (3.23, 0.15), (3.13, 0.15)], 4.3, 6.1, M['concrete'], 'X').obj('Stopper roda', c, bevel=0.01)
    stone = Build().box(-0.45, 0.45, -0.25, 0.25, 0, 0.06, M['concrete']).mesh('Batu pijakan')
    for i, y in enumerate((0.45, 1.10, 1.75)):
        put(f'Batu pijakan {i + 1}', stone, c, (-0.15, y, 0.02), bevel=0.01)
    Build().box(3.0, 6.85, 6.0, 14.0, -0.35, 0.05, M['paving']).box(-6.85, 6.85, 14.0, 17.75, -0.35, 0.045, M['concrete']).obj('Lantai lorong dan belakang', c, bevel=0)
    # Ramp 1:12, naik 0,20 m sepanjang 2,40 m, dengan kerbing di kedua tepinya.
    b = Build().prism([(2.20, 0.0), (4.60, 0.0), (4.60, 0.25), (2.20, 0.052)], -0.75, 0.45, M['concrete'], 'X')
    for x in (-0.80, 0.45):
        b.prism([(2.20, 0.0), (4.60, 0.0), (4.60, 0.30), (2.20, 0.10)], x, x + 0.05, M['concrete'], 'X')
    b.obj('Ramp difabel', c, bevel=0.004)
    Build().box(0.50, 2.70, 4.6, 5.0, -0.1, 0.15, M['concrete']).box(2.70, 3.0, 4.6, 5.0, -0.1, F1, M['concrete']).obj('Anak tangga', c)
    b = Build()
    for p in PLANTERS:
        planter(b, *p)
    b.obj('Planter beton', c, bevel=0.008)
    b = Build()
    planter(b, -4.65, -3.15, 1.98, 3.38, 0.05, 0.55, 0.09)
    b.obj('Planter ketapang', c, bevel=0.01)


# ---------------------------------------------------------------- 02 bangunan
def ell(b, z0, z1, m):
    # Pelat berbentuk L: lubang tangganya memang tidak pernah diisi.
    return b.prism([(-6.8, 6.2), (2.8, 6.2), (2.8, VOID[2]), (VOID[0], VOID[2]), (VOID[0], 13.8), (-6.8, 13.8)], z0, z1, m, 'Z')


def balustrade(b, runs, z, top, pitch=1.4):
    # Pagar kaca: tiang besi, kaca 12 mm, dan pegangan atas.
    S, G = M['steel'], M['glass']
    for (x0, y0), (x1, y1) in runs:
        p, q = Vector((x0, y0, 0)), Vector((x1, y1, 0))
        d, ln = (q - p).normalized(), (q - p).length
        n = max(1, round(ln / pitch))
        mt = Matrix.Translation(p) @ Matrix.Rotation(math.atan2(d.y, d.x), 4, 'Z')
        for i in range(n + 1):
            x = min(max(ln * i / n, 0.015), ln - 0.015)
            b.box(x - 0.015, x + 0.015, -0.02, 0.02, z, top - 0.04, S, mt)
            if i < n:
                b.box(ln * i / n + 0.035, ln * (i + 1) / n - 0.035, -0.006, 0.006, z + 0.07, top - 0.06, G, mt)
        b.box(0, ln, -0.025, 0.025, top - 0.04, top, S, mt)
    return b


def shell():
    c, u, r = '02_Architecture_Shell', '02c_Struktur_Lt2', '02b_Atap_dan_Plafon'
    P, K, S = M['plaster'], M['concrete'], M['steel']
    # ---- lantai 1
    Build().box(-6.8, 2.8, 6.2, 13.8, -0.1, F1, M['terrazzo']).obj('Lantai 1', c, bevel=0)
    b = Build().box(-7.0, 3.0, 5.0, 6.2, -0.1, F1, K).box(-7.0, 0.45, 4.6, 5.0, -0.1, F1, K).box(-6.8, 3.0, 13.8, 14.0, -0.1, F1, K).box(2.8, 3.0, 6.2, 13.8, -0.1, F1, K)
    b.obj('Teras depan', c, bevel=0.004)
    Build().box(-7.0, -6.8, 6.2, 14.0, -0.1, F2, P).obj('Dinding kiri Lt1', c, bevel=0)
    Build().box(2.8, 3.0, 6.2, 13.8, F1, F2, P).obj('Dinding kanan Lt1', c, bevel=0)
    b = Build()
    for x0, x1, z0, z1 in ((-6.8, -2.0, F1, F2), (-2.0, -1.0, 2.45, F2), (-1.0, 1.1, F1, F2), (1.1, 2.2, F1, 1.60), (2.2, 3.0, F1, F2)):
        b.box(x0, x1, 13.8, 14.0, z0, z1, P)
    b.obj('Dinding belakang Lt1', c, bevel=0)
    b = Build().box(-7.0, -6.5, 6.0, 6.2, F1, C1, P).box(2.6, 3.0, 6.0, 6.2, F1, C1, P).box(-6.5, 2.6, 6.0, 6.2, 3.30, C1, P)
    b.obj('Pilar fasad Lt1', c, bevel=0)
    b = Build()
    for x in (-6.85, -2.20, 2.85):
        b.box(x - 0.075, x + 0.075, 4.675, 4.825, F1 + 0.012, C1, S).box(x - 0.13, min(x + 0.13, 2.99), 4.62, 4.88, F1, F1 + 0.012, S)
    b.obj('Kolom baja teras', c, bevel=0.004)
    b = Build().box(2.785, 2.802, 9.62, 13.8, F1, F1 + 0.1, K).box(-6.8, -2.0, 13.785, 13.802, F1, F1 + 0.1, K).box(-1.0, 2.785, 13.785, 13.802, F1, F1 + 0.1, K).box(-6.802, -6.785, 12.02, 13.785, F1, F1 + 0.1, K)
    b.obj('Plint dinding Lt1', c, bevel=0.003)

    # ---- pelat lantai 2, balkon, dan dinding lantai 2
    b = Build()
    ell(b, C1, C1 + 0.012, M['ceiling'])
    ell(b, C1 + 0.012, F2 - 0.012, K)
    ell(b, F2 - 0.012, F2, M['terrazzo'])
    b.obj('Pelat Lt2', u, bevel=0)
    Build().box(-7.0, 3.0, 6.0, 6.2, C1, F2, P).obj('Balok tepi Lt2', u, bevel=0)
    Build().box(-7.0, 3.0, 4.70, 6.0, C1 + 0.02, BALK, K).box(-7.0, 3.0, 4.60, 4.70, C1, 3.88, K).obj('Balkon', u, bevel=0.004)
    plank = Build().box(-6.98, 2.98, 0, 0.11, 0, 0.016, M['wood_x']).mesh('Papan plafon teras')
    for i in range(10):
        put(f'Papan plafon teras {i + 1:02d}', plank, u, (0, 4.80 + i * 0.12, C1 + 0.003))
    Build().box(-6.9, 2.9, 4.725, 4.755, C1 - 0.002, C1 + 0.012, M['strip']).obj('LED bawah balkon', u, bevel=0)
    b = balustrade(Build(), [((-6.95, 4.65), (2.95, 4.65)), ((-6.95, 4.68), (-6.95, 5.98)), ((2.95, 4.68), (2.95, 5.98))], 3.88, 4.88)
    b.obj('Pagar balkon', u, bevel=0.002)
    b = Build()
    for p in PLANTERS2:
        planter(b, *p, t=0.025, m='steel')
    b.obj('Planter balkon', u, bevel=0.003)
    Build().box(-7.0, -6.8, 6.0, 14.0, F2, 7.55, P).box(-7.03, -6.77, 5.97, 14.03, 7.55, 7.60, S).obj('Dinding kiri Lt2 dan parapet', u, bevel=0.003)
    Build().box(2.8, 3.0, 6.2, 13.8, F2, under(3.0), P).obj('Dinding kanan Lt2', u, bevel=0)
    b = Build().box(-6.8, 1.1, 13.8, 14.0, F2, 6.70, P).box(1.1, 2.2, 13.8, 14.0, 6.30, 6.70, P).box(2.2, 3.0, 13.8, 14.0, F2, 6.70, P)
    b.obj('Dinding belakang Lt2', u, bevel=0)
    Build().box(-6.8, -6.5, 6.0, 6.2, F2, 6.70, P).box(2.6, 3.0, 6.0, 6.2, F2, 6.70, P).obj('Pilar fasad Lt2', u, bevel=0)
    gable = [(-6.8, 6.70), (3.0, 6.70), (3.0, under(3.0)), (-2.0, under(-2.0)), (-6.8, under(-6.8))]
    Build().prism(gable, 6.0, 6.2, P).prism(gable, 13.8, 14.0, P).obj('Gevel', u, bevel=0)
    b = Build().box(2.995, 3.012, 6.0, 14.0, C1, F2, K).box(-6.8, 3.0, 13.995, 14.012, C1, F2, K)
    b.obj('Garis lantai', u, bevel=0)
    Build().box(-6.8, 3.0, 5.994, 6.002, 6.86, 6.875, S).box(2.998, 3.006, 6.2, 13.8, 6.60, 6.615, S).obj('Tali air', u, bevel=0)
    b = Build().box(2.785, 2.802, 8.45, 10.18, F2, F2 + 0.1, K).box(-1.55, 0.5, 13.785, 13.802, F2, F2 + 0.1, K).box(-6.802, -6.785, 6.8, 8.76, F2, F2 + 0.1, K)
    b.obj('Plint dinding Lt2', u, bevel=0.003)

    # ---- batas kavling, dinding bata, paviliun
    b = Build()
    for x0, x1, y0, y1, h in ((-7.0, -6.85, 0, 4.60, 0.55), (-7.0, -6.80, 14.0, 15.03, 2.2), (6.85, 7.0, 0, 6.0, 0.55), (6.85, 7.0, 6.0, 17.85, 2.2), (-2.0, 7.0, 17.85, 18.0, 2.8)):
        b.box(x0, x1, y0, y1, -0.35, h, P).box(x0 - 0.03, x1 + 0.03, y0, y1, h, h + 0.04, S)
    b.obj('Tembok batas', c)
    Build().box(-2.0, 6.85, 17.75, 17.85, -0.1, 2.8, M['brick']).obj('Dinding bata', c, bevel=0)
    Build().box(-2.0, 6.82, 17.70, 17.84, 2.8, 2.838, S).box(-2.0, 6.85, 17.744, 17.752, 0.25, 0.265, S).obj('Topi dinding bata', c, bevel=0.003)
    b = Build().box(-7.0, -2.0, 15.03, 18.0, -0.1, 3.0, P).box(-7.0, -1.92, 15.03, 18.0, 3.0, 3.10, S)
    for x in (-6.2, -4.7, -3.2):
        b.box(x, x + 0.8, 15.0, 15.04, 0.05, 2.15, M['wood']).rod((x + 0.7, 14.965, 1.0), (x + 0.7, 14.965, 1.2), 0.012, S)
        b.rod((x + 0.7, 14.965, 1.1), (x + 0.7, 15.0, 1.1), 0.008, S)
    b.obj('Paviliun servis', c)
    # Penutup unit AC luar di samping paviliun.
    b = Build().box(-1.95, -1.62, 15.62, 16.38, 0.10, 0.95, M['inox'])
    for y in (15.50, 16.46):
        for x in (-1.99, -1.55):
            b.box(x, x + 0.04, y, y + 0.04, 0.045, 1.30, S)
    for i in range(12):
        z = 0.14 + i * 0.10
        b.box(-1.50, -1.48, 15.49, 16.51, z, z + 0.06, M['wood_y']).box(-1.99, -1.50, 15.475, 15.495, z, z + 0.06, M['wood_x']).box(-1.99, -1.50, 16.505, 16.525, z, z + 0.06, M['wood_x'])
    b.obj('Kisi penutup AC', c, bevel=0.002)

    # ---- atap dan plafon dipisah: disembunyikan saat denah dilihat dari atas
    b = Build()
    for xa, xb in ((-2.0, 4.1), (-6.5, -2.0)):
        b.prism([(xa, roof_z(xa)), (xb, roof_z(xb)), (xb, roof_z(xb) - TV_), (xa, roof_z(xa) - TV_)], 4.5, 15.2, S)
    b.obj('Atap pelana', r, bevel=0.004)
    b = Build()
    for i in range(24):
        y = 4.52 + i * 0.45
        if y > 15.17:
            break
        for xa, xb in ((-2.0, 4.1), (-6.5, -2.0)):
            b.prism([(xa, roof_z(xa) - 0.01), (xb, roof_z(xb) - 0.01), (xb, roof_z(xb) + 0.035), (xa, roof_z(xa) + 0.035)], y, y + 0.025, S)
    b.prism([(-2.16, roof_z(-2.16) + 0.02), (-2.0, 8.84), (-1.84, roof_z(-1.84) + 0.02), (-1.84, roof_z(-1.84) + 0.05), (-2.0, 8.89), (-2.16, roof_z(-2.16) + 0.05)], 4.48, 15.22, S)
    b.obj('Rusuk standing seam', r, bevel=0)
    g = roof_z(4.1) - TV_
    b = Build().box(4.10, 4.22, 4.5, 15.2, g - 0.02, g, S).box(4.21, 4.22, 4.5, 15.2, g, g + 0.12, S)
    h = roof_z(-6.5) - TV_
    b.box(-6.8, -6.5, 4.5, 15.2, h - 0.03, h - 0.01, S)
    for y0, y1 in ((4.5, 5.97), (14.03, 15.2)):
        b.box(-6.84, -6.80, y0, y1, h - 0.03, roof_z(-6.5) + 0.04, S)
    b.obj('Talang', r, bevel=0)
    slats = {k: Build().box(-0.045, 0.045, 0, ln, -0.018, 0, M['wood_y']).mesh(f'Kisi teritisan {k}') for k, ln in (('depan', 1.455), ('samping', 10.62))}
    n = 0
    for i in range(90):
        x = -6.42 + i * 0.12
        if abs(x + 2) < 0.05 or x > 4.05:
            continue
        put(f'Kisi teritisan {n:03d}', slats['samping' if x > 3.06 else 'depan'], r, (x, 4.54, roof_z(x) - TV_ - 0.012), (0, R(18) * (1 if x > -2 else -1), 0))
        n += 1
    Build().box(-6.8, 2.8, 6.2, 13.8, C2, C2 + 0.006, M['ceiling']).obj('Plafon Lt2', r, bevel=0)

    # Kanopi skylight lorong samping, miring ke talang di pagar kanan.
    def zc(x):
        return 3.45 - 0.30 / 3.75 * (x - 3.0)
    raft = Build().prism([(3.0, zc(3.0) - 0.10), (6.80, zc(6.80) - 0.10), (6.80, zc(6.80)), (3.0, zc(3.0))], -0.025, 0.025, S).mesh('Kaso kanopi')
    for i in range(14):
        put(f'Kaso kanopi {i + 1:02d}', raft, r, (0, 6.03 + i * 0.6106, 0), bevel=0.003)
    b = Build()
    for x in (4.2, 5.4, 6.6):
        b.box(x - 0.025, x + 0.025, 6.0, 14.0, zc(x) - 0.20, zc(x) - 0.10, S)
    for y in (6.05, 8.7, 11.3, 13.95):
        b.box(6.57, 6.63, y - 0.03, y + 0.03, 0.05, zc(6.6) - 0.20, S)
    b.box(6.80, 6.94, 6.0, 14.0, 2.98, 3.00, S).box(6.93, 6.94, 6.0, 14.0, 3.0, 3.10, S)
    b.obj('Rangka kanopi', r, bevel=0.003)
    Build().prism([(3.02, zc(3.02) + 0.006), (6.84, zc(6.84) + 0.006), (6.84, zc(6.84) + 0.016), (3.02, zc(3.02) + 0.016)], 6.0, 14.0, M['glass']).obj('Kaca kanopi', r, bevel=0)


# ---------------------------------------------------------------- 03 kusen dan kaca
def facade(tag, c, z, top, trans, door, posts):
    S, G, Y0, Y1 = M['steel'], M['glass'], 6.04, 6.16
    d0, d1 = door
    sides, s = ((-6.5, d0 - 0.05), (d1 + 0.05, 2.6)), z + 0.15
    b = Build()
    for x0, x1 in sides:
        b.box(x0, x1, 6.0, 6.2, z, s, M['concrete'])
    b.obj(f'Plint kaca {tag}', c)
    b = Build()
    for x0, x1 in sides:
        b.box(x0, x1, Y0, Y1, s, s + 0.05, S).box(x0, x1, Y0, Y1, trans, trans + 0.05, S)
    b.box(d0, d1, Y0, Y1, trans, trans + 0.05, S).box(-6.5, 2.6, Y0, Y1, top - 0.05, top, S)
    for x in (d0 - 0.05, d1):
        b.box(x, x + 0.05, Y0, Y1, z, top - 0.05, S)
    b.obj(f'Kusen fasad {tag}', c, bevel=0.003)
    mull = Build().box(-0.025, 0.025, Y0 + 0.002, Y1 - 0.002, s + 0.05, top - 0.05, S).mesh(f'Mullion {tag}')
    for i, x in enumerate(posts):
        put(f'Mullion {tag} {i + 1}', mull, c, (x, 0, 0), bevel=0.003)
    solid = sorted([(x - 0.025, x + 0.025) for x in posts] + [(d0 - 0.05, d0), (d1, d1 + 0.05)])
    b = Build()
    for (_, x0), (x1, _) in zip(solid, solid[1:]):
        if x0 != d0:
            b.box(x0, x1, 6.094, 6.106, s + 0.05, trans, G)
        b.box(x0, x1, 6.094, 6.106, trans + 0.05, top - 0.05, G)
    b.obj(f'Kaca fasad {tag}', c, bevel=0)


def leaf(b, w, h, t=0.02):
    # Daun pintu kaca berbingkai, pojok kiri bawah di (0, 0).
    S = M['steel']
    b.box(0, 0.05, -t, t, 0, h, S).box(w - 0.05, w, -t, t, 0, h, S).box(0.05, w - 0.05, -t, t, 0, 0.08, S).box(0.05, w - 0.05, -t, t, h - 0.06, h, S)
    return b.box(0.05, w - 0.05, -0.006, 0.006, 0.08, h - 0.06, M['glass'])


def glazing():
    c, u = '03_Doors_Windows_Glazing', '03b_Kaca_Lt2'
    S, G = M['steel'], M['glass']
    facade('Lt1', c, F1, 3.30, 2.65, (-0.70, 0.40), [-6.475, -5.35, -4.20, -3.05, -1.90, 1.525, 2.575])
    facade('Lt2', u, F2, 6.70, 6.25, (-1.20, 0.60), [-6.475, -5.42, -4.365, -3.31, -2.28, 1.60, 2.575])
    # Pintu utama berengsel di kiri, terbuka sedikit ke arah teras.
    b = leaf(Build(), 1.075, 2.385)
    for y in (-0.075, 0.075):
        b.rod((0.98, y, 0.75), (0.98, y, 1.55), 0.016, M['wood'], seg=14)
    for z in (0.85, 1.45):
        b.rod((0.98, -0.075, z), (0.98, 0.075, z), 0.007, S)
    put('Pintu utama', b.mesh('Pintu utama'), c, (-0.683, 6.07, F1 + 0.006), R(-18), bevel=0.002)
    # Pintu geser balkon: satu daun tetap, satu daun terbuka separuh.
    b = leaf(Build(), 0.93, 2.39)
    b.rod((0.86, -0.045, 0.95), (0.86, -0.045, 1.35), 0.010, S, seg=10)
    for z in (1.0, 1.3):
        b.rod((0.86, -0.045, z), (0.86, 0, z), 0.006, S)
    slide = b.mesh('Daun geser balkon')
    put('Pintu geser balkon tetap', slide, u, (0.595, 6.125, F2 + 0.004), math.pi, bevel=0.002)
    put('Pintu geser balkon', slide, u, (-0.72, 6.07, F2 + 0.004), bevel=0.002)
    # Kisi kayu penahan matahari sore.
    fin = Build().box(-0.02, 0.02, -0.06, 0.06, 3.905, 6.895, M['wood']).mesh('Kisi fasad')
    for i in range(16):
        put(f'Kisi fasad {i + 1:02d}', fin, u, (-6.74 + i * 0.18, 5.88, 0), R(25), bevel=0.003)
    b = Build().box(-6.80, -3.98, 5.85, 5.91, 3.875, 3.905, S).box(-6.80, -3.98, 5.85, 5.91, 6.895, 6.925, S)
    for x in (-6.72, -5.36, -4.06):
        b.box(x - 0.015, x + 0.015, 5.91, 6.0, 6.895, 6.925, S).box(x - 0.015, x + 0.015, 5.865, 5.895, BALK, 3.875, S)
    b.obj('Rangka kisi fasad', u, bevel=0.002)
    # Pintu belakang dan jendela tinggi di tangga.
    b = Build().box(-2.0, -1.95, 13.8, 14.0, F1, 2.45, S).box(-1.05, -1.0, 13.8, 14.0, F1, 2.45, S).box(-1.95, -1.05, 13.8, 14.0, 2.40, 2.45, S)
    b.box(-1.945, -1.055, 13.87, 13.91, F1 + 0.01, 2.395, M['wood']).rod((-1.15, 13.84, 1.2), (-1.15, 13.84, 1.4), 0.012, S).rod((-1.15, 13.84, 1.3), (-1.15, 13.88, 1.3), 0.008, S)
    b.obj('Pintu belakang', c, bevel=0.003)
    b = Build().box(1.10, 1.15, 13.84, 13.96, 1.60, 6.30, S).box(2.15, 2.20, 13.84, 13.96, 1.60, 6.30, S)
    zs = [1.60, 2.54, 3.48, 4.42, 5.36, 6.25]
    for z in zs:
        b.box(1.15, 2.15, 13.842, 13.958, z, z + 0.05, S)
    for z0, z1 in zip(zs, zs[1:]):
        b.box(1.15, 2.15, 13.894, 13.906, z0 + 0.05, z1, G)
    b.obj('Jendela tangga', u, bevel=0.003)


# ---------------------------------------------------------------- 04 tangga: 20 riser x 0,18 m, tread 0,28 m
def stairs():
    c = '04_Staircase'
    S, G, W = M['steel'], M['glass'], M['wood_x']
    k = 0.18 / 0.28
    tread = Build().box(0.0, 1.02, -0.02, 0.28, -0.05, 0, W).box(0.03, 0.99, 0.004, 0.016, -0.056, -0.049, M['strip']).mesh('Anak tangga jati')
    for i in range(1, 10):
        put(f'Tangga {i:02d}', tread, c, (0.54, 10.18 + (i - 1) * 0.28, F1 + 0.18 * i), bevel=0.004)
        # Trap naik ke bordes lalu berbalik: tread kedua diputar 180 derajat.
        put(f'Tangga {i + 10:02d}', tread, c, (2.76, 12.70 - (i - 1) * 0.28, 2.05 + 0.18 * i), math.pi, bevel=0.004)
    b = Build().box(0.50, 2.79, 12.70, 13.795, 2.00, 2.05, W).box(0.50, 2.79, 12.70, 12.76, 1.90, 2.00, S).box(0.50, 2.79, 13.73, 13.79, 1.90, 2.00, S)
    for x in (0.50, 1.62, 2.73):
        b.box(x, x + 0.06, 12.76, 13.73, 1.90, 2.00, S)
    b.box(0.50, 0.56, 12.70, 12.76, F1, 1.90, S).box(0.44, 0.62, 12.64, 12.82, F1, F1 + 0.012, S)
    b.obj('Bordes', c, bevel=0.004)

    def up(y):
        return F1 + (y - 10.18) * k

    def back(y):
        return 2.05 + (12.70 - y) * k
    b = Build()
    for x in (0.50, 1.56):
        b.prism([(10.02, F1), (10.18 + 0.10 / k, F1), (12.70, up(12.70) - 0.10), (12.70, up(12.70) + 0.20), (10.08, F1 + 0.14)], x, x + 0.04, S, 'X')
    for x in (1.70, 2.755):
        b.prism([(12.70, back(12.70) - 0.10), (12.70, back(12.70) + 0.20), (10.18 + 0.03 / k, F2), (10.18, F2), (10.18, back(10.18) - 0.10)], x, x + 0.04, S, 'X')
    b.obj('Stringer baja', c, bevel=0.003)
    # Kaca pengaman miring dan pegangan bulat 0,95 m di atas ujung tread.
    b = Build()

    def rail(x, f, y0, y1):
        lo, hi = 0.24, 1.06
        b.prism([(y0, f(y0) + lo), (y1, f(y1) + lo), (y1, f(y1) + hi), (y0, f(y0) + hi)], x - 0.006, x + 0.006, G, 'X')
        b.rod((x, y0, f(y0) + 1.13), (x, y1, f(y1) + 1.13), 0.02, S, seg=14)
        for t in (0.03, 0.35, 0.67, 0.97):
            y = y0 + (y1 - y0) * t
            b.rod((x, y, f(y) + 0.15), (x, y, f(y) + 1.12), 0.010, S, seg=8)
    rail(0.52, up, 10.24, 12.70)
    rail(1.58, up, 10.24, 12.66)
    rail(1.72, back, 12.66, 10.24)
    for p, q in (((0.52, 12.70, 3.00), (0.52, 13.78, 3.00)), ((1.58, 12.66, up(12.66) + 1.13), (1.58, 12.78, 3.05)), ((1.58, 12.78, 3.05), (1.72, 12.78, 3.05)), ((1.72, 12.78, 3.05), (1.72, 12.66, back(12.66) + 1.13))):
        b.rod(p, q, 0.02, S, seg=14)
    for y in (12.78, 13.72):
        b.rod((0.52, y, 2.05), (0.52, y, 3.0), 0.010, S)
    b.box(0.514, 0.526, 12.80, 13.70, 2.12, 2.93, G)
    b.obj('Railing tangga', c, bevel=0)
    balustrade(Build(), [((0.47, 13.78), (0.47, 10.15)), ((0.47, 10.15), (1.70, 10.15))], F2, F2 + 1.05, 1.2).obj('Pagar void', '02c_Struktur_Lt2', bevel=0.002)


# ---------------------------------------------------------------- 05 bar lantai 1
FLOOR = F1


def bar():
    c = '05_Interior_Lt1_Bar'
    S, I, W, WY = M['steel'], M['inox'], M['wood'], M['wood_y']
    F, T = FLOOR, FLOOR + 0.90
    b = Build().box(-6.78, -6.18, 7.42, 11.98, F + 0.08, F + 0.86, W).box(-6.78, -6.24, 7.42, 11.98, F, F + 0.08, M['black']).box(-6.784, -6.15, 7.40, 12.0, F + 0.86, T, M['terrazzo'])
    for i in range(1, 6):
        y = 7.42 + i * 0.76
        b.box(-6.184, -6.174, y - 0.003, y + 0.003, F + 0.08, F + 0.86, M['black'])
    b.obj('Backbar', c, bevel=0.004)
    b = Build()
    for z in (1.75, 2.25):
        b.box(-6.80, -6.50, 7.6, 11.8, z, z + 0.04, WY).box(-6.53, -6.51, 7.6, 11.8, z - 0.008, z + 0.002, M['strip'])
    b.obj('Rak melayang', c, bevel=0.003)
    jar = Build().lathe([(0.05, 0), (0.055, 0.01), (0.055, 0.15), (0.045, 0.17)], M['beans'], seg=18).lathe([(0.048, 0.171), (0.048, 0.195)], W, seg=18).mesh('Toples biji kopi')
    mug = Build().lathe([(0.032, 0), (0.04, 0.008), (0.04, 0.085)], M['paper'], seg=18)
    for p, q in (((0.038, 0, 0.02), (0.065, 0, 0.03)), ((0.065, 0, 0.03), (0.065, 0, 0.062)), ((0.065, 0, 0.062), (0.038, 0, 0.072))):
        mug.rod(p, q, 0.005, M['paper'])
    mug = mug.mesh('Mug')
    for i in range(18):
        put(f'Toples {i + 1:02d}', jar, c, (-6.66, 7.78 + i * 0.225, 2.29))
    for i in range(24):
        put(f'Mug {i + 1:02d}', mug, c, (-6.66 + 0.03 * (i % 2), 7.75 + i * 0.17, 1.79), random.uniform(-0.6, 0.6))

    b = Build().box(-4.90, -4.29, 7.45, 11.95, F + 0.10, F + 0.86, W).box(-4.86, -4.35, 7.48, 11.92, F, F + 0.10, M['black']).box(-4.95, -4.20, 7.40, 12.0, F + 0.86, T, M['terrazzo'])
    b.obj('Meja bar', c, bevel=0.005)
    flute = Build().lathe([(0.0125, 0), (0.0125, 0.758)], W, seg=12).mesh('Kisi bar')
    for i in range(100):
        put(f'Kisi bar {i + 1:03d}', flute, c, (-4.285, 7.475 + i * 0.045, F + 0.101))
    for j, y in enumerate((7.445, 11.955)):
        for i in range(13):
            put(f'Kisi ujung {j}{i:02d}', flute, c, (-4.865 + i * 0.045, y, F + 0.101))

    # Mesin espresso 2 grup; barista di sisi -X.
    b = Build()
    for x in (-0.20, 0.20):
        for y in (-0.33, 0.33):
            b.cyl(x, y, 0, 0.05, 0.02, M['black'])
    b.box(-0.26, 0.26, -0.40, 0.40, 0.05, 0.13, I).box(0.02, 0.26, -0.395, 0.395, 0.13, 0.34, I).box(-0.24, 0.26, -0.40, 0.40, 0.33, 0.48, I)
    b.box(-0.25, 0.0, -0.37, 0.37, 0.128, 0.136, M['black']).box(0.255, 0.268, -0.30, 0.30, 0.18, 0.31, W)
    for y in (-0.18, 0.18):
        b.cyl(-0.12, y, 0.27, 0.335, 0.04, I).cyl(-0.12, y, 0.235, 0.268, 0.036, S).rod((-0.15, y, 0.25), (-0.30, y, 0.235), 0.012, M['black'])
        b.box(-0.246, -0.236, y - 0.08, y + 0.08, 0.38, 0.44, M['black'])
    for y in (-0.37, 0.37):
        b.rod((-0.235, y, 0.36), (-0.28, y, 0.30), 0.006, I).rod((-0.28, y, 0.30), (-0.26, y, 0.15), 0.006, I)
    for x in (-0.22, 0.24):
        b.rod((x, -0.38, 0.53), (x, 0.38, 0.53), 0.006, I)
    for y in (-0.38, 0.38):
        b.rod((-0.22, y, 0.53), (0.24, y, 0.53), 0.006, I)
        for x in (-0.22, 0.24):
            b.rod((x, y, 0.475), (x, y, 0.53), 0.006, I)
    for i in range(8):
        b.lathe([(0.028, 0), (0.038, 0.06)], M['paper'], (-0.12 + 0.12 * (i % 3), -0.28 + 0.08 * i, 0.48), 14)
    put('Mesin espresso', b.mesh('Mesin espresso'), c, (-4.60, 9.70, T), bevel=0.004)

    b = Build().box(-0.10, 0.10, -0.08, 0.08, 0, 0.04, S).box(-0.02, 0.09, -0.07, 0.07, 0.04, 0.25, S).box(-0.10, 0.09, -0.07, 0.07, 0.24, 0.32, S).rod((-0.10, 0, 0.17), (-0.02, 0, 0.17), 0.018, I)
    b.lathe([(0.035, 0.32), (0.085, 0.46), (0.085, 0.50)], M['glass'], seg=20).lathe([(0.030, 0.325), (0.070, 0.43)], M['beans'], seg=20).cyl(0, 0, 0.501, 0.515, 0.088, M['black'])
    grinder = b.mesh('Grinder')
    for i, y in enumerate((10.45, 10.75)):
        put(f'Grinder {i + 1}', grinder, c, (-4.62, y, T), bevel=0.003)

    b = Build().box(-0.22, 0.22, -0.38, 0.38, 0, 0.03, W).box(-0.22, 0.22, -0.38, 0.38, 0.39, 0.405, S).box(-0.20, 0.20, -0.36, 0.36, 0.205, 0.213, M['glass'])
    for x0, x1, y0, y1 in ((-0.22, 0.22, -0.38, -0.372), (-0.22, 0.22, 0.372, 0.38), (0.212, 0.22, -0.371, 0.371)):
        b.box(x0, x1, y0, y1, 0.03, 0.39, M['glass'])
    for i in range(5):
        for k, z in enumerate((0.031, 0.214)):
            y = -0.28 + i * 0.14
            if (i + k) % 2:
                b.lathe([(0.03, 0), (0.05, 0.02), (0.045, 0.045), (0.015, 0.06)], M['pastry'], (0.0, y, z), 14)
            else:
                b.box(-0.05, 0.05, y - 0.03, y + 0.03, z, z + 0.05, M['pastry'])
    put('Etalase roti', b.mesh('Etalase roti'), c, (-4.52, 8.55, T), bevel=0.002)

    cup = Build()
    for i in range(9):
        cup.lathe([(0.030, i * 0.012), (0.043, 0.10 + i * 0.012)], M['paper'], seg=18)
    cup = cup.mesh('Tumpukan gelas')
    for i in range(4):
        put(f'Tumpukan gelas {i + 1}', cup, c, (-4.78 + 0.10 * (i % 2), 11.30 + 0.10 * (i // 2), T))
    tum = Build().lathe([(0.032, 0), (0.038, 0.16)], I, seg=20).lathe([(0.040, 0.161), (0.036, 0.18)], M['black'], seg=20).mesh('Tumbler')
    for i in range(2):
        put(f'Tumbler {i + 1}', tum, c, (-4.36, 11.35 + i * 0.12, T))
    sign = Build().box(-0.012, 0.012, -0.16, 0.16, 0.02, 0.14, W).box(-0.05, 0.05, -0.10, 0.10, 0, 0.022, S).obj('Papan PICK-UP', c, (-4.32, 7.70, T), bevel=0.003)
    put('Tulisan PICK-UP', text_mesh('Tulisan PICK-UP', 'PICK-UP', 0.065, 0.002, M['paper']), c, (0.0165, 0, 0.08), (R(90), 0, R(90)), parent=sign)
    till = Build().box(-0.09, 0.09, -0.07, 0.07, 0, 0.02, S).rod((0, 0, 0.018), (-0.01, 0, 0.12), 0.012, S)
    till.box(-0.13, 0.13, -0.006, 0.006, 0, 0.18, M['black'], Matrix.Translation((-0.02, 0, 0.08)) @ Matrix.Rotation(R(90), 4, 'Z') @ Matrix.Rotation(R(-20), 4, 'X'))
    put('Kasir tablet', till.mesh('Kasir tablet'), c, (-4.60, 8.00, T), bevel=0.002)

    # Lampu kap di atas bar, bibir bawah Z 2,40. Kapnya kulit tipis supaya cahayanya keluar.
    out = [(0.17, 0), (0.165, 0.05), (0.13, 0.11), (0.07, 0.15), (0.025, 0.165)]
    b = Build().lathe(out + [(0.02, 0.160), (0.066, 0.144), (0.125, 0.105), (0.160, 0.048), (0.166, 0)], S, seg=32, shell=True)
    b.lathe([(0.02, 0.04), (0.038, 0.065), (0.03, 0.105), (0.015, 0.125)], M['bulb'], seg=18).rod((0, 0, 0.12), (0, 0, 1.08), 0.005, M['black']).cyl(0, 0, 1.075, 1.0985, 0.05, S)
    lamp = b.mesh('Lampu kap')
    for i, y in enumerate(PENDANTS):
        put(f'Lampu kap {i + 1}', lamp, c, (-4.575, y, 2.40))


PENDANTS = (8.30, 9.70, 11.10)

# ---------------------------------------------------------------- QR: algoritma yang sama dengan src/lib/qr.ts di aplikasi


def qr_matrix(text):
    # Versi 1, koreksi M, mode byte, mask 0: paling banyak 14 karakter.
    exp, log, x = [], {}, 1
    for i in range(255):
        exp.append(x)
        log[x] = i
        x = ((x << 1) ^ 0x11d) if x & 128 else x << 1

    def mul(a, b):
        return exp[(log[a] + log[b]) % 255] if a and b else 0
    data = text.encode('ascii')
    assert len(data) <= 14, text
    bits = '0100' + f'{len(data):08b}' + ''.join(f'{v:08b}' for v in data) + '0000'
    bits += '0' * (-len(bits) % 8)
    words = [int(bits[i:i + 8], 2) for i in range(0, len(bits), 8)]
    for i in range(16 - len(words)):
        words.append(0x11 if i % 2 else 0xec)
    gen = [1]
    for i in range(10):
        nxt = [0] * (len(gen) + 1)
        for j, g in enumerate(gen):
            nxt[j] ^= g
            nxt[j + 1] ^= mul(g, exp[i])
        gen = nxt
    rest = words + [0] * 10
    for i in range(16):
        if rest[i]:
            lead = rest[i]
            for j, g in enumerate(gen):
                rest[i + j] ^= mul(g, lead)
    stream = ''.join(f'{v:08b}' for v in words + rest[16:])
    n = 21
    m = [[None] * n for _ in range(n)]
    for r0, c0 in ((0, 0), (0, n - 7), (n - 7, 0)):
        for r in range(-1, 8):
            for c in range(-1, 8):
                if 0 <= r0 + r < n and 0 <= c0 + c < n:
                    ring = max(abs(r - 3), abs(c - 3))
                    m[r0 + r][c0 + c] = ring != 2 and ring <= 3
    for i in range(8, n - 8):
        m[6][i] = m[i][6] = i % 2 == 0
    m[n - 8][8] = True
    for i, ch in enumerate('101010000010010'):
        on = ch == '1'
        if i < 6:
            m[8][i] = on
        elif i < 8:
            m[8][i + 1] = on
        elif i == 8:
            m[7][8] = on
        else:
            m[14 - i][8] = on
        if i < 7:
            m[n - 1 - i][8] = on
        else:
            m[8][n - 15 + i] = on
    k, up, col = 0, True, n - 1
    while col > 0:
        if col == 6:
            col -= 1
        for i in range(n):
            r = n - 1 - i if up else i
            for c in (col, col - 1):
                if m[r][c] is None:
                    m[r][c] = (stream[k] == '1') != ((r + c) % 2 == 0)
                    k += 1
        up = not up
        col -= 2
    return m


def qr_material(code):
    # Satu piksel satu kotak, dengan tepi kosong 4 kotak supaya bisa dipindai.
    q, n = qr_matrix(code), 29
    img = D.images.new(f'QR {code}', n, n)
    px = []
    for r in range(n - 1, -1, -1):
        for c in range(n):
            on = 0 <= r - 4 < 21 and 0 <= c - 4 < 21 and q[r - 4][c - 4]
            px += [0.02, 0.02, 0.02, 1] if on else [0.93, 0.93, 0.92, 1]
    img.pixels.foreach_set(px)
    img.update()
    img.pack()
    m, b, N, _ = base_mat(f'QR {code}', '#EDE7DB', 0.6)
    t = N('ShaderNodeTexImage', (-500, 0), interpolation='Closest')
    t.image = img
    N.link(t.outputs[0], b.inputs['Base Color'])
    return m


# ---------------------------------------------------------------- 05 dan 07 furnitur
FURN = '07_Exterior_Props_Branding'
IN1 = '05_Interior_Lt1_Bar'
MESH = {}


def tent(label, table, loc, rot, c):
    """Kartu nomor meja dua sisi. table.name = isi QR, jadi aplikasi tahu objek mana yang harus berubah."""
    if 'tent' not in MESH:
        MESH['tent'] = Build().prism([(-0.035, 0), (0.035, 0), (0.0, 0.14)], -0.05, 0.05, M['paper'], 'X').box(-0.056, 0.056, -0.042, 0.042, 0, 0.008, M['wood_x']).mesh('Kartu meja', smooth=False)
    card = put(f'Kartu {label}', MESH['tent'], c, loc, rot, parent=table)
    ln = math.hypot(0.035, 0.14)
    up, nor, s = Vector((0, 0.035, 0.14)) / ln, Vector((0, -0.14, 0.035)) / ln, 0.036

    def at(sx, t, off):
        return Vector((sx, -0.035, 0)) + up * t + nor * off
    me = D.meshes.new(f'QR {table.name}')
    me.from_pydata([at(-s, 0.018, 0.004), at(s, 0.018, 0.004), at(s, 0.018 + 2 * s, 0.004), at(-s, 0.018 + 2 * s, 0.004)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
    me.materials.append(qr_material(table.name))
    txt = text_mesh(f'Nomor {label}', label, 0.026, 0.0006, M['black'])
    basis = Matrix((Vector((1, 0, 0)), up, nor)).transposed().to_4x4()
    basis.translation = at(0, 0.108, 0.004)
    txt.transform(basis)
    for side in (0, math.pi):
        put(f'QR {label} {"depan" if not side else "belakang"}', me, c, (0, 0, 0), side, parent=card)
        put(f'Nomor {label} {"depan" if not side else "belakang"}', txt, c, (0, 0, 0), side, parent=card)


def table(label, mesh, loc, card_at, card_rot=0.0, bevel=0.004, c=FURN):
    code = 'MEJA-' + label.replace('-', '')
    o = put(code, mesh, c, loc, bevel=bevel)
    o['label'], o['status'] = label, 'kosong'
    tent(label, o, card_at, card_rot, c)
    return o


def feet(me):
    # Kaki miring dipotong rata di lantai.
    for v in me.vertices:
        v.co.z = max(0.0, v.co.z)
    return me


def furniture():
    S, W, K = M['steel'], M['wood'], M['concrete']
    WX, WY = M['wood_x'], M['wood_y']
    F, G = F1, 0.05
    # Kursi: yang duduk menghadap -Y, sandaran di +Y.
    b = Build().box(-0.21, 0.21, -0.21, 0.21, 0.425, 0.45, WX)
    for x in (-0.18, 0.18):
        b.rod((x * 1.08, -0.195, 0), (x, -0.17, 0.43), 0.012, W, 0.016, 12).rod((x * 1.08, 0.215, 0), (x, 0.175, 0.44), 0.012, W, 0.016, 12).rod((x, 0.175, 0.44), (x, 0.225, 0.80), 0.016, W, 0.012, 12)
        b.rod((x * 1.04, -0.183, 0.21), (x * 1.04, 0.195, 0.21), 0.008, W, seg=8)
    pts = [(-0.21 + 0.42 * i / 8, 0.215 + 0.03 * math.sin(math.pi * i / 8)) for i in range(9)]
    b.prism(pts + [(x, y + 0.018) for x, y in reversed(pts)], 0.66, 0.80, WX, 'Z')
    chair = feet(b.mesh('Kursi jati'))
    b = Build().cyl(0, 0, 0.42, 0.45, 0.165, M['black'], seg=28)
    for a in range(4):
        u = (math.cos(R(45 + 90 * a)), math.sin(R(45 + 90 * a)))
        b.rod((u[0] * 0.19, u[1] * 0.19, 0), (u[0] * 0.12, u[1] * 0.12, 0.425), 0.009, S, seg=10)
    ring = [(0.163 * math.cos(2 * math.pi * i / 16), 0.163 * math.sin(2 * math.pi * i / 16), 0.16) for i in range(17)]
    for p, q in zip(ring, ring[1:]):
        b.rod(p, q, 0.006, S, seg=6)
    stool = feet(b.mesh('Stool bistro'))

    b = Build().box(-0.35, 0.35, -0.35, 0.35, 0.715, 0.75, WY)
    for x in (-0.30, 0.30):
        b.box(x - 0.012, x + 0.012, -0.29, 0.29, 0.69, 0.717, S)
        for y in (-0.29, 0.29):
            b.box(x - 0.015, x + 0.015, y - 0.015, y + 0.015, 0, 0.70, S)
    wfc = b.mesh('Meja WFC')
    for i, y in enumerate((7.15, 8.05, 8.95)):
        o = table(f'M{i + 1:02d}', wfc, (1.86, y, F), (0.12, 0.22, 0.75), R(90), c=IN1)
        put(f'Kursi M{i + 1:02d}', chair, IN1, (-0.76, 0, 0), R(90), bevel=0.004, parent=o)
    com = Build().lathe([(0.585, 0.71), (0.60, 0.72), (0.60, 0.742), (0.59, 0.75)], WX, seg=56).lathe([(0.045, 0.02), (0.045, 0.70), (0.16, 0.712)], S, seg=28).lathe([(0.34, 0), (0.34, 0.012), (0.05, 0.03)], S, seg=40).mesh('Meja komunal')
    o = table('K01', com, (-1.70, 9.80, F), (0, 0, 0.75), R(45), c=IN1)
    for i in range(4):
        a = R(45 + 90 * i)
        put(f'Kursi K01 {i + 1}', chair, IN1, (0.88 * math.cos(a), 0.88 * math.sin(a), 0), math.atan2(-math.cos(a), math.sin(a)), bevel=0.004, parent=o)
    b = Build().lathe([(0.315, 0.715), (0.325, 0.722), (0.325, 0.735), (0.318, 0.74)], S, seg=40)
    for a in (45, 135):
        u = Vector((math.cos(R(a)), math.sin(R(a)), 0)) * 0.25
        side = Vector((-u.y, u.x, 0)).normalized() * 0.012
        b.rod(-u + side + Vector((0, 0, 0)), u * 0.8 + side + Vector((0, 0, 0.72)), 0.011, S, seg=10).rod(u - side, -u * 0.8 - side + Vector((0, 0, 0.72)), 0.011, S, seg=10)
    bistro = feet(b.mesh('Meja bistro'))
    MESH.update(kursi=chair, stool=stool, wfc=wfc, bistro=bistro)
    for i, (x, y) in enumerate(((-5.72, 3.20), (-2.00, 3.20), (5.10, 8.40), (5.10, 11.20))):
        o = table(f'OUT-{i + 1:02d}', bistro, (x, y, G), (0, 0, 0.74), R(20))
        for k, s in enumerate((-1, 1)):
            put(f'Stool OUT-{i + 1:02d} {k + 1}', stool, FURN, (0.06 * s, 0.56 * s, 0), bevel=0.003, parent=o)

    # Sofa banquette dan stop kontak.
    b = Build().box(2.33, 2.784, 6.82, 9.58, F, F + 0.10, M['black']).box(2.25, 2.784, 6.80, 9.60, F + 0.10, F + 0.32, W)
    for i in range(3):
        y0, w = 6.80 + i * 0.9333, 0.9333
        b.box(2.25, 2.66, y0 + 0.006, y0 + w - 0.006, F + 0.32, F + 0.45, M['fabric']).box(2.64, 2.784, y0 + 0.006, y0 + w - 0.006, F + 0.45, F + 0.90, M['fabric'])
    b.obj('Sofa banquette', IN1, bevel=0.018)
    plate = Build().box(2.790, 2.802, -0.06, 0.06, -0.04, 0.04, M['paper'])
    for y in (-0.028, 0.028):
        plate.rod((2.787, y, 0), (2.795, y, 0), 0.018, M['black'], seg=16)
    plate = plate.mesh('Stop kontak')
    for i, y in enumerate((7.15, 8.05, 8.95)):
        # 1,10 m dari lantai: tepat di atas sandaran sofa.
        put(f'Stop kontak {i + 1}', plate, IN1, (0, y, F + 1.10), bevel=0.002)

    Build().box(-6.40, -1.90, 0.95, 1.25, G - 0.02, G + 0.36, K).box(-6.50, -1.80, 0.80, 1.30, G + 0.35, G + 0.45, K).obj('Bangku beton', FURN, bevel=0.01)

    # Papan menu lipat.
    b = Build()
    for s in (1, -1):
        mt = Matrix.Translation((0, s * 0.19, 0)) @ Matrix.Rotation(R(11 * s), 4, 'X')
        b.box(-0.30, 0.30, -0.012, 0.012, 0, 0.98, W, mt).box(-0.255, 0.255, -0.016, 0.016, 0.12, 0.93, M['chalk'], mt)
    board = b.obj('Papan menu', FURN, (1.0, 1.40, G), bevel=0.003)
    board.rotation_euler.z = R(12)
    for i, (t, size, z) in enumerate(((SIGN_TEXT, 0.075, 0.82), ('Kopi susu aren', 0.05, 0.66), ('Es kopi susu', 0.05, 0.55), ('Matcha latte', 0.05, 0.44), ('Croissant hangat', 0.05, 0.33))):
        me = text_mesh(f'Menu {i + 1}', t, size, 0.0008, M['paper'])
        me.transform(Matrix.Translation((0, -0.19, 0)) @ Matrix.Rotation(R(-11), 4, 'X') @ Matrix.Translation((0, -0.0185, z)) @ Matrix.Rotation(R(90), 4, 'X'))
        put(f'Menu {i + 1}', me, FURN, parent=board)

    # Huruf timbul 4 cm di fascia balkon, 4 cm dari permukaannya, dengan LED di baliknya. Tepat di atas jalur ramp.
    at = (-0.15, 4.54, 3.69)
    put('Tanda nama', text_mesh('Tanda nama', SIGN_TEXT, 0.36, 0.02, M['sign']), '02c_Struktur_Lt2', at, (R(90), 0, 0))
    put('Tanda nama LED', text_mesh('Tanda nama LED', SIGN_TEXT, 0.36, 0.003, M['halo'], 0.010), '02c_Struktur_Lt2', (at[0], 4.572, at[2]), (R(90), 0, 0))
    b = Build()
    for x in (-1.0, -0.4, 0.15, 0.7):
        b.rod((x, 4.56, 3.69), (x, 4.60, 3.69), 0.004, S)
    b.obj('Dudukan tanda nama', '02c_Struktur_Lt2', bevel=0)


# ---------------------------------------------------------------- 06 lantai 2: meeting room dan lounge
def panel(name, c, pts, m, **kw):
    # Bidang bergambar: pts dari kiri bawah berlawanan jarum jam.
    me = D.meshes.new(name)
    me.from_pydata(pts, [], [(0, 1, 2, 3)])
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
    me.materials.append(m)
    return put(name, me, c, **kw)


def screen(name, w, h, rects, strength):
    # Gambar layar dari kotak-kotak (x, y, lebar, tinggi, warna), titik nol di kiri atas.
    px = np.ones((h, w, 4), dtype=np.float32)
    for x, y, a, b, col in rects:
        px[int(y * h):int((y + b) * h), int(x * w):int((x + a) * w), :3] = [int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    img = D.images.new(name, w, h)
    img.pixels.foreach_set(px[::-1].ravel())
    img.update()
    img.pack()
    m, b, N, _ = base_mat(name, '#101418', 0.25)
    t = N('ShaderNodeTexImage', (-500, 0))
    t.image = img
    N.link(t.outputs[0], b.inputs['Base Color'])
    N.link(t.outputs[0], b.inputs['Emission Color' if 'Emission Color' in b.inputs else 'Emission'])
    set_bsdf_input(b, 'Emission Strength', strength)
    return m


def meeting_room():
    c = '06_Interior_Lt2_Meeting_Lounge'
    S, G, W, FR = M['steel'], M['glass'], M['wood'], M['frost']
    Z, T = F2, C2
    x0, x1, y0, y1 = -6.8, -1.60, 8.80, 13.80
    # Partisi kaca akustik, bingkai 4 x 8 cm.
    b, film, glassy = Build(), Build(), Build()
    fronts, sides = [-6.78, -5.78, -4.79, -3.80, -2.82], [8.84, 10.06, 11.29, 12.52, 13.78]
    b.box(x0, -2.80, y0 - 0.04, y0 + 0.04, Z, Z + 0.06, S).box(x0, -1.80, y0 - 0.04, y0 + 0.04, T - 0.06, T, S).box(-2.80, -1.80, y0 - 0.04, y0 + 0.04, 6.25, 6.29, S)
    b.box(x1 - 0.04, x1 + 0.04, y0 + 0.04, y1, Z, Z + 0.06, S).box(x1 - 0.04, x1 + 0.04, y0 + 0.04, y1, T - 0.06, T, S)
    for x in fronts:
        b.box(x - 0.02, x + 0.02, y0 - 0.038, y0 + 0.038, Z + 0.06, T - 0.06, S)
    for y in sides[1:]:
        b.box(x1 - 0.038, x1 + 0.038, y - 0.02, y + 0.02, Z + 0.06, T - 0.06, S)
    b.box(-1.80, x1 + 0.04, y0 - 0.04, y0 + 0.04, Z, T, S)
    for p, q in zip(fronts, fronts[1:]):
        glassy.box(p + 0.02, q - 0.02, y0 - 0.006, y0 + 0.006, Z + 0.06, T - 0.06, G)
        film.box(p + 0.02, q - 0.02, y0 + 0.011, y0 + 0.012, 4.85, 5.50, FR)
    glassy.box(-2.80, -1.80, y0 - 0.006, y0 + 0.006, 6.29, T - 0.06, G)
    for p, q in zip(sides, sides[1:]):
        glassy.box(x1 - 0.006, x1 + 0.006, p + 0.02, q - 0.02, Z + 0.06, T - 0.06, G)
        film.box(x1 - 0.012, x1 - 0.011, p + 0.02, q - 0.02, 4.85, 5.50, FR)
    b.obj('Bingkai partisi meeting', c, bevel=0.002)
    glassy.obj('Kaca partisi meeting', c, bevel=0)
    film.obj('Film buram partisi', c, bevel=0)
    d = leaf(Build(), 0.99, 2.39)
    d.box(0.05, 0.94, 0.011, 0.012, 1.0, 1.65, FR)
    for y in (-0.06, 0.06):
        d.rod((0.90, y, 0.80), (0.90, y, 1.40), 0.012, S, seg=12)
    for z in (0.9, 1.3):
        d.rod((0.90, -0.06, z), (0.90, 0.06, z), 0.006, S)
    put('Pintu meeting room', d.mesh('Pintu meeting room'), c, (-2.775, y0 - 0.047, Z + 0.005), R(-80), bevel=0.002)

    # Tablet status di luar kusen pintu.
    Build().box(-1.81, -1.59, 8.742, 8.756, 5.125, 5.275, M['black']).obj('Tablet booking', c, bevel=0.004)
    panel('Layar booking', c, [(-1.80, 8.737, 5.135), (-1.60, 8.737, 5.135), (-1.60, 8.737, 5.265), (-1.80, 8.737, 5.265)],
          screen('Layar booking', 200, 130, [(0, 0, 1, 1, '#0F7F78'), (0, 0.80, 1, 0.20, '#0A5C66')], 1.6))
    for t, size, z in (('MEETING ROOM', 0.021, 5.222), ('AVAILABLE', 0.028, 5.183), (SIGN_TEXT, 0.012, 5.148)):
        put(f'Layar booking {t}', text_mesh(f'Layar booking {t}', t, size, 0.0004, M['screen_ink']), c, (-1.70, 8.7345, z), (R(90), 0, 0))

    # Meja konferensi 1,10 x 2,80 m, tepi atas miring ke dalam.
    top = [(-0.52, 0), (0.52, 0), (0.55, 0.030), (0.55, 0.045), (-0.55, 0.045), (-0.55, 0.030)]
    b = Build().prism(top, -1.40, 1.40, M['wood_y']).box(-0.09, 0.09, -0.35, 0.35, 0.0452, 0.049, M['black'])
    for y in (-0.22, 0, 0.22):
        b.box(-0.05, 0.05, y - 0.05, y + 0.05, 0.0485, 0.052, S)
    for y in (-0.95, 0.95):
        b.box(-0.42, 0.42, y - 0.04, y + 0.04, -0.04, 0, S).box(-0.42, 0.42, y - 0.04, y + 0.04, -0.705, -0.675, S)
        for x in (-0.36, 0.36):
            b.box(x - 0.03, x + 0.03, y - 0.03, y + 0.03, -0.675, -0.04, S)
    b.box(-0.03, 0.03, -0.91, 0.91, -0.04, -0.002, S)
    meja = put('RUANG-MEETING', b.mesh('Meja konferensi'), c, (-4.20, 11.30, Z + 0.705), bevel=0.003)
    meja['label'], meja['status'], meja['kapasitas'] = 'Meeting Room', 'kosong', 8

    # Kursi rapat: yang duduk menghadap -Y.
    b, K = Build(), M['fabric2']
    for i in range(5):
        a = R(90 + 72 * i)
        u = Vector((math.cos(a), math.sin(a), 0))
        b.rod(u * 0.02 + Vector((0, 0, 0.095)), u * 0.29 + Vector((0, 0, 0.065)), 0.018, S, 0.012, 8)
        b.rod(u * 0.29 + Vector((-u.y * 0.014, u.x * 0.014, 0.026)), u * 0.29 + Vector((u.y * 0.014, -u.x * 0.014, 0.026)), 0.026, M['black'], seg=14)
    b.cyl(0, 0, 0.08, 0.41, 0.026, S, seg=16).box(-0.11, 0.11, -0.11, 0.11, 0.405, 0.425, S)
    arc = [(-0.24 + 0.48 * i / 10, 0.19 + 0.05 * math.sin(math.pi * i / 10)) for i in range(11)]
    b.box(-0.245, 0.245, -0.25, 0.22, 0.425, 0.50, K).prism(arc + [(x, y + 0.045) for x, y in reversed(arc)], 0.57, 1.00, K, 'Z')
    b.box(-0.03, 0.03, 0.20, 0.30, 0.405, 0.425, S).box(-0.03, 0.03, 0.285, 0.30, 0.405, 0.80, S)
    for x in (-0.285, 0.265):
        b.box(x, x + 0.02, -0.02, 0.02, 0.41, 0.66, S).box(x - 0.015, x + 0.035, -0.15, 0.13, 0.66, 0.685, M['black'])
        b.box(min(x, 0.1), max(x + 0.02, -0.1), -0.02, 0.02, 0.405, 0.42, S)
    kursi = b.mesh('Kursi rapat')
    for i, y in enumerate((10.28, 10.96, 11.64, 12.32)):
        put(f'Kursi rapat {i + 1}', kursi, c, (-5.12, y, Z), R(90) + random.uniform(-0.08, 0.08), bevel=0.008)
        put(f'Kursi rapat {i + 5}', kursi, c, (-3.28, y, Z), R(-90) + random.uniform(-0.08, 0.08), bevel=0.008)

    # Panel akustik, TV 65 inci, papan tulis kaca.
    Build().box(-5.70, -2.70, 13.785, 13.798, 3.95, 6.80, M['black']).obj('Alas panel akustik', c, bevel=0)
    slat = Build().box(-0.0175, 0.0175, 13.757, 13.785, 3.95, 6.80, W).mesh('Slat akustik')
    for i in range(54):
        put(f'Slat akustik {i + 1:02d}', slat, c, (-5.675 + i * 0.0551, 0, 0))
    Build().box(-4.92, -3.48, 13.715, 13.750, 4.89, 5.71, M['black']).obj('TV 65 inci', c, bevel=0.004)
    bars = [(0.08 + i * 0.075, 0.82 - h, 0.045, h, '#E8703A' if i == 5 else '#3F7C8C') for i, h in enumerate((0.18, 0.24, 0.21, 0.32, 0.36, 0.46))]
    slide = [(0, 0, 1, 1, '#F3EDE2'), (0, 0, 1, 0.16, '#1F3340'), (0.08, 0.82, 0.45, 0.008, '#1F3340'), (0.60, 0.30, 0.32, 0.20, '#F2C879'), (0.60, 0.56, 0.32, 0.26, '#D9E3E2')]
    slide += [(0.63, 0.61 + i * 0.06, w, 0.022, '#5B7078') for i, w in enumerate((0.24, 0.20, 0.26))]
    panel('Layar TV', c, [(-4.91, 13.711, 4.90), (-3.49, 13.711, 4.90), (-3.49, 13.711, 5.70), (-4.91, 13.711, 5.70)], screen('Layar TV', 710, 400, slide + bars, 1.1))
    for t, size, x, z, mt in (('RENCANA MENU BARU', 0.075, -4.22, 5.633, 'screen_ink'), (SIGN_TEXT, 0.085, -3.83, 5.38, 'black')):
        put(f'Layar TV {t}', text_mesh(f'Layar TV {t}', t, size, 0.0005, M[mt]), c, (x, 13.7085, z), (R(90), 0, 0))
    b = Build().box(-6.752, -6.740, 10.40, 12.20, 4.75, 5.75, FR).box(-6.752, -6.66, 10.60, 12.00, 4.69, 4.71, S)
    for y in (10.50, 12.10):
        for z in (4.85, 5.65):
            b.rod((-6.80, y, z), (-6.734, y, z), 0.012, M['inox'], seg=14)
    for i, m in enumerate(('black', 'pen_red', 'pen_blue')):
        b.rod((-6.70, 10.9 + i * 0.16, 4.719), (-6.70, 11.02 + i * 0.16, 4.719), 0.008, M[m], seg=10)
    b.obj('Papan tulis kaca', c, bevel=0.002)
    b = Build().box(-0.03, 0.03, -1.10, 1.10, 0.004, 0.06, S).box(-0.026, 0.026, -1.08, 1.08, 0, 0.0045, M['bulb_cool'])
    for y in (-0.8, 0.8):
        b.rod((0, y, 0.06), (0, y, C2 - 6.0 - 0.002), 0.002, M['black'], seg=6).cyl(0, y, C2 - 6.0 - 0.02, C2 - 6.0, 0.03, S)
    put('Lampu linear meeting', b.mesh('Lampu linear meeting'), c, (-4.20, 11.30, 6.0), bevel=0.002)


def lounge():
    c = '06_Interior_Lt2_Meeting_Lounge'
    S, W = M['steel'], M['wood_x']
    Z = F2
    b = Build().box(-6.60, -2.20, 6.25, 6.75, Z + 0.71, Z + 0.75, W)
    for x in (-6.50, -4.42, -2.34):
        b.box(x, x + 0.04, 6.30, 6.70, Z + 0.67, Z + 0.71, S).box(x, x + 0.04, 6.66, 6.70, Z, Z + 0.67, S).box(x, x + 0.04, 6.30, 6.34, Z, Z + 0.67, S)
    b.obj('Meja jendela', c, bevel=0.004)
    for i, x in enumerate((-6.0, -4.95, -3.85, -2.80)):
        put(f'Stool jendela {i + 1}', MESH['stool'], c, (x, 7.02, Z), R(17 * i), bevel=0.003)
    for i, y in enumerate((7.55, 8.75)):
        o = table(f'M{i + 5:02d}', MESH['wfc'], (-0.20, y, Z), (0.12, 0.22, 0.75), c=c)
        put(f'Kursi M{i + 5:02d}', MESH['kursi'], c, (0.72, 0, 0), R(-90), bevel=0.004, parent=o)
    # Sofa dua dudukan menghadap ke dalam, dan meja kopi rendah.
    b, K = Build(), M['fabric']
    b.box(1.98, 2.76, 6.72, 8.40, Z + 0.10, Z + 0.26, K)
    for x in (2.04, 2.70):
        for y in (6.80, 8.32):
            b.rod((x, y, Z), (x, y, Z + 0.11), 0.014, M['wood'], 0.02, 12)
    for y in (6.89, 7.565):
        b.box(1.95, 2.58, y, y + 0.665, Z + 0.262, Z + 0.43, K).box(2.50, 2.70, y + 0.01, y + 0.655, Z + 0.432, Z + 0.80, K)
    b.box(2.64, 2.77, 6.72, 8.40, Z + 0.26, Z + 0.72, K).box(1.98, 2.64, 6.72, 6.885, Z + 0.26, Z + 0.58, K).box(1.98, 2.64, 8.235, 8.40, Z + 0.26, Z + 0.58, K)
    b.obj('Sofa lounge', c, bevel=0.03)
    b = Build().lathe([(0.285, 0.355), (0.30, 0.365), (0.30, 0.378), (0.29, 0.385)], W, seg=48)
    for a in range(3):
        u = Vector((math.cos(R(90 + 120 * a)), math.sin(R(90 + 120 * a)), 0))
        b.rod(u * 0.24, u * 0.16 + Vector((0, 0, 0.357)), 0.011, S, seg=10)
    put('Meja kopi', feet(b.mesh('Meja kopi')), c, (1.42, 7.55, Z), bevel=0.003)
    # Balkon: dua meja bistro, bangkunya berjajar mengikuti pagar.
    for i, x in enumerate((-5.35, 1.65)):
        o = table(f'OUT-{i + 5:02d}', MESH['bistro'], (x, 5.34, BALK), (0, 0, 0.74), R(10), c=c)
        for k, s in enumerate((-1, 1)):
            put(f'Stool OUT-{i + 5:02d} {k + 1}', MESH['stool'], c, (0.56 * s, 0.05 * s, 0), bevel=0.003, parent=o)


# ---------------------------------------------------------------- 08 tanaman
def leaf_cluster(name, m, n, length, spread, flat):
    # Daun pipih yang sedikit terlipat di tulangnya, menyebar dari ujung ranting.
    b = Build()
    for _ in range(n):
        a = random.uniform(0, 2 * math.pi)
        r = spread * math.sqrt(random.random())
        base = Vector((r * math.cos(a), r * math.sin(a), random.uniform(-flat, flat)))
        d = Vector((math.cos(a + random.uniform(-0.9, 0.9)), math.sin(a + random.uniform(-0.9, 0.9)), random.uniform(-0.25, 0.35))).normalized()
        side = d.cross(Vector((random.uniform(-0.4, 0.4), random.uniform(-0.4, 0.4), 1))).normalized()
        up = side.cross(d)
        ln = length * random.uniform(0.7, 1.25)
        # Bentuk daun: pangkal menyempit, melebar di tengah, ujung lancip, terlipat di tulangnya.
        rows = [base + d * ln * t - up * ln * 0.10 * t * t for t in (0, 0.28, 0.62, 1)]
        left, right = ([q + side * ln * k * w + up * ln * 0.06 for q, w in zip(rows[1:3], (0.19, 0.23))] for k in (1, -1))
        b.faces([*rows, *left, *right], [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (0, 6, 1), (1, 6, 7, 2), (2, 7, 3)], m)
    return b.mesh(name, smooth=False, solid=False)


def branch(b, p, d, length, r0, r1, m, sag=0.0, segs=4, seg=7):
    # Ranting melengkung lembut; mengembalikan titik-titiknya.
    pts = [Vector(p)]
    d = Vector(d).normalized()
    for i in range(segs):
        d = (d + Vector((random.uniform(-0.08, 0.08), random.uniform(-0.08, 0.08), sag))).normalized()
        pts.append(pts[-1] + d * length / segs)
    b.tube(pts, r0, r1, m, seg)
    return pts, d


def trees():
    c = '08_Landscape_Foliage'
    # Ketapang kencana: payung-payung mendatar bertingkat.
    root = put('Ketapang kencana', None, c, (-3.90, 2.68, 0.48))
    b = Build()
    trunk, _ = branch(b, (0, 0, 0), (0.02, 0.01, 1), 5.60, 0.085, 0.018, M['bark'], 0.02, 10, 12)
    tufts = [leaf_cluster(f'Rumpun ketapang {i}', M['leaf'], 50, 0.08, 0.24, 0.035) for i in range(3)]
    spots = []
    for z, reach, n in ((1.65, 1.65, 6), (2.45, 1.55, 6), (3.20, 1.35, 5), (3.95, 1.10, 5), (4.65, 0.80, 5), (5.25, 0.48, 4)):
        k = min(9, int(z / 0.56))
        start = trunk[k].lerp(trunk[k + 1], z / 0.56 - k)
        off = random.uniform(0, 6.28)
        for i in range(n):
            a = off + 2 * math.pi * i / n + random.uniform(-0.2, 0.2)
            pts, d = branch(b, start, (math.cos(a), math.sin(a), 0.16), reach * random.uniform(0.85, 1.0), 0.020, 0.006, M['bark'], -0.02, 5, 6)
            spots += [(p, 1.0) for p in pts[2:]]
            for s in (-1, 1):
                sub, _ = branch(b, pts[2], (math.cos(a + s * 0.65), math.sin(a + s * 0.65), 0.05), reach * 0.5, 0.010, 0.004, M['bark'], 0, 3, 5)
                spots += [(p, 0.9) for p in sub[1:]]
    spots.append((trunk[-1], 0.9))
    put('Batang ketapang', b.mesh('Batang ketapang'), c, parent=root)
    for i, (p, s) in enumerate(spots):
        put(f'Daun ketapang {i:03d}', random.choice(tufts), c, p + Vector((0, 0, 0.03)), random.uniform(0, 6.28), parent=root, scale=s * random.uniform(0.85, 1.2))

    # Peneduh trotoar: tajuk lebar yang bercabang berulang.
    root = put('Pohon peneduh', None, c, (9.55, -1.70, 0.0))
    b = Build()
    Build().box(9.00, 10.10, -2.25, -1.15, -0.05, 0.008, M['soil']).obj('Lubang tanam', c, bevel=0)
    tufts = [leaf_cluster(f'Rumpun peneduh {i}', M['leaf2'], 100, 0.105, 0.42, 0.16) for i in range(3)]
    spots = []

    def fork(p, d, length, r, depth):
        pts, d = branch(b, p, d, length, r, r * 0.62, M['bark'], 0.03 if depth < 2 else -0.03, 6 if depth < 2 else 4, 14 if depth < 2 else 6)
        if depth >= 2:
            spots.extend(pts[2:])
        if depth == 4:
            return
        n = 3 if depth else 4
        off = random.uniform(0, 6.28)
        for i in range(n):
            a = off + 2 * math.pi * i / n + random.uniform(-0.3, 0.3)
            tilt = random.uniform(0.55, 0.85)
            out = Vector((math.cos(a), math.sin(a), 0))
            fork(pts[-1], d * (1 - tilt * 0.5) + out * tilt, length * random.uniform(0.62, 0.74), r * 0.6, depth + 1)
    fork((0, 0, -0.02), (0.02, 0.05, 1), 3.3, 0.17, 0)
    put('Batang peneduh', b.mesh('Batang peneduh'), c, parent=root)
    for i, p in enumerate(spots[::1 if len(spots) < 420 else 2]):
        put(f'Daun peneduh {i:03d}', random.choice(tufts), c, p, (random.uniform(-0.4, 0.4), random.uniform(-0.4, 0.4), random.uniform(0, 6.28)), parent=root, scale=random.uniform(0.8, 1.2))


def blade(b, p, a, length, width, lift, droop, m, segs=6, shape=lambda t: math.sin(math.pi * min(1, t * 0.92 + 0.06))):
    # Satu helai daun yang melengkung, terlipat di tulang tengahnya.
    out, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
    p, pitch, rows = Vector(p), lift, []
    for i in range(segs + 1):
        t = i / segs
        w = width * 0.5 * shape(t)
        rows.append((p + side * w + Vector((0, 0, w * 0.35)), p.copy(), p - side * w + Vector((0, 0, w * 0.35))))
        p = p + (out * math.cos(pitch) + Vector((0, 0, math.sin(pitch)))) * length / segs
        pitch -= droop / segs
    for q, r in zip(rows, rows[1:]):
        b.faces([q[0], q[1], r[1], r[0]], [(0, 1, 2, 3)], m).faces([q[1], q[2], r[2], r[1]], [(0, 1, 2, 3)], m)


def procedural_shrubs():
    L = M['leaf3']
    fern, broad, tall = Build(), Build(), Build()
    for i in range(16):
        a = 2 * math.pi * i / 16 + random.uniform(-0.15, 0.15)
        n, ln, lift = 11, random.uniform(0.36, 0.5), random.uniform(0.9, 1.25)
        p, pitch = Vector((0, 0, 0)), lift
        out = Vector((math.cos(a), math.sin(a), 0))
        for k in range(n):
            q = p + (out * math.cos(pitch) + Vector((0, 0, math.sin(pitch)))) * ln / n
            fern.rod(p, q, 0.0025, L, seg=3)
            if k:
                w = 0.13 * math.sin(math.pi * (k + 1) / (n + 1)) + 0.02
                for s in (-1, 1):
                    blade(fern, p, a + s * 1.25, w, 0.030, 0.15, 0.5, L, 2)
            p, pitch = q, pitch - 1.6 / n
    for i in range(11):
        a = 2.4 * i + random.uniform(-0.2, 0.2)
        h, r = random.uniform(0.18, 0.46), random.uniform(0.05, 0.17)
        top = Vector((r * math.cos(a), r * math.sin(a), h))
        broad.rod((0.02 * math.cos(a), 0.02 * math.sin(a), 0), top, 0.006, L, 0.004, 6)
        blade(broad, top, a, random.uniform(0.24, 0.34), random.uniform(0.17, 0.23), 0.35, 1.3, L, 7)
    for i in range(14):
        a = random.uniform(0, 6.28)
        blade(tall, (0.05 * math.cos(a), 0.05 * math.sin(a), 0), a, random.uniform(0.45, 0.75), 0.05, random.uniform(1.25, 1.5), random.uniform(0.2, 0.7), L, 6, lambda t: 1 - t ** 3)
    return [x.mesh(n, solid=False) for x, n in ((fern, 'Pakis'), (broad, 'Daun lebar'), (tall, 'Lidah mertua'))]


def plants():
    # Tanaman Poly Haven kalau pustakanya ada, kalau tidak pakai semak buatan sendiri.
    path = os.path.join(TEKSTUR, 'tanaman.blend')
    if os.path.exists(path):
        with D.libraries.load(path, link=False) as (src, dst):
            dst.meshes = list(src.meshes)
        got = {m.name: m for m in dst.meshes}
        kinds = [got[k] for k in ('Pakis A', 'Anthurium A', 'Calathea A', 'Pakis B', 'Anthurium B', 'Calathea B', 'Pakis C', 'Anthurium C') if k in got]
        return kinds, [got[k] for k in ('Pot gerabah', 'Pot tanah', 'Pot daun') if k in got], 1.0
    return procedural_shrubs(), [], 0.95


def shrubs():
    c, up = '08_Landscape_Foliage', '08b_Tanaman_Lt2'
    kinds, pot, size = plants()
    spots = []
    for x0, x1, y0, y1, zb, z in PLANTERS + PLANTERS2:
        wide = min(x1 - x0, y1 - y0)
        long_x = x1 - x0 > y1 - y0
        ln = (x1 - x0 if long_x else y1 - y0) - 0.36
        n = max(2, round(ln / (0.36 if wide > 0.4 else 0.26)))
        for i in range(n + 1):
            t = 0.18 + ln * i / n
            x, y = (x0 + t, (y0 + y1) / 2) if long_x else ((x0 + x1) / 2, y0 + t)
            spots.append((x, y, z - 0.05, min(1.0, wide / 0.62), up if zb > 3 else c))
    spots += [(-3.90 + 0.52 * math.cos(a), 2.68 + 0.50 * math.sin(a), 0.50, 0.75, c) for a in (0.1, 0.9, 1.9, 2.8, 3.7, 4.6, 5.5)]
    for i, (x, y, z, s, where) in enumerate(spots):
        put(f'Semak {i + 1:02d}', kinds[(i * 3 + i // 4) % len(kinds)], where, (x, y, z), random.uniform(0, 6.28), scale=size * s * random.uniform(0.85, 1.12))
    if pot:
        for i, (x, y, z, s, where) in enumerate(((2.44, 10.02, F1, 1.0, c), (2.46, 8.86, F2, 1.0, up), (-6.44, 9.20, F2, 1.05, up), (-6.45, 6.62, F1, 0.95, c))):
            root = put(f'Pot tanaman {i + 1}', None, where, (x, y, z), R(70 * i), scale=s)
            for me in pot:
                put(f'{me.name} {i + 1}', me, where, parent=root)


# ---------------------------------------------------------------- 09 lampu
def light(name, kind, loc, watt, k, aim=None, c='09_Lighting', **kw):
    d = D.lights.new(name, kind)
    d.energy = watt
    if hasattr(d, 'use_temperature'):
        d.use_temperature, d.temperature = True, k
    else:
        d.color = kelvin(k)
    for a, v in kw.items():
        setattr(d, a, v)
    o = put(name, d, c, loc)
    if aim is not None:
        o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


BOLLARDS = ((-1.10, 0.80), (-1.10, 2.90), (3.25, 4.15), (6.00, 6.35))


def sky():
    w = D.worlds.get('Senja 17.45') or D.worlds.new('Senja 17.45')
    bpy.context.scene.world = w
    if not w.node_tree:
        w.use_nodes = True
    w.node_tree.nodes.clear()
    N = Nodes(w.node_tree)
    co, sep = N('ShaderNodeTexCoord', (-1100, 0)), N('ShaderNodeSeparateXYZ', (-900, 0))
    ramp, bg, out = N('ShaderNodeValToRGB', (-600, 0)), N('ShaderNodeBackground', (100, 0)), N('ShaderNodeOutputWorld', (300, 0))
    N.link(co.outputs['Generated'], sep.inputs[0])
    N.link(N.rng(sep.outputs[2], 0, 1, 0.0, 0.85), ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].color, e[1].color = srgb_to_linear('#414E70'), srgb_to_linear('#0B1224')
    e.new(0.38).color = srgb_to_linear('#192746')
    col = ramp.outputs[0]
    path = os.path.join(TEKSTUR, 'langit_senja.hdr')
    if os.path.exists(path):
        # Langit Poly Haven memberi awan dan arah cahaya, gradasi blue hour memberi warnanya.
        mp = N('ShaderNodeMapping', (-900, -350))
        mp.inputs['Rotation'].default_value = (0, 0, R(SKY_TURN))
        N.link(co.outputs['Generated'], mp.inputs[0])
        t = N('ShaderNodeTexEnvironment', (-700, -350))
        t.image = D.images.load(path, check_existing=True)
        N.link(mp.outputs[0], t.inputs[0])
        deep = N.mix(1.0, t.outputs[0], (0.07, 0.11, 0.25, 1), 'MULTIPLY')
        col = N.mix(0.55, col, deep)
    N.link(col, bg.inputs[0])
    bg.inputs[1].default_value = 0.75
    N.link(bg.outputs[0], out.inputs[0])


def lighting():
    sky()
    c, u = '09_Lighting', '09b_Lampu_Lt2'

    def down(name, x, y, z, w, k=3000, c=c, sx=0.9, sy=0.25):
        light(name, 'AREA', (x, y, z), w, k, (x, y, z - 1), c, shape='RECTANGLE', size=sx, size_y=sy, spread=R(130))
    for i, (x, y) in enumerate(((-5.55, 8.4), (-5.55, 11.0), (-3.1, 7.6), (-3.1, 12.4), (-0.6, 7.8), (-0.6, 12.2), (1.6, 8.0))):
        down(f'Plafon Lt1 {i + 1}', x, y, C1 - 0.02, 38, 2950)
    for i, (x, y) in enumerate(((-5.4, 7.5), (-2.9, 7.5), (-0.3, 7.7), (1.8, 7.6), (-0.5, 11.6), (1.65, 12.0))):
        down(f'Plafon Lt2 {i + 1}', x, y, C2 - 0.02, 52, 2950, u)
    light('Linear meeting', 'AREA', (-4.20, 11.30, 5.985), 90, 3800, (-4.20, 11.30, 5), u, shape='RECTANGLE', size=0.05, size_y=2.16)
    for i, (x, y) in enumerate(((-6.0, 9.7), (-2.4, 9.7), (-6.0, 12.7), (-2.4, 12.7))):
        down(f'Plafon meeting {i + 1}', x, y, C2 - 0.02, 26, 3800, u, 0.3, 0.3)
    for i, y in enumerate(PENDANTS):
        light(f'Lampu bar {i + 1}', 'SPOT', (-4.575, y, 2.43), 75, 2700, (-4.575, y, 1), spot_size=R(115), spot_blend=0.6, shadow_soft_size=0.04)
    for i, z in enumerate((1.735, 2.235)):
        light(f'Lampu rak {i + 1}', 'AREA', (-6.52, 9.7, z), 9, 3000, (-6.62, 9.7, 0.5), shape='RECTANGLE', size=4.1, size_y=0.03)
    # LED di bawah balkon menyapu teras dan fascia; sorot kecil di teritisan menerangi balkon.
    light('LED balkon', 'AREA', (-2.0, 4.74, C1 - 0.006), 45, 3000, (-2.0, 5.0, 0), shape='RECTANGLE', size=9.6, size_y=0.04)
    light('LED tanda nama', 'AREA', (-0.15, 4.44, 3.42), 5, 2900, (-0.15, 4.62, 3.75), shape='RECTANGLE', size=2.6, size_y=0.03)
    for i, x in enumerate((-5.0, -2.8, -0.2, 2.0)):
        light(f'Teritisan {i + 1}', 'SPOT', (x, 5.30, under(x) - 0.06), 48, 3000, (x, 5.45, BALK), u, spot_size=R(75), spot_blend=0.6, shadow_soft_size=0.04)
    for i, (x, y, z) in enumerate(((1.08, 11.4, 1.0), (2.25, 11.6, 2.55))):
        o = light(f'LED tangga {i + 1}', 'POINT', (x, y, z), 9, 2900, shadow_soft_size=0.05)
        o.visible_camera = o.visible_glossy = o.visible_transmission = False
    for i, x in enumerate((-4.7, -3.1)):
        light(f'Sorot ketapang {i + 1}', 'SPOT', (x + 0.25, 1.90 if i else 3.46, 0.60), 95, 3000, (-3.9, 2.68, 4.2), spot_size=R(50), spot_blend=0.5, shadow_soft_size=0.05)
    for i, x in enumerate((-0.8, 1.6, 4.0, 6.0)):
        light(f'Sorot bata {i + 1}', 'SPOT', (x, 17.35, 0.10), 45, 3000, (x, 17.8, 2.2), spot_size=R(60), spot_blend=0.6, shadow_soft_size=0.05)
    for i, x in enumerate((-6.65, 2.8)):
        light(f'Sorot pilar {i + 1}', 'SPOT', (x, 5.80, F1 + 0.04), 25, 3000, (x, 6.02, 3.4), spot_size=R(40), spot_blend=0.6, shadow_soft_size=0.04)
        light(f'Sorot pilar atas {i + 1}', 'SPOT', (x, 5.70, BALK + 0.40 if i else BALK + 0.05), 22, 3000, (x, 6.02, 7.0), u, spot_size=R(40), spot_blend=0.6, shadow_soft_size=0.04)
    # Lampu dinding lorong samping.
    mesh = Build().rod((0, 0, 0), (0.09, 0, 0), 0.02, M['steel'], seg=12).cyl(0.10, 0, -0.09, 0.09, 0.045, M['steel']).cyl(0.10, 0, -0.095, -0.088, 0.036, M['bulb']).mesh('Lampu dinding')
    for i, y in enumerate((7.6, 9.8, 12.2)):
        put(f'Lampu dinding {i + 1}', mesh, c, (3.0, y, 2.30))
        light(f'Cahaya dinding {i + 1}', 'SPOT', (3.10, y, 2.19), 40, 2700, (3.5, y, 0), spot_size=R(110), spot_blend=0.7, shadow_soft_size=0.04)
    post = Build().cyl(0, 0, 0, 0.012, 0.075, M['steel']).cyl(0, 0, 0.01, 0.50, 0.045, M['steel']).cyl(0, 0, 0.50, 0.565, 0.038, M['bulb']).cyl(0, 0, 0.565, 0.60, 0.052, M['steel']).mesh('Bollard')
    for i, (x, y) in enumerate(BOLLARDS):
        put(f'Bollard {i + 1}', post, c, (x, y, 0.05), bevel=0.003)
        light(f'Cahaya bollard {i + 1}', 'POINT', (x, y, 0.70), 5, 2700, shadow_soft_size=0.05)
    light('Lampu jalan dingin', 'AREA', (11, -13, 12), 900, 6000, (0, 5, 3), shape='DISK', size=6)


# ---------------------------------------------------------------- 10 kamera dan render
def camera(name, loc, aim, lens, shift):
    d = D.cameras.new(name)
    d.lens, d.sensor_width, d.shift_y, d.clip_start, d.clip_end = lens, 36, shift, 0.05, 200
    o = put(name, d, '10_Cameras', loc)
    # Rotasi X tepat 90 derajat: garis tegak bangunan tetap lurus, tingginya diatur lewat shift_y.
    o.rotation_euler = (R(90), 0, math.atan2(aim[1] - loc[1], aim[0] - loc[0]) - R(90))
    return o


def cameras():
    hero = camera('Cam_01_Hero_Exterior', (10.2, -6.8, 1.65), (-1.2, 8.2), 26, 0.11)
    camera('Cam_02_Courtyard_Balcony', (3.5, 1.1, 1.55), (-3.5, 6.1), 20, 0.06)
    camera('Cam_03_Interior_Lt1_Bar', (2.0, 7.0, 1.50), (-3.5, 10.8), 24, 0.0)
    camera('Cam_04_Interior_Lt2_MeetingRoom', (-1.35, 6.9, F2 + 1.55), (-4.2, 11.8), 22, 0.0)
    d = D.cameras.new('Cam_05_Isometric_Overview')
    d.type, d.ortho_scale, d.clip_end = 'ORTHO', 34, 200
    eye, aim = Vector((26, -20, 40)), Vector((0, 8.4, 3.6))
    put('Cam_05_Isometric_Overview', d, '10_Cameras', eye, (aim - eye).to_track_quat('-Z', 'Y').to_euler())
    bpy.context.scene.camera = hero


def render_setup():
    s = bpy.context.scene
    s.unit_settings.system, s.unit_settings.scale_length, s.unit_settings.length_unit = 'METRIC', 1.0, 'METERS'
    s.render.engine = 'CYCLES'
    cy, final = s.cycles, RENDER_QUALITY == 'FINAL'
    s.render.resolution_x, s.render.resolution_y = (1920, 1080) if final else (1280, 720)
    s.render.resolution_percentage = 100
    cy.samples, cy.use_adaptive_sampling, cy.adaptive_threshold = (256 if final else 64), True, 0.02
    cy.device = 'CPU'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
            try:
                prefs.compute_device_type = kind
                prefs.get_devices()
            except Exception:
                continue
            gpus = [d for d in prefs.devices if d.type == kind]
            if gpus:
                for d in prefs.devices:
                    d.use = d.type == kind
                cy.device = 'GPU'
                break
    except Exception as err:
        print('Perangkat render: pakai CPU.', err)
    try:
        cy.use_denoising = True
        cy.denoiser = 'OPENIMAGEDENOISE'
        cy.denoising_use_gpu = cy.device == 'GPU'
    except Exception as err:
        print('Denoiser bawaan dipakai.', err)
    for view, look in (('AgX', 'AgX - Medium High Contrast'), ('Filmic', 'Medium High Contrast')):
        try:
            s.view_settings.view_transform = view
            s.view_settings.look = look
            break
        except Exception:
            continue
    s.view_settings.exposure = 0.0
    folder = os.path.dirname(D.filepath) if D.filepath else tempfile.gettempdir()
    s.render.filepath = os.path.join(folder, 'render', 'kafe_') if D.filepath else os.path.join(folder, 'kafe_')


def main():
    reset()
    make_materials()
    for name, parent in (('00_Context_Road', None), ('01_Site_Hardscape', None), ('02_Architecture_Shell', None), ('02b_Atap_dan_Plafon', '02_Architecture_Shell'),
                         ('02c_Struktur_Lt2', '02_Architecture_Shell'), ('03_Doors_Windows_Glazing', None), ('03b_Kaca_Lt2', '03_Doors_Windows_Glazing'),
                         ('04_Staircase', None), (IN1, None), ('06_Interior_Lt2_Meeting_Lounge', None), (FURN, None), ('08_Landscape_Foliage', None),
                         ('08b_Tanaman_Lt2', '08_Landscape_Foliage'), ('09_Lighting', None), ('09b_Lampu_Lt2', '09_Lighting'), ('10_Cameras', None)):
        coll(name, COLL.get(parent))
    for step in (road, site, shell, glazing, stairs, bar, furniture, meeting_room, lounge, trees, shrubs, lighting, cameras, render_setup):
        step()
    bpy.context.view_layer.update()
    print(f'Selesai: {len(D.objects)} objek, {len(D.meshes)} mesh, {sum(len(m.polygons) for m in D.meshes):,} muka unik.')


main()
