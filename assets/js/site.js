(function () {
  'use strict';

  var html = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;

  if (!gsap) {
    html.classList.remove('intro', 'locked');
    return;
  }
  if (ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- Preloader ---------- */
  var landingInner = $$('.landing-inner, .hero-copy');
  var heroLayers = $$('.hero-layer');
  (function preloader() {
    var pre = $('.preloader');
    if (!html.classList.contains('intro') || !pre) {
      html.classList.remove('intro', 'locked');
      return;
    }
    // Tamil, Malayalam, Kannada, Hindi, Telugu, Bengali, Gujarati, Odia, English, Arabic, Russian, Punjabi, Japanese
    var words = ['யோகன்', 'യോഗൻ', 'ಯೋಗನ್', 'योगन', 'యోగన్', 'যোগান', 'યોગન', 'ଯୋଗନ', 'YOGAN', 'يوغان', 'Йоган', 'ਯੋਗਨ', 'ヨガン'];
    var FIRST = 1100, STEP = 330, HOLD = 500;
    var total = FIRST + STEP * (words.length - 1) + HOLD;
    var wordEl = $('#preloader-word');
    var path = $('path', pre);
    var w = window.innerWidth, h = window.innerHeight;
    var initialPath = 'M0 0 L' + w + ' 0 L' + w + ' ' + h + ' Q' + (w / 2) + ' ' + (h + 300) + ' 0 ' + h + ' L0 0';
    var targetPath = 'M0 0 L' + w + ' 0 L' + w + ' ' + h + ' Q' + (w / 2) + ' ' + h + ' 0 ' + h + ' L0 0';
    path.setAttribute('d', initialPath);
    gsap.set(landingInner, { y: 300 });
    // Zooming the two full-screen photo layers is costly on phones: desktop only
    var zoomLayers = window.matchMedia('(min-width: 901px)').matches ? heroLayers : [];
    if (zoomLayers.length) gsap.set(zoomLayers, { scale: 1.08 });

    // Lay out every word once, invisibly, so each script's font is loaded before its turn (no stall mid-sequence)
    var fontWarm = document.createElement('span');
    fontWarm.className = 'preloader-fonts';
    fontWarm.textContent = words.join(' ');
    pre.appendChild(fontWarm);

    // Decode the hero photos during the intro so the curtain never waits on them
    var decoded = Promise.all($$('.hero-layer img').map(function (img) {
      return img.decode ? img.decode().catch(function () {}) : null;
    }));

    var i = 0;
    var cycle = function () {
      if (i >= words.length - 1) return;
      setTimeout(function () { i++; wordEl.textContent = words[i]; cycle(); }, i === 0 ? FIRST : STEP);
    };
    cycle();

    var opened = false;
    var open = function () {
      if (opened) return;
      opened = true;
      html.classList.remove('locked');
      window.scrollTo(0, 0);
      gsap.to(path, { attr: { d: targetPath }, duration: 1.6, ease: 'power3.inOut', delay: 0.3 });
      gsap.to(pre, {
        y: -h, duration: 1.4, ease: 'power3.inOut', delay: 0.4,
        onComplete: function () {
          pre.remove();
          html.classList.remove('intro');
          try { sessionStorage.setItem('introPlayed', '1'); } catch (e) {}
        }
      });
      gsap.to(landingInner, { y: 0, duration: 1.1, ease: 'power2.out', delay: 0.8 });
      if (zoomLayers.length) gsap.to(zoomLayers, { scale: 1, duration: 2.2, ease: 'power3.out', delay: 0.6 });
    };
    // Open after the word sequence, once the photos are decoded (never more than 1.5s late)
    setTimeout(function () {
      decoded.then(function () { requestAnimationFrame(open); });
      setTimeout(open, 1500);
    }, total);
  })();

  /* ---------- Hero marquee ---------- */
  (function marquee() {
    var slider = $('.slider');
    if (!slider || reduceMotion) return;
    var texts = $$('p', slider);
    var xPercent = 0, direction = -1, velocity = 0;
    if (ScrollTrigger) {
      gsap.to(slider, {
        x: '-500px',
        scrollTrigger: {
          trigger: document.documentElement, scrub: 0.25, start: 0, end: function () { return window.innerHeight; },
          onUpdate: function (e) { direction = e.direction * -1; velocity = e.getVelocity(); }
        }
      });
    }
    var tick = function () {
      if (html.classList.contains('intro')) { requestAnimationFrame(tick); return; }  // idle behind the preloader
      if (xPercent < -100) xPercent = 0;
      else if (xPercent > 0) xPercent = -100;
      velocity *= 0.92;
      var throwAmount = gsap.utils.clamp(-40, 40, velocity / 100);
      gsap.set(slider, { skewX: throwAmount * 0.4, scaleY: 1 + Math.abs(throwAmount) * 0.006 });
      gsap.set(texts, { xPercent: xPercent });
      xPercent += (0.1 + Math.abs(throwAmount) * 0.05) * direction;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })();

  /* ---------- Menu ---------- */
  (function menu() {
    var wrap = $('.menu-button-wrap');
    var button = $('.menu-button');
    var panel = $('#menu');
    var curvePath = $('.curve path', panel);
    var open = false;
    var curve = function (bend) {
      var hh = window.innerHeight;
      return 'M100 0 L100 ' + hh + ' Q' + bend + ' ' + (hh / 2) + ' 100 0';
    };
    var setOpen = function (state) {
      open = state;
      document.body.classList.toggle('menu-open', open);
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      gsap.fromTo(curvePath, { attr: { d: curve(open ? -100 : 100) } }, { attr: { d: curve(open ? 100 : -100) }, duration: open ? 1 : 0.8, ease: 'power4.inOut' });
      if (open) setTimeout(function () { var first = $('.menu-links a', panel); if (first) first.focus({ preventScroll: true }); }, 300);
    };
    curvePath.setAttribute('d', curve(-100));
    button.addEventListener('click', function () { setOpen(!open); });
    $$('a', panel).forEach(function (a) { a.addEventListener('click', function () { if (open) setOpen(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) { setOpen(false); button.focus(); } });

    if (ScrollTrigger) {
      gsap.matchMedia().add('(min-width: 641px)', function () {
        gsap.set(wrap, { scale: 0 });
        ScrollTrigger.create({
          trigger: document.documentElement, start: 0, end: function () { return window.innerHeight; },
          onLeave: function () { gsap.to(wrap, { scale: 1, duration: 0.25, ease: 'power1.out' }); },
          onEnterBack: function () { gsap.to(wrap, { scale: 0, duration: 0.25, ease: 'power1.out' }); if (open) setOpen(false); }
        });
        return function () { gsap.set(wrap, { clearProps: 'transform' }); };
      });
    }
  })();

  /* ---------- Magnetic ---------- */
  if (finePointer && !reduceMotion) {
    $$('[data-magnetic]').forEach(function (el) {
      var xTo = gsap.quickTo(el, 'x', { duration: 1, ease: 'elastic.out(1, 0.3)' });
      var yTo = gsap.quickTo(el, 'y', { duration: 1, ease: 'elastic.out(1, 0.3)' });
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * 0.35);
        yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
      });
      el.addEventListener('mouseleave', function () { xTo(0); yTo(0); });
    });
  }

  /* ---------- Custom cursor ---------- */
  (function cursor() {
    var root = $('.cursor');
    if (!finePointer || !root) return;
    var dot = $('.dot', root), ring = $('.ring', root);
    var dx = gsap.quickTo(dot, 'x', { duration: 0.15, ease: 'power3' });
    var dy = gsap.quickTo(dot, 'y', { duration: 0.15, ease: 'power3' });
    var rx = gsap.quickTo(ring, 'x', { duration: 0.55, ease: 'power3' });
    var ry = gsap.quickTo(ring, 'y', { duration: 0.55, ease: 'power3' });
    var mode = '';
    var setMode = function (m) {
      if (m === mode) return;
      if (mode) root.classList.remove(mode);
      if (m) root.classList.add(m);
      mode = m;
    };
    window.addEventListener('mousemove', function (e) {
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY);
      var hovered = e.target.closest && e.target.closest('a, button, [data-cursor]');
      var hiddenZone = e.target.closest && e.target.closest('.project-list li');
      setMode(hiddenZone && window.innerWidth > 900 ? 'hidden' : hovered ? 'link' : '');
      root.classList.add('visible');
    });
    document.addEventListener('mouseleave', function () { root.classList.remove('visible'); });
    window.addEventListener('mousedown', function () { setMode('press'); });
    window.addEventListener('mouseup', function () { setMode(''); });
  })();

  /* ---------- Word reveal ---------- */
  var observeOnce = function (els, cls, opts, keep) {
    if (!('IntersectionObserver' in window)) { els.forEach(function (el) { el.classList.add(cls); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add(cls);
          if (!keep) io.unobserve(entry.target);
        } else if (keep) {
          entry.target.classList.remove(cls);
        }
      });
    }, opts || { threshold: 0.15 });
    els.forEach(function (el) { io.observe(el); });
  };
  var reveals = $$('.reveal');
  reveals.forEach(function (el) {
    var words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    words.forEach(function (word, i) {
      var mask = document.createElement('span');
      mask.className = 'mask';
      var inner = document.createElement('span');
      inner.style.setProperty('--i', i);
      inner.textContent = word;
      mask.appendChild(inner);
      el.appendChild(mask);
      el.appendChild(document.createTextNode(' '));
    });
  });
  observeOnce(reveals, 'in-view', { threshold: 0.1 });

  /* ---------- Projects hover preview ---------- */
  var projectItems = $$('.project-list > li');
  (function projectsModal() {
    if (!window.matchMedia('(min-width: 901px) and (hover: hover)').matches) return;
    var container = $('.modal-container');
    if (!container || !projectItems.length) return;
    var slider = $('.modal-slider');
    var viewCursor = $('.view-cursor');
    var viewLabel = $('.view-label');
    projectItems.forEach(function (li) {
      var slide = document.createElement('div');
      slide.className = 'modal';
      slide.style.backgroundColor = li.dataset.color || '#1c1d20';
      if (li.dataset.img) {
        var img = document.createElement('img');
        img.src = li.dataset.img;
        img.alt = '';
        img.loading = 'lazy';
        slide.appendChild(img);
      } else {
        var parts = (li.dataset.card || li.querySelector('h3').textContent).split('|');
        var card = document.createElement('div');
        card.className = 'card-text';
        var strong = document.createElement('strong');
        strong.textContent = parts[0];
        card.appendChild(strong);
        if (parts[1]) { var small = document.createElement('small'); small.textContent = parts[1]; card.appendChild(small); }
        slide.appendChild(card);
      }
      slider.appendChild(slide);
    });

    var move = [
      [gsap.quickTo(container, 'left', { duration: 0.8, ease: 'power3' }), gsap.quickTo(container, 'top', { duration: 0.8, ease: 'power3' })],
      [gsap.quickTo(viewCursor, 'left', { duration: 0.5, ease: 'power3' }), gsap.quickTo(viewCursor, 'top', { duration: 0.5, ease: 'power3' })],
      [gsap.quickTo(viewLabel, 'left', { duration: 0.45, ease: 'power3' }), gsap.quickTo(viewLabel, 'top', { duration: 0.45, ease: 'power3' })]
    ];
    var moveAll = function (x, y) { move.forEach(function (pair) { pair[0](x); pair[1](y); }); };
    $$('.project-list').forEach(function (list) {
      list.addEventListener('mousemove', function (e) { moveAll(e.clientX, e.clientY); });
    });
    projectItems.forEach(function (li, index) {
      li.addEventListener('mouseenter', function (e) {
        moveAll(e.clientX, e.clientY);
        slider.style.top = (index * -100) + '%';
        viewLabel.textContent = li.querySelector('h3 a') ? 'View' : 'Soon';
        document.body.classList.add('modal-active');
      });
      li.addEventListener('mouseleave', function () { document.body.classList.remove('modal-active'); });
    });
  })();

  /* ---------- Other projects (Read more) ---------- */
  var others = $('.other-work');
  var openOthersFor = function (el) { if (others && el && others.contains(el)) others.open = true; };
  if (others) {
    var label = $('.other-toggle', others);
    others.addEventListener('toggle', function () { label.textContent = others.open ? 'Show less' : 'Read more'; });
    var openFromHash = function () { if (location.hash.length > 1) openOthersFor(document.getElementById(location.hash.slice(1))); };
    window.addEventListener('hashchange', openFromHash);
    openFromHash();
  }

  /* ---------- Tech stack filter ---------- */
  (function stack() {
    var buttons = $$('.tech');
    var result = $('.stack-result');
    if (!buttons.length || !result) return;
    var techOf = function (li) { return (li.dataset.tech || '').split(/\s+/); };
    var nameOf = function (li) { return li.querySelector('h3').textContent.trim(); };
    buttons.forEach(function (btn) {
      var key = btn.dataset.tech;
      var n = projectItems.filter(function (li) { return techOf(li).indexOf(key) !== -1; }).length;
      if (n) {
        var count = document.createElement('span');
        count.className = 'count';
        count.textContent = n;
        btn.appendChild(count);
      }
    });
    var clear = function () {
      projectItems.forEach(function (li) { li.classList.remove('is-dim', 'is-match'); });
      result.textContent = '';
    };
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wasActive = btn.getAttribute('aria-pressed') === 'true';
        buttons.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        clear();
        if (wasActive) return;
        btn.setAttribute('aria-pressed', 'true');
        var key = btn.dataset.tech;
        var label = btn.firstChild.textContent.trim();
        var matches = projectItems.filter(function (li) { return techOf(li).indexOf(key) !== -1; });
        matches.forEach(openOthersFor);
        projectItems.forEach(function (li) { li.classList.add(matches.indexOf(li) === -1 ? 'is-dim' : 'is-match'); });
        if (!matches.length) {
          projectItems.forEach(function (li) { li.classList.remove('is-dim', 'is-match'); });
          result.textContent = btn.dataset.note || (label + ': no public project yet.');
          return;
        }
        result.appendChild(document.createTextNode(label + ' is used in '));
        matches.forEach(function (li, i) {
          var a = document.createElement('a');
          a.href = '#' + li.id;
          a.textContent = nameOf(li);
          result.appendChild(a);
          if (i < matches.length - 2) result.appendChild(document.createTextNode(', '));
          else if (i === matches.length - 2) result.appendChild(document.createTextNode(' and '));
        });
        result.appendChild(document.createTextNode('. Highlighted below.'));
      });
    });
  })();

  /* ---------- Timeline ---------- */
  (function timeline() {
    var items = $$('.t-item');
    if (!items.length) return;
    observeOnce(items, 'in-view', { threshold: 0.25, rootMargin: '0px 0px -10% 0px' });
    var filters = $$('.filter');
    filters.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var f = btn.dataset.filter;
        filters.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
        items.forEach(function (li) {
          var show = f === 'all' || li.dataset.cat.split(/\s+/).indexOf(f) !== -1;
          li.hidden = !show;
          if (show) li.classList.add('in-view');
        });
        if (ScrollTrigger) ScrollTrigger.refresh();
      });
    });
    if (ScrollTrigger && !reduceMotion) {
      gsap.to('.timeline-progress', {
        scaleY: 1, ease: 'none',
        scrollTrigger: { trigger: '.timeline', start: 'top 70%', end: 'bottom 70%', scrub: true }
      });
    } else {
      gsap.set('.timeline-progress', { scaleY: 1 });
    }
  })();

  /* ---------- Creative rows + contact parallax ---------- */
  if (ScrollTrigger && !reduceMotion) {
    var desktop = window.matchMedia('(min-width: 901px)').matches;
    if (desktop && $('.creative')) $$('.slide-row').forEach(function (row) {
      var dir = Number(row.dataset.dir) || 1;
      gsap.fromTo(row, { x: 0 }, { x: 150 * dir, ease: 'none', scrollTrigger: { trigger: '.creative', start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    // The white curve shrinks while the footer slides up from under it (phones get a shorter travel)
    var contactEnd = desktop ? 'bottom bottom' : 'top 15%';
    if ($('.circle-wrap')) gsap.fromTo('.circle-wrap', { height: 50 }, { height: 0, ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: contactEnd, scrub: true } });
    if ($('.contact')) gsap.fromTo('.contact', { y: desktop ? -300 : -120 }, { y: 0, ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: contactEnd, scrub: true } });
  }

  /* ---------- Local time (Bangalore) ---------- */
  (function clock() {
    var els = $$('#local-time, #local-time-page');
    if (!els.length || !window.Intl) return;
    var fmt = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
    var tick = function () { var t = fmt.format(new Date()) + ' IST'; els.forEach(function (el) { el.textContent = t; }); };
    tick();
    setInterval(tick, 30000);
  })();
})();
