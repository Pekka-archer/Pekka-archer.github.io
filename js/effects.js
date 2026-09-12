/*!
 * 动效层 — 原生 JS 移植版
 * 全部效果移植自 React Bits (https://reactbits.dev)，原作者 David Haz。
 * 许可: MIT + Commons Clause License Condition v1.0
 *   - 允许作为网站/产品的一部分免费使用（含商用）
 *   - 不得售卖、再分发组件本身（含移植版）
 *   - 必须保留版权声明；全文见 vendor/reactbits/LICENSE.md
 * 原始 React 源码存档于 vendor/reactbits/，本文件为原生 JS 改写。
 *
 * 由 index.html 在同一次 DOMContentLoaded 中调用 window.FX.init()。
 */
(function () {
  'use strict';

  var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
  var REDUCED = mq('(prefers-reduced-motion: reduce)');
  var COARSE = mq('(hover: none), (pointer: coarse)');
  var SMALL = window.innerWidth < 768;

  // 鼠标类效果（流体拖尾 / 磁吸 / 划图残影）只在真正的桌面指针环境启用
  var MOUSE = !COARSE && !SMALL;
  // 性能优先：所有 canvas 的设备像素比上限
  var DPR_CAP = MOUSE ? 1.5 : 1.25;
  // 两个 WebGL 背景层：像素预算 + 帧率上限（逐像素噪声很贵，宁可糊一点也别掉帧）
  var BG_FPS = 30;
  var BG_MAX_PIXELS = 6.0e5;

  var WORK_IMAGES = ['./works/ppt.jpg', './works/website.jpg', './works/music.jpg', './works/game.jpg'];

  /* ============================================================
   * 1. ClickSpark — 点击 / 触摸火花（canvas 2D，零依赖）
   * ============================================================ */
  function initClickSpark(opts) {
    var cfg = {
      sparkColor: '#00F0FF', sparkSize: 10, sparkRadius: 15,
      sparkCount: 8, duration: 400, extraScale: 1.0
    };
    if (opts) for (var k in opts) cfg[k] = opts[k];

    var canvas = document.createElement('canvas');
    canvas.className = 'fx-canvas fx-click-spark';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    var ctx = canvas.getContext('2d');
    var sparks = [];
    var rafId = 0;
    var w = 0, h = 0;

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    // ease-out，与上游 easing: 'ease-out' 等价
    function ease(t) { return t * (2 - t); }

    function frame(ts) {
      rafId = 0;
      ctx.clearRect(0, 0, w, h);
      sparks = sparks.filter(function (spark) {
        var elapsed = ts - spark.startTime;
        if (elapsed >= cfg.duration) return false;

        var eased = ease(elapsed / cfg.duration);
        var distance = eased * cfg.sparkRadius * cfg.extraScale;
        var lineLength = cfg.sparkSize * (1 - eased);

        ctx.strokeStyle = cfg.sparkColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(spark.x + distance * Math.cos(spark.angle), spark.y + distance * Math.sin(spark.angle));
        ctx.lineTo(
          spark.x + (distance + lineLength) * Math.cos(spark.angle),
          spark.y + (distance + lineLength) * Math.sin(spark.angle)
        );
        ctx.stroke();
        return true;
      });
      // 没有火花时不再排帧，避免空转
      if (sparks.length) rafId = requestAnimationFrame(frame);
    }

    function onDown(e) {
      if (document.hidden) return;
      if (e.button !== undefined && e.button !== 0) return;
      var rect = canvas.getBoundingClientRect();
      var now = performance.now();
      for (var i = 0; i < cfg.sparkCount; i++) {
        sparks.push({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          angle: (2 * Math.PI * i) / cfg.sparkCount,
          startTime: now
        });
      }
      if (!rafId) rafId = requestAnimationFrame(frame);
    }
    window.addEventListener('pointerdown', onDown, { passive: true });

    return function destroy() {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onDown);
      canvas.remove();
    };
  }
  /* ============================================================
   * 2. Magnet — 导航磁吸（零依赖）
   * ============================================================ */
  function initMagnet(nodes, opts) {
    var cfg = { padding: 100, strength: 2 };
    if (opts) for (var k in opts) cfg[k] = opts[k];

    var items = [];
    Array.prototype.forEach.call(nodes, function (el) {
      if (el.dataset.fxMagnet) return;
      el.dataset.fxMagnet = '1';
      el.style.willChange = 'transform';
      items.push({ el: el, rect: null });
    });
    if (!items.length) return function () {};

    // 导航栏是 fixed，布局位置只在窗口尺寸变化时改变，无需每次 mousemove 都量
    function measure() {
      items.forEach(function (it) { it.rect = it.el.getBoundingClientRect(); });
    }
    measure();
    window.addEventListener('resize', measure);

    function onMove(e) {
      items.forEach(function (it) {
        var r = it.rect;
        if (!r) return;
        var cx = r.left + r.width / 2;
        var cy = r.top + r.height / 2;
        var dx = Math.abs(cx - e.clientX);
        var dy = Math.abs(cy - e.clientY);

        if (dx < r.width / 2 + cfg.padding && dy < r.height / 2 + cfg.padding) {
          it.el.style.transition = 'transform 0.3s ease-out';
          it.el.style.transform =
            'translate3d(' + (e.clientX - cx) / cfg.strength + 'px,' + (e.clientY - cy) / cfg.strength + 'px,0)';
        } else if (it.el.style.transform) {
          it.el.style.transition = 'transform 0.5s ease-in-out';
          it.el.style.transform = '';
        }
      });
    }
    window.addEventListener('mousemove', onMove, { passive: true });

    return function destroy() {
      window.removeEventListener('resize', measure);
      window.removeEventListener('mousemove', onMove);
      items.forEach(function (it) {
        it.el.style.transform = '';
        it.el.style.willChange = '';
        delete it.el.dataset.fxMagnet;
      });
    };
  }

  /* ============================================================
   * 3. StarBorder — 流动星光边框（纯 CSS 机制，JS 只搭结构）
   * ============================================================ */
  function initStarBorder(nodes, opts) {
    var cfg = { color: '#00F0FF', speed: '6s' };
    if (opts) for (var k in opts) cfg[k] = opts[k];

    Array.prototype.forEach.call(nodes, function (el) {
      if (el.dataset.fxStar) return;
      el.dataset.fxStar = '1';
      el.classList.add('fx-star');

      var inner = document.createElement('div');
      inner.className = 'inner-content';
      while (el.firstChild) inner.appendChild(el.firstChild);

      var bottom = document.createElement('div');
      bottom.className = 'border-gradient-bottom';
      bottom.style.background = 'radial-gradient(circle, ' + cfg.color + ', transparent 10%)';
      bottom.style.animationDuration = cfg.speed;

      var top = document.createElement('div');
      top.className = 'border-gradient-top';
      top.style.background = 'radial-gradient(circle, ' + cfg.color + ', transparent 10%)';
      top.style.animationDuration = cfg.speed;

      el.appendChild(bottom);
      el.appendChild(top);
      el.appendChild(inner);
    });

    return function () {};
  }

  /* ============================================================
   * 4. GlareHover — 卡片眩光扫过（纯 CSS）
   * ============================================================ */
  function initGlare(nodes) {
    Array.prototype.forEach.call(nodes, function (el) {
      el.classList.add('fx-glare');
      // 触摸屏没有 hover，点一下给同样的高光扫过反馈
      el.addEventListener('touchstart', function () {
        el.classList.add('fx-glare-on');
        clearTimeout(el.__glareTimer);
        el.__glareTimer = setTimeout(function () {
          // 扫到底之后瞬移回起点，否则高光会"倒着再扫回去"，看着像卡了一下
          el.classList.add('fx-glare-reset');
          void el.offsetWidth;
          el.classList.remove('fx-glare-on');
          void el.offsetWidth;
          el.classList.remove('fx-glare-reset');
        }, 700);
      }, { passive: true });
    });
    return function () {};
  }
  /* ============================================================
   * 5. LetterGlitch — 字符雨装饰带（canvas 2D，零依赖）
   * ============================================================ */
  function initLetterGlitch(container, opts) {
    var cfg = {
      glitchColors: ['#1e293b', '#00F0FF', '#3B82F6'],
      glitchSpeed: 50, smooth: true, outerVignette: true,
      fontSize: 18, charWidth: 15, charHeight: 28, smoothSpeed: 60,
      characters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ!@#$&*()-_+=/[]{};:<>.,0123456789'
    };
    if (opts) for (var k in opts) cfg[k] = opts[k];

    var lettersAndSymbols = Array.from(cfg.characters);
    var FALLBACK_RGB = { r: 255, g: 255, b: 255 };

    container.style.position = 'relative';
    container.style.overflow = 'hidden';

    var canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    if (cfg.outerVignette) {
      var vig = document.createElement('div');
      vig.className = 'fx-vignette';
      // 用站点底色收边，避免在深蓝背景上出现一块纯黑
      vig.style.background = 'radial-gradient(circle, rgba(11,17,32,0) 55%, rgba(11,17,32,0.96) 100%)';
      container.appendChild(vig);
    }

    var ctx = canvas.getContext('2d');
    var letters = [];
    var grid = { columns: 0, rows: 0 };
    var rafId = 0;
    var lastGlitchTime = Date.now();
    var visible = true;

    function getRandomChar() { return lettersAndSymbols[Math.floor(Math.random() * lettersAndSymbols.length)]; }
    function getRandomColor() { return cfg.glitchColors[Math.floor(Math.random() * cfg.glitchColors.length)]; }

    function hexToRgb(hex) {
      hex = hex.replace(/^#?([a-f\d])([a-f\d])([a-f\d])$/i, function (m, r, g, b) {
        return r + r + g + g + b + b;
      });
      var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
      return result
        ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) }
        : null;
    }
    function mixRgb(s, e, f) {
      return {
        r: Math.round(s.r + (e.r - s.r) * f),
        g: Math.round(s.g + (e.g - s.g) * f),
        b: Math.round(s.b + (e.b - s.b) * f)
      };
    }
    function rgbToCss(c) { return 'rgb(' + c.r + ', ' + c.g + ', ' + c.b + ')'; }
    function getRandomRgb() { return hexToRgb(getRandomColor()) || FALLBACK_RGB; }

    function initializeLetters(columns, rows) {
      grid = { columns: columns, rows: rows };
      letters = Array.from({ length: columns * rows }, function () {
        var rgb = getRandomRgb();
        return { char: getRandomChar(), rgb: rgb, fromRgb: rgb, targetRgb: getRandomRgb(), colorProgress: 1 };
      });
    }

    function drawLetters() {
      if (!ctx || !letters.length) return;
      var rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.font = cfg.fontSize + 'px monospace';
      ctx.textBaseline = 'top';
      letters.forEach(function (letter, index) {
        ctx.fillStyle = rgbToCss(letter.rgb);
        ctx.fillText(
          letter.char,
          (index % grid.columns) * cfg.charWidth,
          Math.floor(index / grid.columns) * cfg.charHeight
        );
      });
    }

    function updateLetters() {
      if (!letters.length) return;
      var updateCount = Math.max(1, Math.floor(letters.length * 0.05));
      for (var i = 0; i < updateCount; i++) {
        var index = Math.floor(Math.random() * letters.length);
        if (!letters[index]) continue;
        letters[index].char = getRandomChar();
        letters[index].fromRgb = letters[index].rgb;
        letters[index].targetRgb = getRandomRgb();
        if (!cfg.smooth) {
          letters[index].rgb = letters[index].targetRgb;
          letters[index].colorProgress = 1;
        } else {
          letters[index].colorProgress = 0;
        }
      }
    }

    function handleSmoothTransitions() {
      var needsRedraw = false;
      letters.forEach(function (letter) {
        if (letter.colorProgress < 1) {
          letter.colorProgress += 0.15;
          if (letter.colorProgress > 1) letter.colorProgress = 1;
          letter.rgb = mixRgb(letter.fromRgb, letter.targetRgb, letter.colorProgress);
          needsRedraw = true;
        }
      });
      if (needsRedraw) drawLetters();
    }

    function resize() {
      var rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      canvas.style.width = rect.width + 'px';
      canvas.style.height = rect.height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initializeLetters(Math.ceil(rect.width / cfg.charWidth), Math.ceil(rect.height / cfg.charHeight));
      drawLetters();
    }

    var lastSmoothTime = 0;
    function animate() {
      if (!visible || document.hidden) { rafId = 0; return; } // 滚出视口就停帧，滚回来由 IO 唤醒
      rafId = requestAnimationFrame(animate);
      var now = Date.now();
      if (now - lastGlitchTime >= cfg.glitchSpeed) {
        updateLetters();
        drawLetters();
        lastGlitchTime = now;
      }
      // 平滑过渡是这里最贵的一步（重绘全部字符），限到 ~16fps 肉眼无差
      if (cfg.smooth && now - lastSmoothTime >= cfg.smoothSpeed) {
        handleSmoothTransitions();
        lastSmoothTime = now;
      }
    }

    resize();
    animate();

    var io = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && !rafId) animate();
    }, { threshold: 0 });
    io.observe(container);

    var resizeTimer;
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 100);
    }
    window.addEventListener('resize', onResize);

    return function destroy() {
      cancelAnimationFrame(rafId);
      clearTimeout(resizeTimer);
      io.disconnect();
      window.removeEventListener('resize', onResize);
      container.innerHTML = '';
    };
  }
  /* ============================================================
   * 6. ImageTrail — 鼠标划过的作品图残影（GSAP，站点已内置）
   *    移植自上游 ImageTrailVariant1
   * ============================================================ */
  function lerp(a, b, n) { return (1 - n) * a + n * b; }

  function getLocalPointerPos(e, rect) {
    var clientX = 0, clientY = 0;
    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function getMouseDistance(p1, p2) {
    return Math.hypot(p1.x - p2.x, p1.y - p2.y);
  }

  function createImageTrail(container, eventTarget, urls, opts) {
    if (!window.gsap) return function () {};
    var cfg = { threshold: 80 };
    if (opts) for (var k in opts) cfg[k] = opts[k];

    var gsap = window.gsap;

    // 结构：.content__img > .content__img-inner（背景图），与上游一致
    var images = urls.map(function (url) {
      var el = document.createElement('div');
      el.className = 'content__img';
      var inner = document.createElement('div');
      inner.className = 'content__img-inner';
      inner.style.backgroundImage = 'url("' + url + '")';
      el.appendChild(inner);
      container.appendChild(el);
      return { el: el, inner: inner };
    });

    gsap.set(images.map(function (i) { return i.el; }), { scale: 1, x: 0, y: 0, opacity: 0 });

    function measure() {
      images.forEach(function (img) {
        gsap.set(img.el, { scale: 1, x: 0, y: 0, opacity: 0 });
        img.rect = img.el.getBoundingClientRect();
      });
    }
    measure();
    window.addEventListener('resize', measure);

    var imagesTotal = images.length;
    var imgPosition = 0;
    var zIndexVal = 1;
    var activeImagesCount = 0;
    var isIdle = true;
    var rafId = null;
    var destroyed = false;
    var mousePos = { x: 0, y: 0 };
    var lastMousePos = { x: 0, y: 0 };
    var cacheMousePos = { x: 0, y: 0 };

    // 残影层本身 pointer-events:none，事件挂到外层 section 上
    var target = eventTarget || container;

    function handlePointerMove(e) {
      mousePos = getLocalPointerPos(e, container.getBoundingClientRect());
    }

    function initRender(e) {
      mousePos = getLocalPointerPos(e, container.getBoundingClientRect());
      cacheMousePos = { x: mousePos.x, y: mousePos.y };
      if (rafId === null) rafId = requestAnimationFrame(render);
      target.removeEventListener('mousemove', initRender);
    }

    function onImageActivated() { activeImagesCount++; isIdle = false; }
    function onImageDeactivated() { activeImagesCount--; if (activeImagesCount === 0) isIdle = true; }

    function showNextImage() {
      zIndexVal++;
      imgPosition = imgPosition < imagesTotal - 1 ? imgPosition + 1 : 0;
      var img = images[imgPosition];
      if (!img || !img.rect) return;

      gsap.killTweensOf(img.el);
      gsap
        .timeline({ onStart: onImageActivated, onComplete: onImageDeactivated })
        .fromTo(
          img.el,
          {
            opacity: 1, scale: 1, zIndex: zIndexVal,
            x: cacheMousePos.x - img.rect.width / 2,
            y: cacheMousePos.y - img.rect.height / 2
          },
          {
            duration: 0.4, ease: 'power1',
            x: mousePos.x - img.rect.width / 2,
            y: mousePos.y - img.rect.height / 2
          },
          0
        )
        .to(img.el, { duration: 0.4, ease: 'power3', opacity: 0, scale: 0.2 }, 0.4);
    }

    function render() {
      if (destroyed) return;
      var distance = getMouseDistance(mousePos, lastMousePos);
      cacheMousePos.x = lerp(cacheMousePos.x, mousePos.x, 0.1);
      cacheMousePos.y = lerp(cacheMousePos.y, mousePos.y, 0.1);

      if (distance > cfg.threshold) {
        showNextImage();
        lastMousePos = { x: mousePos.x, y: mousePos.y };
      }
      if (isIdle && zIndexVal !== 1) zIndexVal = 1;
      rafId = requestAnimationFrame(render);
    }

    target.addEventListener('mousemove', handlePointerMove);
    target.addEventListener('mousemove', initRender);

    return function destroy() {
      destroyed = true;
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      target.removeEventListener('mousemove', handlePointerMove);
      target.removeEventListener('mousemove', initRender);
      window.removeEventListener('resize', measure);
      images.forEach(function (img) { gsap.killTweensOf(img.el); img.el.remove(); });
    };
  }
  /* ============================================================
   * 7. Threads — WebGL 背景（ogl），移植自上游同名组件
   * ============================================================ */
  var THREADS_VERT = 'attribute vec2 position;\nattribute vec2 uv;\nvarying vec2 vUv;\nvoid main() {\n  vUv = uv;\n  gl_Position = vec4(position, 0.0, 1.0);\n}\n';

  var THREADS_FRAG = [
    'precision highp float;',
    'uniform float iTime;',
    'uniform vec3 iResolution;',
    'uniform vec3 uColor;',
    'uniform float uAmplitude;',
    'uniform float uDistance;',
    'uniform vec2 uMouse;',
    '#define PI 3.1415926538',
    'const int u_line_count = 40;',
    'const float u_line_width = 7.0;',
    'const float u_line_blur = 10.0;',
    'float Perlin2D(vec2 P) {',
    '    vec2 Pi = floor(P);',
    '    vec4 Pf_Pfmin1 = P.xyxy - vec4(Pi, Pi + 1.0);',
    '    vec4 Pt = vec4(Pi.xy, Pi.xy + 1.0);',
    '    Pt = Pt - floor(Pt * (1.0 / 71.0)) * 71.0;',
    '    Pt += vec2(26.0, 161.0).xyxy;',
    '    Pt *= Pt;',
    '    Pt = Pt.xzxz * Pt.yyww;',
    '    vec4 hash_x = fract(Pt * (1.0 / 951.135664));',
    '    vec4 hash_y = fract(Pt * (1.0 / 642.949883));',
    '    vec4 grad_x = hash_x - 0.49999;',
    '    vec4 grad_y = hash_y - 0.49999;',
    '    vec4 grad_results = inversesqrt(grad_x * grad_x + grad_y * grad_y)',
    '        * (grad_x * Pf_Pfmin1.xzxz + grad_y * Pf_Pfmin1.yyww);',
    '    grad_results *= 1.4142135623730950;',
    '    vec2 blend = Pf_Pfmin1.xy * Pf_Pfmin1.xy * Pf_Pfmin1.xy',
    '               * (Pf_Pfmin1.xy * (Pf_Pfmin1.xy * 6.0 - 15.0) + 10.0);',
    '    vec4 blend2 = vec4(blend, vec2(1.0 - blend));',
    '    return dot(grad_results, blend2.zxzx * blend2.wwyy);',
    '}',
    'float pixel(float count, vec2 resolution) {',
    '    return (1.0 / max(resolution.x, resolution.y)) * count;',
    '}',
    'float lineFn(vec2 st, float width, float perc, float offset, vec2 mouse, float time, float amplitude, float distance) {',
    '    float split_offset = (perc * 0.4);',
    '    float split_point = 0.1 + split_offset;',
    '    float amplitude_normal = smoothstep(split_point, 0.7, st.x);',
    '    float amplitude_strength = 0.5;',
    '    float finalAmplitude = amplitude_normal * amplitude_strength',
    '                           * amplitude * (1.0 + (mouse.y - 0.5) * 0.2);',
    '    float time_scaled = time / 10.0 + (mouse.x - 0.5) * 1.0;',
    '    float blur = smoothstep(split_point, split_point + 0.05, st.x) * perc;',
    '    float xnoise = mix(',
    '        Perlin2D(vec2(time_scaled, st.x + perc) * 2.5),',
    '        Perlin2D(vec2(time_scaled, st.x + time_scaled) * 3.5) / 1.5,',
    '        st.x * 0.3',
    '    );',
    '    float y = 0.5 + (perc - 0.5) * distance + xnoise / 2.0 * finalAmplitude;',
    '    float line_start = smoothstep(',
    '        y + (width / 2.0) + (u_line_blur * pixel(1.0, iResolution.xy) * blur),',
    '        y,',
    '        st.y',
    '    );',
    '    float line_end = smoothstep(',
    '        y,',
    '        y - (width / 2.0) - (u_line_blur * pixel(1.0, iResolution.xy) * blur),',
    '        st.y',
    '    );',
    '    return clamp(',
    '        (line_start - line_end) * (1.0 - smoothstep(0.0, 1.0, pow(perc, 0.3))),',
    '        0.0,',
    '        1.0',
    '    );',
    '}',
    'void mainImage(out vec4 fragColor, in vec2 fragCoord) {',
    '    vec2 uv = fragCoord / iResolution.xy;',
    '    float line_strength = 1.0;',
    '    for (int i = 0; i < u_line_count; i++) {',
    '        float p = float(i) / float(u_line_count);',
    '        line_strength *= (1.0 - lineFn(',
    '            uv,',
    '            u_line_width * pixel(1.0, iResolution.xy) * (1.0 - p),',
    '            p,',
    '            (PI * 1.0) * p,',
    '            uMouse,',
    '            iTime,',
    '            uAmplitude,',
    '            uDistance',
    '        ));',
    '    }',
    '    float colorVal = 1.0 - line_strength;',
    '    fragColor = vec4(uColor * colorVal, colorVal);',
    '}',
    'void main() {',
    '    mainImage(gl_FragColor, gl_FragCoord.xy);',
    '}'
  ].join('\n');
  function createThreads(container, opts) {
    var ogl = window.ogl;
    if (!ogl) return function () {};
    var cfg = {
      color: [1, 1, 1], amplitude: 1, distance: 0,
      enableMouseInteraction: false, maxRenderDim: 1920
    };
    if (opts) for (var k in opts) cfg[k] = opts[k];

    var renderer = new ogl.Renderer({ alpha: true, dpr: Math.min(window.devicePixelRatio || 1, DPR_CAP) });
    var gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    container.appendChild(gl.canvas);

    var geometry = new ogl.Triangle(gl);
    var program = new ogl.Program(gl, {
      vertex: THREADS_VERT,
      fragment: THREADS_FRAG,
      uniforms: {
        iTime: { value: 0 },
        iResolution: { value: new ogl.Color(gl.canvas.width, gl.canvas.height, gl.canvas.width / gl.canvas.height) },
        uColor: { value: new ogl.Color(cfg.color[0], cfg.color[1], cfg.color[2]) },
        uAmplitude: { value: cfg.amplitude },
        uDistance: { value: cfg.distance },
        uMouse: { value: new Float32Array([0.5, 0.5]) }
      }
    });

    var mesh = new ogl.Mesh(gl, { geometry: geometry, program: program });

    // 逐像素 Perlin 噪声开销随分辨率上升，压一下上限
    function resize() {
      var clientWidth = container.clientWidth;
      var clientHeight = container.clientHeight;
      if (!clientWidth || !clientHeight) return;
      var cap = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      var budget = Math.sqrt((cfg.maxPixels || BG_MAX_PIXELS) / (clientWidth * clientHeight));
      renderer.dpr = Math.min(cap, budget);
      renderer.setSize(clientWidth, clientHeight);
      program.uniforms.iResolution.value.r = gl.canvas.width;
      program.uniforms.iResolution.value.g = gl.canvas.height;
      program.uniforms.iResolution.value.b = gl.canvas.width / gl.canvas.height;
    }

    var resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    window.addEventListener('resize', resize);
    resize();

    var currentMouse = [0.5, 0.5];
    var targetMouse = [0.5, 0.5];

    function handleMouseMove(e) {
      var rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetMouse = [(e.clientX - rect.left) / rect.width, 1.0 - (e.clientY - rect.top) / rect.height];
    }
    function handleMouseLeave() { targetMouse = [0.5, 0.5]; }
    if (cfg.enableMouseInteraction) {
      window.addEventListener('mousemove', handleMouseMove, { passive: true });
      container.addEventListener('mouseleave', handleMouseLeave);
    }

    var isVisible = false;
    var io = new IntersectionObserver(function (entries) { isVisible = entries[0].isIntersecting; }, { threshold: 0 });
    io.observe(container);

    var animationFrameId = 0;
    var lastDraw = 0;
    function update(t) {
      animationFrameId = requestAnimationFrame(update);
      if (!isVisible || document.hidden) return;
      if (t - lastDraw < 1000 / BG_FPS) return; // 限帧：线条缓慢流动，30fps 足够
      lastDraw = t;

      if (cfg.enableMouseInteraction) {
        var smoothing = 0.05;
        currentMouse[0] += smoothing * (targetMouse[0] - currentMouse[0]);
        currentMouse[1] += smoothing * (targetMouse[1] - currentMouse[1]);
        program.uniforms.uMouse.value[0] = currentMouse[0];
        program.uniforms.uMouse.value[1] = currentMouse[1];
      }
      program.uniforms.iTime.value = t * 0.001;
      renderer.render({ scene: mesh });
    }
    animationFrameId = requestAnimationFrame(update);

    return function destroy() {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('mouseleave', handleMouseLeave);
      if (container.contains(gl.canvas)) container.removeChild(gl.canvas);
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    };
  }
  /* ============================================================
   * 8. Aurora — WebGL 极光背景（ogl），移植自上游同名组件
   * ============================================================ */
  var AURORA_VERT = '#version 300 es\nin vec2 position;\nvoid main() {\n  gl_Position = vec4(position, 0.0, 1.0);\n}\n';

  var AURORA_FRAG = [
    '#version 300 es',
    'precision highp float;',
    'uniform float uTime;',
    'uniform float uAmplitude;',
    'uniform vec3 uColorStops[3];',
    'uniform vec2 uResolution;',
    'uniform float uBlend;',
    'uniform float uLightMode;',
    'out vec4 fragColor;',
    'vec3 permute(vec3 x) {',
    '  return mod(((x * 34.0) + 1.0) * x, 289.0);',
    '}',
    'float snoise(vec2 v){',
    '  const vec4 C = vec4(',
    '      0.211324865405187, 0.366025403784439,',
    '      -0.577350269189626, 0.024390243902439',
    '  );',
    '  vec2 i  = floor(v + dot(v, C.yy));',
    '  vec2 x0 = v - i + dot(i, C.xx);',
    '  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);',
    '  vec4 x12 = x0.xyxy + C.xxzz;',
    '  x12.xy -= i1;',
    '  i = mod(i, 289.0);',
    '  vec3 p = permute(',
    '      permute(i.y + vec3(0.0, i1.y, 1.0))',
    '    + i.x + vec3(0.0, i1.x, 1.0)',
    '  );',
    '  vec3 m = max(',
    '      0.5 - vec3(',
    '          dot(x0, x0),',
    '          dot(x12.xy, x12.xy),',
    '          dot(x12.zw, x12.zw)',
    '      ),',
    '      0.0',
    '  );',
    '  m = m * m;',
    '  m = m * m;',
    '  vec3 x = 2.0 * fract(p * C.www) - 1.0;',
    '  vec3 h = abs(x) - 0.5;',
    '  vec3 ox = floor(x + 0.5);',
    '  vec3 a0 = x - ox;',
    '  m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);',
    '  vec3 g;',
    '  g.x  = a0.x  * x0.x  + h.x  * x0.y;',
    '  g.yz = a0.yz * x12.xz + h.yz * x12.yw;',
    '  return 130.0 * dot(m, g);',
    '}',
    'struct ColorStop {',
    '  vec3 color;',
    '  float position;',
    '};',
    '#define COLOR_RAMP(colors, factor, finalColor) {              \\',
    '  int index = 0;                                            \\',
    '  for (int i = 0; i < 2; i++) {                               \\',
    '     ColorStop currentColor = colors[i];                    \\',
    '     bool isInBetween = currentColor.position <= factor;    \\',
    '     index = int(mix(float(index), float(i), float(isInBetween))); \\',
    '  }                                                         \\',
    '  ColorStop currentColor = colors[index];                   \\',
    '  ColorStop nextColor = colors[index + 1];                  \\',
    '  float range = nextColor.position - currentColor.position; \\',
    '  float lerpFactor = (factor - currentColor.position) / range; \\',
    '  finalColor = mix(currentColor.color, nextColor.color, lerpFactor); \\',
    '}',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / uResolution;',
    '  ColorStop colors[3];',
    '  colors[0] = ColorStop(uColorStops[0], 0.0);',
    '  colors[1] = ColorStop(uColorStops[1], 0.5);',
    '  colors[2] = ColorStop(uColorStops[2], 1.0);',
    '  vec3 rampColor;',
    '  COLOR_RAMP(colors, uv.x, rampColor);',
    '  float height = snoise(vec2(uv.x * 2.0 + uTime * 0.1, uTime * 0.25)) * 0.5 * uAmplitude;',
    '  height = exp(height);',
    '  height = (uv.y * 2.0 - height + 0.2);',
    '  float intensity = 0.6 * height;',
    '  float midPoint = 0.20;',
    '  float auroraAlpha = smoothstep(midPoint - uBlend * 0.5, midPoint + uBlend * 0.5, intensity);',
    '  vec3 auroraColor = intensity * rampColor;',
    '  if (uLightMode > 0.5) {',
    '    float energy = clamp(max(intensity, 0.0), 0.0, 1.0);',
    '    float coverage = clamp(auroraAlpha * (0.55 + 0.45 * energy), 0.0, 0.86);',
    '    vec3 chroma = pow(clamp(rampColor, 0.0, 1.0), vec3(1.2));',
    '    float chromaPeak = max(chroma.r, max(chroma.g, chroma.b));',
    '    chroma /= max(chromaPeak, 0.0001);',
    '    fragColor = vec4(mix(vec3(1.0), chroma, min(coverage * 1.08, 0.94)), 1.0);',
    '  } else {',
    '    fragColor = vec4(auroraColor * auroraAlpha, auroraAlpha);',
    '  }',
    '}'
  ].join('\n');
  function createAurora(container, opts) {
    var ogl = window.ogl;
    if (!ogl) return function () {};
    var cfg = {
      colorStops: ['#5227FF', '#7cff67', '#5227FF'],
      amplitude: 1.0, blend: 0.5, lightMode: false, speed: 1.0
    };
    if (opts) for (var k in opts) cfg[k] = opts[k];

    var renderer = new ogl.Renderer({
      alpha: true, premultipliedAlpha: true, antialias: true,
      dpr: Math.min(window.devicePixelRatio || 1, DPR_CAP)
    });
    var gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.canvas.style.backgroundColor = 'transparent';

    var program = null;

    function toStops(list) {
      return list.map(function (hex) {
        var c = new ogl.Color(hex);
        return [c.r, c.g, c.b];
      });
    }

    function resize() {
      var width = container.offsetWidth;
      var height = container.offsetHeight;
      if (!width || !height) return;
      // 极光是柔和的色块，分辨率压到像素预算内看不出来，但能省掉大量填充率
      var cap = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      var budget = Math.sqrt((cfg.maxPixels || BG_MAX_PIXELS) / (width * height));
      renderer.dpr = Math.min(cap, budget);
      renderer.setSize(width, height);
      if (program) program.uniforms.uResolution.value = [width, height];
    }

    var geometry = new ogl.Triangle(gl);
    if (geometry.attributes.uv) delete geometry.attributes.uv;

    program = new ogl.Program(gl, {
      vertex: AURORA_VERT,
      fragment: AURORA_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAmplitude: { value: cfg.amplitude },
        uColorStops: { value: toStops(cfg.colorStops) },
        uResolution: { value: [container.offsetWidth, container.offsetHeight] },
        uBlend: { value: cfg.blend },
        uLightMode: { value: cfg.lightMode ? 1 : 0 }
      }
    });

    var mesh = new ogl.Mesh(gl, { geometry: geometry, program: program });
    container.appendChild(gl.canvas);

    // 上游没有做可见性控制，这里补上，滚出视口就停帧
    var isVisible = false;
    var io = new IntersectionObserver(function (entries) { isVisible = entries[0].isIntersecting; }, { threshold: 0 });
    io.observe(container);

    var animateId = 0;
    var lastDraw = 0;
    function update(t) {
      animateId = requestAnimationFrame(update);
      if (!isVisible || document.hidden) return;
      if (t - lastDraw < 1000 / BG_FPS) return; // 极光本身是慢动作，30fps 足够
      lastDraw = t;
      program.uniforms.uTime.value = t * 0.001 * cfg.speed;
      renderer.render({ scene: mesh });
    }
    animateId = requestAnimationFrame(update);

    resize();
    window.addEventListener('resize', resize);

    return function destroy() {
      cancelAnimationFrame(animateId);
      io.disconnect();
      window.removeEventListener('resize', resize);
      if (gl.canvas.parentNode === container) container.removeChild(gl.canvas);
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    };
  }

  /* ============================================================
   * 入口
   * ============================================================ */
  function init() {
    if (REDUCED) return; // 系统开启"减少动效"时，本次新增的效果全部不加载

    // 1. 流体拖尾（桌面）
    if (MOUSE && typeof window.createSplashCursor === 'function') {
      var wrap = document.createElement('div');
      wrap.id = 'fx-splash';
      wrap.className = 'no-print';
      wrap.setAttribute('aria-hidden', 'true');
      var fluid = document.createElement('canvas');
      fluid.style.cssText = 'width:100vw;height:100vh;display:block;';
      wrap.appendChild(fluid);
      document.body.appendChild(wrap);
      try {
        window.createSplashCursor(fluid, {
          RAINBOW_MODE: false, COLOR: '#00F0FF',
          // 降配：上游默认 1440 的染料分辨率会每帧跑满屏 28 次绘制，核显扛不住
          SIM_RESOLUTION: 96, DYE_RESOLUTION: 512, PRESSURE_ITERATIONS: 8,
          // 上游默认衰减 3.5 太快，染料还没看清就散了；2.2 拖尾长一截但仍会自然消失
          DENSITY_DISSIPATION: 2.2, SPLAT_RADIUS: 0.25,
          // TINT: 上游把染料强度写死 0.15，在深色页面上基本看不见，这里提到 0.4
          SPLAT_INTENSITY: 0.4
        });
      } catch (err) {
        wrap.remove();
      }
    }

    // 2. 点击 / 触摸火花
    initClickSpark({ sparkColor: '#00F0FF' });

    // 3. 导航磁吸（桌面）
    if (MOUSE) initMagnet(document.querySelectorAll('.nav-links a'), { padding: 90, strength: 2.5 });

    // 4. 联系方式按钮的流动星光边框
    initStarBorder(document.querySelectorAll('.contact-item'), { color: '#00F0FF', speed: '6s' });

    // 5. 卡片眩光
    initGlare(document.querySelectorAll('.skill-group, #projects .glow-box'));

    // 6. 页脚字符雨
    var band = document.getElementById('fx-letterglitch');
    if (band) initLetterGlitch(band, {});

    // 7. 划图残影（桌面）
    var trail = document.getElementById('fx-imagetrail');
    var projects = document.getElementById('projects');
    if (MOUSE && trail && projects) createImageTrail(trail, projects, WORK_IMAGES, { threshold: 70 });

    // 8. WebGL 背景
    var threadsEl = document.getElementById('fx-threads');
    if (threadsEl) {
      createThreads(threadsEl, {
        color: [0, 0.941, 1],
        amplitude: 1,
        distance: 0.6,
        enableMouseInteraction: MOUSE
      });
    }
    var auroraEl = document.getElementById('fx-aurora');
    if (auroraEl) {
      createAurora(auroraEl, {
        colorStops: ['#00F0FF', '#3B82F6', '#00F0FF'],
        amplitude: 1.0,
        blend: 0.5
      });
    }
  }

  window.FX = { init: init, mouse: MOUSE, reduced: REDUCED };
})();