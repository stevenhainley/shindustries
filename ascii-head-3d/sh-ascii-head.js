/* ==========================================================================
   sh. industries — Real Multi-Angle 3D Moveable-ASCII Bust Engine
   Zero dependencies · Strict CSP Safe (`script-src 'self'; style-src 'self'`)
   ========================================================================== */
(function () {
  "use strict";

  // Ordered sculptural character ramp weaving `s`, `h`, `.` brand glyphs into mid/high density
  var GLYPHS = [" ", "·", ":", ".", "+", "*", "s", "h", "%", "#", "@"];
  var EDGE_GLYPHS = [".", ":", "+", "*", "s", "h", "#", "@"];
  var TONE_STEPS = 10;
  var GLOW_STEPS = 6;

  // 4x4 Bayer ordered dither thresholds (0..1)
  var BAYER_4X4 = [
     0 / 16,  8 / 16,  2 / 16, 10 / 16,
    12 / 16,  4 / 16, 14 / 16,  6 / 16,
     3 / 16, 11 / 16,  1 / 16,  9 / 16,
    15 / 16,  7 / 16, 13 / 16,  5 / 16
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Decode the 21-slice RGBA atlas once into fast Float32Arrays + compute 3D surface normals
  function decodeAtlasData(meta, img) {
    var sw = meta.sliceWidth;
    var sh = meta.sliceHeight;
    var cols = meta.atlasCols;
    var rows = meta.atlasRows;
    var totalSlices = meta.yawSliceIndices.length + (meta.pitchSliceIndices.length - 1);

    var off = document.createElement("canvas");
    off.width = sw * cols;
    off.height = sh * rows;
    var octx = off.getContext("2d", { willReadFrequently: true });
    octx.drawImage(img, 0, 0);
    var raw = octx.getImageData(0, 0, off.width, off.height).data;

    var cellCount = sw * sh;
    var slices = new Array(totalSlices);

    for (var s = 0; s < totalSlices; s++) {
      var ac = s % cols;
      var ar = (s / cols) | 0;
      var bx = ac * sw;
      var by = ar * sh;

      var tone = new Float32Array(cellCount);
      var edge = new Float32Array(cellCount);
      var depth = new Float32Array(cellCount);
      var alpha = new Float32Array(cellCount);
      var nx = new Float32Array(cellCount);
      var ny = new Float32Array(cellCount);
      var nz = new Float32Array(cellCount);

      for (var y = 0; y < sh; y++) {
        var rowOff = (by + y) * off.width + bx;
        for (var x = 0; x < sw; x++) {
          var pIdx = (rowOff + x) * 4;
          var i = y * sw + x;
          var a = raw[pIdx + 3] / 255.0;
          alpha[i] = a;
          if (a > 0.01) {
            tone[i] = raw[pIdx] / 255.0;
            edge[i] = raw[pIdx + 1] / 255.0;
            depth[i] = raw[pIdx + 2] / 255.0;
          }
        }
      }

      // Compute smooth 3D surface unit normals (Nx, Ny, Nz) from depth relief + subtle tone micro-relief
      for (var y2 = 0; y2 < sh; y2++) {
        var ym = y2 > 0 ? y2 - 1 : 0;
        var yp = y2 < sh - 1 ? y2 + 1 : sh - 1;
        for (var x2 = 0; x2 < sw; x2++) {
          var idx = y2 * sw + x2;
          if (alpha[idx] <= 0.02) {
            nz[idx] = 1.0;
            continue;
          }
          var xm = x2 > 0 ? x2 - 1 : 0;
          var xp = x2 < sw - 1 ? x2 + 1 : sw - 1;

          var zL = alpha[y2 * sw + xm] > 0.02 ? depth[y2 * sw + xm] : depth[idx] - 0.14;
          var zR = alpha[y2 * sw + xp] > 0.02 ? depth[y2 * sw + xp] : depth[idx] - 0.14;
          var zU = alpha[ym * sw + x2] > 0.02 ? depth[ym * sw + x2] : depth[idx] - 0.14;
          var zD = alpha[yp * sw + x2] > 0.02 ? depth[yp * sw + x2] : depth[idx] - 0.14;

          var tL = tone[y2 * sw + xm];
          var tR = tone[y2 * sw + xp];
          var tU = tone[ym * sw + x2];
          var tD = tone[yp * sw + x2];

          var dzdx = (zR - zL) * 4.8 + (tR - tL) * 0.55;
          var dzdy = (zD - zU) * 4.8 + (tD - tU) * 0.55;
          var sxN = -dzdx;
          var syN = -dzdy;
          var szN = 1.0;
          var invLen = 1.0 / Math.sqrt(sxN * sxN + syN * syN + szN * szN);
          nx[idx] = sxN * invLen;
          ny[idx] = syN * invLen;
          nz[idx] = szN * invLen;
        }
      }

      slices[s] = {
        tone: tone,
        edge: edge,
        depth: depth,
        alpha: alpha,
        nx: nx,
        ny: ny,
        nz: nz
      };
    }

    return slices;
  }

  // Build an offscreen Retina glyph sprite atlas so 6,000+ glyphs blit in < 1.2ms per frame!
  function buildGlyphSpriteCache(cellW, cellH, dpr) {
    var pw = Math.max(4, Math.round(cellW * dpr));
    var ph = Math.max(5, Math.round(cellH * dpr));
    var glyphCount = GLYPHS.length;
    var colorCombos = TONE_STEPS * GLOW_STEPS;

    var sprite = document.createElement("canvas");
    sprite.width = glyphCount * pw;
    sprite.height = colorCombos * ph;
    var sctx = sprite.getContext("2d");
    sctx.textAlign = "center";
    sctx.textBaseline = "middle";
    var fontPx = Math.max(6, Math.round(ph * 1.06));
    sctx.font = "700 " + fontPx + 'px ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace';

    for (var gStep = 0; gStep < GLOW_STEPS; gStep++) {
      var glowT = gStep / (GLOW_STEPS - 1);
      for (var tStep = 0; tStep < TONE_STEPS; tStep++) {
        var toneT = tStep / (TONE_STEPS - 1);
        // Sculptural warm bone ramp (#292B24 -> #F2F1EC) blended toward #C6FF3D acid-lime
        var baseR = lerp(38, 242, Math.pow(toneT, 0.92));
        var baseG = lerp(41, 241, Math.pow(toneT, 0.92));
        var baseB = lerp(34, 236, Math.pow(toneT, 0.94));

        var r = Math.round(lerp(baseR, 198, glowT));
        var g = Math.round(lerp(baseG, 255, glowT));
        var b = Math.round(lerp(baseB,  61, glowT));
        // High kinetic glow lifts core toward luminous lime-white
        if (glowT > 0.72) {
          var hot = (glowT - 0.72) / 0.28;
          r = Math.round(lerp(r, 228, hot * 0.45));
          b = Math.round(lerp(b, 145, hot * 0.45));
        }

        sctx.fillStyle = "rgb(" + r + "," + g + "," + b + ")";
        var rowY = (gStep * TONE_STEPS + tStep) * ph;
        for (var gi = 1; gi < glyphCount; gi++) {
          sctx.fillText(GLYPHS[gi], gi * pw + pw * 0.5, rowY + ph * 0.54);
        }
      }
    }

    return {
      canvas: sprite,
      pw: pw,
      ph: ph
    };
  }

  function findBracket(angles, target) {
    var n = angles.length;
    if (target <= angles[0]) return { i0: 0, i1: 0, t: 0 };
    if (target >= angles[n - 1]) return { i0: n - 1, i1: n - 1, t: 0 };
    for (var i = 0; i < n - 1; i++) {
      var a0 = angles[i];
      var a1 = angles[i + 1];
      if (target >= a0 && target <= a1) {
        var span = a1 - a0;
        var t = span > 1e-4 ? (target - a0) / span : 0;
        return { i0: i, i1: i + 1, t: t };
      }
    }
    return { i0: 0, i1: 0, t: 0 };
  }

  function createInstance(root, options) {
    var opts = options || {};
    var meta = opts.data || window.SH_HEAD_DATA;
    if (!meta) {
      console.error("[SHHead3D] Missing window.SH_HEAD_DATA bundle.");
      return null;
    }

    // Build internal DOM cleanly with zero inline style attributes
    root.innerHTML = "";
    root.classList.add("sh-ascii-head");
    if (!root.hasAttribute("tabindex")) {
      root.setAttribute("tabindex", "0");
    }
    root.setAttribute("role", "img");
    root.setAttribute("aria-label", "Interactive 3D ASCII portrait of Steven Hainley");

    var hud = document.createElement("div");
    hud.className = "sh-ascii-head__hud";
    var badge = document.createElement("div");
    badge.className = "sh-ascii-head__badge";
    var dot = document.createElement("span");
    dot.className = "sh-ascii-head__dot";
    var badgeText = document.createElement("span");
    badgeText.textContent = "sh. 3D SCAN";
    badge.appendChild(dot);
    badge.appendChild(badgeText);

    var telemetry = document.createElement("div");
    telemetry.className = "sh-ascii-head__telemetry";
    telemetry.textContent = "YAW +00° · PITCH +00°";
    hud.appendChild(badge);
    hud.appendChild(telemetry);

    var canvas = document.createElement("canvas");
    canvas.className = "sh-ascii-head__canvas";

    var controls = document.createElement("div");
    controls.className = "sh-ascii-head__controls";

    var modesBar = document.createElement("div");
    modesBar.className = "sh-ascii-head__modes";
    modesBar.setAttribute("role", "tablist");
    modesBar.setAttribute("aria-label", "3D Sculpture Render Mode");

    var modeDefs = [
      { id: "ascii", label: "ASCII" },
      { id: "wire", label: "MATRIX WIRE" },
      { id: "dither", label: "DITHER" }
    ];
    var currentMode = opts.mode || root.getAttribute("data-mode") || "ascii";
    var modeButtons = {};

    modeDefs.forEach(function (m) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sh-ascii-head__mode-btn" + (m.id === currentMode ? " is-active" : "");
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", m.id === currentMode ? "true" : "false");
      btn.textContent = m.label;
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        setMode(m.id);
      });
      modeButtons[m.id] = btn;
      modesBar.appendChild(btn);
    });

    var hint = document.createElement("div");
    hint.className = "sh-ascii-head__hint";
    hint.textContent = "SWEEP · DRAG · CLICK";

    controls.appendChild(modesBar);
    controls.appendChild(hint);

    root.appendChild(hud);
    root.appendChild(canvas);
    root.appendChild(controls);

    var ctx = canvas.getContext("2d", { alpha: false });
    var sw = meta.sliceWidth;
    var sh = meta.sliceHeight;
    var cellCount = sw * sh;

    // Spring-damper physics state per cell
    var dispX = new Float32Array(cellCount);
    var dispY = new Float32Array(cellCount);
    var velX = new Float32Array(cellCount);
    var velY = new Float32Array(cellCount);
    var cellGlow = new Float32Array(cellCount);

    // Shockwaves triggered on click/tap
    var waves = [];

    // Head pose & pointer state
    var minYaw = meta.yawAngles[0];
    var maxYaw = meta.yawAngles[meta.yawAngles.length - 1];
    var minPitch = meta.pitchAngles[0];
    var maxPitch = meta.pitchAngles[meta.pitchAngles.length - 1];

    var targetYaw = 0;
    var targetPitch = 0;
    var curYaw = 0;
    var curPitch = 0;

    var pointerActive = false;
    var isDragging = false;
    var dragMoved = false;
    var dragStartX = 0;
    var dragStartY = 0;
    var dragBaseYaw = 0;
    var dragBasePitch = 0;

    var pointerX = -9999;
    var pointerY = -9999;
    var prevPointerX = -9999;
    var prevPointerY = -9999;
    var pointerVX = 0;
    var pointerVY = 0;
    var lastInteractTime = -10000;

    var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var slices = null;
    var glyphCache = null;

    var viewW = 500;
    var viewH = 562;
    var dpr = 1;
    var cellW = 5;
    var cellH = 5;
    var gridOriginX = 0;
    var gridOriginY = 0;

    var isVisible = true;
    var destroyed = false;
    var rafId = 0;
    var lastFrameTs = 0;
    var lastTelemetryUpdate = 0;

    function setMode(nextMode) {
      if (!modeButtons[nextMode]) return;
      currentMode = nextMode;
      Object.keys(modeButtons).forEach(function (k) {
        var active = k === nextMode;
        modeButtons[k].classList.toggle("is-active", active);
        modeButtons[k].setAttribute("aria-selected", active ? "true" : "false");
      });
      triggerWave(viewW * 0.5, viewH * 0.46, 0.55);
    }

    function triggerWave(wx, wy, strength) {
      waves.push({
        x: wx,
        y: wy,
        r: 4,
        maxR: Math.max(viewW, viewH) * 0.85,
        strength: strength || 1.0
      });
      if (waves.length > 4) waves.shift();
    }

    function resize() {
      var rect = root.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      viewW = rect.width;
      viewH = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);

      // Fit the 96x108 bust generously inside the stage with margin for spring-damper particle flight
      var stageScale = Math.min((viewW * 0.92) / sw, (viewH * 0.88) / sh);
      cellW = stageScale;
      cellH = stageScale;
      gridOriginX = (viewW - sw * cellW) * 0.5;
      gridOriginY = (viewH - sh * cellH) * 0.48;

      glyphCache = buildGlyphSpriteCache(cellW, cellH, dpr);
    }

    // Pointer interaction handlers
    function updatePointerCoords(clientX, clientY) {
      var rect = root.getBoundingClientRect();
      var x = clientX - rect.left;
      var y = clientY - rect.top;
      if (prevPointerX > -9000) {
        pointerVX = lerp(pointerVX, x - prevPointerX, 0.55);
        pointerVY = lerp(pointerVY, y - prevPointerY, 0.55);
      }
      prevPointerX = x;
      prevPointerY = y;
      pointerX = x;
      pointerY = y;

      // Normalized [-1, +1] stage coords drive natural 3D head tracking toward cursor
      var nx = clamp((x / Math.max(1, rect.width)) * 2 - 1, -1, 1);
      var ny = clamp((y / Math.max(1, rect.height)) * 2 - 1, -1, 1);

      if (isDragging) {
        var dx = x - dragStartX;
        var dy = y - dragStartY;
        if (Math.abs(dx) + Math.abs(dy) > 5) dragMoved = true;
        targetYaw = clamp(dragBaseYaw + (dx / Math.max(180, rect.width * 0.65)) * 52, minYaw, maxYaw);
        targetPitch = clamp(dragBasePitch + (dy / Math.max(180, rect.height * 0.65)) * 28, minPitch, maxPitch);
      } else {
        targetYaw = clamp(nx * 44, minYaw, maxYaw);
        targetPitch = clamp(ny * 20, minPitch, maxPitch);
      }
    }

    canvas.addEventListener("pointerenter", function (e) {
      pointerActive = true;
      prevPointerX = -9999;
      updatePointerCoords(e.clientX, e.clientY);
      lastInteractTime = performance.now();
      root.classList.add("has-interacted");
    });

    canvas.addEventListener("pointermove", function (e) {
      pointerActive = true;
      updatePointerCoords(e.clientX, e.clientY);
      lastInteractTime = performance.now();
      root.classList.add("has-interacted");
    });

    canvas.addEventListener("pointerdown", function (e) {
      isDragging = true;
      dragMoved = false;
      root.classList.add("is-dragging");
      root.classList.add("has-interacted");
      var rect = root.getBoundingClientRect();
      dragStartX = e.clientX - rect.left;
      dragStartY = e.clientY - rect.top;
      dragBaseYaw = targetYaw;
      dragBasePitch = targetPitch;
      prevPointerX = dragStartX;
      prevPointerY = dragStartY;
      pointerX = dragStartX;
      pointerY = dragStartY;
      lastInteractTime = performance.now();
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    function endDrag(e) {
      if (isDragging && !dragMoved && e) {
        var rect = root.getBoundingClientRect();
        triggerWave(e.clientX - rect.left, e.clientY - rect.top, 1.0);
      }
      isDragging = false;
      root.classList.remove("is-dragging");
      if (e && e.pointerType !== "mouse") {
        pointerActive = false;
        pointerX = -9999;
        pointerY = -9999;
      }
    }

    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("pointerleave", function () {
      if (!isDragging) {
        pointerActive = false;
        pointerX = -9999;
        pointerY = -9999;
        prevPointerX = -9999;
      }
    });

    // Also allow gentle tracking when cursor moves anywhere near the hero on desktop!
    function onWindowMouseMove(e) {
      if (pointerActive || isDragging || !isVisible) return;
      var rect = root.getBoundingClientRect();
      var cx = rect.left + rect.width * 0.5;
      var cy = rect.top + rect.height * 0.5;
      var dx = (e.clientX - cx) / Math.max(rect.width, 420);
      var dy = (e.clientY - cy) / Math.max(rect.height, 420);
      if (Math.abs(dx) < 1.8 && Math.abs(dy) < 1.5) {
        targetYaw = clamp(dx * 28, minYaw * 0.75, maxYaw * 0.75);
        targetPitch = clamp(dy * 14, minPitch * 0.75, maxPitch * 0.75);
        lastInteractTime = performance.now();
      }
    }
    window.addEventListener("mousemove", onWindowMouseMove, { passive: true });

    // Keyboard navigation & accessibility
    root.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") {
        targetYaw = clamp(targetYaw - 8, minYaw, maxYaw);
        lastInteractTime = performance.now();
        e.preventDefault();
      } else if (e.key === "ArrowRight") {
        targetYaw = clamp(targetYaw + 8, minYaw, maxYaw);
        lastInteractTime = performance.now();
        e.preventDefault();
      } else if (e.key === "ArrowUp") {
        targetPitch = clamp(targetPitch - 6, minPitch, maxPitch);
        lastInteractTime = performance.now();
        e.preventDefault();
      } else if (e.key === "ArrowDown") {
        targetPitch = clamp(targetPitch + 6, minPitch, maxPitch);
        lastInteractTime = performance.now();
        e.preventDefault();
      } else if (e.key === "1") {
        setMode("ascii");
      } else if (e.key === "2") {
        setMode("wire");
      } else if (e.key === "3") {
        setMode("dither");
      } else if (e.key === " " || e.key === "Enter") {
        if (document.activeElement === root) {
          triggerWave(viewW * 0.5, viewH * 0.46, 1.0);
          e.preventDefault();
        }
      }
    });

    function renderFrame(now) {
      if (destroyed) return;
      rafId = requestAnimationFrame(renderFrame);
      if (!isVisible || !slices || !glyphCache) return;

      var dt = lastFrameTs ? Math.min(0.05, (now - lastFrameTs) / 1000) : 1 / 60;
      lastFrameTs = now;
      var step60 = dt * 60;

      // Subtle idle 3D micro-orbit when untouched so visitors immediately perceive 3D volume
      var idleSec = (now - lastInteractTime) / 1000;
      if (!pointerActive && !isDragging && idleSec > 1.8 && !reducedMotion) {
        var t = now * 0.001;
        var blendIdle = clamp((idleSec - 1.8) * 0.55, 0, 1);
        var idleYaw = Math.sin(t * 0.85) * 16.0 + Math.sin(t * 0.37) * 5.0;
        var idlePitch = Math.cos(t * 0.62) * 5.5;
        targetYaw = lerp(targetYaw, idleYaw, 0.05 * blendIdle);
        targetPitch = lerp(targetPitch, idlePitch, 0.05 * blendIdle);
      }

      // Smooth damped 3D rotation
      var poseSmooth = 1 - Math.pow(0.84, step60);
      curYaw = lerp(curYaw, targetYaw, poseSmooth);
      curPitch = lerp(curPitch, targetPitch, poseSmooth);

      if (now - lastTelemetryUpdate > 80) {
        lastTelemetryUpdate = now;
        var yInt = Math.round(curYaw);
        var pInt = Math.round(curPitch);
        var yStr = (yInt >= 0 ? "+" : "-") + String(Math.abs(yInt)).padStart(2, "0");
        var pStr = (pInt >= 0 ? "+" : "-") + String(Math.abs(pInt)).padStart(2, "0");
        telemetry.textContent = "YAW " + yStr + "° · PITCH " + pStr + "°";
      }

      // Decay pointer velocity smoothly
      pointerVX *= Math.pow(0.75, step60);
      pointerVY *= Math.pow(0.75, step60);

      // Advance active click shockwaves
      for (var wi = waves.length - 1; wi >= 0; wi--) {
        waves[wi].r += 420 * dt;
        if (waves[wi].r > waves[wi].maxR) {
          waves.splice(wi, 1);
        }
      }

      // Determine real multi-angle yaw slice bracket + frontal pitch blend
      var yawB = findBracket(meta.yawAngles, curYaw);
      var sYaw0 = slices[meta.yawSliceIndices[yawB.i0]];
      var sYaw1 = slices[meta.yawSliceIndices[yawB.i1]];
      var yawT = yawB.t;

      // Blend real vertical pitch slices smoothly when |curYaw| < 22 deg; at steep side profiles, 3D depth parallax handles vertical nod!
      var frontalWeight = clamp(1 - Math.abs(curYaw) / 24.0, 0, 1) * clamp(Math.abs(curPitch) / 4.0, 0, 1) * 0.78;
      var pitchB = findBracket(meta.pitchAngles, curPitch);
      var sPitch0 = slices[meta.pitchSliceIndices[pitchB.i0]];
      var sPitch1 = slices[meta.pitchSliceIndices[pitchB.i1]];
      var pitchT = pitchB.t;
      var sNeutral = slices[meta.neutralYawSlice];

      // Dynamic 3D studio key light + grazing #C6FF3D Fresnel rim light
      var keyLX = clamp(curYaw / 55.0, -0.7, 0.7) * 0.45 - 0.18;
      var keyLY = clamp(curPitch / 35.0, -0.5, 0.5) * 0.35 - 0.36;
      var keyLZ = 0.88;
      var keyInv = 1 / Math.sqrt(keyLX * keyLX + keyLY * keyLY + keyLZ * keyLZ);
      keyLX *= keyInv; keyLY *= keyInv; keyLZ *= keyInv;

      // Clear background with crisp obsidian studio tone + subtle radial #C6FF3D aura behind bust
      var cw = canvas.width;
      var ch = canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#0D100A";
      ctx.fillRect(0, 0, cw, ch);

      var auraX = (viewW * 0.5 - curYaw * 0.35) * dpr;
      var auraY = (viewH * 0.50 - curPitch * 0.30) * dpr;
      var auraR = Math.min(cw, ch) * 0.48;
      var grad = ctx.createRadialGradient(auraX, auraY, auraR * 0.06, auraX, auraY, auraR);
      grad.addColorStop(0, "rgba(198, 255, 61, 0.055)");
      grad.addColorStop(0.55, "rgba(26, 31, 20, 0.35)");
      grad.addColorStop(1, "rgba(13, 16, 10, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      // Physics constants (spring-damper parting + snap-back)
      var repelRadius = Math.max(54, cellW * 11.5);
      var repelR2 = repelRadius * repelRadius;
      var springK = 0.095 * step60;
      var damp = Math.pow(0.82, step60);
      var glowDecay = Math.pow(0.90, step60);
      var pSpeed = Math.sqrt(pointerVX * pointerVX + pointerVY * pointerVY);

      // Residual sub-slice 3D perspective parallax factor
      var parYawShift = curYaw * 0.09 * cellW;
      var parPitchShift = curPitch * 0.14 * cellH;

      var spriteCanvas = glyphCache.canvas;
      var spw = glyphCache.pw;
      var sph = glyphCache.ph;

      // Pre-compute interpolated cell values & update physics in a single cache-friendly pass
      if (currentMode === "wire") {
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
      }

      for (var gy = 0; gy < sh; gy++) {
        var rowBase = gy * sw;
        var baseScreenY = gridOriginY + (gy + 0.5) * cellH;

        var wireStarted = false;
        if (currentMode === "wire") {
          ctx.beginPath();
        }

        for (var gx = 0; gx < sw; gx++) {
          var i = rowBase + gx;

          // Interpolate multi-angle real slices
          var a = lerp(sYaw0.alpha[i], sYaw1.alpha[i], yawT);
          var tone = lerp(sYaw0.tone[i], sYaw1.tone[i], yawT);
          var edge = lerp(sYaw0.edge[i], sYaw1.edge[i], yawT);
          var depth = lerp(sYaw0.depth[i], sYaw1.depth[i], yawT);
          var nx = lerp(sYaw0.nx[i], sYaw1.nx[i], yawT);
          var ny = lerp(sYaw0.ny[i], sYaw1.ny[i], yawT);
          var nz = lerp(sYaw0.nz[i], sYaw1.nz[i], yawT);

          if (frontalWeight > 0.01) {
            var pA = lerp(sPitch0.alpha[i], sPitch1.alpha[i], pitchT);
            var pTone = lerp(sPitch0.tone[i], sPitch1.tone[i], pitchT);
            var pEdge = lerp(sPitch0.edge[i], sPitch1.edge[i], pitchT);
            var pDepth = lerp(sPitch0.depth[i], sPitch1.depth[i], pitchT);
            a = clamp(a + (pA - sNeutral.alpha[i]) * frontalWeight, 0, 1);
            tone = clamp(tone + (pTone - sNeutral.tone[i]) * frontalWeight, 0, 1);
            edge = clamp(edge + (pEdge - sNeutral.edge[i]) * frontalWeight, 0, 1);
            depth = clamp(depth + (pDepth - sNeutral.depth[i]) * frontalWeight, 0, 1);
          }

          if (a < 0.14) {
            // Still relax residual physics on exterior cells
            if (Math.abs(dispX[i]) + Math.abs(dispY[i]) > 0.05) {
              velX[i] = (velX[i] - dispX[i] * springK) * damp;
              velY[i] = (velY[i] - dispY[i] * springK) * damp;
              dispX[i] += velX[i] * step60;
              dispY[i] += velY[i] * step60;
            }
            cellGlow[i] *= glowDecay;
            if (currentMode === "wire" && wireStarted) {
              ctx.stroke();
              ctx.beginPath();
              wireStarted = false;
            }
            continue;
          }

          // 3D depth parallax screen position
          var zRel = depth - 0.52;
          var anchorX = gridOriginX + (gx + 0.5) * cellW + zRel * parYawShift;
          var anchorY = baseScreenY + zRel * parPitchShift;

          var dx = dispX[i];
          var dy = dispY[i];
          var vx = velX[i];
          var vy = velY[i];
          var glow = cellGlow[i] * glowDecay;

          // Cursor "Moveable ASCII" parting repulsion + velocity wake swirl
          if (pointerActive && !reducedMotion) {
            var curCellX = anchorX + dx;
            var curCellY = anchorY + dy;
            var cdx = curCellX - pointerX;
            var cdy = curCellY - pointerY;
            var dist2 = cdx * cdx + cdy * cdy;
            if (dist2 < repelR2) {
              var dist = Math.sqrt(dist2) + 0.001;
              var falloff = 1 - dist / repelRadius;
              var w2 = falloff * falloff;

              // Parting radial push + cursor wake drag + subtle vortex curl
              var push = (2.6 + Math.min(4.5, pSpeed * 0.22)) * w2 * step60;
              vx += (cdx / dist) * push + pointerVX * 0.16 * w2 * step60 - (cdy / dist) * Math.min(1.4, pSpeed * 0.05) * w2;
              vy += (cdy / dist) * push + pointerVY * 0.16 * w2 * step60 + (cdx / dist) * Math.min(1.4, pSpeed * 0.05) * w2;
              glow = Math.max(glow, clamp(w2 * 1.15 + pSpeed * 0.025 * falloff, 0, 1));
            }
          }

          // Click shockwave impulse
          for (var wIdx = 0; wIdx < waves.length; wIdx++) {
            var wv = waves[wIdx];
            var wdx = anchorX - wv.x;
            var wdy = anchorY - wv.y;
            var wd = Math.sqrt(wdx * wdx + wdy * wdy) + 0.001;
            var band = Math.abs(wd - wv.r);
            if (band < 28) {
              var wf = (1 - band / 28) * (1 - wv.r / wv.maxR) * wv.strength;
              vx += (wdx / wd) * wf * 5.2 * step60;
              vy += (wdy / wd) * wf * 5.2 * step60;
              glow = Math.max(glow, wf * 1.1);
            }
          }

          // Spring-damper integration back to 3D facial anchor
          vx = (vx - dx * springK) * damp;
          vy = (vy - dy * springK) * damp;
          dx = clamp(dx + vx * step60, -85, 85);
          dy = clamp(dy + vy * step60, -85, 85);

          dispX[i] = dx;
          dispY[i] = dy;
          velX[i] = vx;
          velY[i] = vy;
          var kinMag = Math.sqrt(dx * dx + dy * dy) * 0.022;
          glow = clamp(Math.max(glow, kinMag), 0, 1);
          cellGlow[i] = glow;

          // 3D Lighting + #C6FF3D Fresnel Silhouette Rim
          var ndotl = Math.max(0, nx * keyLX + ny * keyLY + nz * keyLZ);
          var litTone = clamp(tone * (0.72 + 0.42 * ndotl) + edge * 0.18, 0, 1);
          var fresnelRim = Math.pow(clamp(1 - nz, 0, 1), 2.2) * 0.72 + (a < 0.78 ? 0.35 : 0);
          var totalLime = clamp(Math.max(glow, fresnelRim * (0.45 + 0.55 * edge)), 0, 1);

          var drawX = anchorX + dx;
          var drawY = anchorY + dy;

          if (currentMode === "ascii") {
            // Pick glyph index from sculptural tone + optical feature edge boost
            var gIdx;
            if (edge > 0.48 && litTone > 0.22) {
              var eRank = clamp(Math.floor(litTone * EDGE_GLYPHS.length), 0, EDGE_GLYPHS.length - 1);
              var chChar = EDGE_GLYPHS[eRank];
              gIdx = GLYPHS.indexOf(chChar);
            } else {
              gIdx = clamp(Math.round(litTone * (GLYPHS.length - 1)), 1, GLYPHS.length - 1);
            }
            if (litTone < 0.14 && totalLime < 0.15) continue;

            var tBucket = clamp(Math.round(litTone * (TONE_STEPS - 1)), 0, TONE_STEPS - 1);
            var lBucket = clamp(Math.round(totalLime * (GLOW_STEPS - 1)), 0, GLOW_STEPS - 1);
            var sySprite = (lBucket * TONE_STEPS + tBucket) * sph;
            var sxSprite = gIdx * spw;

            ctx.drawImage(
              spriteCanvas,
              sxSprite, sySprite, spw, sph,
              Math.round(drawX * dpr - spw * 0.5),
              Math.round(drawY * dpr - sph * 0.5),
              spw, sph
            );
          } else if (currentMode === "dither") {
            var bayerT = BAYER_4X4[(gy & 3) * 4 + (gx & 3)];
            var ditherVal = litTone * 1.08 + totalLime * 0.25;
            if (ditherVal > bayerT * 0.88 + 0.06) {
              var pxSize = Math.max(2, Math.round(cellW * dpr * 0.74));
              if (totalLime > 0.34 || (edge > 0.46 && bayerT < 0.5)) {
                ctx.fillStyle = totalLime > 0.65 ? "#D8FF78" : "#C6FF3D";
              } else {
                ctx.fillStyle = litTone > 0.58 ? "#F2F1EC" : "#8F9187";
              }
              ctx.fillRect(
                Math.round(drawX * dpr - pxSize * 0.5),
                Math.round(drawY * dpr - pxSize * 0.5),
                pxSize,
                pxSize
              );
            }
          } else if (currentMode === "wire") {
            // Render every 2nd scanline as a continuous 3D topographic elevation ribbon + crisp #C6FF3D edge dots
            if ((gy & 1) === 0) {
              var elevY = drawY - (depth - 0.35) * cellH * 2.8 - litTone * cellH * 0.9;
              if (!wireStarted) {
                ctx.strokeStyle = totalLime > 0.35 ? "rgba(198,255,61,0.92)" : "rgba(198,255,61,0.52)";
                ctx.lineWidth = totalLime > 0.45 ? 1.5 : 1.05;
                ctx.moveTo(drawX, elevY);
                wireStarted = true;
              } else {
                ctx.lineTo(drawX, elevY);
              }
            }
            if (edge > 0.44 || glow > 0.35) {
              ctx.fillStyle = glow > 0.4 ? "#E2FF94" : (litTone > 0.62 ? "#F2F1EC" : "#C6FF3D");
              ctx.fillRect(drawX - 1.1, drawY - (depth - 0.35) * cellH * 2.8 - 1.1, 2.2, 2.2);
            }
          }
        }

        if (currentMode === "wire" && wireStarted) {
          ctx.stroke();
        }
      }

      if (currentMode === "wire") {
        ctx.restore();
      }
    }

    // ResizeObserver & IntersectionObserver so zero CPU is wasted offscreen
    var ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(function () { resize(); });
      ro.observe(root);
    } else {
      window.addEventListener("resize", resize);
    }

    var io = null;
    var enteredViewOnce = false;
    var playedEntryNod = false;

    function maybePlayEntryNod() {
      if (playedEntryNod || !enteredViewOnce || !slices || reducedMotion) return;
      playedEntryNod = true;
      curYaw = -16.0;
      curPitch = 4.0;
      targetYaw = 0.0;
      targetPitch = 0.0;
      lastInteractTime = performance.now();
      triggerWave(viewW * 0.5, viewH * 0.46, 0.48);
    }

    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(function (entries) {
        var entry = entries[0];
        if (!entry) return;
        isVisible = entry.isIntersecting;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.18) {
          enteredViewOnce = true;
          maybePlayEntryNod();
        }
      }, { threshold: [0.02, 0.2] });
      io.observe(root);
    } else {
      enteredViewOnce = true;
    }

    // Load multi-angle atlas image (prefers external PNG over http/https, falls back cleanly to CSP-safe data: URI)
    var atlasImg = new Image();
    var triedDataFallback = false;
    atlasImg.onload = function () {
      try {
        slices = decodeAtlasData(meta, atlasImg);
      } catch (err) {
        // On file:// protocol, external image taints getImageData — switch immediately to data:image/png;base64 URI!
        if (!triedDataFallback && meta.atlasDataURI) {
          triedDataFallback = true;
          atlasImg.src = meta.atlasDataURI;
          return;
        }
        console.error("[SHHead3D] Failed to decode multi-angle atlas:", err);
        return;
      }
      resize();
      maybePlayEntryNod();
      rafId = requestAnimationFrame(renderFrame);
    };
    atlasImg.onerror = function () {
      if (!triedDataFallback && meta.atlasDataURI) {
        triedDataFallback = true;
        atlasImg.src = meta.atlasDataURI;
      }
    };

    var explicitAtlas = opts.atlasSrc || root.getAttribute("data-atlas");
    var isFileProto = window.location && window.location.protocol === "file:";
    if (isFileProto && meta.atlasDataURI) {
      triedDataFallback = true;
      atlasImg.src = meta.atlasDataURI;
    } else {
      atlasImg.src = explicitAtlas || meta.atlasFile || meta.atlasDataURI;
    }

    return {
      setMode: setMode,
      shockwave: function () { triggerWave(viewW * 0.5, viewH * 0.46, 1.0); },
      destroy: function () {
        destroyed = true;
        cancelAnimationFrame(rafId);
        window.removeEventListener("mousemove", onWindowMouseMove);
        if (ro) ro.disconnect();
        if (io) io.disconnect();
      }
    };
  }

  function mountAll() {
    var nodes = document.querySelectorAll("[data-sh-ascii-head]");
    var instances = [];
    for (var i = 0; i < nodes.length; i++) {
      if (!nodes[i].__shHead3D) {
        nodes[i].__shHead3D = createInstance(nodes[i]);
      }
      instances.push(nodes[i].__shHead3D);
    }
    return instances;
  }

  window.SHHead3D = {
    mount: createInstance,
    mountAll: mountAll
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAll);
  } else {
    mountAll();
  }
})();
