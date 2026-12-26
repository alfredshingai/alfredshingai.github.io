/* Alfred Shingai — homepage choreography (GSAP + ScrollTrigger).
   The scene in the hero is the page's one big moment; everything here is the quiet
   floor around it. Loaded after the two vendor files: if either is missing, or the
   visitor prefers reduced motion, nothing runs and the page rests complete. */
(function () {
  'use strict';
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  var mm = gsap.matchMedia();
  mm.add({ desktop: '(min-width: 961px)', fine: '(pointer: fine)', reduce: '(prefers-reduced-motion: reduce)' }, function (ctx) {
    var c = ctx.conditions;
    if (c.reduce) return;

    /* Figures count up once, on entry. Only plain counts carry data-count; never a year or a price. */
    document.querySelectorAll('[data-count]').forEach(function (el) {
      var end = parseFloat(el.getAttribute('data-count'));
      var obj = { v: 0 };
      gsap.to(obj, {
        v: end, duration: 1.4, ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        onUpdate: function () { el.textContent = String(Math.round(obj.v)); }
      });
    });

    /* The story's line draws itself as the timeline is read */
    var timeline = document.querySelector('[data-timeline]');
    if (timeline) {
      gsap.fromTo(timeline, { '--tl': 0 }, {
        '--tl': 1, ease: 'none',
        scrollTrigger: { trigger: timeline, start: 'top 78%', end: 'bottom 60%', scrub: 0.6 }
      });
    }

    if (c.fine) pixelRows();
    if (c.desktop) galleryPan();

    /* Small squares pop off a ledger row under the pointer and fade */
    function pixelRows() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var color = getComputedStyle(document.documentElement).getPropertyValue('--signal').trim();
      document.querySelectorAll('[data-pixel-row]').forEach(function (row) {
        var canvas = document.createElement('canvas');
        canvas.className = 'row-pixels';
        canvas.setAttribute('aria-hidden', 'true');
        row.appendChild(canvas);
        var ctx = canvas.getContext('2d');
        var spots = [], raf = 0;
        function tick() {
          raf = 0;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          spots = spots.filter(function (s) { return s.life > 0; });
          ctx.fillStyle = color;
          for (var i = 0; i < spots.length; i++) {
            var s = spots[i];
            s.life -= 0.05;
            ctx.globalAlpha = Math.max(0, s.life) * 0.85;
            ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
          }
          ctx.globalAlpha = 1;
          if (spots.length) raf = requestAnimationFrame(tick);
        }
        row.addEventListener('pointermove', function (e) {
          var rect = row.getBoundingClientRect();
          if (canvas.width !== Math.round(rect.width * dpr)) {
            canvas.width = Math.round(rect.width * dpr);
            canvas.height = Math.round(rect.height * dpr);
          }
          var x = (e.clientX - rect.left) * dpr, y = (e.clientY - rect.top) * dpr, grid = 12 * dpr;
          for (var i = 0; i < 3; i++) {
            spots.push({
              x: Math.round((x + (Math.random() - 0.5) * 60 * dpr) / grid) * grid,
              y: Math.round((y + (Math.random() - 0.5) * 60 * dpr) / grid) * grid,
              size: (3 + Math.random() * 5) * dpr,
              life: 0.6 + Math.random() * 0.4
            });
          }
          if (!raf) raf = requestAnimationFrame(tick);
        });
      });
    }

    /* Case studies: the page's scroll moves the strip sideways on a desktop.
       Phones and tablets keep the native swipe strip set in CSS. */
    function galleryPan() {
      var pan = document.querySelector('[data-pan]');
      if (!pan) return;
      var track = pan.querySelector('.pan-track');
      var counter = document.querySelector('[data-pan-index] span');
      var slides = track.children.length;
      // the strip travels until its last slide rests on the right gutter
      var distance = function () {
        var cs = getComputedStyle(pan);
        return Math.max(0, track.scrollWidth - pan.clientWidth + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight));
      };
      gsap.to(track, {
        x: function () { return -distance(); },
        ease: 'none',
        scrollTrigger: {
          trigger: pan,
          start: 'top 30%',
          end: function () { return '+=' + Math.round(distance()); },
          pin: true,
          anticipatePin: 1,
          scrub: 1,
          invalidateOnRefresh: true,
          onUpdate: function (self) {
            if (counter) counter.textContent = (1 + Math.round(self.progress * (slides - 1))) + ' / ' + slides;
          }
        }
      });
    }
  });

  // fonts change layout: measure once they are in
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
