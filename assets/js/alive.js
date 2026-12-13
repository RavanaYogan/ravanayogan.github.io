/* Alive: the typed hero, its fireflies, the live project cards and the scroll story on the home page.
   Everything here is optional polish: with reduced motion it settles into a still page, and without JS the
   HTML already reads correctly. */
(function () {
  'use strict';

  var html = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var phone = window.matchMedia('(max-width: 900px)').matches;
  var saveData = !!(navigator.connection && navigator.connection.saveData);
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // Hero effects start once the preloader curtain has lifted (site.js sends intro:end), or straight away on repeat visits
  var whenIntroDone = function (fn) {
    if (!html.classList.contains('intro')) { fn(); return; }
    var done = false;
    var go = function () { if (!done) { done = true; fn(); } };
    document.addEventListener('intro:end', go, { once: true });
    // Safety net only: the intro (words, curtain, photo zoom) normally ends well before this
    setTimeout(go, 12000);
  };

  /* ---------- Typed name and cycling roles ---------- */
  (function typing() {
    var nameEl = $('.hero-name[data-type]');
    var roleEl = $('.hero-role[data-roles]');
    if (!nameEl || !roleEl) return;
    var roles = roleEl.dataset.roles.split('|');
    var spoken = $('.visually-hidden', nameEl.parentNode);
    if (reduceMotion) {
      // Still text that already says everything, so the hidden copy would only repeat it
      roleEl.textContent = roles.join(' · ');
      if (spoken) spoken.textContent = '';
      return;
    }
    var name = nameEl.dataset.type;
    var caret = document.createElement('i');
    caret.className = 'caret';
    caret.setAttribute('aria-hidden', 'true');
    // Screen readers get the full heading once, from the hidden copy; the moving letters are for the eyes only
    if (spoken) spoken.textContent = name + ', ' + roles.slice(0, -1).join(', ') + ' and ' + roles[roles.length - 1];
    nameEl.setAttribute('aria-hidden', 'true');
    roleEl.setAttribute('aria-hidden', 'true');
    nameEl.textContent = '';
    roleEl.textContent = '';
    var write = function (el, text) {
      el.textContent = text;
      el.appendChild(caret);
    };

    var heroOnScreen = true;
    var landing = $('.landing');
    if (landing && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { heroOnScreen = entries[0].isIntersecting; }).observe(landing);
    }
    var wait = function (ms, fn) {
      // While the hero is scrolled away the cycle holds still, and picks up again when it comes back
      setTimeout(function tick() { if (heroOnScreen && !document.hidden) fn(); else setTimeout(tick, 400); }, ms);
    };

    var typeName = function (i) {
      write(nameEl, name.slice(0, i));
      if (i < name.length) wait(110 + Math.random() * 60, function () { typeName(i + 1); });
      else wait(500, function () { typeRole(0, 0); });
    };
    var typeRole = function (r, i) {
      var role = roles[r];
      write(roleEl, role.slice(0, i));
      if (i < role.length) wait(55 + Math.random() * 45, function () { typeRole(r, i + 1); });
      else wait(1900, function () { eraseRole(r, role.length); });
    };
    var eraseRole = function (r, i) {
      write(roleEl, roles[r].slice(0, i));
      if (i > 0) wait(28, function () { eraseRole(r, i - 1); });
      else wait(320, function () { typeRole((r + 1) % roles.length, 0); });
    };
    write(nameEl, '');
    whenIntroDone(function () { wait(250, function () { typeName(1); }); });
  })();

  /* ---------- Fireflies ---------- */
  // A few warm specks drift up through the mist between the hills and the rider. Each is a CSS animation on its own
  // layer (transform and opacity only), so nothing in the hero or the header above it is repainted while they move.
  (function motes() {
    var landing = $('.landing');
    var inner = landing && $('.landing-inner', landing);
    if (!landing || !inner || reduceMotion) return;
    var box = document.createElement('div');
    box.className = 'hero-motes';
    box.setAttribute('aria-hidden', 'true');
    var count = phone ? 11 : 22;
    var rand = function (a, b) { return a + Math.random() * (b - a); };
    for (var i = 0; i < count; i++) {
      var mote = document.createElement('i');
      var duration = rand(9, 17);
      mote.style.cssText = '--x:' + rand(4, 96).toFixed(1) + '%;--y:' + rand(40, 96).toFixed(1) + '%;--s:' + rand(4, 9).toFixed(1) + 'px;' +
        '--dur:' + duration.toFixed(1) + 's;--delay:' + (-rand(0, duration)).toFixed(1) + 's;--dx:' + rand(-70, 70).toFixed(0) + 'px;' +
        '--rise:' + rand(120, 280).toFixed(0) + 'px;--glow:' + rand(.45, 1).toFixed(2);
      box.appendChild(mote);
    }
    landing.insertBefore(box, inner);
    // They rest while the hero is scrolled away or the tab is hidden
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { box.classList.toggle('is-paused', !entries[0].isIntersecting); }).observe(landing);
    }
    whenIntroDone(function () { box.classList.add('is-on'); });
  })();

  /* ---------- Live project cards ---------- */
  (function cards() {
    var cards = $$('.live-card');
    if (!cards.length) return;

    // Stars come live from the GitHub API, summed over each card's repos and kept for an hour so repeat
    // visits never spend the 60-requests-an-hour limit. The numbers in the HTML stay if anything fails.
    var CACHE = 'gh-stars-v1', HOUR = 36e5;
    var cache = {};
    try { cache = JSON.parse(localStorage.getItem(CACHE)) || {}; } catch (e) { cache = {}; }
    var getStars = function (repo) {
      var hit = cache[repo];
      if (hit && Date.now() - hit.t < HOUR) return Promise.resolve(hit.n);
      return fetch('https://api.github.com/repos/RavanaYogan/' + repo, { headers: { Accept: 'application/vnd.github+json' } })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (data) {
          cache[repo] = { n: data.stargazers_count, t: Date.now() };
          try { localStorage.setItem(CACHE, JSON.stringify(cache)); } catch (e) {}
          return data.stargazers_count;
        });
    };
    var loadStars = function () {
      cards.forEach(function (card) {
        var badge = $('.live-stars', card);
        var repos = (card.dataset.repos || '').split(',').filter(Boolean);
        if (!badge || !repos.length) return;
        Promise.all(repos.map(getStars)).then(function (counts) {
          var total = counts.reduce(function (a, b) { return a + b; }, 0);
          $('b', badge).textContent = total;
          badge.classList.add('is-live');
          var label = badge.getAttribute('aria-label') || '';
          badge.setAttribute('aria-label', label.replace(/\d+ stars?$/, total + (total === 1 ? ' star' : ' stars')));
          badge.title = 'Live from GitHub' + (repos.length > 1 ? ', across ' + repos.join(' and ') : '');
        }).catch(function () {});
      });
    };
    // Fetched once the cards come near the screen, so the hero never waits on GitHub
    if ('IntersectionObserver' in window) {
      var starIO = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { starIO.disconnect(); loadStars(); }
      }, { rootMargin: '400px 0px' });
      cards.forEach(function (c) { starIO.observe(c); });
    } else {
      loadStars();
    }

    // Demo clips: nothing downloads until a card is hovered (mouse) or mostly on screen (touch);
    // reduced motion and data saver keep the still image
    var canPlay = !reduceMotion && !saveData;
    var play = function (card) {
      var media = $('.live-media', card), video = $('video', card);
      if (!canPlay || !video || !video.dataset.src) return;
      if (!video.src) video.src = video.dataset.src;
      var p = video.play();
      if (p && p.then) p.then(function () { media.classList.add('is-playing'); }).catch(function () {});
      else media.classList.add('is-playing');
    };
    var pause = function (card) {
      var media = $('.live-media', card), video = $('video', card);
      if (!video || !video.src) return;
      video.pause();
      media.classList.remove('is-playing');
    };
    if (finePointer) {
      cards.forEach(function (card) {
        card.addEventListener('mouseenter', function () { play(card); });
        card.addEventListener('mouseleave', function () { pause(card); });
        card.addEventListener('focusin', function () { play(card); });
        card.addEventListener('focusout', function () { pause(card); });
      });
    } else if ('IntersectionObserver' in window) {
      // The clip area is watched, not the whole card: on a phone a card can be taller than 60% of the screen
      var playIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var card = e.target.closest('.live-card');
          if (e.isIntersecting) play(card); else pause(card);
        });
      }, { threshold: 0.6 });
      cards.forEach(function (c) { var media = $('.live-media', c); if (media) playIO.observe(media); });
    }

    // Tilt towards the cursor, with a soft glare where it points; mouse only, never with reduced motion
    if (!finePointer || reduceMotion) return;
    cards.forEach(function (card) {
      var frame = 0, ex = 0, ey = 0;
      var apply = function () {
        frame = 0;
        var rect = card.getBoundingClientRect();
        var x = (ex - rect.left) / rect.width, y = (ey - rect.top) / rect.height;
        card.style.setProperty('--ry', ((x - 0.5) * 12).toFixed(2) + 'deg');
        card.style.setProperty('--rx', ((0.5 - y) * 10).toFixed(2) + 'deg');
        card.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      };
      card.addEventListener('mouseenter', function () {
        card.classList.add('is-tilting');
        card.style.setProperty('--glare', '1');
      });
      card.addEventListener('mousemove', function (e) {
        ex = e.clientX;
        ey = e.clientY;
        if (!frame) frame = requestAnimationFrame(apply);
      });
      card.addEventListener('mouseleave', function () {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        card.classList.remove('is-tilting');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--glare', '0');
      });
    });
  })();

  /* ---------- Scroll story ---------- */
  (function rise() {
    var els = $$('.rise');
    if (!els.length) return;
    if (reduceMotion || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (el) { io.observe(el); });
  })();

  // The red thread fills up to a reading line 60% down the screen; each milestone lights up as the thread reaches it
  (function journey() {
    var wrap = $('.journey-wrap');
    if (!wrap) return;
    var fill = $('.journey-fill', wrap);
    var items = $$('.journey-item', wrap);
    var track = $('.journey-track', wrap);
    if (reduceMotion) {
      items.forEach(function (li) { li.classList.add('is-on'); });
      return;
    }
    var ticking = false;
    var update = function () {
      ticking = false;
      var rect = track.getBoundingClientRect();
      var line = window.innerHeight * 0.6;
      var p = Math.max(0, Math.min(1, (line - rect.top) / rect.height));
      fill.style.setProperty('--p', p.toFixed(4));
      var reach = rect.top + p * rect.height;
      items.forEach(function (li) {
        var node = $('.journey-node', li).getBoundingClientRect();
        li.classList.toggle('is-on', reach >= node.top + node.height / 2 - 1);
      });
    };
    var request = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    update();
  })();
})();
