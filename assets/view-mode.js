/* sh. industries · Global Dual-Mode Controller ("Everyday View" <-> "Recruiter / Tech Spec")
 * Supports ?view=recruiter | ?mode=tech | ?view=plain, session persistence across pages,
 * and strict CSP (zero inline scripts or inline style attributes). */
(function () {
  'use strict';

  var STORAGE_KEY = 'sh_view_mode';

  function readInitialMode() {
    try {
      var params = new URLSearchParams(window.location.search || '');
      var q = (params.get('view') || params.get('mode') || '').toLowerCase();
      if (q === 'recruiter' || q === 'tech' || q === 'engineer' || q === 'spec') {
        try { sessionStorage.setItem(STORAGE_KEY, 'tech'); } catch (e) {}
        return 'tech';
      }
      if (q === 'plain' || q === 'everyday' || q === 'human') {
        try { sessionStorage.setItem(STORAGE_KEY, 'plain'); } catch (e) {}
        return 'plain';
      }
      var saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved === 'tech' || saved === 'plain') return saved;
    } catch (e) {}
    return 'plain';
  }

  function applyMode(mode, opts) {
    var isTech = mode === 'tech';
    var options = opts || {};
    document.documentElement.classList.toggle('tech-mode', isTech);
    if (document.body) {
      document.body.classList.toggle('tech-mode', isTech);
    }

    try {
      sessionStorage.setItem(STORAGE_KEY, isTech ? 'tech' : 'plain');
    } catch (e) {}

    if (options.syncUrl) {
      try {
        var url = new URL(window.location.href);
        if (isTech) {
          url.searchParams.set('view', 'recruiter');
          url.searchParams.delete('mode');
        } else {
          url.searchParams.delete('view');
          url.searchParams.delete('mode');
        }
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch (e) {}
    }

    var buttons = document.querySelectorAll('[data-set-mode]');
    buttons.forEach(function (btn) {
      var target = btn.getAttribute('data-set-mode');
      if (btn.hasAttribute('aria-pressed')) {
        btn.setAttribute('aria-pressed', (target === (isTech ? 'tech' : 'plain')) ? 'true' : 'false');
      }
    });

    var drawers = document.querySelectorAll('details.vm-drawer[data-auto-tech]');
    drawers.forEach(function (d) {
      d.open = isTech;
    });

    // Update studio console tab badge if present on homepage
    var activeTab = document.querySelector('.st-tab[aria-selected="true"]');
    var badge = document.getElementById('st-con-badge');
    if (activeTab && badge) {
      var label = isTech
        ? (activeTab.getAttribute('data-badge-tech') || activeTab.getAttribute('data-badge'))
        : (activeTab.getAttribute('data-badge-plain') || activeTab.getAttribute('data-badge'));
      if (label) badge.textContent = label;
    }
  }

  // Apply on html element immediately if loaded synchronously, and bind controls on DOMContentLoaded
  var initial = readInitialMode();
  document.documentElement.classList.toggle('tech-mode', initial === 'tech');

  function bindControls() {
    applyMode(readInitialMode(), { syncUrl: false });

    document.addEventListener('click', function (e) {
      var trigger = e.target && e.target.closest ? e.target.closest('[data-set-mode]') : null;
      if (!trigger) return;
      var next = trigger.getAttribute('data-set-mode') === 'tech' ? 'tech' : 'plain';
      applyMode(next, { syncUrl: true });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindControls);
  } else {
    bindControls();
  }
})();
