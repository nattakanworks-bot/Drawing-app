/*! android-support.js — ทำให้แอปใช้งาน/ติดตั้งบน Android ได้ดีขึ้น (PWA)
 * ไม่ใช่ APK native — เป็น Progressive Web App ติดตั้งจาก Chrome
 */
(function () {
  var deferredPrompt = null;
  var isAndroid = /Android/i.test(navigator.userAgent || '');
  var isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true ||
    document.referrer.indexOf('android-app://') === 0;

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) {
      try { console.info('[android]', t); } catch (e) {}
      return;
    }
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      el.style.display = 'none';
    }, 3200);
  }

  function injectMeta() {
    var head = document.head;
    function ensure(name, content, attr) {
      attr = attr || 'name';
      var sel = 'meta[' + attr + '="' + name + '"]';
      var m = document.querySelector(sel);
      if (!m) {
        m = document.createElement('meta');
        m.setAttribute(attr, name);
        head.appendChild(m);
      }
      m.setAttribute('content', content);
    }
    ensure('theme-color', '#1565c0');
    ensure('mobile-web-app-capable', 'yes');
    ensure('application-name', 'อ่านแบบ');
    ensure('format-detection', 'telephone=no');
    // viewport ที่มีอยู่แล้วไม่ทับ ถ้ามีอยู่
    if (!document.querySelector('meta[name="viewport"]')) {
      ensure(
        'viewport',
        'width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover, user-scalable=yes'
      );
    }
  }

  function injectCss() {
    if (document.getElementById('androidSupportCss')) return;
    var css = document.createElement('style');
    css.id = 'androidSupportCss';
    css.textContent = [
      '/* Android / PWA safe areas */',
      'html, body {',
      '  overscroll-behavior-y: contain;',
      '  -webkit-tap-highlight-color: transparent;',
      '  touch-action: manipulation;',
      '}',
      'body {',
      '  padding-top: env(safe-area-inset-top, 0px);',
      '  padding-bottom: env(safe-area-inset-bottom, 0px);',
      '  padding-left: env(safe-area-inset-left, 0px);',
      '  padding-right: env(safe-area-inset-right, 0px);',
      '}',
      '#androidInstallBar {',
      '  display: none; position: fixed; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px));',
      '  z-index: 20060; background: #0f172a; color: #f8fafc; border-radius: 14px;',
      '  box-shadow: 0 12px 40px rgba(0,0,0,.35); padding: 12px 14px; font-size: 13px;',
      '  align-items: center; gap: 10px; flex-wrap: wrap;',
      '}',
      '#androidInstallBar.show { display: flex; }',
      '#androidInstallBar b { flex: 1; min-width: 140px; }',
      '#androidInstallBar button {',
      '  border: 0; border-radius: 10px; padding: 8px 12px; font-weight: 700; cursor: pointer;',
      '}',
      '#androidInstallBar .go { background: #22c55e; color: #052e16; }',
      '#androidInstallBar .sec { background: #334155; color: #e2e8f0; }',
      '#btnAndroidInstall.fb { border-color: #22c55e; }',
      '@media (pointer: coarse) {',
      '  #featBar .fb, header button, .big { min-height: 40px; }',
      '  #featBar { gap: 8px; padding: 8px; }',
      '}'
    ].join('\n');
    document.head.appendChild(css);
  }

  function showInstallBar() {
    if (isStandalone) return;
    var bar = document.getElementById('androidInstallBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'androidInstallBar';
      bar.innerHTML =
        '<b>📲 ติดตั้งแอปบน Android</b>' +
        '<button type="button" class="go" id="androidInstallGo">ติดตั้ง</button>' +
        '<button type="button" class="sec" id="androidInstallLater">ภายหลัง</button>';
      document.body.appendChild(bar);
      document.getElementById('androidInstallLater').onclick = function () {
        bar.classList.remove('show');
        try {
          localStorage.setItem('drawingApp_installDismiss', String(Date.now()));
        } catch (e) {}
      };
      document.getElementById('androidInstallGo').onclick = function () {
        triggerInstall();
      };
    }
    var dismissed = 0;
    try {
      dismissed = parseInt(localStorage.getItem('drawingApp_installDismiss') || '0', 10);
    } catch (e) {}
    if (dismissed && Date.now() - dismissed < 3 * 24 * 3600 * 1000) return;
    if (isAndroid || deferredPrompt) bar.classList.add('show');
  }

  async function triggerInstall() {
    var bar = document.getElementById('androidInstallBar');
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try {
        var choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          toast('กำลังติดตั้งแอป…');
          if (bar) bar.classList.remove('show');
        } else {
          toast('ยกเลิกการติดตั้ง');
        }
      } catch (e) {
        toast('ติดตั้งไม่สำเร็จ — ใช้เมนู Chrome ⋮ → ติดตั้งแอป');
      }
      deferredPrompt = null;
      return;
    }
    // คำแนะนำเมื่อยังไม่มี beforeinstallprompt
    if (isAndroid) {
      toast('ใน Chrome: เมนู ⋮ → ติดตั้งแอป / เพิ่มไปยังหน้าจอหลัก');
    } else {
      toast('เปิดด้วย Chrome บน Android แล้วเลือก “ติดตั้งแอป”');
    }
  }

  function addToolbarButton() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="android"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.id = 'btnAndroidInstall';
    b.setAttribute('data-feat', 'android');
    b.innerHTML = '📲 ติดตั้ง Android <span class="ab">APK*</span>';
    b.title = 'ติดตั้งเป็นแอปบน Android (PWA ไม่ใช่ไฟล์ .apk จากสโตร์)';
    bar.appendChild(b);
    b.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      triggerInstall();
      openHelp();
    };
  }

  function openHelp() {
    var id = 'androidHelpPanel';
    var ex = document.getElementById(id);
    if (ex) {
      ex.classList.add('open');
      return;
    }
    if (!document.getElementById('androidHelpCss')) {
      var css = document.createElement('style');
      css.id = 'androidHelpCss';
      css.textContent =
        '#androidHelpPanel{display:none;position:fixed;left:12px;right:12px;bottom:72px;z-index:20061;' +
        'background:#fff;color:#0f172a;border-radius:14px;box-shadow:0 16px 48px rgba(0,0,0,.25);' +
        'padding:14px;font-size:13px;line-height:1.45;max-width:480px;margin:0 auto}' +
        '#androidHelpPanel.open{display:block}' +
        '#androidHelpPanel h3{margin:0 0 8px;font-size:15px}' +
        '#androidHelpPanel ol{margin:0;padding-left:18px}' +
        '#androidHelpPanel button{margin-top:10px;border:0;background:#1565c0;color:#fff;' +
        'border-radius:10px;padding:8px 12px;font-weight:600;cursor:pointer}';
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<h3>📲 ติดตั้งบน Android</h3>' +
      '<ol>' +
      '<li>เปิดลิงก์แอปด้วย <b>Chrome</b> (แนะนำ)</li>' +
      '<li>แตะเมนู <b>⋮</b> มุมขวาบน</li>' +
      '<li>เลือก <b>ติดตั้งแอป</b> หรือ <b>เพิ่มไปยังหน้าจอหลัก</b></li>' +
      '<li>เปิดจากไอคอนบนหน้าจอ — ใช้งานแบบแอป ไม่ต้องเปิดเบราว์เซอร์</li>' +
      '</ol>' +
      '<p style="opacity:.8;margin:8px 0 0">*ไม่ใช่ไฟล์ .apk จาก Play Store — เป็น PWA ติดตั้งจากเว็บ ทำงานออฟไลน์ได้หลังแคชเสร็จ</p>' +
      '<button type="button" id="androidHelpClose">ปิด</button> ' +
      '<button type="button" id="androidHelpInstall" style="background:#22c55e;color:#052e16">ลองติดตั้ง</button>';
    document.body.appendChild(d);
    document.getElementById('androidHelpClose').onclick = function () {
      d.classList.remove('open');
    };
    document.getElementById('androidHelpInstall').onclick = function () {
      triggerInstall();
    };
  }

  function handleDeepLink() {
    try {
      var q = new URLSearchParams(location.search);
      var action = q.get('action');
      if (!action) return;
      setTimeout(function () {
        if (action === 'camera') {
          var cam = document.getElementById('inCamera') || document.getElementById('wCamera');
          if (cam) {
            if (cam.tagName === 'INPUT') cam.click();
            else cam.click();
          }
        } else if (action === 'open') {
          var any = document.getElementById('inAny') || document.getElementById('btnFile');
          if (any) any.click();
        }
      }, 900);
    } catch (e) {}
  }

  function improveTouch() {
    // ป้องกัน double-tap zoom บางจุดโดยไม่บล็อก pinch ทั้งหมด
    document.addEventListener(
      'gesturestart',
      function (e) {
        /* iOS legacy */
      },
      { passive: true }
    );
  }

  function listenInstall() {
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
      showInstallBar();
      toast('พร้อมติดตั้งบนเครื่องแล้ว');
    });
    window.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      var bar = document.getElementById('androidInstallBar');
      if (bar) bar.classList.remove('show');
      toast('ติดตั้งแอปเรียบร้อย');
    });
  }

  function registerSWHint() {
    if (!('serviceWorker' in navigator)) {
      if (isAndroid) toast('เบราว์เซอร์นี้ไม่รองรับ Service Worker — ใช้ออฟไลน์ได้น้อย');
      return;
    }
    // app.js น่าจะลงทะเบียน sw อยู่แล้ว — แค่สถานะ
    navigator.serviceWorker.ready
      .then(function () {
        if (isAndroid && !isStandalone) {
          setTimeout(showInstallBar, 2500);
        }
      })
      .catch(function () {});
  }

  function boot() {
    injectMeta();
    injectCss();
    addToolbarButton();
    listenInstall();
    improveTouch();
    handleDeepLink();
    registerSWHint();
    if (isStandalone) {
      document.documentElement.setAttribute('data-standalone', '1');
    }
    if (isAndroid) {
      document.documentElement.setAttribute('data-android', '1');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.AndroidSupport = {
    install: triggerInstall,
    isAndroid: isAndroid,
    isStandalone: isStandalone,
    openHelp: openHelp
  };
})();
