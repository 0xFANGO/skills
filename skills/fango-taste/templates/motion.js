/*!
 * fango-taste v2 · Zero-Dependency Micro-Interaction Engine (<12 KB)
 * Works as a plain <script src="motion.js"> (exposes window.FangoMotion) or ES module.
 * Features: 1px pointer border spotlight, spring segmented control, modal Cmd+K command palette
 * & slide-over drawer with focus trap + focus restore, numeric odometer roll, optical tick-ruler,
 * split media parallax, mask-clip reveal, LO-FI toggle, teardown handle, and muted-by-default ticks.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FangoMotion = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  const prefersReduced = () =>
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isLofi = () =>
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-lofi') === 'true';

  const FOCUSABLE_SEL =
    'a[href], button:not([disabled]):not([hidden]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  let soundEnabled = false;
  let audioCtx = null;

  function playTick(freq = 640, dur = 0.018) {
    if (!soundEnabled || prefersReduced() || isLofi()) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, audioCtx.currentTime + dur);
      gain.gain.setValueAtTime(0.032, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch {}
  }

  function getFocusable(container) {
    return [...container.querySelectorAll(FOCUSABLE_SEL)].filter(
      (el) => !el.hidden && el.offsetParent !== null
    );
  }

  function trapFocusKeydown(e, container) {
    if (e.key !== 'Tab') return;
    const focusables = getFocusable(container);
    if (!focusables.length) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  }

  function initSpotlights(scope, signal) {
    scope.querySelectorAll('.ft-spotlight, [data-ft-spotlight]').forEach((el) => {
      if (el.dataset.ftSpotlightBound) return;
      el.dataset.ftSpotlightBound = '1';
      let raf = 0;
      el.addEventListener(
        'pointermove',
        (e) => {
          if (prefersReduced() || isLofi()) return;
          const rect = el.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          if (raf) return;
          raf = requestAnimationFrame(() => {
            el.style.setProperty('--ft-mx', `${x.toFixed(1)}px`);
            el.style.setProperty('--ft-my', `${y.toFixed(1)}px`);
            raf = 0;
          });
        },
        { signal }
      );
    });
  }

  function initSegmented(scope, signal) {
    scope.querySelectorAll('[data-ft-segmented]').forEach((group) => {
      if (group.dataset.ftSegmentedBound) return;
      group.dataset.ftSegmentedBound = '1';
      let thumb = group.querySelector('.ft-segmented-thumb');
      if (!thumb) {
        thumb = document.createElement('span');
        thumb.className = 'ft-segmented-thumb';
        thumb.setAttribute('aria-hidden', 'true');
        group.prepend(thumb);
      }
      const buttons = [...group.querySelectorAll('.ft-segmented-btn')];
      const syncThumb = (btn) => {
        if (!btn || !group.isConnected) return;
        thumb.style.width = `${btn.offsetWidth}px`;
        thumb.style.transform = `translateX(${btn.offsetLeft - 3}px)`;
      };
      const select = (btn, emit = true) => {
        buttons.forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-selected', active ? 'true' : 'false');
          b.tabIndex = active ? 0 : -1;
        });
        syncThumb(btn);
        if (emit) {
          playTick(720);
          group.dispatchEvent(
            new CustomEvent('ft:change', {
              bubbles: true,
              detail: { value: btn.dataset.value ?? btn.textContent.trim(), button: btn }
            })
          );
        }
      };
      buttons.forEach((btn, idx) => {
        btn.addEventListener('click', () => select(btn, true), { signal });
        btn.addEventListener(
          'keydown',
          (e) => {
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
            e.preventDefault();
            let targetIdx = idx;
            if (e.key === 'ArrowRight') targetIdx = (idx + 1) % buttons.length;
            else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + buttons.length) % buttons.length;
            else if (e.key === 'Home') targetIdx = 0;
            else if (e.key === 'End') targetIdx = buttons.length - 1;
            const next = buttons[targetIdx];
            next.focus();
            select(next, true);
          },
          { signal }
        );
      });
      const initial = buttons.find((b) => b.getAttribute('aria-selected') === 'true') || buttons[0];
      if (initial) {
        buttons.forEach((b) => (b.tabIndex = b === initial ? 0 : -1));
        requestAnimationFrame(() => syncThumb(initial));
        window.addEventListener(
          'resize',
          () => {
            if (!group.isConnected) return;
            const cur = buttons.find((b) => b.getAttribute('aria-selected') === 'true') || buttons[0];
            syncThumb(cur);
          },
          { signal }
        );
      }
    });
  }

  function renderOdometer(el, valueStr) {
    const text = String(valueStr);
    el.setAttribute('aria-label', text);
    el.textContent = '';
    const reduced = prefersReduced() || isLofi();
    for (const ch of text) {
      if (/\d/.test(ch) && !reduced) {
        const wrap = document.createElement('span');
        wrap.className = 'ft-odo-digit';
        wrap.setAttribute('aria-hidden', 'true');
        const reel = document.createElement('span');
        reel.className = 'ft-odo-reel';
        for (let d = 0; d <= 9; d++) {
          const s = document.createElement('span');
          s.textContent = String(d);
          reel.appendChild(s);
        }
        reel.style.transform = 'translateY(0%)';
        wrap.appendChild(reel);
        el.appendChild(wrap);
        requestAnimationFrame(() => {
          reel.style.transform = `translateY(-${Number(ch) * 10}%)`;
        });
      } else {
        const span = document.createElement('span');
        span.textContent = ch === ' ' ? '\u00A0' : ch;
        span.setAttribute('aria-hidden', 'true');
        el.appendChild(span);
      }
    }
  }

  function initOdometers(scope) {
    scope.querySelectorAll('[data-ft-odometer]').forEach((el) => {
      if (el.dataset.ftOdoBound) return;
      el.dataset.ftOdoBound = '1';
      renderOdometer(el, el.dataset.ftOdometer || el.textContent.trim());
    });
  }

  function initRulers(scope, signal) {
    scope.querySelectorAll('[data-ft-ruler]').forEach((ruler) => {
      if (ruler.dataset.ftRulerBound) return;
      ruler.dataset.ftRulerBound = '1';
      const ticks = [...ruler.querySelectorAll('.ft-tick')];
      const activate = (idx) => {
        const clamped = ((idx % ticks.length) + ticks.length) % ticks.length;
        ticks.forEach((t, i) => t.setAttribute('aria-current', i === clamped ? 'true' : 'false'));
        playTick(560 + clamped * 35, 0.015);
        ruler.dispatchEvent(
          new CustomEvent('ft:scrub', {
            bubbles: true,
            detail: { index: clamped, value: ticks[clamped]?.dataset.value ?? clamped }
          })
        );
      };
      ticks.forEach((tick, idx) => {
        tick.addEventListener('click', () => activate(idx), { signal });
        tick.addEventListener(
          'keydown',
          (e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              const n = (idx + 1) % ticks.length;
              ticks[n].focus();
              activate(n);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              const p = (idx - 1 + ticks.length) % ticks.length;
              ticks[p].focus();
              activate(p);
            }
          },
          { signal }
        );
      });
    });
  }

  function initParallax(scope, signal) {
    scope.querySelectorAll('[data-ft-parallax]').forEach((stage) => {
      if (stage.dataset.ftParallaxBound) return;
      stage.dataset.ftParallaxBound = '1';
      const strength = Number(stage.dataset.ftParallax) || 10;
      stage.addEventListener(
        'pointermove',
        (e) => {
          if (prefersReduced() || isLofi()) return;
          const r = stage.getBoundingClientRect();
          const nx = (e.clientX - r.left) / r.width - 0.5;
          const ny = (e.clientY - r.top) / r.height - 0.5;
          stage.style.setProperty('--ft-px', `${(-nx * strength).toFixed(1)}px`);
          stage.style.setProperty('--ft-py', `${(-ny * strength).toFixed(1)}px`);
          stage.style.setProperty('--ft-px-s', `${(nx * strength * 1.4).toFixed(1)}px`);
          stage.style.setProperty('--ft-py-s', `${(ny * strength * 1.4).toFixed(1)}px`);
        },
        { signal }
      );
      stage.addEventListener(
        'pointerleave',
        () => {
          stage.style.setProperty('--ft-px', '0px');
          stage.style.setProperty('--ft-py', '0px');
          stage.style.setProperty('--ft-px-s', '0px');
          stage.style.setProperty('--ft-py-s', '0px');
        },
        { signal }
      );
    });
  }

  function initReveals(scope, cleanups) {
    const els = [...scope.querySelectorAll('[data-ft-reveal]')];
    if (!els.length) return;
    if (prefersReduced() || isLofi() || typeof IntersectionObserver === 'undefined') {
      els.forEach((el) => el.setAttribute('data-ft-reveal', 'visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-ft-reveal', 'visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: '80px 0px 80px 0px' }
    );
    els.forEach((el) => io.observe(el));
    cleanups.push(() => io.disconnect());
  }

  function initCmdk(scope, signal) {
    const backdrop = scope.querySelector('[data-ft-cmdk]');
    if (!backdrop || backdrop.dataset.ftCmdkBound) return;
    backdrop.dataset.ftCmdkBound = '1';
    const panel = backdrop.querySelector('.ft-cmdk') || backdrop;
    const input = backdrop.querySelector('.ft-cmdk-input');
    const items = [...backdrop.querySelectorAll('.ft-cmdk-item')];
    const emptyEl = backdrop.querySelector('.ft-cmdk-empty');
    let activeIdx = 0;
    let lastFocused = null;

    const visibleItems = () => items.filter((it) => !it.hidden);
    const highlight = (idx) => {
      const vis = visibleItems();
      activeIdx = vis.length ? ((idx % vis.length) + vis.length) % vis.length : 0;
      vis.forEach((it, i) => it.setAttribute('aria-selected', i === activeIdx ? 'true' : 'false'));
    };

    const filter = (q) => {
      const term = q.trim().toLowerCase();
      let shown = 0;
      items.forEach((it) => {
        const hay = `${it.textContent} ${it.dataset.keywords || ''}`.toLowerCase();
        const match = !term || hay.includes(term);
        it.hidden = !match;
        if (match) shown++;
      });
      if (emptyEl) emptyEl.hidden = shown > 0;
      highlight(0);
    };

    const open = () => {
      if (!backdrop.isConnected) return;
      lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      backdrop.setAttribute('data-open', 'true');
      playTick(680);
      if (input) {
        input.value = '';
        filter('');
        input.focus();
      } else {
        const f = getFocusable(panel)[0];
        if (f) requestAnimationFrame(() => f.focus());
      }
      highlight(0);
    };

    const close = () => {
      backdrop.setAttribute('data-open', 'false');
      if (lastFocused && lastFocused.isConnected) {
        lastFocused.focus();
      }
      lastFocused = null;
    };

    if (input) {
      input.addEventListener('input', () => filter(input.value), { signal });
      input.addEventListener(
        'keydown',
        (e) => {
          const vis = visibleItems();
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            highlight(activeIdx + 1);
            playTick(540, 0.012);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            highlight(activeIdx - 1);
            playTick(540, 0.012);
          } else if (e.key === 'Enter' && vis[activeIdx]) {
            e.preventDefault();
            vis[activeIdx].click();
            close();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            close();
          }
        },
        { signal }
      );
    }

    backdrop.addEventListener(
      'keydown',
      (e) => {
        if (backdrop.getAttribute('data-open') === 'true') trapFocusKeydown(e, panel);
      },
      { signal }
    );

    items.forEach((it) => {
      it.addEventListener(
        'click',
        () => {
          playTick(780);
          close();
        },
        { signal }
      );
    });

    backdrop.addEventListener(
      'click',
      (e) => {
        if (e.target === backdrop) close();
      },
      { signal }
    );

    scope.querySelectorAll('[data-ft-cmdk-trigger]').forEach((btn) => {
      btn.addEventListener('click', open, { signal });
    });

    window.addEventListener(
      'keydown',
      (e) => {
        if (!backdrop.isConnected) return;
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          backdrop.getAttribute('data-open') === 'true' ? close() : open();
        } else if (e.key === 'Escape' && backdrop.getAttribute('data-open') === 'true') {
          close();
        }
      },
      { signal }
    );
  }

  function initDrawers(scope, signal) {
    scope.querySelectorAll('[data-ft-drawer-trigger]').forEach((btn) => {
      if (btn.dataset.ftDrawerBound) return;
      btn.dataset.ftDrawerBound = '1';
      const targetId = btn.dataset.ftDrawerTrigger;
      const backdrop = document.getElementById(targetId);
      if (!backdrop) return;
      const panel = backdrop.querySelector('.ft-drawer') || backdrop;
      if (!panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '-1');
      let lastFocused = null;

      const open = () => {
        if (!backdrop.isConnected) return;
        lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : btn;
        backdrop.setAttribute('data-open', 'true');
        playTick(620);
        const firstFocus = panel.querySelector('[data-ft-drawer-close]') || getFocusable(panel)[0] || panel;
        firstFocus.focus();
      };

      const close = () => {
        backdrop.setAttribute('data-open', 'false');
        if (lastFocused && lastFocused.isConnected) lastFocused.focus();
        lastFocused = null;
      };

      btn.addEventListener('click', open, { signal });
      backdrop.addEventListener(
        'click',
        (e) => {
          if (e.target === backdrop) close();
        },
        { signal }
      );
      backdrop.addEventListener(
        'keydown',
        (e) => {
          if (backdrop.getAttribute('data-open') === 'true') trapFocusKeydown(e, panel);
        },
        { signal }
      );
      backdrop.querySelectorAll('[data-ft-drawer-close]').forEach((c) => c.addEventListener('click', close, { signal }));
      window.addEventListener(
        'keydown',
        (e) => {
          if (!backdrop.isConnected) return;
          if (e.key === 'Escape' && backdrop.getAttribute('data-open') === 'true') close();
        },
        { signal }
      );
    });
  }

  function setLofi(enabled) {
    document.documentElement.setAttribute('data-lofi', enabled ? 'true' : 'false');
    document.querySelectorAll('[data-ft-lofi-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    });
    if (enabled) {
      document.querySelectorAll('[data-ft-reveal]').forEach((el) => el.setAttribute('data-ft-reveal', 'visible'));
    }
  }

  function initLofiToggles(scope, signal) {
    scope.querySelectorAll('[data-ft-lofi-toggle]').forEach((btn) => {
      if (btn.dataset.ftLofiBound) return;
      btn.dataset.ftLofiBound = '1';
      btn.addEventListener(
        'click',
        () => {
          const next = !isLofi();
          setLofi(next);
          playTick(next ? 420 : 680);
        },
        { signal }
      );
    });
  }

  function init(scope = document) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const signal = controller ? controller.signal : undefined;
    const cleanups = [];

    initSpotlights(scope, signal);
    initSegmented(scope, signal);
    initOdometers(scope);
    initRulers(scope, signal);
    initParallax(scope, signal);
    initReveals(scope, cleanups);
    initCmdk(scope, signal);
    initDrawers(scope, signal);
    initLofiToggles(scope, signal);

    return function destroy() {
      if (controller) controller.abort();
      cleanups.forEach((fn) => fn());
    };
  }

  return {
    init,
    setLofi,
    setSound(enabled) {
      soundEnabled = Boolean(enabled);
      if (soundEnabled) playTick(760);
    },
    isSoundEnabled() {
      return soundEnabled;
    },
    updateOdometer: renderOdometer,
    playTick
  };
});
