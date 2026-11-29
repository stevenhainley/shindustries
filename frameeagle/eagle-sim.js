/* Interactive 60fps 3D Raymarched ASCII Eagle Eye + Safe-Test Wi-Fi Trust Score Replay (strict CSP). */
(function () {
  "use strict";

  var canvasEl = document.getElementById("eagle-eye-canvas");
  var scoreEl = document.getElementById("fe-score");
  var verdictEl = document.getElementById("fe-verdict");
  var receiptEl = document.getElementById("fe-receipt");
  var btnSim = document.getElementById("btn-sim");
  var btnClean = document.getElementById("btn-clean");
  var btnCopy = document.getElementById("btn-copy");

  var cRoute = document.getElementById("c-route");
  var cDns = document.getElementById("c-dns");
  var cV6 = document.getElementById("c-v6");
  var cNic = document.getElementById("c-nic");
  var cFoot = document.getElementById("c-foot");

  var params = new URLSearchParams(window.location.search || "");
  var startHostile = params.get("mode") === "intercepted" || params.get("sim") === "1";

  var eyeEngine = null;
  if (canvasEl && window.EagleEyeUltra) {
    eyeEngine = window.EagleEyeUltra.mount(canvasEl, {
      mode: startHostile ? "intercepted" : "trusted",
      trackWindow: true
    });
  }

  function setState(next, immediate) {
    var bad = next === "intercepted";
    document.body.classList.toggle("intercepted", bad);
    if (btnSim) btnSim.classList.toggle("sim-active", bad);
    if (eyeEngine) eyeEngine.setMode(bad ? "intercepted" : "trusted", !!immediate);

    if (!bad) {
      scoreEl.innerHTML = '98 <span class="dot-sep">&middot;</span> TRUSTED';
      verdictEl.textContent = "Local UDP :53 DNS, Quad9 & Cloudflare DoH, TLS X.509 SPKI pins, and kernel routes all agree.";
      cRoute.textContent = "CLEAN /0"; cRoute.className = "";
      cDns.textContent = "DOH MATCH"; cDns.className = "";
      cV6.textContent = "RA QUIET"; cV6.className = "";
      cNic.textContent = "VERIFIED"; cNic.className = "";
      cFoot.textContent = "0 lies · DuckyGuard linked";
      receiptEl.innerHTML =
        "<li><b>[PASS]</b> TunnelVision (CVE-2024-3661): No DHCP Option 121 /1 split-routes overriding utun VPN</li>" +
        "<li><b>[PASS]</b> Split-Truth DNS &amp; TLS: Router UDP :53 matches Quad9/Cloudflare DoH &amp; direct X.509 SPKI</li>" +
        "<li><b>[PASS]</b> IPv6 SLAAC / mitm6: Zero rogue ICMPv6 Type 134 RDNSS advertisements</li>" +
        "<li><b>[PASS]</b> USB-C NIC &amp; ARP Passport: Gateway 192.168.68.1 matches pinned hardware OUI</li>";
    } else {
      scoreEl.innerHTML = '12 <span class="dot-sep">&middot;</span> INTERCEPTED';
      verdictEl.textContent = "DHCP Option 121 injected narrow route 0.0.0.0/1 via 192.168.42.207 to decloak VPN traffic while rogue IPv6 RDNSS and DNS spoofing fired.";
      cRoute.textContent = "HIJACK /1"; cRoute.className = "bad";
      cDns.textContent = "BOGON IP"; cDns.className = "bad";
      cV6.textContent = "ROGUE RDNSS"; cV6.className = "bad";
      cNic.textContent = "WPAD + ARP"; cNic.className = "bad";
      cFoot.textContent = "7 hostile frames · PCAP replay";
      receiptEl.innerHTML =
        '<li><b class="bad">[-35]</b> TunnelVision (CVE-2024-3661): DHCP Option 121 pushed 0.0.0.0/1 + 128.0.0.0/1 bypassing utun4 VPN</li>' +
        '<li><b class="bad">[-25]</b> Split-Truth DNS Lie: Local DNS answered 192.168.42.207 for apple.com vs DoH 17.253.144.10</li>' +
        '<li><b class="bad">[-15]</b> mitm6 Takeover: ICMPv6 Type 134 RA injected rogue IPv6 RDNSS fe80::dead:beef</li>' +
        '<li><b class="bad">[-13]</b> Evil Dock / ARP Flip: Gateway MAC flipped to Hak5 OUI + DHCP Option 252 WPAD proxy pushed</li>';
    }
  }

  if (btnSim) btnSim.addEventListener("click", function () { setState("intercepted", false); });
  if (btnClean) btnClean.addEventListener("click", function () { setState("trusted", false); });

  if (btnCopy) {
    btnCopy.addEventListener("click", function () {
      var cmd = "brew tap stevenhainley/tap && brew install stevenhainley/tap/frameeagle";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(cmd).then(function () {
          btnCopy.textContent = "Copied";
          setTimeout(function () { btnCopy.textContent = "Copy"; }, 1600);
        });
      }
    });
  }

  setState(startHostile ? "intercepted" : "trusted", true);
})();
