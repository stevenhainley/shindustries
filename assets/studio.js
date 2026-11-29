/* sh. industries studio homepage interactive console & brew copy bar (strict CSP). */
(function(){
  'use strict';

  var hdr = document.getElementById('hdr');
  if (hdr) {
    var onScroll = function(){ hdr.classList.toggle('on', window.scrollY > 8); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  var tabs = document.querySelectorAll('.st-tab');
  var panes = document.querySelectorAll('.st-pane');
  var badge = document.getElementById('st-con-badge');
  tabs.forEach(function(tab){
    tab.addEventListener('click', function(){
      var id = tab.getAttribute('data-target');
      var isTech = document.documentElement.classList.contains('tech-mode');
      var label = isTech
        ? (tab.getAttribute('data-badge-tech') || tab.getAttribute('data-badge') || '')
        : (tab.getAttribute('data-badge-plain') || tab.getAttribute('data-badge') || '');
      tabs.forEach(function(t){ t.setAttribute('aria-selected', t === tab ? 'true' : 'false'); });
      panes.forEach(function(p){ p.hidden = p.id !== id; });
      if (badge) badge.textContent = label;
    });
  });

  var brewBtn = document.getElementById('st-brew-copy');
  var brewCmd = document.getElementById('st-brew-cmd');
  if (brewBtn && brewCmd) {
    brewBtn.addEventListener('click', function(){
      var text = brewCmd.textContent || 'brew tap stevenhainley/tap && brew install --cask duckyguard && brew install frameeagle';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function(){
          brewBtn.textContent = 'Copied';
          brewBtn.classList.add('copied');
          setTimeout(function(){
            brewBtn.textContent = 'Copy';
            brewBtn.classList.remove('copied');
          }, 1800);
        });
      }
    });
  }
})();
