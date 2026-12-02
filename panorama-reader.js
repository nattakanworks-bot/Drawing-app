/*! panorama-reader.js — อ่านภาพพาโนราม่า / แบบกว้าง
 * โหลดรูปยาว กางเลื่อนซ้าย–ขวา ซูม และ OCR ทีละชิ้นแล้วรวมข้อความ
 */
(function () {
  var STATE = {
    img: null,
    canvas: null,
    scale: 1,
    panX: 0,
    panY: 0,
    lastText: '',
    tiles: []
  };

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) { console.info('[pano]', t); return; }
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.display = 'none'; }, 3000);
  }

  function loadImageFile(file) {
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

  /** ตัดภาพเป็นช่วงแนวตั้ง (tiles) สำหรับ OCR ทีละช่วง — เหมาะพาโนราม่ากว้าง */
  function makeTiles(img, tileW, overlap) {
    tileW = tileW || 1200;
    overlap = overlap != null ? overlap : 80;
    var tiles = [];
    var w = img.width;
    var h = img.height;
    // ถ้าสูงมากและกว้างมาก ให้ตัดเป็นตาราง
    var isPano = w / h >= 1.8 || w > 2500;
    if (!isPano && w <= tileW) {
      var c0 = document.createElement('canvas');
      c0.width = w;
      c0.height = h;
      c0.getContext('2d').drawImage(img, 0, 0);
      return [{ canvas: c0, x: 0, y: 0, w: w, h: h }];
    }
    var step = Math.max(200, tileW - overlap);
    for (var x = 0; x < w; x += step) {
      var tw = Math.min(tileW, w - x);
      if (tw < 80) break;
      var c = document.createElement('canvas');
      c.width = tw;
      c.height = h;
      c.getContext('2d').drawImage(img, x, 0, tw, h, 0, 0, tw, h);
      tiles.push({ canvas: c, x: x, y: 0, w: tw, h: h });
      if (x + tw >= w) break;
    }
    return tiles;
  }

  function enhanceCanvas(srcCanvas) {
    var c = document.createElement('canvas');
    var maxW = 1600;
    var scale = srcCanvas.width > maxW ? maxW / srcCanvas.width : 1;
    c.width = Math.round(srcCanvas.width * scale);
    c.height = Math.round(srcCanvas.height * scale);
    var ctx = c.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0, c.width, c.height);
    try {
      var id = ctx.getImageData(0, 0, c.width, c.height);
      var d = id.data;
      for (var i = 0; i < d.length; i += 4) {
        var g = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        g = (g - 128) * 1.2 + 128;
        if (g < 0) g = 0;
        if (g > 255) g = 255;
        d[i] = d[i + 1] = d[i + 2] = g;
      }
      ctx.putImageData(id, 0, 0);
    } catch (e) {}
    return c;
  }

  async function ocrTiles(tiles, onProgress) {
    if (!window.OcrSheet || !OcrSheet.ocrDataUrl) {
      // fallback: โหลด Tesseract ตรง
      if (!window.Tesseract) {
        await new Promise(function (resolve, reject) {
          var s = document.createElement('script');
          s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
          s.onload = resolve;
          s.onerror = function () { reject(new Error('โหลด Tesseract ไม่สำเร็จ')); };
          document.head.appendChild(s);
        });
      }
    }
    var parts = [];
    for (var i = 0; i < tiles.length; i++) {
      if (onProgress) onProgress(Math.round(((i) / tiles.length) * 100), i + 1, tiles.length);
      var enh = enhanceCanvas(tiles[i].canvas);
      var dataUrl = enh.toDataURL('image/png');
      var text = '';
      try {
        if (window.OcrSheet && OcrSheet.ocrDataUrl) {
          var r = await OcrSheet.ocrDataUrl(dataUrl);
          text = (r && r.ocr && r.ocr.text) || '';
        } else {
          var res = await Tesseract.recognize(enh, 'eng+tha');
          text = (res && res.data && res.data.text) || '';
        }
      } catch (e) {
        text = '';
        console.warn('[pano] tile ocr', i, e);
      }
      parts.push({ index: i, x: tiles[i].x, text: text });
    }
    if (onProgress) onProgress(100, tiles.length, tiles.length);
    // รวมข้อความ ตัดซ้ำคร่าว ๆ
    var merged = parts.map(function (p) { return p.text; }).join('\n\n--- tile ---\n\n');
    STATE.lastText = merged;
    STATE.tiles = parts;
    return { text: merged, parts: parts };
  }

  function drawViewer(viewport) {
    if (!STATE.img || !viewport) return;
    var ctx = viewport.getContext('2d');
    var vw = viewport.width;
    var vh = viewport.height;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, vw, vh);
    var img = STATE.img;
    var s = STATE.scale;
    var dw = img.width * s;
    var dh = img.height * s;
    ctx.drawImage(img, STATE.panX, STATE.panY, dw, dh);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '12px sans-serif';
    ctx.fillText(
      img.width + '×' + img.height + ' · zoom ' + Math.round(s * 100) + '%' +
        (img.width / img.height >= 1.8 ? ' · พาโนราม่า' : ''),
      8, 18
    );
  }

  function fitToWidth(viewport) {
    if (!STATE.img || !viewport) return;
    STATE.scale = viewport.width / STATE.img.width;
    STATE.panX = 0;
    STATE.panY = Math.max(0, (viewport.height - STATE.img.height * STATE.scale) / 2);
    drawViewer(viewport);
  }

  function openPanel() {
    var id = 'panoPanel';
    var ex = document.getElementById(id);
    if (ex) { ex.classList.add('open'); return; }
    if (!document.getElementById('panoCss')) {
      var css = document.createElement('style');
      css.id = 'panoCss';
      css.textContent = [
        '#panoPanel{display:none;position:fixed;inset:12px;z-index:20035;background:#0f172a;color:#e2e8f0;',
        'border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.5);overflow:hidden;flex-direction:column}',
        '#panoPanel.open{display:flex!important}',
        '#panoPanel .hd{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#1e293b}',
        '#panoPanel .hd button,#panoPanel .tools button{border:0;border-radius:8px;padding:8px 12px;cursor:pointer;font-weight:600}',
        '#panoPanel .hd button{background:#334155;color:#fff}',
        '#panoPanel .tools{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;background:#1e293b;border-top:1px solid #334155}',
        '#panoPanel .tools button{background:#38bdf8;color:#0f172a}',
        '#panoPanel .tools button.sec{background:#475569;color:#e2e8f0}',
        '#panoPanel .body{flex:1;display:flex;min-height:0}',
        '#panoPanel canvas#panoView{flex:1;width:100%;height:100%;touch-action:none;cursor:grab;background:#0b1220}',
        '#panoPanel .side{width:min(320px,40vw);border-left:1px solid #334155;display:flex;flex-direction:column;background:#111827}',
        '#panoPanel .side textarea{flex:1;margin:8px;padding:8px;border-radius:8px;border:1px solid #475569;',
        'background:#0b1220;color:#e2e8f0;font-size:11px;resize:none}',
        '#panoPanel .prog{height:6px;background:#334155;margin:0 12px 8px;border-radius:99px;overflow:hidden}',
        '#panoPanel .prog>i{display:block;height:100%;width:0;background:#38bdf8}',
        '@media(max-width:700px){#panoPanel .side{width:100%;max-height:35%;border-left:0;border-top:1px solid #334155}#panoPanel .body{flex-direction:column}}'
      ].join('');
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><div><b>🌄 อ่านภาพพาโนราม่า</b><div style="opacity:.7;font-size:11px">เลื่อนดู · ซูม · OCR ทีละช่วง</div></div>' +
      '<button type="button" id="panoClose">ปิด</button></div>' +
      '<div class="tools">' +
      '<input type="file" id="panoFile" accept="image/*" capture="environment" style="max-width:180px;color:#e2e8f0"/>' +
      '<button type="button" id="panoFit">พอดีความกว้าง</button>' +
      '<button type="button" id="panoZoomIn" class="sec">ซูม +</button>' +
      '<button type="button" id="panoZoomOut" class="sec">ซูม −</button>' +
      '<button type="button" id="panoOcr">OCR ทั้งภาพ (ทีละช่วง)</button>' +
      '<button type="button" id="panoMto" class="sec">ส่งเข้า MTO</button>' +
      '<button type="button" id="panoCopy" class="sec">คัดลอกข้อความ</button></div>' +
      '<div class="prog"><i id="panoProg"></i></div>' +
      '<div class="body"><canvas id="panoView"></canvas>' +
      '<div class="side"><div style="padding:8px 10px;font-size:12px;opacity:.85" id="panoStatus">เลือกไฟล์ภาพพาโนราม่าหรือแบบกว้าง</div>' +
      '<textarea id="panoText" placeholder="ผล OCR จะรวมที่นี่"></textarea></div></div>';
    document.body.appendChild(d);

    var viewport = document.getElementById('panoView');
    function resizeCanvas() {
      var body = d.querySelector('.body');
      var side = d.querySelector('.side');
      var tw = body.clientWidth - (side ? side.offsetWidth : 0);
      var th = body.clientHeight;
      if (tw < 100) tw = body.clientWidth;
      viewport.width = Math.max(200, tw);
      viewport.height = Math.max(200, th);
      drawViewer(viewport);
    }
    setTimeout(resizeCanvas, 50);
    window.addEventListener('resize', resizeCanvas);

    // pan
    var dragging = false, lx = 0, ly = 0;
    viewport.addEventListener('pointerdown', function (e) {
      dragging = true;
      lx = e.clientX; ly = e.clientY;
      viewport.setPointerCapture(e.pointerId);
      viewport.style.cursor = 'grabbing';
    });
    viewport.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      STATE.panX += e.clientX - lx;
      STATE.panY += e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      drawViewer(viewport);
    });
    viewport.addEventListener('pointerup', function () {
      dragging = false;
      viewport.style.cursor = 'grab';
    });
    viewport.addEventListener('wheel', function (e) {
      e.preventDefault();
      var f = e.deltaY < 0 ? 1.1 : 0.9;
      STATE.scale = Math.min(4, Math.max(0.05, STATE.scale * f));
      drawViewer(viewport);
    }, { passive: false });

    document.getElementById('panoClose').onclick = function () {
      d.classList.remove('open');
    };
    document.getElementById('panoFile').onchange = async function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        toast('กำลังโหลดรูป…');
        STATE.img = await loadImageFile(f);
        document.getElementById('panoStatus').textContent =
          'ขนาด ' + STATE.img.width + '×' + STATE.img.height +
          (STATE.img.width / STATE.img.height >= 1.8 ? ' (พาโนราม่า/แบบกว้าง)' : '');
        fitToWidth(viewport);
        toast('โหลดรูปแล้ว — ลากเพื่อเลื่อน ซูมด้วยล้อเมาส์');
      } catch (err) {
        toast(err.message || 'โหลดไม่สำเร็จ');
      }
    };
    document.getElementById('panoFit').onclick = function () { fitToWidth(viewport); };
    document.getElementById('panoZoomIn').onclick = function () {
      STATE.scale = Math.min(4, STATE.scale * 1.2);
      drawViewer(viewport);
    };
    document.getElementById('panoZoomOut').onclick = function () {
      STATE.scale = Math.max(0.05, STATE.scale / 1.2);
      drawViewer(viewport);
    };
    document.getElementById('panoOcr').onclick = async function () {
      if (!STATE.img) { toast('เลือกไฟล์ก่อน'); return; }
      var tiles = makeTiles(STATE.img, 1400, 100);
      document.getElementById('panoStatus').textContent = 'OCR ' + tiles.length + ' ช่วง…';
      try {
        var result = await ocrTiles(tiles, function (pct, i, n) {
          document.getElementById('panoProg').style.width = pct + '%';
          document.getElementById('panoStatus').textContent = 'OCR ช่วง ' + i + '/' + n + ' (' + pct + '%)';
        });
        document.getElementById('panoText').value = result.text;
        document.getElementById('panoStatus').textContent =
          'เสร็จ ' + result.parts.length + ' ช่วง · ตัวอักษณ์ ~' + result.text.length;
        toast('OCR พาโนราม่าเสร็จ');
        // โครงสร้าง BOM ถ้ามี
        if (window.OcrSheet && OcrSheet.extract) {
          var st = OcrSheet.extract(result.text);
          console.info('[pano] structured', st);
        }
      } catch (err) {
        document.getElementById('panoStatus').textContent = err.message || String(err);
        toast(err.message || 'OCR error');
      }
    };
    document.getElementById('panoMto').onclick = function () {
      var t = document.getElementById('panoText').value;
      if (!t) { toast('ยังไม่มีข้อความ OCR'); return; }
      if (window.MTOEngine && MTOEngine.open) {
        MTOEngine.open();
        setTimeout(function () {
          var ta = document.getElementById('mtoIn');
          if (ta) ta.value = t;
        }, 200);
        toast('ส่งเข้า MTO แล้ว');
      } else toast('MTO ยังไม่พร้อม');
    };
    document.getElementById('panoCopy').onclick = function () {
      var t = document.getElementById('panoText').value;
      if (navigator.clipboard) navigator.clipboard.writeText(t);
      toast('คัดลอกแล้ว');
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="pano"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'pano');
    b.title = 'อ่านภาพพาโนราม่า / แบบกว้าง';
    b.innerHTML = '🌄 พาโนราม่า <span class="ab">Pano</span>';
    bar.appendChild(b);
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    });
  }

  function boot() { addBtn(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.PanoramaReader = {
    open: openPanel,
    makeTiles: makeTiles,
    lastText: function () { return STATE.lastText; }
  };
})();
