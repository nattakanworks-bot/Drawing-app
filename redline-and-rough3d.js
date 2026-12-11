/*! redline-and-rough3d.js
 * 1) อ่านจุดแก้ไขสีแดงบนรูป/แบบทั้งหมด (ไม่ข้ามจุด)
 * 2) ถอด 2D→3D แบบคร่าว ๆ ให้เห็นรูปร่างงาน
 */
(function () {
  var STATE = {
    redMarks: [],
    lastImage: null,
    roughGroupName: 'RoughShape3D'
  };

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) {
      try {
        console.info('[red3d]', t);
      } catch (e) {}
      return;
    }
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      el.style.display = 'none';
    }, 3500);
  }

  function app() {
    return window.__app || null;
  }

  /** ตรวจว่าพิกเซลเป็นสีแดง/แดงอมชมพูของปากกาแก้แบบ */
  function isRedPixel(r, g, b, a) {
    if (a < 40) return false;
    // แดงเด่น: R สูง, G/B ต่ำ — ครอบคลุมปากกาแดงหลายเฉด
    var maxGB = Math.max(g, b);
    if (r >= 140 && r - maxGB >= 45) return true;
    if (r >= 180 && g <= 120 && b <= 120 && r > g + 30 && r > b + 30) return true;
    if (r >= 200 && g <= 160 && b <= 160 && r >= g * 1.25 && r >= b * 1.25) return true;
    // ชมพูแดงอ่อน (highlight)
    if (r >= 220 && g >= 80 && g <= 180 && b >= 80 && b <= 180 && r > g && r > b && r - ((g + b) / 2) >= 40)
      return true;
    return false;
  }

  function loadImageFromFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('ไม่มีไฟล์'));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('เปิดรูปไม่สำเร็จ'));
      };
      img.src = url;
    });
  }

  function imageToCanvas(img, maxSide) {
    maxSide = maxSide || 2000;
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var scale = 1;
    if (Math.max(w, h) > maxSide) scale = maxSide / Math.max(w, h);
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { canvas: c, scale: scale, srcW: w, srcH: h };
  }

  /** สแกนทุกพิกเซลหาแดง แล้วรวมกลุ่ม (connected components แบบกริด) — ไม่ข้าม */
  function detectAllRedMarks(canvas, opts) {
    opts = opts || {};
    var minArea = opts.minArea != null ? opts.minArea : 8;
    var step = opts.step || 1; // 1 = ทุกพิกเซล (ครบที่สุด)
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    var w = canvas.width;
    var h = canvas.height;
    var data = ctx.getImageData(0, 0, w, h).data;
    var visited = new Uint8Array(w * h);
    var marks = [];
    var dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1]
    ];

    function idx(x, y) {
      return y * w + x;
    }

    function isRedAt(x, y) {
      var i = (y * w + x) * 4;
      return isRedPixel(data[i], data[i + 1], data[i + 2], data[i + 3]);
    }

    for (var y = 0; y < h; y += step) {
      for (var x = 0; x < w; x += step) {
        var p = idx(x, y);
        if (visited[p]) continue;
        if (!isRedAt(x, y)) {
          visited[p] = 1;
          continue;
        }
        // flood fill
        var stack = [[x, y]];
        visited[p] = 1;
        var minX = x,
          maxX = x,
          minY = y,
          maxY = y;
        var count = 0;
        var sumX = 0,
          sumY = 0;
        while (stack.length) {
          var cur = stack.pop();
          var cx = cur[0],
            cy = cur[1];
          count++;
          sumX += cx;
          sumY += cy;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          for (var d = 0; d < dirs.length; d++) {
            var nx = cx + dirs[d][0];
            var ny = cy + dirs[d][1];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            var ni = idx(nx, ny);
            if (visited[ni]) continue;
            visited[ni] = 1;
            if (isRedAt(nx, ny)) stack.push([nx, ny]);
          }
        }
        if (count >= minArea) {
          marks.push({
            id: marks.length + 1,
            pixelCount: count,
            x: Math.round(sumX / count),
            y: Math.round(sumY / count),
            bbox: { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: maxX - minX + 1, h: maxY - minY + 1 },
            // พิกัดสัดส่วน 0–1
            nx: sumX / count / w,
            ny: sumY / count / h,
            kind: classifyMarkShape(maxX - minX + 1, maxY - minY + 1, count)
          });
        }
      }
    }
    // เรียงบน→ล่าง ซ้าย→ขวา
    marks.sort(function (a, b) {
      return a.y - b.y || a.x - b.x;
    });
    marks.forEach(function (m, i) {
      m.id = i + 1;
    });
    return marks;
  }

  function classifyMarkShape(bw, bh, count) {
    var aspect = bw / Math.max(1, bh);
    var dens = count / Math.max(1, bw * bh);
    if (aspect > 3 || aspect < 0.33) return 'line_or_arrow';
    if (dens < 0.25 && Math.max(bw, bh) > 25) return 'cloud_or_loop';
    if (Math.max(bw, bh) < 18) return 'dot_or_point';
    return 'mark_region';
  }

  /** ครอบ crop รอบจุดแดง แล้ว OCR ข้อความใกล้เคียง (ถ้ามี) */
  async function ocrNearMark(canvas, mark, pad) {
    pad = pad || 40;
    var x0 = Math.max(0, mark.bbox.minX - pad);
    var y0 = Math.max(0, mark.bbox.minY - pad);
    var x1 = Math.min(canvas.width, mark.bbox.maxX + pad);
    var y1 = Math.min(canvas.height, mark.bbox.maxY + pad);
    var cw = x1 - x0;
    var ch = y1 - y0;
    if (cw < 8 || ch < 8) return '';
    var c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    c.getContext('2d').drawImage(canvas, x0, y0, cw, ch, 0, 0, cw, ch);
    try {
      if (window.OcrSheet && OcrSheet.ocrDataUrl) {
        var r = await OcrSheet.ocrDataUrl(c.toDataURL('image/png'));
        return ((r && r.ocr && r.ocr.text) || '').trim();
      }
      if (window.Tesseract) {
        var res = await Tesseract.recognize(c, 'eng+tha');
        return ((res && res.data && res.data.text) || '').trim();
      }
    } catch (e) {}
    return '';
  }

  async function scanRedFromImage(img, withOcr) {
    var packed = imageToCanvas(img, 1800);
    var marks = detectAllRedMarks(packed.canvas, { minArea: 6, step: 1 });
    STATE.lastImage = img;
    STATE.redMarks = marks;
    STATE.lastCanvas = packed.canvas;

    if (withOcr && marks.length) {
      // OCR ทีละจุด (จำกัดจำนวนครั้งเพื่อไม่ช้าเกินไป แต่ทุกจุดยังอยู่ในรายการ)
      var limit = Math.min(marks.length, 40);
      for (var i = 0; i < limit; i++) {
        marks[i].nearbyText = await ocrNearMark(packed.canvas, marks[i], 48);
      }
      for (var j = limit; j < marks.length; j++) {
        marks[j].nearbyText = '';
        marks[j].ocrSkipped = true; // ยังนับจุดครบ แค่ข้อความรอบข้างยังไม่ OCR
      }
    }
    return marks;
  }

  function drawOverlay(marks, canvas) {
    var c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    var ctx = c.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    marks.forEach(function (m) {
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.strokeRect(m.bbox.minX - 2, m.bbox.minY - 2, m.bbox.w + 4, m.bbox.h + 4);
      ctx.fillStyle = 'rgba(34,197,94,0.9)';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('#' + m.id, m.bbox.minX, Math.max(12, m.bbox.minY - 4));
    });
    return c;
  }

  // ─── Rough 2D → 3D shape ───
  function sampleDarkPoints(canvas, maxPts) {
    maxPts = maxPts || 2500;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    var w = canvas.width;
    var h = canvas.height;
    var data = ctx.getImageData(0, 0, w, h).data;
    var pts = [];
    var step = Math.max(2, Math.floor(Math.sqrt((w * h) / maxPts)));
    for (var y = 0; y < h; y += step) {
      for (var x = 0; x < w; x += step) {
        var i = (y * w + x) * 4;
        var r = data[i],
          g = data[i + 1],
          b = data[i + 2],
          a = data[i + 3];
        if (a < 80) continue;
        // ข้ามแดง (เป็น mark ไม่ใช่เส้นงานหลัก) — ยังเก็บแยก
        if (isRedPixel(r, g, b, a)) continue;
        var lum = 0.3 * r + 0.59 * g + 0.11 * b;
        if (lum < 110) {
          pts.push({ x: x / w - 0.5, y: 0.5 - y / h, lum: lum });
        }
      }
    }
    return pts;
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

  async function buildRoughShape3D(canvas, redMarks) {
    var THREE = await resolveTHREE();
    var a = app();
    var v3 = a && a.V3;
    if (!v3 || !v3.inited) {
      if (a && typeof a.convert3d === 'function') {
        toast('กำลังเปิดฉาก 3D…');
        try {
          await Promise.resolve(a.convert3d({}));
        } catch (e) {}
        await new Promise(function (r) {
          setTimeout(r, 700);
        });
        v3 = a.V3;
      }
    }
    if (!v3 || !(v3.group || v3.scene)) {
      toast('ยังไม่มีฉาก 3D — กดแปลง 2D→3D ในแอปก่อน หรือเปิดแบบแล้วลองอีกครั้ง');
      return null;
    }
    var parent = v3.group || v3.scene;
    var old = parent.getObjectByName(STATE.roughGroupName);
    if (old) parent.remove(old);

    var root = new THREE.Group();
    root.name = STATE.roughGroupName;

    var pts = sampleDarkPoints(canvas, 2800);
    var scale = 4; // เมตรคร่าว ๆ ครอบภาพ

    // จุดเส้นงาน = ทรงกระบอกสั้น ๆ / จุด
    var matPipe = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.4,
      roughness: 0.45
    });
    var geoDot = new THREE.BoxGeometry(0.03, 0.03, 0.03);
    // ลดจำนวน mesh: รวมเป็น segments ตามแถว
    var buckets = {};
    pts.forEach(function (p) {
      var key = Math.round(p.y * 40) + '_' + Math.round(p.x * 40);
      if (!buckets[key]) buckets[key] = [];
      buckets[key].push(p);
    });
    Object.keys(buckets).forEach(function (k) {
      var arr = buckets[k];
      var sx = 0,
        sy = 0;
      arr.forEach(function (p) {
        sx += p.x;
        sy += p.y;
      });
      sx /= arr.length;
      sy /= arr.length;
      var mesh = new THREE.Mesh(geoDot, matPipe);
      mesh.position.set(sx * scale, 0.02, -sy * scale);
      root.add(mesh);
    });

    // จุดแดง = หมุดสูงสีแดง ใน 3D
    var matRed = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, metalness: 0.2 });
    var geoPin = new THREE.ConeGeometry(0.05, 0.18, 8);
    (redMarks || []).forEach(function (m) {
      var pin = new THREE.Mesh(geoPin, matRed);
      var wx = (m.nx - 0.5) * scale;
      var wz = -((m.ny - 0.5) * scale);
      pin.position.set(wx, 0.12, wz);
      pin.userData.redMarkId = m.id;
      root.add(pin);
    });

    // พื้นแผ่นแบบ
    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(scale * 1.1, scale * 1.1),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    root.add(ground);

    parent.add(root);
    try {
      if (a.V3fn && a.V3fn.fit) a.V3fn.fit();
    } catch (e) {}

    // ถ้ามี IsoNetwork / MeshRealistic ให้ลองรันต่อ
    try {
      if (window.IsoNetwork3D && IsoNetwork3D.build) {
        /* ไม่บังคับ */
      }
    } catch (e2) {}

    return {
      points: Object.keys(buckets).length,
      redPins: (redMarks || []).length
    };
  }

  async function runFromFile(file, opts) {
    opts = opts || {};
    var img = await loadImageFromFile(file);
    toast('กำลังสแกนจุดแดงทั้งหมด…');
    var marks = await scanRedFromImage(img, !!opts.ocr);
    toast('พบจุดแดง ' + marks.length + ' จุด — กำลังสร้างรูปร่าง 3D คร่าว…');
    var packed = imageToCanvas(img, 1800);
    var rough = await buildRoughShape3D(packed.canvas, marks);
    return { marks: marks, rough: rough, overlay: drawOverlay(marks, packed.canvas) };
  }

  async function runFromCurrentCanvas(opts) {
    opts = opts || {};
    // ลองดึงจาก canvas 2d ของแอป
    var c2d = document.getElementById('c2d');
    var src = null;
    if (c2d && c2d.width > 10) {
      src = c2d;
    }
    if (!src && STATE.lastCanvas) src = STATE.lastCanvas;
    if (!src) {
      toast('ยังไม่มีรูปในมุมมอง — เปิดรูปแบบหรือเลือกไฟล์');
      return null;
    }
    // ถ้าเป็น canvas แอป อาจมีเนื้อหา
    var tmp = document.createElement('canvas');
    tmp.width = src.width;
    tmp.height = src.height;
    tmp.getContext('2d').drawImage(src, 0, 0);
    var marks = detectAllRedMarks(tmp, { minArea: 6, step: 1 });
    STATE.redMarks = marks;
    STATE.lastCanvas = tmp;
    if (opts.ocr) {
      for (var i = 0; i < Math.min(marks.length, 40); i++) {
        marks[i].nearbyText = await ocrNearMark(tmp, marks[i], 48);
      }
    }
    var rough = await buildRoughShape3D(tmp, marks);
    return { marks: marks, rough: rough, overlay: drawOverlay(marks, tmp) };
  }

  function openPanel() {
    var id = 'redRoughPanel';
    var ex = document.getElementById(id);
    if (ex) {
      ex.classList.add('open');
      return;
    }
    if (!document.getElementById('redRoughCss')) {
      var css = document.createElement('style');
      css.id = 'redRoughCss';
      css.textContent =
        '#redRoughPanel{display:none;position:fixed;left:10px;top:78px;width:min(440px,96vw);max-height:82vh;z-index:20070;' +
        'background:#0f172a;color:#e2e8f0;border-radius:14px;overflow:auto;font-size:12px;box-shadow:0 16px 50px rgba(0,0,0,.45)}' +
        '#redRoughPanel.open{display:block!important}' +
        '#redRoughPanel .hd{position:sticky;top:0;background:#b91c1c;padding:10px 12px;display:flex;justify-content:space-between;z-index:1}' +
        '#redRoughPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 12px;cursor:pointer}' +
        '#redRoughPanel .bd{padding:12px;line-height:1.45}' +
        '#redRoughPanel .go{border:0;background:#f87171;color:#450a0a;font-weight:700;border-radius:10px;padding:9px 12px;cursor:pointer;margin:3px 3px 0 0}' +
        '#redRoughPanel .sec{background:#334155;color:#e2e8f0}' +
        '#redRoughPanel pre{background:#020617;padding:8px;border-radius:8px;font-size:10px;max-height:220px;overflow:auto}' +
        '#redRoughPanel img{max-width:100%;border-radius:8px;margin-top:8px;background:#1e293b}' +
        '#redRoughPanel label.chk{display:inline-flex;align-items:center;gap:6px;margin:6px 0}';
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><div><b>🔴 จุดแดง + รูปร่าง 3D คร่าว</b>' +
      '<div style="opacity:.85;font-size:11px">สแกน redline ทั้งหมด · ถอดรูปเป็นรูปทรงงาน</div></div>' +
      '<button type="button" id="rrClose">ปิด</button></div>' +
      '<div class="bd">' +
      '<input type="file" id="rrFile" accept="image/*" style="color:#e2e8f0;max-width:100%"/>' +
      '<label class="chk"><input type="checkbox" id="rrOcr"/> OCR ข้อความใกล้จุดแดง (สูงสุด 40 จุดแรก)</label>' +
      '<div>' +
      '<button class="go" type="button" id="rrScanFile">สแกนไฟล์รูป</button>' +
      '<button class="go sec" type="button" id="rrScanView">สแกนจากแบบบนจอ</button>' +
      '<button class="go sec" type="button" id="rrRoughOnly">สร้าง 3D คร่าวจากจอ</button>' +
      '</div>' +
      '<p id="rrStatus" style="opacity:.9">เลือกภาพที่มีเส้น/จุดแดง แล้วกดสแกน — ระบบนับทุกกลุ่มพิกเซลแดง</p>' +
      '<pre id="rrOut">{}</pre>' +
      '<div id="rrImg"></div>' +
      '<p style="opacity:.7">3D แบบคร่าว = จุดเส้นงานบนพื้น + หมุดแดงที่ตำแหน่ง mark ไม่ใช่โมเดล CAD ละเอียด</p>' +
      '</div>';
    document.body.appendChild(d);

    document.getElementById('rrClose').onclick = function () {
      d.classList.remove('open');
    };

    function showResult(res) {
      if (!res) return;
      var marks = res.marks || [];
      document.getElementById('rrStatus').textContent =
        'พบจุดแดงทั้งหมด ' + marks.length + ' จุด' +
        (res.rough ? ' · 3D จุดงาน ~' + (res.rough.points || 0) + ' · หมุดแดง ' + (res.rough.redPins || 0) : '');
      document.getElementById('rrOut').textContent = JSON.stringify(
        {
          totalRedMarks: marks.length,
          marks: marks.map(function (m) {
            return {
              id: m.id,
              kind: m.kind,
              x: m.x,
              y: m.y,
              pixels: m.pixelCount,
              text: m.nearbyText || '',
              ocrSkipped: !!m.ocrSkipped
            };
          }),
          rough: res.rough
        },
        null,
        2
      );
      var box = document.getElementById('rrImg');
      box.innerHTML = '';
      if (res.overlay) {
        var img = document.createElement('img');
        img.alt = 'overlay';
        img.src = res.overlay.toDataURL('image/jpeg', 0.85);
        box.appendChild(img);
      }
    }

    document.getElementById('rrScanFile').onclick = async function () {
      var f = document.getElementById('rrFile').files && document.getElementById('rrFile').files[0];
      if (!f) {
        toast('เลือกไฟล์รูปก่อน');
        return;
      }
      try {
        var res = await runFromFile(f, { ocr: document.getElementById('rrOcr').checked });
        showResult(res);
        toast('สแกนจุดแดงครบ ' + res.marks.length + ' จุด');
      } catch (e) {
        toast(e.message || String(e));
      }
    };

    document.getElementById('rrScanView').onclick = async function () {
      try {
        var res = await runFromCurrentCanvas({ ocr: document.getElementById('rrOcr').checked });
        showResult(res);
        if (res) toast('จากจอ: จุดแดง ' + res.marks.length + ' จุด');
      } catch (e) {
        toast(e.message || String(e));
      }
    };

    document.getElementById('rrRoughOnly').onclick = async function () {
      try {
        var res = await runFromCurrentCanvas({ ocr: false });
        showResult(res);
      } catch (e) {
        toast(e.message || String(e));
      }
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="redrough"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'redrough');
    b.innerHTML = '🔴 จุดแดง+3D <span class="ab">RED</span>';
    b.title = 'อ่านจุดแก้ไขสีแดงทั้งหมด และถอดรูปร่าง 3D คร่าว';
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

  window.RedlineRough3D = {
    open: openPanel,
    scanFile: runFromFile,
    scanView: runFromCurrentCanvas,
    detect: detectAllRedMarks,
    marks: function () {
      return STATE.redMarks;
    },
    buildRough: buildRoughShape3D
  };
})();
