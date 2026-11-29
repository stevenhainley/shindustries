/* Interactive All-Seeing ASCII Eagle Eye + Safe-Test Wi-Fi Trust Score Replay (strict CSP). */
(function () {
  'use strict';

  var eyeEl = document.getElementById('ascii-eye');
  var scoreEl = document.getElementById('fe-score');
  var verdictEl = document.getElementById('fe-verdict');
  var receiptEl = document.getElementById('fe-receipt');
  var btnSim = document.getElementById('btn-sim');
  var btnClean = document.getElementById('btn-clean');
  var btnCopy = document.getElementById('btn-copy');
  var stageEl = document.getElementById('eagle-stage');

  var cRoute = document.getElementById('c-route');
  var cDns = document.getElementById('c-dns');
  var cV6 = document.getElementById('c-v6');
  var cNic = document.getElementById('c-nic');
  var cFoot = document.getElementById('c-foot');

  var mode = 'trusted';
  var gx = 0;
  var gy = 0;
  var blinkTicks = 0;

  function buildEagleArt(px, py, blink, hostile) {
    var ox = Math.max(-2, Math.min(2, Math.round(px * 2)));
    var oy = Math.max(-1, Math.min(1, Math.round(py)));
    var pupil = hostile ? '(@)' : '(o)';
    var ringTop = blink ? '  -------  ' : ' .-------. ';
    var ringMid = blink
      ? '=====-====='
      : ('|' + ' '.repeat(2 + ox) + pupil + ' '.repeat(2 - ox) + '|');
    var ringBot = blink ? '  -------  ' : " '-------' ";
    if (oy < 0 && !blink) {
      ringTop = ' .' + ' '.repeat(2 + ox) + pupil + ' '.repeat(2 - ox) + '. ';
      ringMid = '|   sh.   |';
    } else if (oy > 0 && !blink) {
      ringMid = '|   sh.   |';
      ringBot = " '" + ' '.repeat(2 + ox) + pupil + ' '.repeat(2 - ox) + "' ";
    }

    var lines = [
      '                  .:::::::::::.                  ',
      '             .::#################::.             ',
      '          .:#########################:..         ',
      '        .##########/:.     .:\\###########.       ',
      '      .#########/.  ' + '<span class="iris">' + ringTop + '</span>' + '  .\\########.     ',
      '    .##########|    ' + '<span class="iris">' + ringMid + '</span>' + '    |#########    ',
      '   .###########\\.   ' + '<span class="iris">' + ringBot + '</span>' + '   ./#########.   ',
      '  .#####/..:\\####\\:.         .:/#############.  ',
      ' .####/      .\\###############################.  ',
      ' ####/   ..::::\\##############################   ',
      ' \\###\\.:########\\############################/   ',
      '  \\##############\\##########################/    ',
      '        `""#######\\########################/     ',
      '               `###\\######################/      ',
      '                 \\##\\####################/       ',
      '                  \\#####################/        ',
      '                   `""""""#############"         '
    ];
    return lines.join('\n');
  }

  function renderEye() {
    if (!eyeEl) return;
    var blink = blinkTicks > 0;
    eyeEl.innerHTML = buildEagleArt(gx, gy, blink, mode === 'intercepted');
  }

  function setState(next) {
    mode = next;
    var bad = mode === 'intercepted';
    document.body.classList.toggle('intercepted', bad);
    if (btnSim) btnSim.classList.toggle('sim-active', bad);

    if (!bad) {
      scoreEl.innerHTML = '98 <span class="dot-sep">·</span> TRUSTED';
      verdictEl.textContent = 'Local UDP :53 DNS, Quad9 & Cloudflare DoH, TLS X.509 SPKI pins, and kernel routes all agree.';
      cRoute.textContent = 'CLEAN /0'; cRoute.className = '';
      cDns.textContent = 'DOH MATCH'; cDns.className = '';
      cV6.textContent = 'RA QUIET'; cV6.className = '';
      cNic.textContent = 'VERIFIED'; cNic.className = '';
      cFoot.textContent = '0 lies caught · Guard Link: DuckyGuard active';
      receiptEl.innerHTML =
        '<li><b>[PASS]</b> TunnelVision (CVE-2024-3661): No DHCP Option 121 /1 split-routes overriding utun VPN</li>' +
        '<li><b>[PASS]</b> Split-Truth DNS &amp; TLS: Router UDP :53 matches Quad9/Cloudflare DoH &amp; direct X.509 SPKI</li>' +
        '<li><b>[PASS]</b> IPv6 SLAAC / mitm6: Zero rogue ICMPv6 Type 134 RDNSS advertisements</li>' +
        '<li><b>[PASS]</b> USB-C NIC &amp; ARP Passport: Gateway 192.168.68.1 matches pinned hardware OUI</li>';
    } else {
      scoreEl.innerHTML = '12 <span class="dot-sep">·</span> INTERCEPTED';
      verdictEl.textContent = 'DHCP Option 121 injected narrow route 0.0.0.0/1 via 192.168.42.207 to decloak VPN traffic while rogue IPv6 RDNSS and DNS spoofing fired.';
      cRoute.textContent = 'HIJACK /1'; cRoute.className = 'bad';
      cDns.textContent = 'BOGON IP'; cDns.className = 'bad';
      cV6.textContent = 'ROGUE RDNSS'; cV6.className = 'bad';
      cNic.textContent = 'WPAD + ARP'; cNic.className = 'bad';
      cFoot.textContent = '7 hostile frames replayed (hostile_hotel_mitm.pcap)';
      receiptEl.innerHTML =
        '<li><b class="bad">[-35]</b> TunnelVision (CVE-2024-3661): DHCP Option 121 pushed 0.0.0.0/1 + 128.0.0.0/1 bypassing utun4 VPN</li>' +
        '<li><b class="bad">[-25]</b> Split-Truth DNS Lie: Local DNS answered 192.168.42.207 for apple.com vs DoH 17.253.144.10</li>' +
        '<li><b class="bad">[-15]</b> mitm6 Takeover: ICMPv6 Type 134 RA injected rogue IPv6 RDNSS fe80::dead:beef</li>' +
        '<li><b class="bad">[-13]</b> Evil Dock / ARP Flip: Gateway MAC flipped to Hak5 OUI + DHCP Option 252 WPAD proxy pushed</li>';
    }
    renderEye();
  }

  if (stageEl) {
    stageEl.addEventListener('pointermove', function (e) {
      var r = stageEl.getBoundingClientRect();
      gx = ((e.clientX - r.left) / r.width) * 2 - 1;
      gy = ((e.clientY - r.top) / r.height) * 2 - 1;
      renderEye();
    });
    stageEl.addEventListener('pointerleave', function () {
      gx = 0; gy = 0; renderEye();
    });
  }

  if (btnSim) btnSim.addEventListener('click', function () { setState('intercepted'); });
  if (btnClean) btnClean.addEventListener('click', function () { setState('trusted'); });

  if (btnCopy) {
    btnCopy.addEventListener('click', function () {
      var cmd = 'brew tap stevenhainley/tap && brew install stevenhainley/tap/frameeagle';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(cmd).then(function () {
          btnCopy.textContent = 'Copied';
          setTimeout(function () { btnCopy.textContent = 'Copy'; }, 1600);
        });
      }
    });
  }

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    setInterval(function () {
      if (Math.random() < 0.22) {
        blinkTicks = 1;
        renderEye();
        setTimeout(function () { blinkTicks = 0; renderEye(); }, 130);
      }
    }, 1400);
  }

  setState('trusted');
})();
