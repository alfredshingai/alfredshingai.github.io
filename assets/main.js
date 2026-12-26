/* Alfred Shingai — shared page behaviour (every page). No library needed.
   Homepage-only extras (the particle scene, GSAP choreography) are separate files. */
(function () {
  'use strict';
  var doc = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var store = {
    get: function (key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set: function (key, value) { try { localStorage.setItem(key, value); } catch (e) { /* private mode */ } }
  };

  /* Footer build stamp (document.lastModified → built YYYY-MM-DD) */
  (function () {
    var el = document.getElementById('built');
    if (!el) return;
    var d = new Date(document.lastModified);
    if (!isNaN(d.getTime())) el.textContent = d.toISOString().slice(0, 10);
  })();

  /* Theme. The class is set before paint by the inline <head> snippet; this draws the
     icon and, where the browser has them, turns the switch into a circular wipe. */
  (function () {
    var toggle = document.getElementById('theme-toggle');
    if (!toggle) return;
    var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true">';
    var SUN = ICON + '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    var MOON = ICON + '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    var meta = document.querySelector('meta[name="theme-color"]');
    function sync() {
      var light = doc.classList.contains('light-mode');
      toggle.innerHTML = light ? MOON : SUN;
      toggle.setAttribute('aria-label', light ? 'Switch to the dark theme' : 'Switch to the light theme');
      if (meta) meta.content = light ? '#f5f0e6' : '#070d19';
    }
    sync();
    toggle.addEventListener('click', function (e) {
      var light = !doc.classList.contains('light-mode');
      var apply = function () {
        doc.classList.toggle('light-mode', light);
        store.set('theme', light ? 'light' : 'dark');
        sync();
      };
      if (!doc.startViewTransition || reduce.matches) { apply(); return; }
      // a keyboard "click" has no coordinates: start from the button's centre
      var box = toggle.getBoundingClientRect();
      var x = e.clientX || box.left + box.width / 2;
      var y = e.clientY || box.top + box.height / 2;
      var radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      doc.startViewTransition(apply).ready.then(function () {
        doc.animate(
          { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
          { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
        );
      });
    });
  })();

  /* Mobile menu */
  (function () {
    var burger = document.getElementById('nav-burger');
    var navLinks = document.getElementById('nav-links');
    if (!burger || !navLinks) return;
    function setOpen(open) {
      navLinks.classList.toggle('open', open);
      burger.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
    burger.addEventListener('click', function () { setOpen(!navLinks.classList.contains('open')); });
    navLinks.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
  })();

  /* Scroll progress */
  (function () {
    var progress = document.getElementById('scroll-progress');
    if (!progress) return;
    var queued = false;
    function paint() {
      queued = false;
      var max = doc.scrollHeight - doc.clientHeight;
      progress.style.width = (max > 0 ? Math.min(100, doc.scrollTop / max * 100) : 0) + '%';
    }
    window.addEventListener('scroll', function () {
      if (!queued) { queued = true; requestAnimationFrame(paint); }
    }, { passive: true });
    paint();
  })();

  /* Reveal on scroll: a short rise, neighbours 70ms apart */
  (function () {
    var items = document.querySelectorAll('.reveal');
    if (!items.length || !('IntersectionObserver' in window)) return;
    var show = function (el) { el.classList.add('visible'); };
    var order = new Map();
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        obs.unobserve(entry.target);
        var index = order.get(entry.target) || 0;
        setTimeout(function () { show(entry.target); }, Math.min(index, 6) * 70);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    document.querySelectorAll('.ledger, .timeline, .facts').forEach(function (group) {
      group.querySelectorAll(':scope > .reveal').forEach(function (el, i) { order.set(el, i); });
    });
    items.forEach(function (el) { obs.observe(el); });
  })();

  /* Scrollspy (home only, no-ops elsewhere) */
  (function () {
    var sections = document.querySelectorAll('main section[id]');
    var navItems = document.querySelectorAll('.nav-links a[data-nav]');
    if (!sections.length || !navItems.length || !('IntersectionObserver' in window)) return;
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navItems.forEach(function (a) { a.classList.remove('active'); });
        var target = document.querySelector('.nav-links a[data-nav="' + entry.target.id + '"]');
        if (target) target.classList.add('active');
      });
    }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
    sections.forEach(function (s) { spy.observe(s); });
  })();

  /* Pointer label: names the action on the few elements that carry data-cursor.
     The pointer itself always stays. Touch, keyboard and reduced motion see none. */
  (function () {
    if (!window.matchMedia('(pointer: fine)').matches || reduce.matches) return;
    var label = document.createElement('div');
    label.className = 'cursor-label';
    label.setAttribute('aria-hidden', 'true');
    document.body.appendChild(label);
    var x = -100, y = -100, tx = -100, ty = -100, raf = 0, on = false;
    function follow() {
      raf = 0;
      x += (tx - x) * 0.3;
      y += (ty - y) * 0.3;
      label.style.transform = 'translate3d(' + (x + 18) + 'px,' + (y + 20) + 'px,0)';
      if (on && (Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5)) raf = requestAnimationFrame(follow);
    }
    document.addEventListener('pointerover', function (e) {
      var target = e.target.closest('[data-cursor]');
      if (target) {
        label.textContent = target.getAttribute('data-cursor');
        label.classList.add('on');
        on = true;
        if (!raf) raf = requestAnimationFrame(follow);
      } else if (on) {
        on = false;
        label.classList.remove('on');
      }
    });
    document.addEventListener('pointermove', function (e) {
      tx = e.clientX; ty = e.clientY;
      if (on && !raf) raf = requestAnimationFrame(follow);
    }, { passive: true });
  })();

  /* Harare clock (CAT, UTC+2 all year) */
  (function () {
    var el = document.getElementById('harare-time');
    if (!el) return;
    function tick() {
      var now = new Date(Date.now() + (new Date().getTimezoneOffset() + 120) * 60000);
      el.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      el.setAttribute('datetime', now.toISOString());
    }
    tick();
    setInterval(tick, 15000);
  })();

  /* Copy buttons: confirm only a copy that really happened */
  (function () {
    document.querySelectorAll('[data-copy]').forEach(function (button) {
      var text = button.getAttribute('data-copy');
      var label = button.textContent;
      function done(ok) {
        button.textContent = ok ? 'copied' : 'copy failed';
        button.classList.toggle('done', ok);
        setTimeout(function () { button.textContent = label; button.classList.remove('done'); }, 1800);
      }
      button.addEventListener('click', function () {
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
          return;
        }
        // plain http preview: fall back to a temporary selection
        var area = document.createElement('textarea');
        var ok = false;
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        area.remove();
        done(ok);
      });
    });
  })();

  /* Terminal: "/" opens it on the keyboard, the nav button on touch */
  (function () {
    var dialog = document.getElementById('term');
    var opener = document.getElementById('nav-term');
    if (!dialog || !dialog.showModal || !opener) return;
    var log = dialog.querySelector('[data-term-log]');
    var form = dialog.querySelector('[data-term-form]');
    var input = form.querySelector('input');
    var close = dialog.querySelector('[data-term-close]');
    var history = [], at = 0, greeted = false;
    function print(text, cls) {
      var p = document.createElement('p');
      p.className = cls || 'out';
      p.textContent = text;
      log.appendChild(p);
      log.scrollTop = log.scrollHeight;
    }
    function visit(id) {
      var el = document.querySelector(id);
      if (!el) return 'nothing here called ' + id;
      dialog.close();
      el.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
      return 'going to ' + id.slice(1);
    }
    var commands = {
      help: 'commands: work · job · writing · contact · cv · theme · whoami · clear',
      whoami: 'alfred shingai: data analyst & software developer, harare, zw',
      work: function () { return visit('#work'); },
      job: function () { return visit('#job'); },
      contact: function () { return visit('#contact'); },
      writing: 'essays live on substack: https://alfredshingai.substack.com',
      cv: function () { window.open('assets/cv/alfred-shingai-resume.pdf', '_blank', 'noopener'); return 'opening the cv (pdf)'; },
      theme: function () {
        var toggle = document.getElementById('theme-toggle');
        if (toggle) toggle.click();
        return doc.classList.contains('light-mode') ? 'light theme' : 'dark theme';
      },
      clear: function () { log.innerHTML = ''; greeted = false; return ''; }
    };
    function run(raw) {
      var name = raw.trim().toLowerCase().split(/\s+/)[0];
      if (!name) return;
      print('$ ' + raw, 'in');
      var command = commands[name];
      if (!command) { print('unknown command: ' + name + '. try "help"', 'err'); return; }
      var out = typeof command === 'function' ? command(raw) : command;
      if (out) print(out);
    }
    function open() {
      if (dialog.open) { input.focus(); return; }
      dialog.showModal();
      if (!greeted) { greeted = true; print('type "help" to see what this does'); }
      input.focus();
    }
    opener.addEventListener('click', open);
    close.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('close', function () { opener.focus(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var raw = input.value;
      if (raw.trim()) { history.push(raw); at = history.length; }
      input.value = '';
      run(raw);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') { e.preventDefault(); if (at > 0) input.value = history[--at]; }
      if (e.key === 'ArrowDown') { e.preventDefault(); input.value = at < history.length - 1 ? history[++at] : (at = history.length, ''); }
      if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); commands.clear(); }
    });
    document.addEventListener('keydown', function (e) {
      var typing = false;
      if (doc.activeElement) typing = /^(INPUT|TEXTAREA|SELECT)$/.test(doc.activeElement.tagName) || doc.activeElement.isContentEditable;
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); open(); }
    });
  })();
})();
