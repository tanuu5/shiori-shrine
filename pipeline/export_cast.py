"""境内の参拝客（小さなキャラたち）を、ブラウザ用に書き出す。

  Blender -b --factory-startup -P pipeline/export_cast.py -- <出力フォルダ> [名前,名前…]

元は ~/3Dセット/共通/キャラ/*.blend（3Dキャラから書き出してある、ポーズ別の形）。元のファイルは読むだけ。
- 毛（CURVES）は捨てて、下の面だけを使う
- 色は、材質の Base Color を頂点に焼く（光の計算はしない。塗りはブラウザの側でする）
- ポーズは、1 つめを元の形、残りを「そこからの差」（モーフ）として入れる
書き出すのは <名前>.npz。GLB に詰めるのは pack_cast.mjs ではなく、この下の write_glb（1 体 1 メッシュ）。
"""
import bpy, sys, os, re, json, struct, time
import numpy as np
from mathutils.kdtree import KDTree

SRC = os.path.expanduser(os.environ.get('CAST_SRC', '~/3Dセット/共通/キャラ/'))
MINI = lambda n: dict(blend='minis.blend', poses={p: f'MINI_{n}_{p}' for p in ('stand', 'cheer', 'curious', 'shy')}, tall=0.56, tris=5200)
# 色の直し：元の材質の色は、Blender の見え方（AgX）で淡くなる前提の、濃い色で入っている。塗りの色として使えるように、見本の絵に合わせて寄せる（表示の色 0〜255）
PAINT = {
    'jolly': [((219, 188, 134), (222, 210, 192)), ((245, 194, 155), (250, 239, 228)), ((249, 161, 141), (248, 200, 192))],
    'goma': [((52, 10, 27), (140, 70, 100)), ((38, 14, 7), (118, 66, 48)), ((6, 2, 1), (92, 50, 38)), ((89, 51, 68), (178, 134, 154)), ((198, 135, 0), (240, 192, 104)),
             ((224, 177, 113), (248, 231, 205)), ((231, 141, 121), (246, 186, 172)), ((195, 141, 59), (226, 190, 132)), ((90, 34, 54), (158, 92, 118))],
    'shika': [((106, 56, 27), (178, 106, 58)), ((207, 148, 85), (226, 190, 148)), ((195, 137, 78), (222, 184, 140)), ((228, 166, 105), (230, 192, 152)),
              ((253, 210, 144), (250, 236, 214)), ((244, 132, 105), (247, 186, 172)), ((184, 0, 16), (226, 82, 84))],
    'nui': [((208, 197, 175), (236, 214, 190)), ((204, 192, 167), (230, 208, 180)), ((86, 78, 73), (112, 86, 68)), ((239, 229, 206), (246, 236, 216)), ((137, 86, 42), (176, 98, 34))],
}
ACTORS = {
    'spark': MINI('spark'), 'cat': MINI('cat'), 'heart': MINI('heart'), 'blob': MINI('blob'),
    'jolly': dict(blend='jolly.blend', poses={p: f'JOLLY_{p}' for p in ('stand', 'wave', 'cheer', 'groove', 'walk')}, tall=1.0, tris=7000),
    'goma': dict(blend='goma.blend', poses={p: f'GOMA_{p}' for p in ('stand', 'wave', 'cheer')}, tall=1.0, tris=9000),
    'shika': dict(blend='shika.blend', poses={p: f'SHIKA_{p}' for p in ('stand', 'wave', 'cheer', 'walk', 'hug')}, tall=1.0, tris=9000),
    'nui': dict(blend='nui.blend', poses={'stand': 'Nui'}, tall=0.5, tris=8000),
    'clawd': dict(blend='clawd_12cm.blend', poses={p: f'CLAWD_{p}' for p in ('stand', 'wave', 'cheer', 'lookup')}, tall=0.45, tris=4000),
    'codex': dict(blend='codex-pets.blend', poses={'stand': 'Codex_Pets'}, tall=0.65, tris=8000),
}


def show_all():
    def walk(lc):
        lc.exclude = False
        lc.hide_viewport = False
        for c in lc.children: walk(c)
    for c in bpy.data.collections:
        c.hide_viewport = False
        c.hide_render = False
    for sc in bpy.data.scenes:
        for vl in sc.view_layers: walk(vl.layer_collection)
    sc = bpy.context.scene
    have = set(sc.collection.children_recursive)
    for c in bpy.data.collections:
        if c not in have:
            try: sc.collection.children.link(c)
            except RuntimeError: pass
            have = set(sc.collection.children_recursive)
    for o in bpy.data.objects:
        o.hide_viewport = False
        o.hide_render = False
        try: o.hide_set(False)
        except RuntimeError: pass


def key_of(name, pose, col):
    """ポーズが違っても同じ部品なら、同じ名前になるように"""
    k = re.sub(r'\.\d{3}$', '', name)
    for t in (col, pose):
        k = re.sub(r'(?i)' + re.escape(t) + r'[_:]?', '', k)
    return k


def flat_materials():
    """どの材質も「色だけを出す」形に替える。光る所（Emission）は色に足す"""
    glow = {}
    for m in bpy.data.materials:
        if not m.node_tree: continue
        nt = m.node_tree
        g = 0.0
        for n in list(nt.nodes):
            if n.type.startswith('BSDF_') or n.type in ('SUBSURFACE_SCATTERING',):
                src = n.inputs.get('Base Color') or n.inputs.get('Color')
                if src is None: continue
                e = nt.nodes.new('ShaderNodeEmission')
                e.inputs['Strength'].default_value = 1.0
                if src.is_linked: nt.links.new(src.links[0].from_socket, e.inputs['Color'])
                else: e.inputs['Color'].default_value = src.default_value
                es, ec = n.inputs.get('Emission Strength'), n.inputs.get('Emission Color')
                if es is not None and ec is not None and not es.is_linked and es.default_value > 0.05 and not ec.is_linked and max(ec.default_value[:3]) > 0.02:
                    g = max(g, min(es.default_value, 1.0))
                    if max(src.default_value[:3]) < 0.1 or es.default_value > 0.6:
                        for l in list(e.inputs['Color'].links): nt.links.remove(l)
                        e.inputs['Color'].default_value = ec.default_value
                for l in list(n.outputs[0].links): nt.links.new(e.outputs[0], l.to_socket)
        glow[m.name] = g
    return glow


def take(o, dg):
    ev = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    M = np.array(o.matrix_world)
    return me, M


def verts(me, M):
    n = len(me.vertices)
    p = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3)
    q = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', q); q = q.reshape(-1, 3)
    N = np.linalg.inv(M[:3, :3]).T
    p = p @ M[:3, :3].T + M[:3, 3]
    q = q @ N.T
    q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
    return p, q


def bake(o):
    me = o.data
    a = me.color_attributes.get('cast') or me.color_attributes.new('cast', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = a
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='EMIT')
    c = np.empty(len(me.vertices) * 4, np.float32); me.color_attributes['cast'].data.foreach_get('color', c)
    return np.clip(c.reshape(-1, 4)[:, :3], 0, 1)


def reduce_(p, tri, target):
    """間引いた三角形。頂点は、元の頂点のどれかに寄せる（ほかのポーズでも同じ番号を使えるように）。
    p は、腕や脚が胴から離れた形で渡す。いちばん近い頂点が、すき間の向こう側（腕 → 胴）だと、手を上げたときに、わきに膜が張る。そのため、面の向きが合う頂点だけから選ぶ"""
    if len(tri) <= target: return tri
    me = bpy.data.meshes.new('tmp'); me.from_pydata(p.tolist(), [], tri.tolist()); me.update()
    o = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(o)
    nor = np.empty(len(p) * 3, np.float32); me.vertices.foreach_get('normal', nor); nor = nor.reshape(-1, 3)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(tri); m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    e = o.evaluated_get(dg).to_mesh()
    kd = KDTree(len(p))
    for i, v in enumerate(p): kd.insert(v, i)
    kd.balance()

    def pick(v):
        c = kd.find_n(v.co, 24); n = np.array(v.normal)
        return next((i for _, i, _ in c if nor[i] @ n > 0.35), c[0][1])
    near = np.array([pick(v) for v in e.vertices])
    t = np.array([[near[i] for i in f.vertices] for f in e.polygons if len(f.vertices) == 3])
    bpy.data.objects.remove(o)
    ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    return t[ok]


def inside_out(p, t):
    """面が裏返しの部品？（囲んだ体積が負になる）。Blender では両面が見えるので気づかないが、ブラウザでは裏の面を描かないので、消えてしまう（ジョリーの黒目）"""
    q = p - p.mean(0)
    return np.einsum('ij,ij->i', q[t[:, 0]], np.cross(q[t[:, 1]], q[t[:, 2]])).sum() < 0


def repaint(c, table):
    """色を見本に寄せる。あいだの色は近さで混ぜ、元の色むらは残す"""
    s, t = (np.array([r[i] for r in table]) / 255 for i in (0, 1))
    w = 1 / (((c[:, None] - s[None]) ** 2).sum(2) + 1e-5) ** 2
    w /= w.sum(1, keepdims=True)
    return np.clip(w @ t + c - w @ s, 0, 1)


def srgb(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - 0.055)


def write_glb(path, name, P, N, C, tri, morphs, info):
    """1 体 1 メッシュの GLB。形は 16 ビット、向きは 8 ビット、色は 8 ビット（表示の色）"""
    lo, hi = P.min(0), P.max(0)
    for _, q, _ in morphs: lo, hi = np.minimum(lo, q.min(0)), np.maximum(hi, q.max(0))
    mid, half = (lo + hi) / 2, float((hi - lo).max() / 2)
    blob, views, acc = bytearray(), [], []

    def put(a, target, kind, ctype, norm=False, mm=False):
        while len(blob) % 4: blob.append(0)
        stride = a.shape[1] * a.itemsize if a.ndim == 2 else 0
        v = dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)
        if target == 34962 and stride: v['byteStride'] = stride
        blob.extend(a.tobytes()); views.append(v)
        d = dict(bufferView=len(views) - 1, componentType=ctype, count=len(a), type=kind)
        if norm: d['normalized'] = True
        if mm: d['min'] = [float(x) / 32767 for x in a[:, :3].min(0)]; d['max'] = [float(x) / 32767 for x in a[:, :3].max(0)]
        acc.append(d); return len(acc) - 1

    pad = lambda a: np.concatenate([a, np.zeros((len(a), 1), a.dtype)], 1)
    q16 = lambda a: pad(np.round(np.clip(a, -1, 1) * 32767).astype(np.int16))
    q8 = lambda a: pad(np.round(np.clip(a, -1, 1) * 127).astype(np.int8))
    B = (P - mid) / half
    at = dict(POSITION=put(q16(B), 34962, 'VEC3', 5122, True, True), NORMAL=put(q8(N), 34962, 'VEC3', 5120, True), COLOR_0=put(np.round(np.clip(C, 0, 1) * 255).astype(np.uint8), 34962, 'VEC4', 5121, True))
    idx = put(tri.astype(np.uint16 if len(P) < 65535 else np.uint32).reshape(-1), 34963, 'SCALAR', 5123 if len(P) < 65535 else 5125)
    tg = [dict(POSITION=put(q16(((q - mid) / half - B) / 2), 34962, 'VEC3', 5122, True, True), NORMAL=put(q8((m - N) / 2), 34962, 'VEC3', 5120, True)) for _, q, m in morphs]
    prim = dict(attributes=at, indices=idx, material=0)
    if tg: prim['targets'] = tg
    # 差は 2 で割って入れてある（16 ビットの幅に収めるため）。読む側で、重みを 2 倍にする
    J = dict(asset=dict(version='2.0', generator='hatsumoude export_cast'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[0])],
             nodes=[dict(name=name, mesh=0, scale=[half] * 3, translation=mid.tolist())], meshes=[dict(name=name, primitives=[prim], extras=dict(targetNames=[m[0] for m in morphs], **info))],
             materials=[dict(name='cast')], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    while len(blob) % 4: blob.append(0)
    j = json.dumps(J, ensure_ascii=False, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))


def export(name, spec, out):
    t0 = time.time()
    bpy.ops.wm.open_mainfile(filepath=os.path.join(SRC, spec['blend']))
    for o in list(bpy.data.objects):
        if o.type == 'CURVES' or o.type == 'LIGHT' or o.type == 'CAMERA': bpy.data.objects.remove(o)
    show_all()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 1; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
    sc.render.bake.target = 'VERTEX_COLORS'; sc.render.bake.margin = 0
    dg = bpy.context.evaluated_depsgraph_get()
    got = {}
    for pose, col in spec['poses'].items():
        c = bpy.data.collections[col]
        got[pose] = {key_of(o.name, pose, col): take(o, dg) for o in c.all_objects if o.type == 'MESH'}
    glow = flat_materials()
    first = next(iter(got))
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    total = sum(sum(len(f.vertices) - 2 for f in me.polygons) for me, _ in got[first].values())
    P, N, C, F, X, base = [], [], [], [], {p: ([], []) for p in got if p != first}, 0
    for k, (me, M) in sorted(got[first].items()):
        if not len(me.polygons): continue
        o = bpy.data.objects.new(k, me); o.matrix_world = __import__('mathutils').Matrix(M.tolist()); sc.collection.objects.link(o)
        bpy.context.view_layer.update()
        col = bake(o)
        p, n = verts(me, M)
        me.calc_loop_triangles()
        t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); t = t.reshape(-1, 3)
        want = max(int(spec['tris'] * len(t) / total), 0) if total > spec['tris'] else len(t)
        # 腕と脚が胴から離れた形（立ち姿と、手を上げた・歩く形の平均）で、間引く
        apart = [p] + [verts(*got[q][k])[0] for q in ('cheer', 'walk') if k in got.get(q, {}) and len(got[q][k][0].vertices) == len(me.vertices)]
        t = reduce_(np.mean(apart, 0), t, max(want, min(len(t), 260)))
        flip = inside_out(p, t)
        if flip: print('   裏返しを直した', name, k); t = t[:, ::-1]; n = -n
        used, inv = np.unique(t, return_inverse=True)
        g = max([glow.get(s.name, 0) if s else 0 for s in me.materials] or [0])
        P.append(p[used]); N.append(n[used]); F.append(inv.reshape(-1, 3) + base)
        col = srgb(col[used])
        if name in PAINT and not re.search(r'(?i)eye|mouth|catch', k): col = repaint(col, PAINT[name])
        C.append(np.concatenate([col, np.full((len(used), 1), g)], 1))
        for pose in X:
            q = got[pose].get(k)
            if q is None or len(q[0].vertices) != len(me.vertices):
                print('   !! 形の数が違う', name, pose, k, len(me.vertices), q and len(q[0].vertices)); X[pose][0].append(p[used]); X[pose][1].append(n[used]); continue
            a, b = verts(*q); X[pose][0].append(a[used]); X[pose][1].append(-b[used] if flip else b[used])
        base += len(used)
        bpy.data.objects.remove(o)
    P, N, C, F = map(np.concatenate, (P, N, C, F))
    # 足もとを原点に、背の高さを決めた値に。Blender（上が Z、前が -Y）→ three（上が Y、前が +Z）
    lo, hi = P.min(0), P.max(0); s = spec['tall'] / (hi[2] - lo[2]); off = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])
    turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    fit = lambda v: turn((v - off) * s)
    morphs = [(q, fit(np.concatenate(a)), turn(np.concatenate(b))) for q, (a, b) in X.items()]
    path = os.path.join(out, name + '.glb')
    write_glb(path, name, fit(P), turn(N), C, F, morphs, dict(tall=spec['tall']))
    print('OK', name, 'verts', len(P), 'tris', len(F), 'morphs', [m[0] for m in morphs], '%.0f KB' % (os.path.getsize(path) / 1024), '%.1fs' % (time.time() - t0), 'mean', np.round(C[:, :3].mean(0), 2).tolist())


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    out = a[0]; os.makedirs(out, exist_ok=True)
    for n in (a[1].split(',') if len(a) > 1 else ACTORS): export(n, ACTORS[n], out)
