/*! iso-network-3d.js — ผูก HQ mesh + พิกัด ISO + network ท่อต่อกัน
 * สร้าง node (fitting/valve) + edge (pipe) แล้ววาง mesh ให้ต่อเนื่อง
 */
(function () {
  var CFG = {
    scale: 0.001,
    connectDist: 2.5, // เมตร — ถ้าไม่มี from-to จะเชื่อมจุดใกล้กัน
    defaultNps: '4',
    pipeRadialSegs: 28
  };

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) { console.info('[iso-net]', t); return; }
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.display = 'none'; }, 3200);
  }

  function app() { return window.__app || null; }

  function getElements() {
    if (window.IsoPlace3D && IsoPlace3D.analyze) {
      var an = IsoPlace3D.analyze();
      if (an && an.rows && an.rows.length) return an.rows;
    }
    var a = app();
    try {
      if (a && a.S && a.S.project && Array.isArray(a.S.project.elements))
        return a.S.project.elements.map(function (el, i) {
          return {
            i: i,
            el: el,
            id: null,
            nps: null,
            pose: window.IsoPlace3D ? IsoPlace3D.extractPose(el) : { x: 0, y: 0, z: 0, ok: false },
            tag: el.tag || el.name || '',
            type: el.type || ''
          };
        });
    } catch (e) {}
    return [];
  }

  function ensureRow(r) {
    if (r.pose && r.id) return r;
    var el = r.el || r;
    var id = r.id;
    var nps = r.nps;
    var pose = r.pose;
    if (window.IsoPlace3D) {
      if (!pose && el) pose = IsoPlace3D.extractPose(el);
      if (!id && el) id = IsoPlace3D.guessId ? null : id;
    }
    // guess
    if (!id) {
      var blob = [r.type, r.tag, r.id, el && el.type, el && el.kind, el && el.tag].filter(Boolean).join(' ');
      if (window.FittingsKB && FittingsKB.lookup) {
        var f = FittingsKB.lookup(blob);
        if (f) id = f.id;
      }
      if (!id && window.SymbolLib && SymbolLib.lookup) {
        var s = SymbolLib.lookup(blob);
        if (s) id = s.id;
      }
      if (!id) {
        var t = blob.toLowerCase();
        if (/elbow|el90|bend/.test(t)) id = 'EL90_LR';
        else if (/tee/.test(t)) id = 'TEE';
        else if (/reduc/.test(t)) id = 'RED_CON';
        else if (/flange|flg/.test(t)) id = 'FLG_WN';
        else if (/gate/.test(t)) id = 'GV';
        else if (/ball/.test(t)) id = 'BV';
        else if (/check/.test(t)) id = 'CK';
        else if (/valve/.test(t)) id = 'GV';
        else if (/cap/.test(t)) id = 'CAP';
        else if (/support|shoe|cli/.test(t)) id = 'SUP_SHOE';
        else id = 'PIPE';
      }
    }
    if (!nps) {
      nps = (el && (el.nps || el.dn || el.size)) || r.nps || CFG.defaultNps;
      nps = String(nps).replace(/["″]/g, '');
    }
    if (!pose) pose = { x: 0, y: 0, z: 0, ok: false };
    return {
      i: r.i != null ? r.i : 0,
      id: id,
      nps: nps,
      pose: pose,
      tag: r.tag || '',
      type: r.type || '',
      el: el
    };
  }

  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function isFitting(id) {
    return id && id !== 'PIPE' && !/^PIPE/.test(id);
  }

  /** สร้าง nodes + edges */
  function buildNetwork(rows) {
    var nodes = rows.map(function (r, idx) {
      var row = ensureRow(r);
      return {
        idx: idx,
        id: row.id,
        nps: row.nps,
        tag: row.tag,
        pose: row.pose,
        isFitting: isFitting(row.id),
        el: row.el
      };
    });

    var edges = [];
    // 1) จาก from–to ใน element
    nodes.forEach(function (n) {
      var el = n.el;
      if (!el) return;
      if (el.from && el.to && el.from.x != null) {
        // edge เป็นท่อระหว่าง from-to อยู่ที่ node นี้ถ้าเป็น PIPE
        var s = CFG.scale;
        var a = {
          x: (+el.from.x || 0) * s,
          y: (+el.from.z || el.from.elev || 0) * s,
          z: -(+el.from.y || 0) * s
        };
        var b = {
          x: (+el.to.x || 0) * s,
          y: (+el.to.z || el.to.elev || 0) * s,
          z: -(+el.to.y || 0) * s
        };
        edges.push({ fromPos: a, toPos: b, nps: n.nps, kind: 'from-to', nodeIdx: n.idx });
      }
    });

    // 2) ถ้ายังไม่มี edge — เชื่อม node ที่มีพิกัด แบบ nearest + chain ตามลำดับ
    var positioned = nodes.filter(function (n) {
      return n.pose && (n.pose.ok || n.pose.x || n.pose.y || n.pose.z);
    });

    if (edges.length < 1 && positioned.length >= 2) {
      // chain ตามลำดับ index ก่อน
      for (var i = 0; i < positioned.length - 1; i++) {
        var A = positioned[i].pose;
        var B = positioned[i + 1].pose;
        var d = dist(A, B);
        if (d > 0.001 && d < CFG.connectDist * 5) {
          edges.push({
            fromIdx: positioned[i].idx,
            toIdx: positioned[i + 1].idx,
            fromPos: { x: A.x, y: A.y, z: A.z },
            toPos: { x: B.x, y: B.y, z: B.z },
            nps: positioned[i].nps || positioned[i + 1].nps,
            kind: 'chain'
          });
        }
      }
      // nearest neighbor เพิ่มสำหรับจุดที่ยังไม่เชื่อม
      if (edges.length < positioned.length - 1) {
        for (var j = 0; j < positioned.length; j++) {
          var best = -1, bestD = CFG.connectDist;
          for (var k = 0; k < positioned.length; k++) {
            if (j === k) continue;
            var dd = dist(positioned[j].pose, positioned[k].pose);
            if (dd < bestD && dd > 0.002) {
              bestD = dd;
              best = k;
            }
          }
          if (best >= 0) {
            var already = edges.some(function (e) {
              return (e.fromIdx === positioned[j].idx && e.toIdx === positioned[best].idx) ||
                (e.fromIdx === positioned[best].idx && e.toIdx === positioned[j].idx);
            });
            if (!already) {
              edges.push({
                fromIdx: positioned[j].idx,
                toIdx: positioned[best].idx,
                fromPos: {
                  x: positioned[j].pose.x,
                  y: positioned[j].pose.y,
                  z: positioned[j].pose.z
                },
                toPos: {
                  x: positioned[best].pose.x,
                  y: positioned[best].pose.y,
                  z: positioned[best].pose.z
                },
                nps: positioned[j].nps,
                kind: 'nearest'
              });
            }
          }
        }
      }
    }

    // 3) demo layout ถ้าไม่มีพิกัดเลย — วางเป็นเส้น isometric จำลอง
    if (!positioned.length && nodes.length) {
      var x = 0, y = 0, z = 0;
      nodes.forEach(function (n, i) {
        n.pose = { x: x, y: y, z: z, ok: true };
        // เดินแบบ iso: สลับแกน
        var step = 0.45;
        if (i % 3 === 0) x += step;
        else if (i % 3 === 1) { x += step * 0.7; z -= step * 0.5; }
        else y += step * 0.4;
        if (i > 0) {
          edges.push({
            fromIdx: nodes[i - 1].idx,
            toIdx: n.idx,
            fromPos: {
              x: nodes[i - 1].pose.x,
              y: nodes[i - 1].pose.y,
              z: nodes[i - 1].pose.z
            },
            toPos: { x: n.pose.x, y: n.pose.y, z: n.pose.z },
            nps: n.nps,
            kind: 'demo'
          });
        }
      });
    }

    return { nodes: nodes, edges: edges };
  }

  function recipeFor(id) {
    if (/EL45/.test(id)) return { type: 'torus_arc', angle_deg: 45 };
    if (/EL90_SR/.test(id)) return { type: 'torus_arc', angle_deg: 90, bend_radius: 'SR' };
    if (/EL90|ELBOW|EL_/.test(id)) return { type: 'torus_arc', angle_deg: 90 };
    if (/TEE/.test(id)) return { type: 'tee' };
    if (/RED/.test(id)) return { type: 'cone_frustum' };
    if (/CAP/.test(id)) return { type: 'cap' };
    if (/FLG|FLANGE/.test(id)) return { type: 'annulus_disc' };
    if (/GV|GATE/.test(id)) return { type: 'valve', body: 'body_gate', handwheel: true };
    if (/GL|GLOBE/.test(id)) return { type: 'valve', body: 'body_globe', handwheel: true };
    if (/BV|BALL/.test(id)) return { type: 'valve', body: 'body_ball' };
    if (/CK|CHECK/.test(id)) return { type: 'valve', body: 'body_check' };
    if (/SUP|SHOE|CLI/.test(id)) return { type: 'support' };
    if (/PMP|PUMP/.test(id)) return { type: 'pump' };
    if (/WOL|OLET/.test(id)) return { type: 'olet' };
    if (/PIPE/.test(id)) return { type: 'cylinder' };
    return { type: 'cylinder' };
  }

  function orientAlong(obj, from, to) {
    var dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
    // cylinder default ตามแกน Y ของ three แล้วเราหมุน Z ไป X ใน mesh — จัด quaternion
    var THREE = window.THREE;
    if (!THREE) return len;
    var dir = new THREE.Vector3(dx / len, dy / len, dz / len);
    // mesh pipe ชี้แกน +X
    var axis = new THREE.Vector3(1, 0, 0);
    obj.quaternion.setFromUnitVectors(axis, dir);
    return len;
  }

  async function resolveTHREE() {
    if (window.THREE && window.THREE.Mesh) return window.THREE;
    await new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://unpkg.com/three@0.160.0/build/three.min.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return window.THREE;
  }

  function buildMesh(THREE, id, nps) {
    var p = { nps: nps || CFG.defaultNps, category: isFitting(id) ? 'fitting' : 'pipe' };
    if (window.SymbolLib && SymbolLib.meshParams) {
      try {
        var mp = SymbolLib.meshParams(id, nps);
        if (mp) p = Object.assign({}, mp, { nps: nps });
      } catch (e) {}
    }
    if (window.FittingsDims && FittingsDims.meshParamsFor) {
      try {
        var fd = FittingsDims.meshParamsFor(id, nps);
        if (fd) p = Object.assign({}, p, fd, { nps: nps });
      } catch (e2) {}
    }
    var recipe = (p.recipe) || recipeFor(id);
    if (window.MeshRealistic && MeshRealistic.build) {
      return MeshRealistic.build(THREE, recipe, p);
    }
    // fallback กระบอก
    var r = ((p.od_mm || 114) / 1000) / 2;
    var mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 0.4, 20),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.4 })
    );
    mesh.rotation.z = Math.PI / 2;
    return mesh;
  }

  function buildPipeEdge(THREE, from, to, nps) {
    var p = { nps: nps || CFG.defaultNps, category: 'pipe' };
    if (window.PipeDomain && PipeDomain.pipeInfo) {
      try {
        var info = PipeDomain.pipeInfo(nps, '40');
        if (info && info.od_mm) p.od_mm = info.od_mm;
        if (info && info.id_mm) p.id_mm = info.id_mm;
      } catch (e) {}
    }
    var dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.05;
    p.len_m = len;
    var obj;
    if (window.MeshRealistic && MeshRealistic.build) {
      obj = MeshRealistic.build(THREE, { type: 'cylinder' }, p);
    } else {
      var r = ((p.od_mm || 114) / 1000) / 2;
      obj = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.95, r * 0.95, len, 24, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.35, side: THREE.DoubleSide })
      );
      obj.rotation.z = Math.PI / 2;
    }
    // วางกลางท่อน + หันตามทิศ
    obj.position.set(
      (from.x + to.x) / 2,
      (from.y + to.y) / 2,
      (from.z + to.z) / 2
    );
    orientAlong(obj, from, to);
    // สเกลความยาวถ้าเป็น group จาก MeshRealistic (default len ภายใน)
    if (obj.userData) obj.userData.edgeLen = len;
    // ปรับ scale X ให้ตรงความยาวจริงเมื่อ mesh ภายในยาวคงที่
    try {
      var baseLen = 0.55;
      if (Math.abs(len - baseLen) > 0.01) {
        obj.scale.x = len / baseLen;
      }
    } catch (e3) {}
    return obj;
  }

  async function buildAndPlace(opts) {
    opts = opts || {};
    var THREE = await resolveTHREE();
    var a = app();
    var v3 = a && a.V3;
    if (!v3 || !v3.inited) {
      // พยายามแปลงก่อน
      if (a && a.convert3d) {
        toast('กำลังแปลง 2D→3D ก่อนสร้าง network…');
        try { await Promise.resolve(a.convert3d({})); } catch (e) {}
        await new Promise(function (r) { setTimeout(r, 800); });
        v3 = a.V3;
      }
    }
    if (!v3 || !(v3.group || v3.scene)) {
      toast('ยังไม่มีฉาก 3D — กดแปลง 2D→3D ก่อน');
      return { ok: false };
    }

    var parent = v3.group || v3.scene;
    var old = parent.getObjectByName('IsoNetwork3D');
    if (old) {
      parent.remove(old);
      old.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
      });
    }

    var rows = getElements();
    // ถ้า analyze rows ไม่มี el ดิบ
    if (rows.length && !rows[0].el) {
      var raw = [];
      try {
        raw = (a.S && a.S.project && a.S.project.elements) || [];
      } catch (e) {}
      rows = rows.map(function (r, i) {
        r.el = raw[r.i != null ? r.i : i];
        return ensureRow(r);
      });
    } else {
      rows = rows.map(ensureRow);
    }

    // ถ้าไม่มี element — demo network
    if (!rows.length) {
      rows = ['PIPE', 'EL90_LR', 'PIPE', 'TEE', 'PIPE', 'GV', 'PIPE', 'FLG_WN'].map(function (id, i) {
        return { i: i, id: id, nps: '4', pose: { x: 0, y: 0, z: 0, ok: false }, tag: id };
      });
    }

    var net = buildNetwork(rows);
    var root = new THREE.Group();
    root.name = 'IsoNetwork3D';

    var nodeCount = 0, edgeCount = 0;

    // วาง fittings / equipment ที่ node
    net.nodes.forEach(function (n) {
      if (!n.pose) return;
      // วางเฉพาะ fitting/valve หรือทุก node ถ้าไม่ใช่แค่จุดเชื่อม pipe
      if (!n.isFitting && n.id === 'PIPE' && net.edges.length) return;
      var obj = buildMesh(THREE, n.id || 'PIPE', n.nps);
      if (!obj) return;
      obj.position.set(n.pose.x || 0, n.pose.y || 0, n.pose.z || 0);
      // หันไปยัง edge แรกที่เชื่อม
      var ed = net.edges.filter(function (e) {
        return e.fromIdx === n.idx || e.toIdx === n.idx;
      })[0];
      if (ed) {
        if (ed.fromIdx === n.idx) orientAlong(obj, ed.fromPos, ed.toPos);
        else orientAlong(obj, ed.toPos, ed.fromPos);
      }
      obj.userData.networkNode = n.idx;
      obj.userData.symbolId = n.id;
      root.add(obj);
      nodeCount++;
    });

    // วางท่อตาม edges
    net.edges.forEach(function (e) {
      var pipe = buildPipeEdge(THREE, e.fromPos, e.toPos, e.nps);
      if (!pipe) return;
      pipe.userData.networkEdge = true;
      pipe.userData.kind = e.kind;
      root.add(pipe);
      edgeCount++;
    });

    parent.add(root);
    try {
      if (a.V3fn && a.V3fn.fit) a.V3fn.fit();
    } catch (e) {}

    var summary = {
      ok: true,
      nodes: nodeCount,
      edges: edgeCount,
      totalElements: rows.length,
      edgeKinds: net.edges.reduce(function (acc, e) {
        acc[e.kind] = (acc[e.kind] || 0) + 1;
        return acc;
      }, {})
    };
    toast('Network 3D: จุด ' + nodeCount + ' · ท่อ ' + edgeCount + ' เส้น');
    return summary;
  }

  function openPanel() {
    var id = 'isoNetPanel';
    var ex = document.getElementById(id);
    if (ex) { ex.classList.add('open'); return; }
    if (!document.getElementById('isoNetCss')) {
      var css = document.createElement('style');
      css.id = 'isoNetCss';
      css.textContent = '#isoNetPanel{display:none;position:fixed;right:12px;top:100px;width:min(380px,96vw);z-index:20038;background:#0f172a;color:#e2e8f0;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.4);overflow:auto;font-size:12px}#isoNetPanel.open{display:block!important}#isoNetPanel .hd{background:#14532d;padding:10px 12px;display:flex;justify-content:space-between;align-items:center}#isoNetPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 10px;cursor:pointer}#isoNetPanel .bd{padding:12px;line-height:1.45}#isoNetPanel .go{border:0;background:#22c55e;color:#052e16;font-weight:700;border-radius:10px;padding:10px 14px;cursor:pointer;margin:4px 4px 4px 0}#isoNetPanel pre{background:#020617;padding:8px;border-radius:8px;font-size:10px;max-height:220px;overflow:auto}';
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><b>🔗 Network ท่อ 3D (HQ)</b><button type="button" id="inClose">ปิด</button></div>' +
      '<div class="bd">' +
      '<p>สร้างจุด fitting/valve จากแบบ ISO แล้วลากท่อต่อกันเป็น network ด้วย mesh สมจริง</p>' +
      '<button class="go" type="button" id="inBuild">สร้าง Network + HQ Mesh</button>' +
      '<button class="go" type="button" id="inAnalyze" style="background:#38bdf8;color:#0f172a">วิเคราะห์อย่างเดียว</button>' +
      '<pre id="inOut">{}</pre>' +
      '<p style="opacity:.75">แนะนำ: เปิด DXF/ISO → แปลง 2D→3D → กดสร้าง Network</p>' +
      '</div>';
    document.body.appendChild(d);
    document.getElementById('inClose').onclick = function () { d.classList.remove('open'); };
    document.getElementById('inBuild').onclick = function () {
      buildAndPlace().then(function (r) {
        document.getElementById('inOut').textContent = JSON.stringify(r, null, 2);
      });
    };
    document.getElementById('inAnalyze').onclick = function () {
      var rows = getElements().map(ensureRow);
      var net = buildNetwork(rows);
      document.getElementById('inOut').textContent = JSON.stringify({
        elements: rows.length,
        nodes: net.nodes.length,
        edges: net.edges.length,
        sampleNodes: net.nodes.slice(0, 8).map(function (n) {
          return { id: n.id, nps: n.nps, pose: n.pose, fitting: n.isFitting };
        }),
        sampleEdges: net.edges.slice(0, 8)
      }, null, 2);
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="isonet"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'isonet');
    b.innerHTML = '🔗 Network 3D <span class="ab">NET</span>';
    bar.appendChild(b);
    b.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    };
  }

  function boot() {
    addBtn();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.IsoNetwork3D = {
    build: buildAndPlace,
    network: function () { return buildNetwork(getElements().map(ensureRow)); },
    open: openPanel,
    cfg: CFG
  };
})();
