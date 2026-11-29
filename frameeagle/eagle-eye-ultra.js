/* ==========================================================================
   sh. industries — FrameEagle v0.2.0 Ultra-Dense 3D Raymarched ASCII Eagle Eye
   12,500+ live TrueColor (24-bit RGB) shaded ASCII glyphs @ locked 60fps
   Zero dependencies · Strict CSP Safe (`script-src 'self'; style-src 'self'`)
   ========================================================================== */
(function (root) {
  "use strict";

  // Classic high-contrast optical density ASCII ramp + 4 directional lash/crease strokes
  var GLYPHS = [
    " ", ".", ":", "-", "=", "+", "*", "x", "%", "&", "#", "@",
    "/", "\\", "|", "_"
  ];
  var DENSITY_COUNT = 12;

  // 4x4 Bayer ordered dither matrix (-0.5 .. +0.5)
  var BAYER_4X4 = [
     0 / 16 - 0.5,  8 / 16 - 0.5,  2 / 16 - 0.5, 10 / 16 - 0.5,
    12 / 16 - 0.5,  4 / 16 - 0.5, 14 / 16 - 0.5,  6 / 16 - 0.5,
     3 / 16 - 0.5, 11 / 16 - 0.5,  1 / 16 - 0.5,  9 / 16 - 0.5,
    15 / 16 - 0.5,  7 / 16 - 0.5, 13 / 16 - 0.5,  5 / 16 - 0.5
  ];

  var IS_LITTLE_ENDIAN = (function () {
    var buf = new ArrayBuffer(4);
    new Uint8Array(buf)[0] = 0x0a;
    return (new Uint32Array(buf)[0] & 0xff) === 0x0a;
  })();

  function packRGBA(r, g, b) {
    if (IS_LITTLE_ENDIAN) {
      return (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
    }
    return ((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | 255;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  function hash2(ix, iy) {
    var n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295.0;
  }

  function vnoise(x, y) {
    var ix = Math.floor(x);
    var iy = Math.floor(y);
    var fx = x - ix;
    var fy = y - iy;
    var ux = fx * fx * (3.0 - 2.0 * fx);
    var uy = fy * fy * (3.0 - 2.0 * fy);
    var a = hash2(ix, iy);
    var b = hash2(ix + 1, iy);
    var c = hash2(ix, iy + 1);
    var d = hash2(ix + 1, iy + 1);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
  }

  function fbmOrbital(x, y) {
    var v = 0.50 * vnoise(x, y);
    v += 0.30 * vnoise(x * 2.13 + 13.7, y * 2.13 - 9.2);
    v += 0.20 * vnoise(x * 4.41 - 5.3,  y * 4.41 + 17.1);
    return v;
  }

  // Bake crisp @2x anti-aliased glyph alpha masks into a flat Uint8Array LUT
  function buildGlyphAlphaLUT(cw, ch) {
    var count = GLYPHS.length;
    var off = document.createElement("canvas");
    off.width = cw * count;
    off.height = ch;
    var octx = off.getContext("2d", { willReadFrequently: true });
    octx.clearRect(0, 0, off.width, off.height);
    octx.fillStyle = "#ffffff";
    octx.textAlign = "center";
    octx.textBaseline = "middle";

    var fontPx = Math.max(6, Math.round(ch * 1.02));
    octx.font = '700 ' + fontPx + 'px "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace';

    for (var i = 1; i < count; i++) {
      octx.fillText(GLYPHS[i], i * cw + cw * 0.5, ch * 0.53);
    }

    var raw = octx.getImageData(0, 0, off.width, off.height).data;
    var lut = new Uint8Array(count * cw * ch);
    for (var g = 0; g < count; g++) {
      var base = g * cw * ch;
      for (var py = 0; py < ch; py++) {
        var rowOff = py * off.width + g * cw;
        for (var px = 0; px < cw; px++) {
          var a = raw[(rowOff + px) * 4 + 3];
          var boosted = Math.min(255, Math.round(Math.pow(a / 255.0, 0.72) * 255.0));
          lut[base + py * cw + px] = boosted;
        }
      }
    }
    return lut;
  }

  // Core 3D Procedural Raymarched Anatomical Eagle Eye Evaluator
  // Writes [fgR, fgG, fgB, bgR, bgG, bgB, glyphIdx] into `out` (zero GC allocations)
  function shadeEagleEyeCell(u, v, col, row, state, out) {
    var threat = state.threat;         // 0.0 = Trusted (#C6FF3D lime-gold), 1.0 = Hostile (#FF3B30 predator crimson)
    var blink = state.blink;           // 0.0 = open, 1.0 = closed
    var squint = state.squint;         // 0.0 .. 1.0 raptor focus squint
    var gx = state.gx;                 // 3D gaze X
    var gy = state.gy;                 // 3D gaze Y
    var pupilR = state.pupilRadius;    // angular pupil radius
    var bayer = BAYER_4X4[((row & 3) << 2) | (col & 3)];
    var cellGrain = hash2(col * 3 + 17, row * 7 + 53) - 0.5; // crisp mezzotint micro-stipple

    // Macro close-up framing matching viral reference proportions:
    // Eye spans edge-to-edge horizontally, iris diameter = ~58% of frame width!
    var x = u * 0.90;
    var y = v * 0.86 + 0.02;
    var xn = clamp(x / 1.02, -1.0, 1.0);
    var archBase = Math.max(0.0, 1.0 - xn * xn * 0.80);

    // Sculpted raptor palpebral fissure (upper & lower eyelid curves)
    // Fierce eagle supraorbital overhang tilts sharper inward on predator alert
    var raptorSlope = (0.024 + 0.092 * threat) * (0.12 - x * 0.62);
    var upperOpen = -0.445 * Math.pow(archBase, 0.72) + 0.035 + raptorSlope + squint * 0.095;
    var lowerOpen =  0.345 * Math.pow(archBase, 0.56) - 0.008 - squint * 0.055 - threat * 0.028;

    var closedMid = lowerOpen * 0.70 + upperOpen * 0.30 + 0.025;
    var upperLidY = lerp(upperOpen, closedMid - 0.004, blink);
    var lowerLidY = lerp(lowerOpen, closedMid + 0.004, blink);

    var r = 0, g = 0, b = 0, lum = 0, gIdx = 0, bgMul = 0.16;

    if (y > upperLidY && y < lowerLidY && (lowerLidY - upperLidY) > 0.008) {
      // ====================================================================
      // INSIDE PALPEBRAL FISSURE: 3D Spherical Eyeball + Iris + Cornea Dome
      // ====================================================================
      var R_BALL = 0.98;
      var sy = y + 0.022;
      var nx = x / R_BALL;
      var ny = sy / R_BALL;
      var r2 = nx * nx + ny * ny;
      var nz = Math.sqrt(Math.max(0.03, 1.0 - r2));

      // 3D Orthonormal Gaze Basis (G = forward gaze, Rx = right, Uy = down)
      var gLen = Math.sqrt(gx * gx + gy * gy + 1.0);
      var Gx = gx / gLen, Gy = gy / gLen, Gz = 1.0 / gLen;

      var rxLen = Math.sqrt(1.0 + Gx * Gx);
      var RxX = 1.0 / rxLen, RxY = 0.0, RxZ = -Gx / rxLen;
      var UyX = Gy * RxZ - Gz * RxY;
      var UyY = Gz * RxX - Gx * RxZ;
      var UyZ = Gx * RxY - Gy * RxX;

      var cosTheta = clamp(nx * Gx + ny * Gy + nz * Gz, -1.0, 1.0);
      var theta = Math.acos(cosTheta);
      var ix = nx * RxX + ny * RxY + nz * RxZ;
      var iy = nx * UyX + ny * UyY + nz * UyZ;
      var polar = Math.atan2(iy, ix);

      var THETA_IRIS = 0.605; // Monumental eagle iris (~57% of viewport width)
      var uIris = theta / THETA_IRIS;

      // Ambient occlusion from upper eyelid overhang, lower lid, and medial/lateral corners
      var dTop = y - upperLidY;
      var dBot = lowerLidY - y;
      var lidShadow = 1.0 - 0.78 * Math.exp(-dTop * 16.5);
      var botShadow = 1.0 - 0.18 * Math.exp(-dBot * 24.0);
      var cornerAO  = clamp(1.0 - Math.pow(Math.abs(x) / 0.99, 3.1) * 0.78, 0.14, 1.0);
      var sphereLit = 0.74 + 0.30 * clamp(-0.18 * nx - 0.24 * ny + 0.94 * nz, 0.0, 1.0);
      var totalAO   = lidShadow * botShadow * cornerAO;

      if (uIris <= 1.03) {
        // ------------------------------------------------------------------
        // HYPER-DETAILED RADIAL EAGLE IRIS & PUPIL (physical muscle stretch)
        // ------------------------------------------------------------------
        var uPupil = pupilR / THETA_IRIS;
        var pupilEdge = smoothstep(uPupil - 0.016, uPupil + 0.016, uIris);

        // Normalized stroma radius s in [0..1] stretches/compresses with pupil dilation
        var s = clamp((uIris - uPupil) / Math.max(0.15, 1.0 - uPupil), 0.0, 1.0);

        // Scalloped zig-zag sympathetic collarette ring (~s = 0.26)
        var colWave = 0.26 + 0.032 * Math.sin(polar * 15.0 + 1.3 * Math.cos(polar * 6.0));
        var colPeak = Math.exp(-Math.pow((s - colWave) / 0.15, 2.0));

        // Continuous radial iris muscle fibers, trabeculae & Fuchs crypts (zero horizontal artifacts)
        var warpA = polar + 0.06 * Math.sin(s * 10.0 + polar * 4.0);
        var spokeHi  = 0.5 + 0.5 * Math.sin(warpA * 76.0 + Math.cos(s * 12.0) * 0.5);
        var spokeMed = 0.5 + 0.5 * Math.cos(warpA * 38.0 - 0.7 * Math.sin(polar * 9.0));
        var spokeLo  = 0.5 + 0.5 * Math.sin(polar * 17.0 + 1.9);
        // Diamond stromal crypts radiating smoothly around 360 degrees
        var cryptEnv = smoothstep(0.12, 0.30, s) * (1.0 - smoothstep(0.64, 0.86, s));
        var cryptRay = Math.pow(0.5 + 0.5 * Math.sin(warpA * 24.0 + 0.7 * Math.cos(polar * 5.0)), 3.2);
        var crypts   = cryptRay * cryptEnv;
        // Subtle concentric contraction furrows
        var furrows  = 0.5 + 0.5 * Math.sin(s * 26.0 + 0.4 * Math.sin(polar * 8.0));
        var radNoise = vnoise(Math.cos(polar) * (1.5 + s * 16.0) + 21.0, Math.sin(polar) * (1.5 + s * 16.0) + 37.0);

        var fiber = spokeHi * 0.40 + spokeMed * 0.34 + spokeLo * 0.16 + furrows * 0.10;
        fiber = clamp(fiber * (0.78 + 0.42 * radNoise) - crypts * 0.44 + colPeak * 0.30 + cellGrain * 0.10, 0.0, 1.0);

        // Concave iris internal bowl illumination (lower-right catches warm refracted caustic)
        var caustic = 0.80 + 0.32 * clamp(0.26 * ix + 0.30 * iy + 0.62, 0.0, 1.2);

        // Trusted Palette: sh. Electric Lime-Gold (#C6FF3D) -> Warm Raptor Amber -> Deep Olive-Emerald
        var trR, trG, trB;
        if (s < 0.055) {
          // Burnished golden-amber pupillary ruff
          var rt = s / 0.055;
          trR = lerp(226, 202, rt);
          trG = lerp(146, 236, rt);
          trB = lerp(42,   64, rt);
        } else {
          var outerT = smoothstep(0.28, 0.88, s);
          // Warm golden-olive outer iris + vivid #C6FF3D lime-chartreuse inner/mid stroma (like reference + sh. brand)
          var hiR = lerp(206, 172, outerT);
          var hiG = lerp(255, 168, outerT);
          var hiB = lerp(72,   58, outerT);
          var loR = lerp(48,   58, outerT);
          var loG = lerp(68,   52, outerT);
          var loB = lerp(22,   20, outerT);
          trR = lerp(loR, hiR, fiber) + colPeak * 28.0;
          trG = lerp(loG, hiG, fiber) + colPeak * 22.0;
          trB = lerp(loB, hiB, fiber) + colPeak * 20.0;
        }

        // Hostile Predator Palette: Blazing Crimson (#FF3B30) -> Solar Magma (#FF9500) -> Obsidian-Blood Crypts
        var alR, alG, alB;
        if (s < 0.06) {
          alR = 255; alG = 166; alB = 42;
        } else {
          var aOut = smoothstep(0.26, 0.88, s);
          var ahR = lerp(255, 218, aOut);
          var ahG = lerp(124,  38, aOut);
          var ahB = lerp(44,   28, aOut);
          alR = lerp(52, ahR, fiber) + colPeak * 34.0;
          alG = lerp(10, ahG, fiber) + colPeak * 48.0;
          alB = lerp(10, ahB, fiber) + colPeak * 14.0;
        }

        var irR = lerp(trR, alR, threat) * caustic;
        var irG = lerp(trG, alG, threat) * caustic;
        var irB = lerp(trB, alB, threat) * caustic;

        // Crisp dark anatomical limbal ring (s in 0.83 .. 1.0) separating iris from icy sclera
        var limbal = smoothstep(0.81, 0.95, s);
        irR = lerp(irR, 12.0, limbal * 0.93);
        irG = lerp(irG, 15.0, limbal * 0.93);
        irB = lerp(irB, 12.0, limbal * 0.92);

        r = lerp(2.0, irR * totalAO, pupilEdge);
        g = lerp(3.0, irG * totalAO, pupilEdge);
        b = lerp(5.0, irB * totalAO, pupilEdge);
        bgMul = lerp(0.01, lerp(0.24, 0.05, limbal), pupilEdge);

        if (uIris > 0.985) {
          var sclMix = smoothstep(0.985, 1.03, uIris);
          var scB = sphereLit * totalAO;
          r = lerp(r, 218.0 * scB, sclMix);
          g = lerp(g, 245.0 * scB, sclMix);
          b = lerp(b, 255.0 * Math.min(1.0, scB * 1.08), sclMix);
          bgMul = lerp(bgMul, 0.26, sclMix);
        }
      } else {
        // ------------------------------------------------------------------
        // CURVED 3D WET ICY SCLERA, CARUNCLE & EPISCLERAL CAPILLARIES
        // ------------------------------------------------------------------
        var sclMicro = 0.92 + 0.16 * vnoise(x * 34.0 + 5.0, y * 34.0 + 9.0) + cellGrain * 0.08;
        // Brighten sclera strongly near iris so cool icy cyan-white contrasts against dark limbal ring!
        var irisProx = Math.exp(-Math.max(0.0, uIris - 1.0) * 1.45);
        var scLight = clamp(sphereLit * totalAO * sclMicro * (0.88 + 0.24 * irisProx), 0.0, 1.05);

        r = 212.0 * scLight;
        g = 242.0 * scLight;
        b = 255.0 * Math.min(1.0, scLight * 1.12);

        // Subtle branching episcleral micro-capillaries near medial/lateral corners
        var cornerDist = smoothstep(0.54, 0.94, Math.abs(x));
        if (cornerDist > 0.01) {
          var vAng = y * 17.0 + Math.sin(x * 21.0) * 1.4 + vnoise(x * 19.0, y * 19.0) * 2.3;
          var vein = Math.pow(Math.max(0.0, Math.sin(vAng * 2.5)), 15.0) * cornerDist * (0.24 + 0.44 * threat);
          r = lerp(r, 178.0 * totalAO, vein);
          g = lerp(g,  64.0 * totalAO, vein);
          b = lerp(b,  74.0 * totalAO, vein);
        }

        // Medial lacrimal caruncle shadow at inner corner
        var caruncle = smoothstep(-0.78, -0.95, x) * (1.0 - smoothstep(0.18, 0.32, Math.abs(y - 0.02)));
        if (caruncle > 0.01) {
          r = lerp(r, 112.0 * lidShadow, caruncle * 0.70);
          g = lerp(g,  58.0 * lidShadow, caruncle * 0.70);
          b = lerp(b,  66.0 * lidShadow, caruncle * 0.70);
        }
        bgMul = 0.25;
      }

      // --------------------------------------------------------------------
      // WET CORNEAL WINDOW REFLECTION (Purkinje 1st Image + Tear Meniscus)
      // --------------------------------------------------------------------
      var cx = nx - gx * 0.25;
      var cy = ny - gy * 0.21;

      // Primary upper-left studio/window catchlight perched across pupil/iris border
      var wx = (cx + 0.195) / 0.102;
      var wy = (cy + 0.138) / 0.072;
      var winDist = Math.pow(Math.abs(wx + wy * 0.16), 2.5) + Math.pow(Math.abs(wy - wx * 0.10), 2.5);
      var specCore = (1.0 - smoothstep(0.52, 1.15, winDist)) * smoothstep(0.01, 0.065, dTop);
      var haloDist2 = (cx + 0.195) * (cx + 0.195) + (cy + 0.138) * (cy + 0.138);
      var specHalo = Math.exp(-haloDist2 / 0.018) * 0.62 * smoothstep(0.005, 0.05, dTop);

      // Secondary crisp pinpoint glint at lower-right
      var s2Dist2 = (cx - 0.185) * (cx - 0.185) + (cy - 0.130) * (cy - 0.130);
      var specPin = Math.exp(-s2Dist2 / 0.0010) * 0.56 * smoothstep(0.01, 0.05, dBot);

      // Wet lower-lid tear meniscus rim highlight
      var tearRim = Math.exp(-Math.pow((dBot - 0.012) / 0.011, 2.0)) * (0.55 + 0.35 * nz) * cornerAO;

      var haloAmt = clamp(specHalo + tearRim * 0.65, 0.0, 1.0);
      r = lerp(r, 196.0, haloAmt);
      g = lerp(g, 244.0, haloAmt);
      b = lerp(b, 255.0, haloAmt);

      var coreAmt = clamp(specCore + specPin + tearRim * 0.42, 0.0, 1.0);
      r = lerp(r, 255.0, coreAmt);
      g = lerp(g, 255.0, coreAmt);
      b = lerp(b, 255.0, coreAmt);
      if (coreAmt > 0.25) bgMul = Math.max(bgMul, 0.34 * coreAmt);

      lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
      var qLum = clamp(lum + bayer * 0.085, 0.0, 0.999);
      gIdx = (qLum * DENSITY_COUNT) | 0;
      if (uIris < (pupilR / THETA_IRIS) - 0.016 && coreAmt < 0.07 && haloAmt < 0.09) {
        gIdx = 0; // Pure abyssal void inside pupil core
      }
    } else {
      // ====================================================================
      // ORBITAL ANATOMY: Sculpted Raptor Brow, Crease, Lashes & Mezzotint Skin
      // ====================================================================
      var tone = 0.0;
      var dirGlyph = -1;

      // Rich organic multi-octave skin/plumage texture + crisp per-cell mezzotint grain
      // (eliminates flat horizontal ASCII bands and matches viral reference texture!)
      var fbm = fbmOrbital(x * 22.0 + 7.4, y * 26.0 - 3.8);
      var finePore = vnoise(x * 68.0 - 11.0, y * 74.0 + 23.0);
      var fAngle = Math.atan2(y * 1.1, x * 0.95);
      var radDist = Math.sqrt(x * x + y * y * 1.2);
      var featherScales = 0.5 + 0.5 * Math.sin(radDist * 48.0 - Math.cos(fAngle * 16.0) * 1.8 + fbm * 2.5);
      var tex = clamp(fbm * 0.48 + finePore * 0.28 + featherScales * 0.24 + cellGrain * 0.22, 0.04, 1.0);

      if (y <= upperLidY) {
        // ------------------------------------------------------------------
        // UPPER EYELID MARGIN, BOLD CURVED LASHES, TARSAL FOLD & BROW RIDGE
        // ------------------------------------------------------------------
        var dUp = upperLidY - y;
        var creaseDist = (0.195 - 0.040 * xn * xn - 0.052 * threat) * (1.0 - 0.32 * blink);

        if (dUp < 0.024) {
          // Crisp dark upper eyelid lash line
          tone = 0.03 + 0.05 * tex;
        } else if (dUp < creaseDist) {
          // Bright sculpted 3D convex upper eyelid fold (tarsal plate)
          var ft = (dUp - 0.024) / Math.max(0.04, creaseDist - 0.024);
          var foldCyl = Math.pow(Math.sin(ft * Math.PI), 0.78);
          var creaseDip = smoothstep(0.76, 1.0, ft);
          tone = (0.20 + 0.58 * foldCyl) * (1.0 - 0.86 * creaseDip);
          tone *= (0.66 + 0.62 * tex);

          // Bold curved eyelashes / raptor filoplumes sweeping up across tarsal fold
          if (dUp < 0.165) {
            var lashSweep = x * 0.92;
            var lashPhase = (x + (dUp - 0.016) * lashSweep * 1.75) * 23.0;
            var lashWave = Math.pow(0.5 + 0.5 * Math.sin(lashPhase * Math.PI), 6.5);
            var lashFade = (1.0 - smoothstep(0.025, 0.16, dUp)) * (1.0 - Math.pow(Math.abs(xn), 3.2) * 0.35);
            var lashHit = lashWave * lashFade;
            if (lashHit > 0.28) {
              tone *= Math.max(0.06, 1.0 - 0.92 * lashHit);
              if (lashHit > 0.46) {
                dirGlyph = lashSweep < -0.24 ? 13 : (lashSweep > 0.24 ? 12 : 14);
              }
            }
          }
        } else {
          // Heavy overhanging Eagle Supraorbital Brow Ridge & Forehead Plumage
          var bDist = dUp - creaseDist;
          var sulcusAO = smoothstep(0.0, 0.048, bDist); // deep dark eyelid crease arch
          var browArch = Math.exp(-Math.pow((bDist - 0.13) / 0.24, 2.0));
          var topVig = 1.0 - smoothstep(0.26, 0.68, bDist) * 0.56;
          var keyLit = 0.92 - 0.16 * x;
          var plume = 0.5 + 0.5 * Math.sin((x * 36.0 - bDist * x * 38.0) + fbm * 3.4);

          tone = sulcusAO * (0.22 + 0.54 * browArch) * topVig * keyLit;
          tone = tone * (0.52 + 0.64 * tex + 0.22 * plume);
        }
      } else {
        // ------------------------------------------------------------------
        // LOWER EYELID RIM, PRETARSAL ROLL & INFRAORBITAL CHEEK PLUMAGE
        // ------------------------------------------------------------------
        var dLo = y - lowerLidY;
        var loCrease = 0.145 - 0.028 * xn * xn;

        if (dLo < 0.020) {
          tone = 0.07 + 0.09 * tex;
        } else if (dLo < loCrease) {
          var lt = (dLo - 0.020) / Math.max(0.04, loCrease - 0.020);
          var loCyl = Math.pow(Math.sin(lt * Math.PI), 0.82);
          var loGroove = smoothstep(0.74, 1.0, lt);
          tone = (0.20 + 0.48 * loCyl) * (1.0 - 0.55 * loGroove);
          tone *= (0.64 + 0.64 * tex);

          // Subtle lower lid lashes
          if (dLo < 0.085) {
            var loLash = Math.pow(0.5 + 0.5 * Math.sin((x - dLo * x * 1.35) * 27.0 * Math.PI), 8.5);
            var loHit = loLash * (1.0 - dLo / 0.085);
            if (loHit > 0.34) tone *= 0.28;
          }
        } else {
          // Sculpted cheek & vertical-diagonal raptor lore feather striae (like reference bottom!)
          var cDist = dLo - loCrease;
          var grooveRec = 0.62 + 0.38 * smoothstep(0.0, 0.055, cDist);
          var cheekLit = Math.exp(-Math.pow((cDist - 0.11) / 0.36, 2.0));
          var botVig = 1.0 - smoothstep(0.22, 0.64, cDist) * 0.60;
          var vertStriae = 0.5 + 0.5 * Math.sin(x * 58.0 + Math.sin(y * 22.0) * 1.1 + fbm * 3.2);

          tone = grooveRec * (0.20 + 0.42 * cheekLit) * botVig * (0.92 - 0.12 * x);
          tone = tone * (0.50 + 0.62 * tex + 0.28 * vertStriae);
        }
      }

      // Dramatic medial/lateral vignette framing the orbital socket
      var sideFalloff = 1.0 - Math.pow(Math.abs(x), 2.4) * 0.42;
      tone = clamp(tone * sideFalloff, 0.02, 0.96);

      // Charcoal -> Slate -> Crisp Silver-Bone RGB ramp
      var tCurve = Math.pow(tone, 0.90);
      r = lerp(8.0,  218.0, tCurve) + threat * tone * 24.0;
      g = lerp(10.0, 224.0, tCurve) - threat * tone * 7.0;
      b = lerp(15.0, 236.0, tCurve) - threat * tone * 11.0;
      bgMul = 0.12;

      lum = clamp(tone + bayer * 0.12 + cellGrain * 0.08, 0.01, 0.999);
      gIdx = dirGlyph >= 0 ? dirGlyph : Math.max(1, (lum * DENSITY_COUNT) | 0);
    }

    out[0] = clamp(Math.round(r), 0, 255);
    out[1] = clamp(Math.round(g), 0, 255);
    out[2] = clamp(Math.round(b), 0, 255);
    out[3] = clamp(Math.round(r * bgMul + 3), 0, 255);
    out[4] = clamp(Math.round(g * bgMul + 4), 0, 255);
    out[5] = clamp(Math.round(b * bgMul + 7), 0, 255);
    out[6] = gIdx;
  }

  function EagleEyeInstance(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.opts = opts || {};

    this.mode = this.opts.mode === "intercepted" ? "intercepted" : "trusted";
    this.threat = this.mode === "intercepted" ? 1.0 : 0.0;
    this.targetThreat = this.threat;

    this.pointerX = 0.0;
    this.pointerY = 0.0;
    this.hasPointer = false;

    this.sacX = 0.0;
    this.sacY = 0.0;
    this.nextSaccadeAt = 0.9;
    this.gx = 0.0;
    this.gy = 0.0;

    this.blink = 0.0;
    this.blinkPhase = -1.0;
    this.nextBlinkAt = 2.6;

    this.pupilFlash = 0.0;
    this.squint = this.threat * 0.68;

    this.cw = 7;
    this.ch = 9;
    this.cols = 128;
    this.rows = 96;
    this.lut = null;
    this.imgData = null;
    this.pixels32 = null;
    this.cellScratch = [0, 0, 0, 0, 0, 0, 0];

    this.running = false;
    this.rafId = 0;
    this.lastTime = 0;
    this.elapsed = 0;
    this.visible = true;

    this._bindEvents();
    this.resize();
  }

  EagleEyeInstance.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    var cssW = Math.max(120, Math.round(rect.width || this.opts.width || 400));
    var cssH = Math.max(120, Math.round(rect.height || this.opts.height || 400));
    var dpr = clamp(window.devicePixelRatio || 2, 1, 2);

    var targetCols = cssW >= 320 ? clamp(Math.round(cssW / 3.2), 116, 146) : clamp(Math.round(cssW / 3.0), 58, 108);
    var cw = Math.max(5, Math.round((cssW * dpr) / targetCols));
    var ch = Math.max(6, Math.round(cw * 1.26));

    var cols = Math.max(40, Math.floor((cssW * dpr) / cw));
    var rows = Math.max(32, Math.floor((cssH * dpr) / ch));
    var physW = cols * cw;
    var physH = rows * ch;

    if (this.canvas.width !== physW || this.canvas.height !== physH || this.cw !== cw || this.ch !== ch) {
      this.cw = cw;
      this.ch = ch;
      this.cols = cols;
      this.rows = rows;
      this.canvas.width = physW;
      this.canvas.height = physH;
      this.lut = buildGlyphAlphaLUT(cw, ch);
      this.imgData = this.ctx.createImageData(physW, physH);
      this.pixels32 = new Uint32Array(this.imgData.data.buffer);
    }
  };

  EagleEyeInstance.prototype.setMode = function (mode, immediate) {
    var nextAlert = mode === "intercepted" || mode === "alert" || mode === true;
    var nextTarget = nextAlert ? 1.0 : 0.0;
    this.targetThreat = nextTarget;
    if (immediate) {
      this.threat = nextTarget;
      this.squint = nextTarget * 0.68;
      this.renderFrame(0.0);
      return;
    }
    this.pupilFlash = nextAlert ? 0.085 : -0.03;
    if (nextAlert) {
      this.sacX = 0.0;
      this.sacY = 0.0;
    }
    this.renderFrame(0.016);
  };

  EagleEyeInstance.prototype.setPointer = function (nx, ny) {
    this.pointerX = clamp(nx, -1.0, 1.0);
    this.pointerY = clamp(ny, -1.0, 1.0);
    this.hasPointer = true;
  };

  EagleEyeInstance.prototype.triggerBlink = function () {
    if (this.blinkPhase < 0.0) {
      this.blinkPhase = 0.0;
    }
  };

  EagleEyeInstance.prototype._bindEvents = function () {
    var self = this;
    var trackTarget = this.opts.trackWindow !== false ? window : this.canvas;

    trackTarget.addEventListener("pointermove", function (e) {
      var rect = self.canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      var cx = rect.left + rect.width * 0.5;
      var cy = rect.top + rect.height * 0.5;
      var scaleX = Math.max(rect.width * 0.95, 260);
      var scaleY = Math.max(rect.height * 0.95, 260);
      self.pointerX = clamp((e.clientX - cx) / scaleX, -1.0, 1.0);
      self.pointerY = clamp((e.clientY - cy) / scaleY, -1.0, 1.0);
      self.hasPointer = true;
    }, { passive: true });

    this.canvas.addEventListener("click", function () {
      self.triggerBlink();
      self.pupilFlash = 0.06;
    });

    window.addEventListener("resize", function () {
      self.resize();
      self.renderFrame(0.0);
    }, { passive: true });

    if (typeof IntersectionObserver !== "undefined") {
      var io = new IntersectionObserver(function (entries) {
        if (entries && entries[0]) {
          self.visible = entries[0].isIntersecting;
        }
      }, { threshold: 0.02 });
      io.observe(this.canvas);
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        self.lut = buildGlyphAlphaLUT(self.cw, self.ch);
        self.renderFrame(0.0);
      });
    }
  };

  EagleEyeInstance.prototype.renderFrame = function (dt) {
    if (!this.lut || !this.pixels32) return;

    this.elapsed += dt;
    var kSmooth = dt > 0 ? (1.0 - Math.exp(-dt * 11.0)) : 1.0;
    this.threat = lerp(this.threat, this.targetThreat, dt > 0 ? clamp(dt * 9.5, 0.0, 1.0) : 1.0);
    this.pupilFlash *= Math.exp(-dt * 5.5);

    if (dt > 0 && this.elapsed >= this.nextSaccadeAt) {
      if (this.threat > 0.5) {
        this.sacX = (Math.random() - 0.5) * 0.045;
        this.sacY = (Math.random() - 0.5) * 0.032;
        this.nextSaccadeAt = this.elapsed + 0.35 + Math.random() * 0.55;
      } else {
        var snapCenter = Math.random() < 0.40;
        this.sacX = snapCenter ? 0.0 : (Math.random() - 0.5) * 0.28;
        this.sacY = snapCenter ? 0.0 : (Math.random() - 0.5) * 0.16;
        this.nextSaccadeAt = this.elapsed + 0.90 + Math.random() * 1.65;
      }
    }

    if (dt > 0 && this.elapsed >= this.nextBlinkAt && this.blinkPhase < 0.0) {
      this.blinkPhase = 0.0;
      this.nextBlinkAt = this.elapsed + 2.9 + Math.random() * 3.4;
    }
    if (this.blinkPhase >= 0.0) {
      this.blinkPhase += dt / 0.19;
      if (this.blinkPhase >= 1.0) {
        this.blinkPhase = -1.0;
        this.blink = 0.0;
      } else if (this.blinkPhase < 0.34) {
        var bt = this.blinkPhase / 0.34;
        this.blink = bt * bt;
      } else {
        var bo = (this.blinkPhase - 0.34) / 0.66;
        this.blink = 1.0 - bo * (2.0 - bo);
      }
    }

    var targetGx = (this.hasPointer ? this.pointerX * 0.42 : 0.0) + this.sacX;
    var targetGy = (this.hasPointer ? this.pointerY * 0.28 : 0.0) + this.sacY;
    this.gx = lerp(this.gx, targetGx, clamp(kSmooth * 1.35, 0.0, 1.0));
    this.gy = lerp(this.gy, targetGy, clamp(kSmooth * 1.35, 0.0, 1.0));

    var focusMag = Math.sqrt(this.gx * this.gx + this.gy * this.gy);
    var targetSquint = clamp(this.threat * 0.68 + focusMag * 0.16, 0.0, 0.88);
    this.squint = lerp(this.squint, targetSquint, dt > 0 ? clamp(dt * 8.0, 0.0, 1.0) : 1.0);

    var hippus = Math.sin(this.elapsed * 2.3) * 0.006 + Math.cos(this.elapsed * 3.7) * 0.004;
    var basePupil = lerp(0.192, 0.138, this.threat) + hippus + this.pupilFlash - focusMag * 0.015;
    var pupilRadius = clamp(basePupil, 0.110, 0.265);

    var cols = this.cols;
    var rows = this.rows;
    var cw = this.cw;
    var ch = this.ch;
    var physW = cols * cw;
    var physH = rows * ch;
    var aspect = physW / physH;
    var scaleX = aspect >= 1.0 ? aspect : 1.0;
    var scaleY = aspect < 1.0 ? (1.0 / aspect) : 1.0;

    var lut = this.lut;
    var pixels32 = this.pixels32;
    var scratch = this.cellScratch;
    var glyphSpan = cw * ch;

    var shadeState = {
      threat: this.threat,
      blink: this.blink,
      squint: this.squint,
      gx: this.gx,
      gy: this.gy,
      pupilRadius: pupilRadius
    };

    for (var row = 0; row < rows; row++) {
      var v = (((row + 0.5) / rows) * 2.0 - 1.0) * scaleY;
      var dstRowBase = row * ch * physW;
      for (var col = 0; col < cols; col++) {
        var u = (((col + 0.5) / cols) * 2.0 - 1.0) * scaleX;
        shadeEagleEyeCell(u, v, col, row, shadeState, scratch);

        var fgR = scratch[0], fgG = scratch[1], fgB = scratch[2];
        var bgR = scratch[3], bgG = scratch[4], bgB = scratch[5];
        var gIdx = scratch[6];

        var bg32 = packRGBA(bgR, bgG, bgB);
        if (gIdx === 0) {
          for (var py0 = 0; py0 < ch; py0++) {
            var pOff0 = dstRowBase + py0 * physW + col * cw;
            for (var px0 = 0; px0 < cw; px0++) {
              pixels32[pOff0 + px0] = bg32;
            }
          }
          continue;
        }

        var fg32 = packRGBA(fgR, fgG, fgB);
        var gBase = gIdx * glyphSpan;
        var dR = fgR - bgR, dG = fgG - bgG, dB = fgB - bgB;

        for (var py = 0; py < ch; py++) {
          var pOff = dstRowBase + py * physW + col * cw;
          var lOff = gBase + py * cw;
          for (var px = 0; px < cw; px++) {
            var a = lut[lOff + px];
            if (a === 0) {
              pixels32[pOff + px] = bg32;
            } else if (a >= 250) {
              pixels32[pOff + px] = fg32;
            } else {
              var rr = bgR + ((dR * a) >> 8);
              var gg = bgG + ((dG * a) >> 8);
              var bb = bgB + ((dB * a) >> 8);
              pixels32[pOff + px] = packRGBA(rr, gg, bb);
            }
          }
        }
      }
    }

    this.ctx.putImageData(this.imgData, 0, 0);
  };

  EagleEyeInstance.prototype.start = function () {
    if (this.running) return;
    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.renderFrame(0.0);
    if (reduceMotion) return;

    this.running = true;
    this.lastTime = performance.now();
    var self = this;

    function loop(now) {
      if (!self.running) return;
      var dt = clamp((now - self.lastTime) * 0.001, 0.001, 0.05);
      self.lastTime = now;
      if (self.visible && !document.hidden) {
        self.renderFrame(dt);
      }
      self.rafId = requestAnimationFrame(loop);
    }
    this.rafId = requestAnimationFrame(loop);
  };

  EagleEyeInstance.prototype.stop = function () {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  };

  function mount(target, opts) {
    var el = typeof target === "string" ? document.querySelector(target) : target;
    if (!el) return null;
    var canvas = el;
    if (el.tagName !== "CANVAS") {
      canvas = document.createElement("canvas");
      canvas.className = "eagle-eye-ultra-canvas";
      canvas.setAttribute("aria-hidden", "true");
      el.innerHTML = "";
      el.appendChild(canvas);
    }
    var inst = new EagleEyeInstance(canvas, opts);
    inst.start();
    return inst;
  }

  function autoInit() {
    var nodes = document.querySelectorAll("[data-eagle-eye-ultra]");
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.__eagleEyeUltra) continue;
      var mode = node.getAttribute("data-mode") || "trusted";
      node.__eagleEyeUltra = mount(node, { mode: mode });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", autoInit);
  } else {
    autoInit();
  }

  root.EagleEyeUltra = {
    mount: mount,
    shadeCell: shadeEagleEyeCell,
    GLYPHS: GLYPHS
  };
})(window);
