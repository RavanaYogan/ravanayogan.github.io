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
  // Hero effects that would compete with the curtain lift wait for this, sent once every intro tween has finished
  var introEnded = false;
  var endIntro = function () {
    if (introEnded) return;
    introEnded = true;
    document.dispatchEvent(new Event('intro:end'));
  };
  (function preloader() {
    var pre = $('.preloader');
    if (!html.classList.contains('intro') || !pre) {
      html.classList.remove('intro', 'locked');
      introEnded = true;
      return;
    }
    // Tamil, Malayalam, Kannada, Hindi, Telugu, Bengali, Gujarati, Odia, Arabic, Russian, Punjabi, Japanese, ending on English
    var words = ['யோகன்', 'യോഗൻ', 'ಯೋಗನ್', 'योगन', 'యోగన్', 'যোগান', 'યોગન', 'ଯୋଗନ', 'يوغان', 'Йоган', 'ਯੋਗਨ', 'ヨガン', 'YOGAN'];
    var FIRST = 1100, STEP = 330, HOLD = 500;
    var total = FIRST + STEP * (words.length - 1) + HOLD;
    var wordEl = $('#preloader-word');
    // The curtain matches the visible screen (100vh is taller than it on phones), so its curved edge starts right at the bottom
    pre.style.height = window.innerHeight + 'px';
    // The photos zoom out only on desktop (see site.css), so the intro ends when that zoom does
    var zoom = window.matchMedia('(min-width: 901px)').matches;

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
      // The lift runs as CSS transitions on the compositor, so a busy main thread on a phone cannot stall it mid-way
      html.classList.add('intro-out');
      var lifted = false;
      var finishLift = function () {
        if (lifted) return;
        lifted = true;
        pre.remove();
        html.classList.remove('intro');
        try { sessionStorage.setItem('introPlayed', '1'); } catch (e) {}
      };
      pre.addEventListener('transitionend', function (e) { if (e.target === pre) finishLift(); });
      setTimeout(finishLift, 2400);
      // The intro is over when the last transition ends: the photo zoom on desktop, the copy rising on phones
      var last = $(zoom ? '.hero-layer' : '.landing-inner');
      var settled = false;
      var settle = function () {
        if (settled) return;
        settled = true;
        html.classList.remove('intro-out');
        endIntro();
      };
      if (last) last.addEventListener('transitionend', function (e) { if (e.target === last) settle(); });
      setTimeout(settle, zoom ? 3400 : 2500);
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
    var running = true;
    var tick = function () {
      if (!running) return;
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
    // No point moving the name while the hero is scrolled away
    if ('IntersectionObserver' in window && $('.landing')) {
      new IntersectionObserver(function (entries) {
        var visible = entries[0].isIntersecting;
        if (visible && !running) { running = true; requestAnimationFrame(tick); }
        else if (!visible) running = false;
      }).observe($('.landing'));
    }
  })();

  // Hero fog: thin mist drifting on a slow wind behind the rider; the pointer clears a round window that fades behind it
  (function heroMist() {
    var landing = $('.landing');
    var bg = landing && $('.hero-bg', landing);
    if (!bg) return;
    // Phones skip the drifting fog and show the photo as it is
    if (!window.matchMedia('(min-width: 901px)').matches) return;
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    canvas.className = 'hero-mist';
    canvas.setAttribute('aria-hidden', 'true');
    // Under the fog, a de-fogged copy of the hills shows through wherever the pointer trail passes
    var clearCanvas = document.createElement('canvas');
    var clearCtx = clearCanvas.getContext('2d');
    clearCanvas.className = 'hero-mist hero-clear';
    clearCanvas.setAttribute('aria-hidden', 'true');
    landing.insertBefore(canvas, bg.nextSibling);
    landing.insertBefore(clearCanvas, canvas);

    // Three fog banks of different sizes and speeds; each sways on its own slow gust so the fog rolls instead of sliding.
    // drift and rise in CSS px per second, sway in px, scale = tile height / hero height, depth = pointer parallax in px
    var layers = [
      { scale: 1.5, drift: 4, rise: 0, sway: 60, alpha: 0.4, y: 0.05, depth: 8, scroll: 0.04, phase: 0 },
      { scale: 1, drift: 7, rise: -0.8, sway: 90, alpha: 0.3, y: 0.4, depth: 16, scroll: 0.08, phase: 2.1 },
      { scale: 0.65, drift: 11, rise: 0.5, sway: 120, alpha: 0.18, y: 0.7, depth: 26, scroll: 0.14, phase: 4.2 }
    ];
    var tile = null, tileAspect = 2, mask = null, clearImg = null, clearGraded = null;
    var W = 1, H = 1, res = 0.5, heroTop = 0, heroW = 1, heroH = 1;
    var pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, inside: false };
    var trail = [];
    var running = false, visible = true, last = 0, sinceDraw = 1;
    var time = Math.random() * 600;
    var TRAIL_LIFE = 2.2;

    // The texture ships as a 13 KB greyscale WebP; its brightness becomes the fog's opacity here, once
    var tint = function (img) {
      var c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      var cx = c.getContext('2d');
      cx.drawImage(img, 0, 0);
      var data = cx.getImageData(0, 0, c.width, c.height);
      var px = data.data;
      for (var i = 0; i < px.length; i += 4) {
        px[i + 3] = px[i];
        px[i] = 236; px[i + 1] = 239; px[i + 2] = 243;
      }
      cx.putImageData(data, 0, 0);
      return c;
    };

    var size = function () {
      var rect = landing.getBoundingClientRect();
      heroTop = rect.top + window.pageYOffset;
      heroW = Math.max(rect.width, 1);
      heroH = Math.max(rect.height, 1);
      res = Math.min(0.5, 960 / heroW);
      W = canvas.width = clearCanvas.width = Math.max(1, Math.round(heroW * res));
      H = canvas.height = clearCanvas.height = Math.max(1, Math.round(heroH * res));
      mask = ctx.createLinearGradient(0, 0, 0, H);
      mask.addColorStop(0, 'rgba(0,0,0,.25)');
      mask.addColorStop(0.3, 'rgba(0,0,0,.75)');
      mask.addColorStop(0.55, '#000');
      mask.addColorStop(1, '#000');
    };

    // Same crop as the photo (object-fit cover, object-position 38% 50%) and the same forest grade as site.css, cached once per size
    var gradeClearPhoto = function () {
      if (!clearImg) return;
      clearGraded = document.createElement('canvas');
      clearGraded.width = W;
      clearGraded.height = H;
      var gx = clearGraded.getContext('2d');
      gx.filter = 'sepia(.12) saturate(1.28) hue-rotate(-6deg) contrast(1.06) brightness(.94)';
      var scale = Math.max(W / clearImg.naturalWidth, H / clearImg.naturalHeight);
      var dw = clearImg.naturalWidth * scale, dh = clearImg.naturalHeight * scale;
      gx.drawImage(clearImg, (W - dw) * 0.38, (H - dh) * 0.5, dw, dh);
    };

    // The pointer clears a round window in the fog; recent positions fade out as smaller circles behind it
    var paintTrail = function (target, strength) {
      var r = Math.max(W, H) * 0.03;
      trail.forEach(function (dot) {
        var life = dot.life / TRAIL_LIFE;
        var alpha = strength * life * life;
        var radius = r * (0.55 + 0.45 * life);
        var x = dot.x * W, y = dot.y * H;
        var g = target.createRadialGradient(x, y, 0, x, y, radius);
        g.addColorStop(0, 'rgba(0,0,0,' + alpha + ')');
        g.addColorStop(0.7, 'rgba(0,0,0,' + alpha + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        target.fillStyle = g;
        target.beginPath();
        target.arc(x, y, radius, 0, Math.PI * 2);
        target.fill();
      });
    };

    var draw = function () {
      var scrollY = Math.min(window.pageYOffset, heroH);
      var px = pointer.x - 0.5, py = pointer.y - 0.5;
      ctx.clearRect(0, 0, W, H);
      layers.forEach(function (layer) {
        var th = H * layer.scale, tw = th * tileAspect;
        var gust = Math.sin(time * 0.045 + layer.phase) + 0.5 * Math.sin(time * 0.11 + layer.phase * 1.7);
        var ox = ((time * layer.drift + gust * layer.sway + px * layer.depth) * res) % tw;
        var oy = ((layer.y * heroH + time * layer.rise + Math.sin(time * 0.07 + layer.phase) * 14 - scrollY * layer.scroll + py * layer.depth * 0.5) * res) % th;
        if (ox < 0) ox += tw;
        if (oy < 0) oy += th;
        ctx.globalAlpha = layer.alpha * (0.78 + 0.22 * Math.sin(time * 0.09 + layer.phase));
        for (var x = ox - tw; x < W; x += tw) {
          for (var y = oy - th; y < H; y += th) ctx.drawImage(tile, x, y, tw, th);
        }
      });
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = mask;
      ctx.fillRect(0, 0, W, H);
      if (trail.length) {
        ctx.globalCompositeOperation = 'destination-out';
        paintTrail(ctx, 0.85);
      }
      ctx.globalCompositeOperation = 'source-over';

      clearCtx.clearRect(0, 0, W, H);
      if (trail.length && clearGraded) {
        paintTrail(clearCtx, 0.8);
        clearCtx.globalCompositeOperation = 'source-in';
        clearCtx.drawImage(clearGraded, 0, 0);
        // Cloud near the top has no hills behind it to reveal, so the clearing fades out towards the sky
        clearCtx.globalCompositeOperation = 'destination-in';
        clearCtx.fillStyle = mask;
        clearCtx.fillRect(0, 0, W, H);
        clearCtx.globalCompositeOperation = 'source-over';
      }
    };

    var frame = function (now) {
      if (!running) return;
      var dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      time += dt;
      var ease = 1 - Math.pow(0.004, dt);
      pointer.x += (pointer.tx - pointer.x) * ease;
      pointer.y += (pointer.ty - pointer.y) * ease;
      trail.forEach(function (dot) { dot.life -= dt; });
      trail = trail.filter(function (dot) { return dot.life > 0; });
      var newest = trail[trail.length - 1];
      if (pointer.inside && (!newest || Math.abs(newest.x - pointer.x) + Math.abs(newest.y - pointer.y) > 0.025)) {
        trail.push({ x: pointer.x, y: pointer.y, life: TRAIL_LIFE });
        if (trail.length > 40) trail.shift();
      } else if (pointer.inside && newest) {
        newest.life = Math.max(newest.life, TRAIL_LIFE * 0.85);
      }
      sinceDraw += dt;
      // The drift is slow, so 30 fps is plenty unless the pointer trail is fading
      if (sinceDraw >= 1 / 31 || trail.length) { draw(); sinceDraw = 0; }
      requestAnimationFrame(frame);
    };
    var shown = false;
    var play = function () {
      if (running || !shown || reduceMotion || !visible) return;
      running = true;
      last = 0;
      requestAnimationFrame(frame);
    };

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) play(); else running = false;
      }).observe(landing);
    }

    if (finePointer && !reduceMotion) {
      window.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        var y = (e.clientY + window.pageYOffset - heroTop) / heroH;
        pointer.tx = e.clientX / heroW;
        pointer.ty = y;
        // Over the header and links the pointer is aiming, not wiping the fog, so the hills stay put there
        pointer.inside = y >= 0 && y <= 1 && !(e.target.closest && e.target.closest('.header, a, button'));
      }, { passive: true });
      document.addEventListener('mouseleave', function () { pointer.inside = false; });
    }

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (shown) { size(); gradeClearPhoto(); draw(); } }, 150);
    });

    // The texture is prepared while the preloader runs, but the fog only rolls in once the curtain has fully lifted
    var show = function () {
      if (shown || !tile || !introEnded) return;
      shown = true;
      size();
      gradeClearPhoto();
      draw();
      canvas.classList.add('is-on');
      clearCanvas.classList.add('is-on');
      play();
    };
    if (!introEnded) document.addEventListener('intro:end', show);

    var start = function () {
      var img = new Image();
      img.decoding = 'async';
      img.src = '/assets/img/hero-mist.webp';
      var ready = img.decode ? img.decode() : new Promise(function (resolve, reject) { img.onload = resolve; img.onerror = reject; });
      ready.then(function () {
        tile = tint(img);
        tileAspect = tile.width / tile.height;
        show();
      }).catch(function () {});  // no texture, no fog: the photo already shows mist
      // The clear copy only matches the wide photo, so portrait-shaped desktops keep the fog trail alone
      if (window.matchMedia('(min-aspect-ratio: 1001/1000)').matches) {
        var clear = new Image();
        clear.decoding = 'async';
        clear.src = '/assets/img/hero-clear-1280.webp';
        (clear.decode ? clear.decode() : Promise.resolve()).then(function () { clearImg = clear; if (shown) gradeClearPhoto(); }).catch(function () {});  // no clear copy: the trail still thins the fog
      }
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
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
    // Keep Tab inside the open menu: the button, then the menu links
    document.addEventListener('keydown', function (e) {
      if (!open || e.key !== 'Tab') return;
      var stops = [button].concat($$('a', panel));
      var first = stops[0], lastStop = stops[stops.length - 1];
      var current = stops.indexOf(document.activeElement);
      if (current === -1 || (e.shiftKey && current === 0) || (!e.shiftKey && current === stops.length - 1)) {
        e.preventDefault();
        (e.shiftKey && current <= 0 ? lastStop : first).focus();
      }
    });

    if (ScrollTrigger) {
      ScrollTrigger.create({ start: 0, end: 'max', onUpdate: function (self) { button.style.setProperty('--read', (self.progress * 100).toFixed(1)); } });
      gsap.matchMedia().add('(min-width: 641px)', function () {
        // While scaled away the button is also hidden, so keyboard focus skips it
        gsap.set(wrap, { scale: 0, visibility: 'hidden' });
        ScrollTrigger.create({
          trigger: document.documentElement, start: 0, end: function () { return window.innerHeight; },
          onLeave: function () { gsap.set(wrap, { visibility: 'visible' }); gsap.to(wrap, { scale: 1, duration: 0.25, ease: 'power1.out', overwrite: true }); },
          onEnterBack: function () {
            gsap.to(wrap, { scale: 0, duration: 0.25, ease: 'power1.out', overwrite: true, onComplete: function () { gsap.set(wrap, { visibility: 'hidden' }); } });
            if (open) setOpen(false);
          }
        });
        return function () { gsap.set(wrap, { clearProps: 'transform,visibility' }); };
      });
    }
  })();

  /* ---------- Magnetic ---------- */
  if (finePointer && !reduceMotion) {
    $$('[data-magnetic]').forEach(function (el) {
      // Nav links sit side by side, so a quick sweep across them would set several wobbling at once: they lean in
      // gently and settle, without the elastic bounce the standalone buttons have
      var inNav = !!el.closest('.header nav');
      var feel = inNav ? { duration: 0.45, ease: 'power3.out' } : { duration: 1, ease: 'elastic.out(1, 0.3)' };
      var pull = inNav ? 0.2 : 0.35;
      var xTo = gsap.quickTo(el, 'x', feel);
      var yTo = gsap.quickTo(el, 'y', feel);
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * pull);
        yTo((e.clientY - (r.top + r.height / 2)) * pull);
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
    // The ring trails only a little: a long lag left it stranded on one nav link while the pointer was already on another
    var rx = gsap.quickTo(ring, 'x', { duration: 0.22, ease: 'power3' });
    var ry = gsap.quickTo(ring, 'y', { duration: 0.22, ease: 'power3' });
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
      setMode(hovered ? 'link' : '');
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
    var i = 0;
    // Only the text is split into words, so a link inside the paragraph stays a link
    (function split(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 1) { split(child); return; }
        if (child.nodeType !== 3) return;
        var parts = document.createDocumentFragment();
        child.nodeValue.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (!part.trim()) { parts.appendChild(document.createTextNode(' ')); return; }
          var mask = document.createElement('span');
          mask.className = 'mask';
          var inner = document.createElement('span');
          inner.style.setProperty('--i', i++);
          inner.textContent = part;
          mask.appendChild(inner);
          parts.appendChild(mask);
        });
        node.replaceChild(parts, child);
      });
    })(el);
  });
  observeOnce(reveals, 'in-view', { threshold: 0.1 });

  /* ---------- Projects hover preview ---------- */
  var projectItems = $$('.project-list > li');
  (function projectsModal() {
    if (!window.matchMedia('(min-width: 901px) and (hover: hover)').matches) return;
    var container = $('.modal-container');
    if (!container || !projectItems.length) return;
    var slider = $('.modal-slider');
    projectItems.forEach(function (li) {
      var slide = document.createElement('div');
      slide.className = 'modal';
      slide.style.backgroundColor = li.dataset.color || '#1c1d20';
      if (li.dataset.video && !reduceMotion) {
        // Projects with a demo play it in the preview; nothing is fetched until the row is first hovered
        var video = document.createElement('video');
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'none';
        video.poster = li.dataset.poster || li.dataset.img || '';
        video.dataset.src = li.dataset.video;
        video.setAttribute('aria-hidden', 'true');
        slide.appendChild(video);
      } else if (li.dataset.slides) {
        // A design row shows its screens as a slideshow that cycles while the row is hovered
        li.dataset.slides.split(',').forEach(function (src, i) {
          var shot = document.createElement('img');
          shot.src = src.trim();
          shot.alt = '';
          shot.loading = 'lazy';
          shot.className = 'modal-shot' + (i === 0 ? ' is-on' : '');
          slide.appendChild(shot);
        });
      } else if (li.dataset.img) {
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

    var moveX = gsap.quickTo(container, 'left', { duration: 0.8, ease: 'power3' });
    var moveY = gsap.quickTo(container, 'top', { duration: 0.8, ease: 'power3' });
    var moveAll = function (x, y) { moveX(x); moveY(y); };
    $$('.project-list').forEach(function (list) {
      list.addEventListener('mousemove', function (e) { moveAll(e.clientX, e.clientY); });
    });
    var videos = $$('video', slider);
    // Every preview opens on its title frame, whose time is in the address (#t=)
    var rewind = function (v) {
      if (v.paused) return;
      v.pause();
      v.currentTime = parseFloat(v.dataset.src.split('#t=')[1]) || 0;
    };
    var titleHold = 0;
    var playFor = function (index) {
      clearTimeout(titleHold);
      var slide = slider.children[index];
      var current = slide && $('video', slide);
      videos.forEach(function (v) { if (v !== current) rewind(v); });
      if (!current) return;
      titleHold = setTimeout(function () {
        if (!current.getAttribute('src')) current.src = current.dataset.src;
        var playing = current.play();
        if (playing && playing.catch) playing.catch(function () {});
      }, 700);
    };
    var slideTimer = 0;
    var showFor = function (index) {
      clearInterval(slideTimer);
      var shots = $$('.modal-shot', slider.children[index]);
      if (shots.length < 2 || reduceMotion) return;
      var at = 0;
      slideTimer = setInterval(function () {
        shots[at].classList.remove('is-on');
        at = (at + 1) % shots.length;
        shots[at].classList.add('is-on');
      }, 1400);
    };
    var pauseAll = function () { clearInterval(slideTimer); clearTimeout(titleHold); videos.forEach(rewind); };
    projectItems.forEach(function (li, index) {
      li.addEventListener('mouseenter', function (e) {
        moveAll(e.clientX, e.clientY);
        slider.style.top = (index * -100) + '%';
        document.body.classList.add('modal-active');
        playFor(index);
        showFor(index);
      });
      li.addEventListener('mouseleave', function () { document.body.classList.remove('modal-active'); pauseAll(); });
      // The preview follows the cursor, so it hides over the Website / Source links to keep them visible and clickable
      var subLinks = $('.sub-links', li);
      if (subLinks) {
        subLinks.addEventListener('mouseenter', function () { document.body.classList.remove('modal-active'); });
        subLinks.addEventListener('mouseleave', function () { if (li.matches(':hover')) document.body.classList.add('modal-active'); });
      }
    });
  })();

  // Project rows slide in as they reach the viewport; phones and tablets also get a preview per row (CSS shows it up to 900px)
  (function projectRows() {
    if (!projectItems.length) return;
    projectItems.forEach(function (li) {
      var row = $('.project-row', li);
      if (!row) return;
      var thumb = document.createElement('span');
      thumb.className = 'row-thumb';
      thumb.setAttribute('aria-hidden', 'true');
      thumb.style.backgroundColor = li.dataset.color || '#1c1d20';
      if (li.dataset.img) {
        var img = document.createElement('img');
        img.src = li.dataset.img;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        thumb.appendChild(img);
      } else {
        var letter = document.createElement('b');
        letter.textContent = ((li.dataset.card || '').split('|')[0] || $('h3', li).textContent).trim().charAt(0);
        thumb.appendChild(letter);
      }
      row.appendChild(thumb);
    });
    observeOnce(projectItems, 'in-view', { threshold: 0.15 });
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

  /* ---------- Tech stack stage ---------- */
  // Hovering (or tapping) a topic opens its stack below it; glowing branches grow from the topic to each technology
  (function stackStage() {
    var grid = $('.stack-grid');
    if (!grid) return;
    var groups = $$('.stack-group', grid);
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'stack-branches');
    svg.setAttribute('aria-hidden', 'true');
    grid.insertBefore(svg, grid.firstChild);
    var openGroup = null, closeTimer = 0, openedAt = 0, openedBy = '';
    // Every branch leaves in the topic's gem colour and arrives in its own, which its technology chip takes on
    var TONES = ['#8b5cf6', '#2f7cf6', '#06b6d4', '#16a34a', '#eab308', '#f08c00', '#e23636', '#ec4899'];

    var node = function (tag, attrs) {
      var el = document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (name) { el.setAttribute(name, attrs[name]); });
      return el;
    };
    var addPath = function (d, cls, delay) {
      var path = node('path', { d: d, 'class': cls });
      // The length is only known once the path is in the page; set it with transitions off, or the line flashes whole first
      path.style.transition = 'none';
      svg.appendChild(path);
      path.style.setProperty('--len', Math.ceil(path.getTotalLength()) + 'px');
      path.style.setProperty('--d', delay + 's');
      getComputedStyle(path).strokeDashoffset;
      path.style.transition = '';
      return path;
    };

    // Settled position of a topic's lower edge: unrotated, lifted by its --y (a third of it on phones), scaled 1.06
    var topicBase = function (group, small) {
      var topic = $('.stack-topic', group);
      var lift = (parseFloat(getComputedStyle(group).getPropertyValue('--y')) || 0) * (small ? 0.3 : 1);
      return { x: topic.offsetLeft + topic.offsetWidth / 2, y: topic.offsetTop + topic.offsetHeight * (small ? 1.02 : 1.03) + lift - 2 };
    };
    var overlaps = function (a, b) {
      return a.x - a.w / 2 - 14 < b.x + b.w / 2 && b.x - b.w / 2 - 14 < a.x + a.w / 2 &&
        a.y - a.h / 2 - 10 < b.y + b.h / 2 && b.y - b.h / 2 - 10 < a.y + a.h / 2;
    };
    // Wide stages lay the stack out on nested arcs below the topics, chips spread evenly along each arc and never touching
    var arcLayout = function (boxes, sx, top) {
      var W = grid.clientWidth, bottom = grid.clientHeight - 6;
      var cx = W / 2 + (sx - W / 2) * 0.12;
      var rxMax = Math.min(cx, W - cx) - 70;
      var ryMax = bottom - boxes[0].h / 2 - top;
      var arcSpots = function (rx, ry) {
        var spots = [];
        for (var k = 0; k <= 200; k++) {
          var angle = (164 - 148 * k / 200) * Math.PI / 180;
          spots.push({ x: cx + rx * Math.cos(angle), y: top + ry * Math.sin(angle) });
        }
        return spots;
      };
      // Chips from..to on one arc, each at its target spot or the first clear one after it; null if they run off the end
      var placeRing = function (spots, from, to, placed, target) {
        var ring = [], prev = -1;
        for (var i = from; i < to; i++) {
          var box = boxes[i], found = -1;
          for (var j = Math.max(prev + 1, target(i - from)); j < spots.length; j++) {
            var trial = { x: spots[j].x, y: spots[j].y, w: box.w, h: box.h };
            if (!ring.concat(placed).some(function (other) { return overlaps(trial, other); })) { found = j; break; }
          }
          if (found < 0) return null;
          ring.push({ x: spots[found].x, y: spots[found].y, w: box.w, h: box.h });
          prev = found;
        }
        ring.lastSpot = prev;
        return ring;
      };
      // Packed tight, slid as far along the arc as keeps the free space before and after it about even
      var placeCentred = function (spots, from, to, placed) {
        var best = null;
        for (var shift = 0; shift < spots.length; shift += 4) {
          var ring = placeRing(spots, from, to, placed, function (k) { return k ? 0 : shift; });
          if (!ring || spots.length - 1 - ring.lastSpot < shift) break;
          best = ring;
        }
        return best;
      };
      for (var rings = 1; rings <= 4; rings++) {
        var placed = [], next = 0;
        for (var r = 0; r < rings && next < boxes.length; r++) {
          var frac = rings === 1 ? 1 : r / (rings - 1);
          var spots = arcSpots(rxMax * (0.7 + 0.3 * frac), ryMax * (rings === 1 ? 0.8 : 0.55 + 0.45 * frac));
          var last = r === rings - 1;
          // How many fit packed tight decides this arc's share; the last arc takes whatever is left
          var count = boxes.length - next;
          if (!last) {
            while (count > 0 && !placeRing(spots, next, next + count, placed, function () { return 0; })) count--;
            count = Math.min(count, Math.ceil((boxes.length - next) / (rings - r)) + 1);
          }
          var span = spots.length - 1;
          var ring = placeRing(spots, next, next + count, placed, function (k) { return count > 1 ? Math.round(k * span / (count - 1)) : Math.round(span / 2); }) ||
            placeCentred(spots, next, next + count, placed);
          if (!ring) break;
          placed = placed.concat(ring);
          next += count;
        }
        if (next === boxes.length) return placed;
      }
      return null;
    };

    // Wide stages use the arc layout (and its taller stage), set up front so the stage does not jump on the first hover
    var setMode = function () { grid.classList.toggle('is-arc', grid.clientWidth >= 700); };
    setMode();
    var drawToken = 0;
    var draw = function () {
      var token = ++drawToken;
      svg.classList.remove('is-drawn');
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      if (!openGroup) return;
      var gem = getComputedStyle(openGroup).getPropertyValue('--gem').trim();
      var defs = node('defs', {});
      svg.appendChild(defs);
      var toneStart = TONES.indexOf(gem) + 1;
      var small = window.matchMedia('(max-width: 640px)').matches;
      var start = topicBase(openGroup, small);
      var sx = start.x, sy = start.y;
      var list = $('ul', openGroup);
      var items = $$('li', list);
      setMode();
      var spots = null;
      if (grid.classList.contains('is-arc')) {
        var top = Math.max.apply(null, groups.map(function (group) { return topicBase(group, small).y; })) + 8;
        spots = arcLayout(items.map(function (li) { return { w: li.offsetWidth, h: li.offsetHeight }; }), sx, top);
        if (!spots) grid.classList.remove('is-arc');
      }
      items.forEach(function (li, i) {
        li.style.setProperty('--i', i);
        var tone = TONES[(toneStart + i) % TONES.length];
        li.style.setProperty('--tone', tone);
        var ex, ey;
        if (spots) {
          li.style.left = (spots[i].x - spots[i].w / 2 - list.offsetLeft) + 'px';
          li.style.top = (spots[i].y - spots[i].h / 2 - list.offsetTop) + 'px';
          // Chips fly out from the topic's side of the stage
          li.style.setProperty('--fx', ((sx - spots[i].x) * 0.25) + 'px');
          ex = spots[i].x;
          ey = spots[i].y - spots[i].h / 2;
        } else {
          li.style.left = li.style.top = '';
          li.style.removeProperty('--fx');
          // offsetLeft/Top ignore the chips' entry transform, so the branch ends where the chip settles
          ex = list.offsetLeft + li.offsetLeft + li.offsetWidth / 2;
          ey = list.offsetTop + li.offsetTop;
        }
        var drop = Math.max(ey - sy, 40);
        var sway = (ex - sx) * 0.18 + (i % 2 ? 12 : -12);
        var p = [sx, sy, sx + sway, sy + drop * 0.55, ex - sway * 0.6, ey - drop * 0.45, ex, ey];
        var delay = i * 0.045;
        var gradient = node('linearGradient', { id: 'stack-branch-' + i, gradientUnits: 'userSpaceOnUse', x1: sx, y1: sy, x2: ex, y2: ey });
        gradient.appendChild(node('stop', { offset: '0', 'stop-color': gem }));
        gradient.appendChild(node('stop', { offset: '1', 'stop-color': tone }));
        defs.appendChild(gradient);
        var curve = 'M' + p[0] + ' ' + p[1] + 'C' + p.slice(2).join(' ');
        addPath(curve, 'glow', delay).style.stroke = 'url(#stack-branch-' + i + ')';
        addPath(curve, 'branch', delay).style.stroke = 'url(#stack-branch-' + i + ')';
        addPath(curve, 'pulse', delay + 0.5).style.stroke = tone;
      });
      // One painted frame of the hidden start before the lines grow
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { if (token === drawToken) svg.classList.add('is-drawn'); });
      });
    };

    var open = function (group, by) {
      clearTimeout(closeTimer);
      if (group === openGroup) return;
      openedBy = by || '';
      if (openGroup) {
        openGroup.classList.remove('is-open');
        $('.stack-topic', openGroup).setAttribute('aria-expanded', 'false');
      }
      openGroup = group;
      grid.classList.toggle('has-open', !!group);
      if (group) {
        openedAt = performance.now();
        group.classList.add('is-open');
        $('.stack-topic', group).setAttribute('aria-expanded', 'true');
      }
      draw();
    };

    groups.forEach(function (group) {
      var topic = $('.stack-topic', group);
      topic.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') open(group, 'hover'); });
      // A topic opened by hover or focus a moment ago is not "already open": that click should not fold it straight back
      var settled = function () { return openGroup === group && performance.now() - openedAt > 350; };
      var openOnPress = false;
      topic.addEventListener('pointerdown', function () { openOnPress = settled(); });
      topic.addEventListener('click', function (e) {
        var wasOpen = e.detail === 0 ? settled() : openOnPress;
        if (!wasOpen) {
          if (openGroup === group) openedBy = 'click';
          return open(group, 'click');
        }
        // A click on a stack the mouse opened by hovering pins it open; the next click folds it
        if (openedBy === 'hover' && e.detail !== 0) { openedBy = 'click'; return; }
        // Folding the stack also drops its picked technology, so no hidden filter stays on
        var picked = $('.tech[aria-pressed="true"]', group);
        if (picked) picked.click();
        open(null);
      });
      group.addEventListener('focusin', function () { open(group, 'focus'); });
    });
    // Leaving the stage folds the stack away, unless it was opened with a click or one of its technologies is picked
    grid.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'mouse') return;
      closeTimer = setTimeout(function () {
        if (openGroup && openedBy !== 'click' && !$('.tech[aria-pressed="true"]', openGroup)) open(null);
      }, 500);
    });
    grid.addEventListener('pointerenter', function () { clearTimeout(closeTimer); });

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { setMode(); draw(); }, 150);
    });
  })();

  /* ---------- Tech stack filter ---------- */
  (function stack() {
    var buttons = $$('.tech');
    var result = $('.stack-result');
    if (!buttons.length || !result) return;
    var techOf = function (li) { return (li.dataset.tech || '').split(/\s+/); };
    var nameOf = function (li) { return li.querySelector('h3').textContent.trim(); };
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
        var label = btn.textContent.trim();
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
  // Cards on one thread with numbered markers, drawn as you scroll down to the achievements heading
  (function timeline() {
    var wrap = $('.timeline');
    var items = $$('.t-item');
    if (!wrap || !items.length) return;
    observeOnce(items, 'in-view', { threshold: 0.25, rootMargin: '0px 0px -10% 0px' });
    var goal = $('.achievements-head');

    var NS = 'http://www.w3.org/2000/svg';
    var svgEl = function (tag, cls) {
      var el = document.createElementNS(NS, tag);
      if (cls) el.setAttribute('class', cls);
      return el;
    };
    var svg = svgEl('svg', 'timeline-path');
    var track = svgEl('path', 'track');
    var line = svgEl('path', 'line');
    var tip = svgEl('circle', 'tip');
    var probe = svgEl('path');
    svg.setAttribute('aria-hidden', 'true');
    probe.setAttribute('visibility', 'hidden');
    tip.setAttribute('r', '4');
    [track, line, tip, probe].forEach(function (el) { svg.appendChild(el); });
    wrap.insertBefore(svg, wrap.firstChild);

    var HEAD = 38;  // marker height from the top of its card, level with the date line
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var cards = items.map(function (li) {
      var node = document.createElement('button');
      node.type = 'button';
      node.className = 't-node';
      node.addEventListener('click', function () { li.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' }); });
      wrap.appendChild(node);
      var index = document.createElement('span');
      index.className = 't-index';
      li.insertBefore(index, li.firstChild);
      return { li: li, node: node, index: index, at: 0, units: [], typed: false };
    });

    // Below each card's headings the text types in word by word, and the tags pop in one by one, the first time the thread reaches the card
    var animate = ScrollTrigger && !reduceMotion;
    if (animate) cards.forEach(function (card) {
      $$('p, .points > li, .tags > li', card.li).forEach(function (el) {
        if (el.parentNode.classList.contains('tags')) {
          el.classList.add('t-unit');
          card.units.push({ el: el });
          return;
        }
        var item = el.tagName === 'LI' ? el : null;
        if (item) item.classList.add('t-wait');
        var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), texts = [];
        while (walker.nextNode()) texts.push(walker.currentNode);
        texts.forEach(function (text) {
          var frag = document.createDocumentFragment();
          text.nodeValue.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (!part.trim()) { frag.appendChild(document.createTextNode(part)); return; }
            var word = document.createElement('span');
            word.className = 't-word';
            word.textContent = part;
            frag.appendChild(word);
            card.units.push({ el: word, item: item });
          });
          text.parentNode.replaceChild(frag, text);
        });
      });
    });
    var type = function (card) {
      card.typed = true;
      var units = card.units, step = Math.min(55, Math.max(14, 3000 / units.length)), start = null, shown = 0, caret = null;
      var tick = function (now) {
        if (start === null) start = now;
        // Quick scrollers are never left with a blank card: the typing speeds up to keep level with the thread
        var box = card.li.getBoundingClientRect();
        var seen = units.length * (window.innerHeight * 0.6 - box.top) / box.height;
        var target = Math.min(units.length, Math.max(Math.floor((now - start) / step) + 1, shown + Math.ceil((seen - shown) * 0.2)));
        for (; shown < target; shown++) {
          units[shown].el.classList.add('on');
          if (units[shown].item) units[shown].item.classList.toggle('t-wait', false);
        }
        if (caret) caret.classList.toggle('is-caret', false);
        caret = shown < units.length && units[shown - 1].item !== undefined ? units[shown - 1].el : null;
        if (caret) caret.classList.add('is-caret');
        if (shown < units.length) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    var wide = window.matchMedia('(min-width: 1180px)');
    var visible = [], samples = [], total = 0, reach = 0, progress = ScrollTrigger && !reduceMotion ? 0 : 1;

    // How much of the thread lies above a given height, so its tip keeps level with the reading line
    var lengthAt = function (y) {
      if (!samples.length || y >= samples[samples.length - 1].y) return total;
      if (y <= samples[0].y) return 0;
      var lo = 0, hi = samples.length - 1;
      while (hi - lo > 1) {
        var mid = (lo + hi) >> 1;
        if (samples[mid].y < y) lo = mid; else hi = mid;
      }
      var a = samples[lo], b = samples[hi];
      return a.l + (b.l - a.l) * (b.y > a.y ? (y - a.y) / (b.y - a.y) : 0);
    };

    var render = function () {
      var drawn = progress >= 1 ? total : lengthAt(progress * reach);
      line.style.strokeDashoffset = String(total - drawn);
      tip.classList.toggle('is-reached', total > 0 && drawn >= total - 1);
      var current = null;
      visible.forEach(function (card) {
        var reached = progress > 0 && card.at <= drawn + 1;
        card.node.classList.toggle('is-reached', reached);
        card.li.classList.toggle('is-reached', reached);
        if (reached) current = card;
        if (reached && !card.typed && card.units.length) type(card);
      });
      visible.forEach(function (card) {
        card.node.classList.toggle('is-current', card === current);
        card.li.classList.toggle('is-current', card === current);
      });
    };

    // One smooth bend between two points, leaving and arriving straight down
    var segment = function (a, b) {
      var dy = b[1] - a[1];
      if (Math.abs(a[0] - b[0]) < 1) return ' L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
      return ' C' + a[0].toFixed(1) + ' ' + (a[1] + dy * 0.5).toFixed(1) + ' ' + b[0].toFixed(1) + ' ' + (b[1] - dy * 0.5).toFixed(1) + ' ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
    };

    var layout = function () {
      visible = cards.filter(function (card) { return !card.li.hidden; });
      var zig = wide.matches;
      wrap.classList.toggle('is-zigzag', zig);
      wrap.classList.toggle('is-through', !zig);
      cards.forEach(function (card) {
        card.node.hidden = card.li.hidden;
        card.li.style.top = '';
      });
      visible.forEach(function (card, i) {
        card.li.classList.toggle('t-right', i % 2 === 1);
        card.index.innerHTML = '<b>' + pad(i + 1) + '</b> / ' + pad(visible.length);
        card.node.textContent = pad(i + 1);
        card.node.setAttribute('aria-label', 'Go to ' + pad(i + 1) + ': ' + $('h3', card.li).textContent);
      });

      // Wide screens: the next card starts where the one before ends, on the other side, and never above the card two back
      var boxes = [], bottom = 0;
      visible.forEach(function (card, i) {
        var top = card.li.offsetTop;
        if (zig) {
          top = i === 0 ? 0 : boxes[i - 1].bottom - 40;
          if (i > 1) top = Math.max(top, boxes[i - 2].bottom + 40);
          card.li.style.top = top + 'px';
        }
        var box = { top: top, bottom: top + card.li.offsetHeight, left: card.li.offsetLeft, right: card.li.offsetLeft + card.li.offsetWidth };
        boxes.push(box);
        bottom = Math.max(bottom, box.bottom);
      });
      wrap.style.height = zig ? bottom + 'px' : '';

      if (!visible.length) {
        track.setAttribute('d', '');
        line.setAttribute('d', '');
        tip.style.display = 'none';
        samples = [];
        total = reach = 0;
        return;
      }

      // Markers sit on the inner top corners on wide screens, or on the top edges on narrow ones, where the thread goes in behind the card
      var points = [], nodeAt = [];
      visible.forEach(function (card, i) {
        var box = boxes[i], right = i % 2 === 1;
        var x = zig ? (right ? box.left - 14 : box.right + 14) : box.left + (box.right - box.left) * (right ? 0.3 : 0.7);
        var y = zig ? box.top + HEAD : box.top;
        card.node.style.left = x + 'px';
        card.node.style.top = y + 'px';
        card.li.style.transformOrigin = zig ? (right ? '0 ' : '100% ') + HEAD + 'px' : (right ? '30%' : '70%') + ' 0';
        nodeAt.push(points.length);
        points.push([x, y]);
        if (!zig) points.push([x, box.bottom]);
      });

      // The thread ends just above the centred achievements heading
      var base = wrap.getBoundingClientRect();
      if (goal) {
        var head = goal.getBoundingClientRect();
        reach = head.top - base.top;
        points.push([head.left - base.left + head.width / 2, reach - 16]);
      } else {
        reach = wrap.offsetHeight;
      }

      var d = 'M' + points[0][0].toFixed(1) + ' ' + points[0][1].toFixed(1), lengths = [0];
      for (var k = 1; k < points.length; k++) {
        d += segment(points[k - 1], points[k]);
        probe.setAttribute('d', d);
        lengths.push(probe.getTotalLength());
      }
      track.setAttribute('d', d);
      line.setAttribute('d', d);
      total = lengths[lengths.length - 1];
      line.style.strokeDasharray = total + ' ' + total;
      visible.forEach(function (card, i) { card.at = lengths[nodeAt[i]]; });
      var end = points[points.length - 1];
      tip.style.display = goal ? '' : 'none';
      tip.setAttribute('cx', end[0].toFixed(1));
      tip.setAttribute('cy', end[1].toFixed(1));

      // The thread only ever heads down, so sampling it once maps any height to the length drawn so far
      samples = [];
      var count = Math.max(2, Math.ceil(total / 6));
      for (var s = 0; s <= count; s++) {
        var l = total * s / count;
        samples.push({ l: l, y: probe.getPointAtLength(l).y });
      }
    };

    var queued = false;
    var relayout = function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        layout();
        render();
        if (ScrollTrigger) ScrollTrigger.refresh();
      });
    };
    layout();
    render();
    if ('ResizeObserver' in window) {
      var watcher = new ResizeObserver(relayout);
      watcher.observe(wrap);
      items.forEach(function (li) { watcher.observe(li); });
    } else {
      window.addEventListener('resize', relayout);
    }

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
        relayout();
      });
    });

    // The tip follows a line 60% down the screen, from the top of the timeline to the achievements heading
    if (animate) {
      // Each card zooms out of its marker as it scrolls up to that line
      wrap.classList.add('is-zoom');
      cards.forEach(function (card) {
        gsap.fromTo(card.li, { scale: 0.82, opacity: 0.35 }, {
          scale: 1, opacity: 1, ease: 'none',
          scrollTrigger: { trigger: card.li, start: 'top bottom', end: 'top 60%', scrub: 0.5 }
        });
      });
      var state = { p: 0 };
      gsap.to(state, {
        p: 1, ease: 'none',
        onUpdate: function () { progress = state.p; render(); },
        scrollTrigger: { trigger: wrap, start: 'top 60%', endTrigger: goal || wrap, end: goal ? 'top 60%' : 'bottom 60%', scrub: 0.6 }
      });
    }
  })();

  /* ---------- Clipping viewer ---------- */
  // Full-screen reader: swipe or arrows move on; pinch, wheel, click or double tap zoom. Returns null while there are no pictures
  function clipViewer(pictures) {
    if (!pictures.length || !window.HTMLDialogElement) return null;
    var dialog = document.createElement('dialog');
    dialog.className = 'clip-view';
    dialog.setAttribute('aria-label', 'Newspaper clipping');
    dialog.innerHTML = '<div class="clip-stage"><img alt=""></div><div class="clip-bar"><p aria-live="polite"></p>' +
      '<button type="button" class="clip-prev" aria-label="Previous clipping">&larr;</button>' +
      '<button type="button" class="clip-next" aria-label="Next clipping">&rarr;</button>' +
      '<button type="button" class="clip-close" aria-label="Close">&times;</button></div>';
    document.body.appendChild(dialog);
    var stage = $('.clip-stage', dialog), image = $('img', stage), text = $('p', dialog);
    var at = 0, zoom = 1, x = 0, y = 0, fingers = new Map(), pinch = 0, travel = 0, startX = 0, lastTap = 0;

    var place = function (smooth) {
      var spareX = Math.max(0, (image.offsetWidth * zoom - stage.clientWidth) / 2);
      var spareY = Math.max(0, (image.offsetHeight * zoom - stage.clientHeight) / 2);
      x = Math.max(-spareX, Math.min(spareX, x));
      y = Math.max(-spareY, Math.min(spareY, y));
      image.style.transitionDuration = smooth ? '' : '0s';
      image.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + zoom + ')';
      stage.classList.toggle('is-zoomed', zoom > 1);
    };
    // Zooms around a point on the screen, so what is under the finger or pointer stays there
    var zoomTo = function (next, clientX, clientY, smooth) {
      var box = stage.getBoundingClientRect();
      var fromX = clientX - box.left - box.width / 2, fromY = clientY - box.top - box.height / 2;
      next = Math.max(1, Math.min(6, next));
      x = fromX - (fromX - x) * next / zoom;
      y = fromY - (fromY - y) * next / zoom;
      zoom = next;
      place(smooth);
    };
    var show = function (index) {
      at = (index + pictures.length) % pictures.length;
      var picture = pictures[at], note = $('figcaption', picture.closest('.clip'));
      image.src = picture.dataset.full || picture.src;
      image.alt = picture.alt;
      text.textContent = note ? note.textContent : picture.alt;
      if (pictures.length > 1) text.appendChild(document.createElement('span')).textContent = (at + 1) + ' of ' + pictures.length;
      zoom = 1;
      x = y = 0;
      place(false);
    };
    var spread = function () {
      var two = Array.from(fingers.values());
      return { size: Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y), x: (two[0].x + two[1].x) / 2, y: (two[0].y + two[1].y) / 2 };
    };

    $('.clip-prev', dialog).hidden = $('.clip-next', dialog).hidden = pictures.length < 2;
    $('.clip-prev', dialog).addEventListener('click', function () { show(at - 1); });
    $('.clip-next', dialog).addEventListener('click', function () { show(at + 1); });
    $('.clip-close', dialog).addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' && pictures.length > 1) show(at + 1);
      if (e.key === 'ArrowLeft' && pictures.length > 1) show(at - 1);
    });
    stage.addEventListener('wheel', function (e) { e.preventDefault(); zoomTo(zoom * Math.exp(-e.deltaY * 0.002), e.clientX, e.clientY, false); }, { passive: false });
    stage.addEventListener('dragstart', function (e) { e.preventDefault(); });
    stage.addEventListener('pointerdown', function (e) {
      stage.setPointerCapture(e.pointerId);
      if (!fingers.size) { travel = 0; startX = e.clientX; }
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, onImage: e.target === image });
      if (fingers.size === 2) pinch = spread().size;
    });
    stage.addEventListener('pointermove', function (e) {
      var finger = fingers.get(e.pointerId);
      if (!finger) return;
      var dx = e.clientX - finger.x, dy = e.clientY - finger.y;
      finger.x = e.clientX;
      finger.y = e.clientY;
      travel += Math.abs(dx) + Math.abs(dy);
      if (fingers.size === 2) {
        var now = spread();
        zoomTo(zoom * now.size / pinch, now.x, now.y, false);
        pinch = now.size;
        startX = null;  // a pinch is never also a swipe
      } else if (zoom > 1) {
        x += dx;
        y += dy;
        place(false);
      }
    });
    stage.addEventListener('pointerup', function (e) {
      var finger = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      if (!finger || fingers.size || startX === null) return;
      var moved = e.clientX - startX;
      if (zoom === 1 && Math.abs(moved) > 60 && pictures.length > 1) return show(at + (moved < 0 ? 1 : -1));
      if (travel > 10) return;
      if (!finger.onImage) return dialog.close();
      // Touch needs two taps, as a single one is how people steady the page; a mouse click zooms at once
      if (e.pointerType !== 'mouse' && e.timeStamp - lastTap > 350) { lastTap = e.timeStamp; return; }
      lastTap = 0;
      zoomTo(zoom > 1 ? 1 : 2.5, e.clientX, e.clientY, true);
    });
    stage.addEventListener('pointercancel', function (e) { fingers.delete(e.pointerId); });

    var openers = pictures.map(function (picture, index) {
      var opener = document.createElement('button');
      opener.type = 'button';
      opener.className = 'clip-open';
      opener.setAttribute('aria-label', 'Read clipping: ' + picture.alt);
      picture.parentNode.insertBefore(opener, picture);
      opener.appendChild(picture);
      // Pointer taps come through the newspaper, which also has to tell them from page turns; this is for the keyboard
      opener.addEventListener('click', function (e) { if (e.detail === 0) open(index); });
      return opener;
    });
    var open = function (index) { fingers.clear(); dialog.showModal(); show(index); };
    return function (opener) { open(openers.indexOf(opener)); };
  }

  /* ---------- Newspaper of achievements ---------- */
  // Leaves turn around the spine like a newspaper: drag a page (or its dog-eared corner) across, tap it, or use the
  // arrows. A drag past the middle completes the turn; a shorter one lets the page fall back. Phones show one page at a
  // time, so every other step turns a leaf and the steps between slide over to the facing page.
  (function newspaper() {
    var paper = $('[data-paper]');
    if (!paper) return;
    var book = $('.paper-book', paper);
    var leaves = $$('.leaf', book);
    var prev = $('.paper-prev', paper), next = $('.paper-next', paper), count = $('.paper-count', paper);
    var phone = window.matchMedia('(max-width: 640px)');
    var total = leaves.length * 2;
    var page = 0;  // phones: the page in view, 0 to total - 1; wider screens: twice the leaves turned

    var turnedFor = function (at) { return phone.matches ? Math.ceil(at / 2) : at / 2; };
    var setTurn = function (leaf, angle) {
      leaf.style.setProperty('--turn', angle + 'deg');
      // A page is darkest half way over, when it stands upright to the light
      var shade = (Math.sin(Math.abs(angle) * Math.PI / 180) * 0.9).toFixed(2);
      $$('.face', leaf).forEach(function (face) { face.style.setProperty('--shade', shade); });
    };
    var layout = function () {
      var turned = turnedFor(page);
      var onLeft = phone.matches && page % 2 === 1;
      leaves.forEach(function (leaf, i) {
        var isTurned = i < turned;
        leaf.style.zIndex = isTurned ? i + 1 : leaves.length - i;
        setTurn(leaf, isTurned ? -180 : 0);
        var frontShown = i === turned && !onLeft, backShown = i === turned - 1 && (!phone.matches || onLeft);
        $('.front', leaf).setAttribute('aria-hidden', frontShown ? 'false' : 'true');
        $('.back', leaf).setAttribute('aria-hidden', backShown ? 'false' : 'true');
        $$('.clip-open', leaf).forEach(function (btn) { btn.tabIndex = btn.closest('.face').getAttribute('aria-hidden') === 'false' ? 0 : -1; });
      });
      book.classList.toggle('at-start', turned === 0);
      book.classList.toggle('at-end', turned === leaves.length);
      book.classList.toggle('show-left', onLeft);
      var last = phone.matches ? total - 1 : total;
      prev.disabled = page === 0;
      next.disabled = page >= last;
      var label;
      if (phone.matches) label = String(page + 1);
      else label = turned === 0 ? '1' : turned === leaves.length ? String(total) : (turned * 2) + '-' + (turned * 2 + 1);
      count.textContent = label + ' / ' + total;
    };
    var step = phone.matches ? 1 : 2;
    var go = function (to) { page = Math.max(0, Math.min(phone.matches ? total - 1 : total, to)); layout(); };
    prev.addEventListener('click', function () { go(page - step); });
    next.addEventListener('click', function () { go(page + step); });
    paper.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { go(page + step); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { go(page - step); e.preventDefault(); }
    });
    phone.addEventListener && phone.addEventListener('change', function () {
      step = phone.matches ? 1 : 2;
      page = phone.matches ? Math.min(page, total - 1) : Math.ceil(page / 2) * 2;
      go(page);
    });

    // A tap on a clipping that has a picture opens it; anywhere else on the page a tap turns it
    var openClip = clipViewer($$('.clip img', book));
    if (openClip) $('.paper-hint').textContent = 'Swipe to turn the page, tap a clipping to read it';

    var drag = null;
    book.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var rect = book.getBoundingClientRect();
      drag = { spine: rect.left + rect.width / 2, pageW: rect.width / 2, startX: e.clientX, moved: false, leaf: null, angle: 0, clip: e.target.closest('.clip-open') };
      book.setPointerCapture(e.pointerId);
    });
    book.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.startX;
      if (!drag.moved) {
        if (Math.abs(dx) < 6) return;
        drag.moved = true;
        // Pick the leaf to lift: the right-hand page turns over going forward, the left-hand page turns back
        var turned = turnedFor(page);
        var onLeft = phone.matches ? page % 2 === 1 : e.clientX < drag.spine;
        drag.forward = phone.matches ? dx < 0 : !onLeft;
        // On a phone, swiping on toward the page beside the one in view only slides over to it
        if (phone.matches && onLeft === drag.forward) return;
        var index = drag.forward ? turned : turned - 1;
        if (index < 0 || index >= leaves.length) return;
        drag.leaf = leaves[index];
        drag.leaf.style.zIndex = leaves.length + 1;
        drag.leaf.classList.add('is-dragging');
      }
      if (!drag.leaf) return;
      var x = Math.max(-1, Math.min(1, (e.clientX - drag.spine) / drag.pageW));
      // Wide screens: the page edge stays under the pointer. Phones: one page width of swipe turns the page all the way
      if (phone.matches) drag.angle = drag.forward ? -180 * (1 - Math.max(0, x)) : 180 * Math.min(0, x);
      else drag.angle = -90 + Math.asin(x) * 180 / Math.PI;
      setTurn(drag.leaf, drag.angle);
    });
    var release = function (e) {
      if (!drag) return;
      var finished = drag;
      drag = null;
      if (!finished.moved && finished.clip) { openClip(finished.clip); return; }
      if (!finished.moved) {  // a tap turns the page
        var rect = book.getBoundingClientRect();
        var ahead = phone.matches ? e.clientX > window.innerWidth / 2 : e.clientX >= rect.left + rect.width / 2;
        go(page + (ahead ? step : -step));
        return;
      }
      if (!finished.leaf) { go(page + (finished.forward ? step : -step)); return; }
      finished.leaf.classList.remove('is-dragging');
      var done = finished.forward ? finished.angle < -90 : finished.angle > -90;
      go(done ? page + (finished.forward ? step : -step) : page);
    };
    book.addEventListener('pointerup', release);
    book.addEventListener('pointercancel', function () { if (drag && drag.leaf) drag.leaf.classList.remove('is-dragging'); drag = null; layout(); });
    book.addEventListener('dragstart', function (e) { e.preventDefault(); });
    layout();

    // The first time the paper is in view its front page lifts once, to show that it turns
    if (!reduceMotion && 'IntersectionObserver' in window) {
      var peek = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        peek.disconnect();
        if (page || drag) return;
        setTurn(leaves[0], -28);
        setTimeout(function () { if (!page && !drag) setTurn(leaves[0], 0); }, 700);
      }, { threshold: 0.6 });
      peek.observe(leaves[0]);
    }
  })();

  /* ---------- Creative gallery + hero parallax ---------- */
  // The cards are doubled into one track so the loop wraps seamlessly (the copies stay out of the tab order). Every frame
  // bends them onto the inside of a cylinder: the further a card sits from the middle of the screen, the more it turns
  // and grows. Card centres are measured once per resize, so the loop itself never reads layout.
  (function () {
    var row = $('.creative .slide-row');
    if (!row) return;
    var track = document.createElement('div');
    track.className = 'slide-track';
    while (row.firstChild) track.appendChild(row.firstChild);
    row.appendChild(track);
    Array.prototype.slice.call(track.children).forEach(function (card) {
      var copy = card.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      $$('a', copy).forEach(function (link) { link.tabIndex = -1; });
      track.appendChild(copy);
    });
    var cards = $$('.slide-card', track);
    var cardCentres = [], loopWidth = 1, rowLeft = 0, viewCentre = 0, halfView = 1, flat = false;
    var offset = 0, lastTime = 0, frame = 0;
    var playing = !reduceMotion, hovered = false, onScreen = false;
    var speed = 0.045;

    function measure() {
      loopWidth = track.scrollWidth / 2 || 1;
      rowLeft = row.getBoundingClientRect().left;
      viewCentre = window.innerWidth / 2;
      halfView = Math.max(viewCentre, 1);
      flat = window.innerWidth <= 900;  // phones and tablets: a flat strip, not the cylinder
      cardCentres = cards.map(function (card) { return card.offsetLeft + card.offsetWidth / 2; });
    }
    function bend() {
      track.style.transform = 'translate3d(' + offset.toFixed(2) + 'px,0,0)';
      cards.forEach(function (card, index) {
        var distance = (rowLeft + offset + cardCentres[index] - viewCentre) / halfView;
        distance = Math.max(-1.25, Math.min(1.25, distance));
        if (flat) {  // the middle card full size, the ones beside it a little smaller
          card.style.transform = 'scale(' + (1 - 0.1 * Math.min(1, Math.abs(distance) * 1.4)).toFixed(3) + ')';
          return;
        }
        // Landscape cards turn hard towards the edges, which narrows them on screen, so they can grow there without overlapping
        card.style.transform = 'perspective(900px) rotateY(' + (-distance * 50).toFixed(2) + 'deg) scale(' + (0.84 + 0.7 * distance * distance).toFixed(3) + ')';
      });
    }
    function running() { return playing && !hovered && !dragging && onScreen; }
    function wrapOffset() {
      while (offset > 0) offset -= loopWidth;
      while (offset <= -loopWidth) offset += loopWidth;
    }
    // Flat strip: it steps a card at a time, easing the next one into the middle and holding it there for a moment
    var remaining = 0, holdUntil = 0, HOLD = 2200;
    function cardDelta(next) {  // how far the track must move to centre the next card (or the nearest one)
      var best = null;
      cardCentres.forEach(function (centre) {
        var delta = rowLeft + offset + centre - viewCentre;
        if (next ? delta > 4 && (best === null || delta < best) : best === null || Math.abs(delta) < Math.abs(best)) best = delta;
      });
      return best || 0;
    }
    function tick(time) {
      frame = 0;
      var dt = lastTime ? Math.min(time - lastTime, 64) : 0;
      if (!flat) offset -= dt * speed;
      else if (Math.abs(remaining) > 0.5) {
        var move = remaining * (1 - Math.exp(-dt / 160));
        offset -= move; remaining -= move;
      } else {
        remaining = 0;
        if (!holdUntil) holdUntil = time + HOLD;
        else if (time >= holdUntil) { holdUntil = 0; remaining = cardDelta(true); }
      }
      lastTime = time;
      wrapOffset();
      bend();
      if (running()) frame = requestAnimationFrame(tick);
    }
    function update() {
      if (running() && !frame) { lastTime = 0; frame = requestAnimationFrame(tick); }
      else if (!running() && frame) { cancelAnimationFrame(frame); frame = 0; }
    }
    function setHovered(value) { hovered = value; update(); }

    // Drag, swipe or scroll sideways to spin the cylinder by hand; a drag past a few pixels swallows the click that ends it
    var dragging = false, dragMoved = false, dragStartX = 0, dragStartOffset = 0;
    row.addEventListener('pointerdown', function (event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      dragging = true; dragMoved = false; dragStartX = event.clientX; dragStartOffset = offset;
      update();
    });
    row.addEventListener('pointermove', function (event) {
      if (!dragging) return;
      var dragDistance = event.clientX - dragStartX;
      if (!dragMoved && Math.abs(dragDistance) > 6) {
        dragMoved = true;
        row.classList.add('is-dragging');
        if (row.setPointerCapture) row.setPointerCapture(event.pointerId);
      }
      if (!dragMoved) return;
      offset = dragStartOffset + dragDistance;
      wrapOffset();
      bend();
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      row.classList.remove('is-dragging');
      if (flat) { remaining = cardDelta(false); holdUntil = 0; }  // settle on the nearest card
      update();
    }
    row.addEventListener('pointerup', endDrag);
    row.addEventListener('pointercancel', endDrag);
    row.addEventListener('click', function (event) {
      if (!dragMoved) return;
      dragMoved = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    row.addEventListener('dragstart', function (event) { event.preventDefault(); });
    row.addEventListener('wheel', function (event) {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      offset -= event.deltaX;
      wrapOffset();
      bend();
    }, { passive: false });

    row.addEventListener('pointerenter', function (event) { if (event.pointerType === 'mouse') setHovered(true); });
    row.addEventListener('pointerleave', function (event) { if (event.pointerType === 'mouse') setHovered(false); });
    row.addEventListener('focusin', function () { setHovered(true); });
    row.addEventListener('focusout', function () { setHovered(false); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { onScreen = entries[0].isIntersecting; update(); }).observe(row);
    } else {
      onScreen = true;
    }
    function settle() { measure(); if (flat) { remaining = cardDelta(false); holdUntil = 0; } bend(); }
    window.addEventListener('resize', settle);
    window.addEventListener('load', settle);
    settle();
    update();
  })();
  if (ScrollTrigger && !reduceMotion) {
    if ($('.landing .hero-text')) gsap.to('.landing .hero-text', { y: -70, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.landing', start: 'top top', end: 'bottom 30%', scrub: true } });
  }

  /* ---------- Footer reveal ---------- */
  // The white curve shrinks while the footer slides up from under it. Only transforms move, so the page height never
  // changes mid-scroll, and the positions are read from the curve's wrapper, which nothing moves: animating the
  // wrapper's height and measuring the footer while it was itself being shifted left iOS with stale positions.
  // clamp() keeps the end reachable even when the iOS toolbar collapses and the page can scroll less far.
  (function footerReveal() {
    var wrap = $('.circle-wrap'), curve = $('.circle-wrap .circle'), contact = $('.contact');
    if (!ScrollTrigger || reduceMotion || !wrap || !curve || !contact) return;
    gsap.matchMedia().add({ desktop: '(min-width: 901px)', phone: '(max-width: 900px)' }, function (ctx) {
      var wide = ctx.conditions.desktop;
      gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: wrap, start: 'top bottom', end: wide ? 'max' : 'clamp(top 10%)', scrub: true, invalidateOnRefresh: true }
      })
        .fromTo(curve, { scaleY: 1 }, { scaleY: 0 }, 0)
        .fromTo(contact, { y: wide ? -300 : -140 }, { y: 0 }, 0);
    });
  })();

  /* ---------- Back to top ---------- */
  $$('.to-top').forEach(function (link) {
    link.addEventListener('click', function (e) {
      var top = document.getElementById('top');
      if (!top) return;
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      // Keyboard users continue from the top of the page, not from the footer
      if (!top.hasAttribute('tabindex')) top.setAttribute('tabindex', '-1');
      top.focus({ preventScroll: true });
    });
  });

  /* ---------- Copy email ---------- */
  $$('.copy-email').forEach(function (btn) {
    if (!navigator.clipboard) return;
    var label = $('span', btn), before = label.textContent, timer = 0;
    var say = function (message) {
      label.textContent = message;
      clearTimeout(timer);
      timer = setTimeout(function () { label.textContent = before; }, 2000);
    };
    btn.hidden = false;
    btn.addEventListener('click', function () {
      navigator.clipboard.writeText(btn.dataset.copy).then(function () { say('Copied'); }, function () { say('Not copied'); });
    });
  });

  /* ---------- Local time (Bangalore) ---------- */
  (function clock() {
    var els = $$('#local-time-page');
    if (!els.length || !window.Intl) return;
    var fmt = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
    var tick = function () { var t = fmt.format(new Date()) + ' IST'; els.forEach(function (el) { el.textContent = t; }); };
    tick();
    setInterval(tick, 30000);
  })();
})();
