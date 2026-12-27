# Versi HP dari kafe Siko Kopi: bentuk dari siko_kafe.py, digabung per lantai, cahayanya dipanggang ke tekstur.
# Jalankan tanpa jendela, siko-kafe.blend tidak disentuh:
#   blender -b --factory-startup -P siko_kafe_hp.py -- siap     (susun, gabung, buka UV, simpan siko-kafe-hp.blend)
#   blender -b siko-kafe-hp.blend -P siko_kafe_hp.py -- bake malam 1024
import json
import math
import os
import random
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = r"C:\semester 5\Praktikum mobile\Demo\blender"
OUT = os.path.join(HERE, 'hp')
D = bpy.data
ARGS = sys.argv[sys.argv.index('--') + 1:]
SIZE = {'A': 2048, 'B': 2048, 'D': 1024}
T0 = time.time()

# Urutan lapisan tekstur di aplikasi. Lapisan 0 putih: warnanya dari titik.
LAPIS = ['putih', 'plester', 'beton', 'jati', 'andesit', 'kerikil', 'aspal', 'teraso', 'bata', 'kain', 'kulit',
         'fern_02', 'anthurium_botany_01', 'calathea_orbifolia_01', 'potted_plant_02_leaves', 'potted_plant_02_pot', 'Layar TV', 'Layar booking', 'qr']


def log(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


def patched():
    s = open(os.path.join(HERE, 'siko_kafe.py'), encoding='utf-8').read()

    def sub(a, b, n=1):
        nonlocal s
        assert s.count(a) == n, (a[:70], s.count(a))
        s = s.replace(a, b)
    # Benda bulat memakai sisi separuhnya, tepi membulat dilewati.
    sub("        c = Vector(at)\n        rings = []\n", "        c = Vector(at)\n        rings = []\n        seg = max(5, round(seg * (0.5 if seg < 30 else 0.7)))\n")
    sub("        n, side, rings = len(pts) - 1, None, []\n", "        n, side, rings = len(pts) - 1, None, []\n        seg = max(4, round(seg * 0.6))\n")
    sub("    if bevel:\n", "    if False:\n")
    sub("align, 'CENTER', 5", "align, 'CENTER', 2")
    # Daun: lebih sedikit tapi lebih besar, enam titik per helai.
    i, j = s.index("        rows = [base + d * ln * t"), s.index("    return b.mesh(name, smooth=False, solid=False)")
    s = s[:i] + '''        lift = up * ln * 0.07
        b.faces([base, base + d * ln * 0.36 + side * ln * 0.20 + lift, base + d * ln * 0.70 + side * ln * 0.17 + lift, base + d * ln - up * ln * 0.08,
                 base + d * ln * 0.70 - side * ln * 0.17 + lift, base + d * ln * 0.36 - side * ln * 0.20 + lift], [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], m)
''' + s[j:]
    sub("M['leaf'], 50, 0.08, 0.24", "M['leaf'], 15, 0.145, 0.25")
    sub("M['leaf2'], 100, 0.105, 0.42", "M['leaf2'], 24, 0.21, 0.44")
    sub("(9.55, -1.70, 0.0)", "(9.10, -1.70, 0.0)")
    sub("box(9.00, 10.10,", "box(8.55, 9.65,")
    assert s.rstrip().endswith('main()')
    return s.rstrip()[:-len('main()')]


def diorama(ns):
    # Alas maket: jalan dan trotoar dipotong, bangunan tetangga dihilangkan supaya kafe bisa diputar.
    Build, M, c = ns['Build'], ns['M'], '00_Context_Road'
    X = 10.6
    Build().box(-X, X, -6.5, -2.5, -0.35, -0.15, M['asphalt']).obj('Jalan aspal', c)
    b = Build()
    for i in range(7):
        b.box(-9.9 + i * 3, -8.4 + i * 3, -4.56, -4.44, -0.149, -0.145, M['line'])
    b.obj('Marka jalan', c)
    b = Build().box(-X, 3.6, -2.5, -2.35, -0.35, 0, M['concrete']).box(6.7, X, -2.5, -2.35, -0.35, 0, M['concrete'])
    b.prism([(-2.5, -0.35), (-2.35, -0.35), (-2.35, 0), (-2.5, -0.13)], 3.6, 6.7, M['concrete'], 'X').obj('Kanstin', c)
    Build().box(-X, X, -2.35, 0, -0.35, 0, M['paving']).obj('Trotoar andesit', c)
    Build().box(-X, X, -7.4, -6.5, -0.35, 0, M['paving']).obj('Tepi seberang', c)
    b = Build()
    for x0, x1 in ((-X, -7.03), (7.03, X)):
        b.box(x0, x1, 0, 18.6, -0.35, 0.02, M['gravel']).box(x0, x1, 0.02, 0.17, 0.02, 0.62, M['next_door'])
    b.box(-7.03, 7.03, 18.0, 18.6, -0.35, 0.02, M['gravel'])
    b.obj('Lahan samping', c)
    Build().box(-X, X, -7.4, 18.6, -1.0, -0.35, M['steel']).obj('Alas maket', c)


def kinds_of(ns):
    # material -> (lapisan, warna pengali, sifat). Sifat: 1 kena cahaya, 0 menyala sendiri.
    lin, FOTO = ns['srgb_to_linear'], ns['FOTO']
    base = {'plester': '#E5DFD5', 'beton': '#97948E', 'jati': '#966740', 'andesit': '#6F6E6C', 'kerikil': '#84827D', 'aspal': '#2D2F34',
            'teraso': '#C9C1B5', 'bata': '#9E4F3B', 'kain': '#6E675E', 'kulit': '#5B4A3C'}
    photo = {'Plester gading': 'plester', 'Beton ekspos': 'beton', 'Jati tegak': 'jati', 'Jati mendatar X': 'jati', 'Jati mendatar Y': 'jati', 'Andesit': 'andesit',
             'Kerikil koral': 'kerikil', 'Aspal': 'aspal', 'Teraso krem': 'teraso', 'Bata terakota': 'bata', 'Kain sofa': 'kain', 'Kulit pohon': 'kulit'}
    out = {k: (LAPIS.index(v), (1, 1, 1), 1, FOTO[v]['meter']) for k, v in photo.items()}
    for name, key, hexa in (('Plester tetangga', 'plester', '#8D877E'), ('Kain kursi rapat', 'kain', '#4A4D52')):
        out[name] = (LAPIS.index(key), [a / b for a, b in zip(lin(hexa), lin(base[key]))][:3], 1, FOTO[key]['meter'])
    glow = {'LED tanda': (2900, 1.0), 'Bohlam': (2700, 1.0), 'LED strip': (3000, 0.9), 'LED meeting': (3800, 1.0), 'Tulisan layar': (6500, 0.9)}
    for k, (t, v) in glow.items():
        out[k] = (0, [c * v for c in ns['kelvin'](t)], 0, 1)
    out['Huruf tanda nama'] = (0, lin('#FFF1DC')[:3], 0.35, 1)
    out['Layar TV'] = (LAPIS.index('Layar TV'), (1, 1, 1), 0.5, 1)
    out['Layar booking'] = (LAPIS.index('Layar booking'), (1, 1, 1), 0.5, 1)
    return out


NODE = ['LANTAI1', 'LANTAI2', 'ATAP']
# Dinding tiap sisi terpisah, jadi yang menghadap kamera bisa turun.
SISI = {'LANTAI1': {'depan': ('Pilar fasad', 'Plint kaca', 'Kusen fasad', 'Mullion', 'Kaca fasad', 'Pintu utama'), 'kanan': ('Dinding kanan', 'Lampu dinding', 'Stop kontak'),
                    'kiri': ('Dinding kiri',), 'belakang': ('Dinding belakang', 'Pintu belakang')},
        'LANTAI2': {'depan': ('Pilar fasad', 'Plint kaca', 'Kusen fasad', 'Mullion', 'Kaca fasad', 'Kisi fasad', 'Rangka kisi', 'Pintu geser', 'Gevel', 'Tali air'),
                    'kanan': ('Dinding kanan',), 'kiri': ('Dinding kiri',), 'belakang': ('Dinding belakang', 'Jendela tangga')}}


def side_of(o, node):
    for sisi, names in SISI.get(node, {}).items():
        if o.name.startswith(names):
            return f'{node}@{sisi}'
    return node


def index_of(node):
    if node not in NODE:
        NODE.append(node)
    return NODE.index(node)


def node_of(o):
    p = o
    while p:
        if p.name.startswith('MEJA-') or p.name == 'RUANG-MEETING':
            return p.name
        p = p.parent
    if 'peneduh' in o.name:
        return 'POHON'
    if o.name.startswith('Kursi rapat'):
        return 'RUANG-MEETING'
    c = o.users_collection[0].name
    return 'ATAP' if c.startswith('02b') else 'LANTAI2' if c[:3] in ('02c', '03b', '08b', '09b') or c.startswith('06') else 'LANTAI1'


def weight(o, mats):
    n = o.name
    if n in ('Alas maket', 'Lahan samping', 'Tepi seberang'):
        return 0.25
    if n in ('Jalan aspal', 'Marka jalan', 'Kanstin', 'Lubang drainase', 'Atap pelana', 'Rusuk standing seam', 'Talang') or n.startswith('Batang peneduh'):
        return 0.45
    if n in ('Trotoar andesit', 'Tembok batas', 'Paviliun servis', 'Kisi penutup AC', 'Lantai lorong dan belakang') or n.startswith(('Kisi teritisan', 'Papan plafon')):
        return 0.65
    if n.startswith(('Lantai 1', 'Pelat Lt2', 'Meja', 'MEJA', 'RUANG', 'Kursi', 'Sofa', 'Backbar', 'Tangga', 'Layar')):
        return 1.35
    return 1.0


def siap():
    ns = {'__name__': 'siko_kafe'}
    exec(compile(patched(), 'siko_kafe.py', 'exec'), ns)
    for o in list(D.objects):
        D.objects.remove(o)
    ns['reset']()
    ns['make_materials']()
    COLL = ns['COLL']
    names = [('00_Context_Road', None), ('01_Site_Hardscape', None), ('02_Architecture_Shell', None), ('02b_Atap_dan_Plafon', '02_Architecture_Shell'),
             ('02c_Struktur_Lt2', '02_Architecture_Shell'), ('03_Doors_Windows_Glazing', None), ('03b_Kaca_Lt2', '03_Doors_Windows_Glazing'), ('04_Staircase', None),
             (ns['IN1'], None), ('06_Interior_Lt2_Meeting_Lounge', None), (ns['FURN'], None), ('08_Landscape_Foliage', None), ('08b_Tanaman_Lt2', '08_Landscape_Foliage'),
             ('09_Lighting', None), ('09b_Lampu_Lt2', '09_Lighting'), ('10_Cameras', None)]
    for name, parent in names:
        ns['coll'](name, COLL.get(parent))
    diorama(ns)
    for step in ('site', 'shell', 'glazing', 'stairs', 'bar', 'furniture', 'meeting_room', 'lounge', 'trees', 'shrubs', 'lighting', 'cameras', 'render_setup'):
        ns[step]()
    for im in D.images:
        if im.size[0] > 512 and not im.name.startswith('langit'):
            im.scale(512, 512)
    # Tanaman pot dan semak dikurangi titiknya.
    for me in list(D.meshes):
        goal = {'Pakis A': 420, 'Pakis B': 420, 'Pakis C': 260, 'Anthurium A': 300, 'Anthurium B': 260, 'Anthurium C': 200, 'Calathea A': 520, 'Calathea B': 380,
                'Pot daun': 900, 'Pot gerabah': 320, 'Pot tanah': 160}.get(me.name)
        if goal and len(me.polygons) > goal:
            t = D.objects.new('t', me)
            bpy.context.scene.collection.objects.link(t)
            t.modifiers.new('d', 'DECIMATE').ratio = goal / len(me.polygons)
            small = D.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            D.objects.remove(t)
            for o in [o for o in D.objects if o.data == me]:
                o.data = small
    bpy.context.view_layer.update()
    log('scene', len(D.objects))

    table = kinds_of(ns)
    os.makedirs(OUT, exist_ok=True)
    clear = {'Kaca tempered': 0.10, 'Film buram': 0.42}
    leaves = {'Daun ketapang', 'Daun peneduh', 'Daun semak', 'fern_02', 'anthurium_botany_01', 'calathea_orbifolia_01', 'potted_plant_02_leaves'}
    qr_list = sorted({m.name for m in D.materials if m.name.startswith('QR ') and m.users})
    lin = ns['srgb_to_linear']
    parts = {'A': [], 'B': [], 'D': [], 'K': []}
    cells = 0
    tables = {}
    for o in sorted([o for o in D.objects if o.type == 'MESH' and len(o.data.polygons)], key=lambda o: o.name):
        node = node_of(o)
        if o.name == node:
            tables[node] = [round(v, 4) for v in o.matrix_world.translation]
        me = o.data.copy()
        me.transform(o.matrix_world)
        me.update()
        n, nl = len(me.polygons), len(me.loops)
        mats = [m.name for m in me.materials]
        mi = np.zeros(n, np.int32)
        me.polygons.foreach_get('material_index', mi)
        tot = np.zeros(n, np.int32)
        me.polygons.foreach_get('loop_total', tot)
        per = np.repeat(mi, tot)
        uv = np.zeros(nl * 2, np.float32)
        if me.uv_layers:
            me.uv_layers.active.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        layer, color = np.zeros(nl, np.float32), np.ones((nl, 4), np.float32)
        rnd = random.Random(o.name)
        for k, name in enumerate(mats):
            at = per == k
            if not at.any():
                continue
            if name in table:
                lay, tint, lit, meter = table[name]
                uv[at] /= meter
                if name.startswith('Jati'):
                    uv[at] += (rnd.random() * 0.9, rnd.random() * 0.9)
                    tint = [min(1, c * (0.80 + 0.2 * rnd.random())) for c in tint]
            elif name in LAPIS:
                lay, tint, lit = LAPIS.index(name), (1, 1, 1), 1
            elif name in qr_list:
                i = qr_list.index(name)
                uv[at] = uv[at] * 0.24 + (0.005 + 0.25 * (i % 4), 0.005 + 0.25 * (i // 4))
                lay, tint, lit = LAPIS.index('qr'), (1, 1, 1), 1
            else:
                m = D.materials[name]
                lay, tint, lit = 0, m.diffuse_color[:3], clear.get(name, 1)
            layer[at] = lay
            color[at, :3] = np.sqrt(np.clip(tint, 0, 1))
            color[at, 3] = lit
        where = np.full(n, index_of(side_of(o, node)), np.int32)
        mid, nor = np.zeros(n * 3, np.float32), np.zeros(n * 3, np.float32)
        me.polygons.foreach_get('center', mid)
        me.polygons.foreach_get('normal', nor)
        mid, nor = mid.reshape(-1, 3), nor.reshape(-1, 3)
        if o.name in ('Gevel', 'Tali air'):
            where[mid[:, 1] > (10 if o.name == 'Gevel' else 6.1)] = index_of('LANTAI2@belakang' if o.name == 'Gevel' else 'LANTAI2@kanan')
        if o.name.startswith(('Dinding', 'Pilar', 'Gevel', 'Balok tepi')) and 'bata' not in o.name:
            # Potongan atas dinding diberi warna tinta, seperti gambar denah.
            cut = np.repeat((nor[:, 2] > 0.5) & (mid[:, 2] > 3.4), tot)
            layer[cut], color[cut] = 0, [*np.sqrt(np.array(lin('#3A2450')[:3]) / 5.0), 0]
        kind = 'K' if any(m in clear for m in mats) else 'D' if any(m in leaves for m in mats) else 'B' if node in ('LANTAI2', 'ATAP', 'RUANG-MEETING', 'MEJA-M05', 'MEJA-M06', 'MEJA-OUT05', 'MEJA-OUT06') else 'A'
        co = np.zeros(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        vi = np.zeros(nl, np.int32)
        me.loops.foreach_get('vertex_index', vi)
        if kind == 'D':
            # Warna tiap helai sedikit berbeda, dan satu rumpun berbagi satu petak cahaya.
            if mats[0].startswith('Daun'):
                face = np.repeat(np.arange(n) // 3, tot)
                f = np.random.default_rng(len(o.name) + cells).uniform(0.75, 1.55, n)[face]
                color[:, :3] = np.sqrt(np.clip(np.array(lin({'Daun ketapang': '#325236', 'Daun peneduh': '#2C4A2C', 'Daun semak': '#3C6138'}[mats[0]])[:3])[None] * f[:, None], 0, 1))
            lo, hi = co.min(0), co.max(0)
            uv2 = (co[vi][:, :2] - lo[:2]) / max(hi[0] - lo[0], hi[1] - lo[1])
            uv2 = np.stack([uv2[:, 0] + cells, uv2[:, 1]], 1)
            cells += 1
        else:
            uv2 = np.zeros((nl, 2), np.float32)
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.ravel())
        me.uv_layers.new(name='Cahaya').data.foreach_set('uv', uv2.astype(np.float32).ravel())
        me.attributes.new('lapis', 'FLOAT', 'CORNER').data.foreach_set('value', layer)
        me.attributes.new('warna', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', color.ravel())
        me.attributes.new('simpul', 'INT', 'FACE').data.foreach_set('value', where)
        me.attributes.new('bobot', 'FLOAT', 'FACE').data.foreach_set('value', np.full(n, weight(o, mats), np.float32))
        parts[kind].append(me)
    log('potongan', {k: len(v) for k, v in parts.items()}, 'simpul', len(NODE))

    for o in [o for o in D.objects if o.type in ('MESH', 'EMPTY')]:
        D.objects.remove(o)
    c = D.collections.new('HP')
    bpy.context.scene.collection.children.link(c)
    big = {}
    for kind, list_ in parts.items():
        obs = [D.objects.new(f'{kind}{i}', me) for i, me in enumerate(list_)]
        for o in obs:
            c.objects.link(o)
        with bpy.context.temp_override(active_object=obs[0], object=obs[0], selected_objects=obs, selected_editable_objects=obs):
            bpy.ops.object.join()
        obs[0].name = {'A': 'HP_A', 'B': 'HP_B', 'D': 'HP_DAUN', 'K': 'HP_KACA'}[kind]
        big[kind] = obs[0]
        obs[0].data.calc_loop_triangles()
        log(obs[0].name, 'segitiga', len(obs[0].data.loop_triangles))

    hidden([big['A'], big['B']])

    # Petak cahaya daun: kisi kotak.
    side = math.ceil(math.sqrt(cells))
    me = big['D'].data
    uv = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers['Cahaya'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    k = np.minimum(np.floor(uv[:, 0] - 1e-5), cells - 1).clip(0)
    x = np.clip(uv[:, 0] - k, 0, 1)
    uv = np.stack([(k % side + 0.06 + 0.88 * x) / side, (k // side + 0.06 + 0.88 * uv[:, 1]) / side], 1)
    me.uv_layers['Cahaya'].data.foreach_set('uv', uv.astype(np.float32).ravel())

    for kind in 'AB':
        unwrap(big[kind], SIZE[kind])
    json.dump({'simpul': NODE, 'meja': tables, 'lapis': LAPIS, 'qr': qr_list}, open(os.path.join(OUT, 'info.json'), 'w'), indent=1)
    save_layers(qr_list)
    for m in D.materials:
        if m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED':
                    n.inputs['Metallic'].default_value = 0.0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'siko-kafe-hp.blend'), compress=True)
    dump(big)
    log('selesai siap')


def hidden(obs):
    # Sisi yang terjepit di dalam benda lain tidak pernah kelihatan: buang, supaya tekstur cahayanya lebih tajam.
    full = bmesh.new()
    for o in obs:
        full.from_mesh(o.data)
    tree = BVHTree.FromBMesh(full)
    full.free()
    up = Vector((0.31, 0.17, 0.93)).normalized()
    for o in obs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        gone = []
        for f in bm.faces:
            n, c = f.normal, f.calc_center_median()
            if n.z > 0.5 and 3.4 < c.z < 9 and n.z < 0.9999 or n.z > 0.5 and (abs(c.z - 3.85) < 0.02 or abs(c.z - 3.5) < 0.02):
                continue
            if n.length < 0.5:
                gone.append(f)
                continue
            if n.z < -0.9 and c.z < 0.045:
                gone.append(f)
                continue
            pts = [c] + ([c.lerp(v.co, t) for v in f.verts for t in (0.5, 0.92)] if f.calc_area() > 0.02 else [])
            side = n.orthogonal().normalized()
            dirs = (n, (n + side).normalized(), (n - side).normalized(), (n + n.cross(side)).normalized(), (n + up * 0.8).normalized())

            def buried(q):
                # Titiknya ada di dalam benda padat kalau sinar keluar menabrak sisi dalam benda itu.
                inside = 0
                for d in dirs:
                    hit, hn, _, dist = tree.ray_cast(q + n * 0.0015, d)
                    if hit and (hn.dot(d) > 0 or dist < 0.004):
                        inside += 1
                return inside >= 4
            if all(buried(q) for q in pts):
                gone.append(f)
        log(o.name, 'sisi tersembunyi', len(gone), 'dari', len(bm.faces))
        bmesh.ops.delete(bm, geom=gone, context='FACES')
        bm.to_mesh(o.data)
        bm.free()


def unwrap(o, size):
    me = o.data
    me.uv_layers.active = me.uv_layers['Cahaya']
    for x in bpy.context.view_layer.objects:
        x.select_set(x == o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    n = len(me.polygons)
    w, tot = np.zeros(n, np.float32), np.zeros(n, np.int32)
    me.attributes['bobot'].data.foreach_get('value', w)
    me.polygons.foreach_get('loop_total', tot)
    uv = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers['Cahaya'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2) * np.repeat(w, tot)[:, None]
    me.uv_layers['Cahaya'].data.foreach_set('uv', uv.astype(np.float32).ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=2.0 / size, shape_method='CONVEX')
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers['Cahaya'].data.foreach_get('uv', uv_ := np.zeros(len(me.loops) * 2, np.float32))
    u = uv_.reshape(-1, 2)
    me.calc_loop_triangles()
    lp = np.zeros(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('loops', lp)
    a, b, c = (u[lp[i::3]] for i in range(3))
    fill = 0.5 * np.abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])).sum()
    wa = np.zeros(n, np.float32)
    me.polygons.foreach_get('area', wa)
    log(o.name, 'terisi', round(float(fill), 2), 'luas m2', round(float(wa.sum())), 'px/m', round(math.sqrt(fill * size * size / float((wa * w * w).sum()))))


def save_layers(qr_list):
    for name in LAPIS[11:18]:
        m = D.materials.get(name)
        for n in m.node_tree.nodes if m else []:
            if n.type == 'TEX_IMAGE' and n.image:
                img = n.image
                alpha = any(l.to_socket.name == 'Alpha' for l in n.outputs['Alpha'].links)
                log('gambar', name, img.name, tuple(img.size), 'alpha' if alpha else '', [l.to_node.type + '.' + l.to_socket.name for l in n.outputs[0].links])
                img.filepath_raw = os.path.join(OUT, f'{name}__{img.name.split(".")[0]}.png'.replace(' ', '_'))
                img.file_format = 'PNG'
                img.save()
    sheet = np.ones((512, 512, 4), np.float32)
    for i, name in enumerate(qr_list):
        img = next(n.image for n in D.materials[name].node_tree.nodes if n.type == 'TEX_IMAGE')
        px = np.array(img.pixels[:], np.float32).reshape(29, 29, 4).repeat(4, 0).repeat(4, 1)
        y, x = 128 * (i // 4) + 6, 128 * (i % 4) + 6
        sheet[y:y + 116, x:x + 116] = px
    im = D.images.new('qr', 512, 512)
    im.pixels.foreach_set(sheet.ravel())
    im.filepath_raw, im.file_format = os.path.join(OUT, 'qr.png'), 'PNG'
    im.save()


def dump(big):
    out = {}
    for kind, o in big.items():
        me = o.data
        me.calc_loop_triangles()
        t, nl = len(me.loop_triangles), len(me.loops)
        lp, pg = np.zeros(t * 3, np.int32), np.zeros(t, np.int32)
        me.loop_triangles.foreach_get('loops', lp)
        me.loop_triangles.foreach_get('polygon_index', pg)
        vi, co = np.zeros(nl, np.int32), np.zeros(len(me.vertices) * 3, np.float32)
        me.loops.foreach_get('vertex_index', vi)
        me.vertices.foreach_get('co', co)

        def corner(src, field, w):
            a = np.zeros(nl * w, np.float32)
            src.data.foreach_get(field, a)
            return a.reshape(-1, w)[lp]
        s = np.zeros(len(me.polygons), np.int32)
        me.attributes['simpul'].data.foreach_get('value', s)
        out.update({f'{kind}_pos': co.reshape(-1, 3)[vi[lp]], f'{kind}_uv': corner(me.uv_layers['UVMap'], 'uv', 2), f'{kind}_uv2': corner(me.uv_layers['Cahaya'], 'uv', 2),
                    f'{kind}_lapis': corner(me.attributes['lapis'], 'value', 1), f'{kind}_warna': corner(me.attributes['warna'], 'color', 4), f'{kind}_simpul': s[pg]})
    np.savez_compressed(os.path.join(OUT, 'bentuk.npz'), **out)


# Matahari (tinggi, arah dari depan ke kanan, kuat, warna), langit (bawah, tengah, atas, kuat), dan seberapa terang lampu kafe.
WAKTU = {
    'pagi': ((20, 62, 4.6, (1.0, 0.80, 0.58)), ('#F9D2AC', '#A9CBE6', '#6FA3D8', 0.42), 0.22),
    'siang': ((60, 28, 4.4, (1.0, 0.96, 0.90)), ('#DCEAF5', '#9CC4E8', '#5C97D6', 0.55), 0.15),
    'sore': ((11, -48, 4.2, (1.0, 0.52, 0.25)), ('#FF9E6B', '#D08298', '#56629E', 0.34), 0.55),
    'malam': (None, None, 1.0),
}


def suasana(waktu):
    sun, sky, lamp = WAKTU[waktu]
    for o in D.objects:
        if o.type == 'LIGHT':
            o.data.energy *= lamp if not o.name.startswith('Lampu jalan') else (1 if waktu == 'malam' else 0)
    for m in D.materials:
        for n in m.node_tree.nodes if m.node_tree else []:
            if n.type == 'BSDF_PRINCIPLED' and m.name.startswith(('LED', 'Bohlam')):
                n.inputs['Emission Strength'].default_value *= lamp
    if not sky:
        return

    def lin(h):
        return [(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))] + [1]
    nt = bpy.context.scene.world.node_tree
    ramp = next(n for n in nt.nodes if n.type == 'VALTORGB')
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    for e, h in zip(sorted(ramp.color_ramp.elements, key=lambda e: e.position), sky):
        e.color = lin(h)
    nt.links.new(ramp.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = sky[3]
    tinggi, arah, kuat, warna = sun
    d = D.lights.new('Matahari', 'SUN')
    d.energy, d.color, d.angle = kuat, warna, math.radians(1.6)
    o = D.objects.new('Matahari', d)
    bpy.context.scene.collection.objects.link(o)
    a, t = math.radians(arah), math.radians(tinggi)
    o.rotation_euler = Vector((-math.sin(a) * math.cos(t), math.cos(a) * math.cos(t), -math.sin(t))).to_track_quat('-Z', 'Y').to_euler()


def bake(waktu, samples):
    suasana(waktu)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'CUDA'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'CUDA'
    s.cycles.device, s.cycles.samples, s.cycles.use_adaptive_sampling = 'GPU', samples, False
    s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.sample_clamp_indirect = 8, 5, 4.0
    s.render.bake.margin, s.render.bake.margin_type = 2, 'EXTEND'
    for kind, name in (('A', 'HP_A'), ('B', 'HP_B'), ('D', 'HP_DAUN')):
        o, n = D.objects[name], SIZE[kind]
        img = D.images.new(f'cahaya_{kind}', n, n, float_buffer=True, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        for m in o.data.materials:
            t = m.node_tree
            tex = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage')
            tex.name, tex.image = 'BAKE', img
            t.nodes.active = tex
        o.data.uv_layers.active = o.data.uv_layers['Cahaya']
        for x in bpy.context.view_layer.objects:
            x.select_set(x == o)
        bpy.context.view_layer.objects.active = o
        log('bake', kind, waktu, samples)
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=2, use_clear=True)
        px = np.zeros(n * n * 4, np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(n, n, 4)[::-1, :, :3]
        log(' rata', px.mean((0, 1)).round(4), 'p99', np.percentile(px, 99).round(3), 'maks', px.max().round(2))
        np.save(os.path.join(OUT, f'cahaya_{waktu}_{kind}.npy'), px.astype(np.float16))
        D.images.remove(img)
    log('selesai bake', waktu)


if ARGS and ARGS[0] == 'siap':
    siap()
elif ARGS and ARGS[0] == 'bake':
    bake(ARGS[1], int(ARGS[2]))
