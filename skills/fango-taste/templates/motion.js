/*!
 * fango-taste v2 · Zero-Dependency Micro-Interaction Engine (<10 KB)
 * Works as a plain <script src="motion.js"> (exposes window.FangoMotion) or ES module.
 * Features: 1px pointer border spotlight, spring segmented control, Cmd+K command palette,
 * numeric odometer roll, optical tick-ruler scrubber, split media parallax, mask-clip reveal,
 * drawer control, LO-FI toggle, and optional muted-by-default Web Audio tactile ticks.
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

  function initSpotlights(scope = document) {
    const els = scope.querySelectorAll('.ft-spotlight, [data-ft-spotlight]');
    els.forEach((el) => {
      if (el.dataset.ftSpotlightBound) return;
      el.dataset.ftSpotlightBound = '1';
      let raf = 0;
      el.addEventListener('pointermove', (e) => {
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
      });
    });
  }

  function initSegmented(scope = document) {
    const groups = scope.querySelectorAll('[data-ft-segmented]');
    groups.forEach((group) => {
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
        if (!btn) return;
        thumb.style.width = `${btn.offsetWidth}px`;
        thumb.style.transform = `translateX(${btn.offsetLeft - 3}px)`;
      };
      const select = (btn, emit = true) => {
        buttons.forEach((b) => b.setAttribute('aria-selected', b === btn ? 'true' : 'false'));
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
        btn.addEventListener('click', () => select(btn, true));
        btn.addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          const next = buttons[(idx + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length];
          next.focus();
          select(next, true);
        });
      });
      const initial = buttons.find((b) => b.getAttribute('aria-selected') === 'true') || buttons[0];
      if (initial) {
        requestAnimationFrame(() => syncThumb(initial));
        window.addEventListener('resize', () => {
          const cur = buttons.find((b) => b.getAttribute('aria-selected') === 'true') || buttons[0];
          syncThumb(cur);
        });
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

  function initOdometers(scope = document) {
    scope.querySelectorAll('[data-ft-odometer]').forEach((el) => {
      if (el.dataset.ftOdoBound) return;
      el.dataset.ftOdoBound = '1';
      renderOdometer(el, el.dataset.ftOdometer || el.textContent.trim());
    });
  }

  function initRulers(scope = document) {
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
        tick.addEventListener('click', () => activate(idx));
        tick.addEventListener('keydown', (e) => {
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
        });
      });
    });
  }

  function initParallax(scope = document) {
    scope.querySelectorAll('[data-ft-parallax]').forEach((stage) => {
      if (stage.dataset.ftParallaxBound) return;
      stage.dataset.ftParallaxBound = '1';
      const strength = Number(stage.dataset.ftParallax) || 10;
      stage.addEventListener('pointermove', (e) => {
        if (prefersReduced() || isLofi()) return;
        const r = stage.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        stage.style.setProperty('--ft-px', `${(-nx * strength).toFixed(1)}px`);
        stage.style.setProperty('--ft-py', `${(-ny * strength).toFixed(1)}px`);
        stage.style.setProperty('--ft-px-s', `${(nx * strength * 1.4).toFixed(1)}px`);
        stage.style.setProperty('--ft-py-s', `${(ny * strength * 1.4).toFixed(1)}px`);
      });
      stage.addEventListener('pointerleave', () => {
        stage.style.setProperty('--ft-px', '0px');
        stage.style.setProperty('--ft-py', '0px');
        stage.style.setProperty('--ft-px-s', '0px');
        stage.style.setProperty('--ft-py-s', '0px');
      });
    });
  }

  function initReveals(scope = document) {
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
  }

  function initCmdk(scope = document) {
    const backdrop = scope.querySelector('[data-ft-cmdk]');
    if (!backdrop || backdrop.dataset.ftCmdkBound) return;
    backdrop.dataset.ftCmdkBound = '1';
    const input = backdrop.querySelector('.ft-cmdk-input');
    const items = [...backdrop.querySelectorAll('.ft-cmdk-item')];
    const emptyEl = backdrop.querySelector('.ft-cmdk-empty');
    let activeIdx = 0;

    const visibleItems = () => items.filter((it) => !it.hidden);
    const highlight = (idx) => {
      const vis = visibleItems();
      activeIdx = vis.length ? ((idx % vis.length) + vis.length) % vis.length : 0;
      vis.forEach((it, i) => it.setAttribute('aria-selected', i === activeIdx ? 'true' : 'false'));
    };

    const open = () => {
      backdrop.setAttribute('data-open', 'true');
      playTick(680);
      if (input) {
        input.value = '';
        filter('');
        requestAnimationFrame(() => input.focus());
      }
      highlight(0);
    };

    const close = () => {
      backdrop.setAttribute('data-open', 'false');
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

    if (input) {
      input.addEventListener('input', () => filter(input.value));
      input.addEventListener('keydown', (e) => {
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
      });
    }

    items.forEach((it) => {
      it.addEventListener('click', () => {
        playTick(780);
        close();
      });
    });

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    document.querySelectorAll('[data-ft-cmdk-trigger]').forEach((btn) => {
      btn.addEventListener('click', open);
    });

    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        backdrop.getAttribute('data-open') === 'true' ? close() : open();
      } else if (e.key === 'Escape' && backdrop.getAttribute('data-open') === 'true') {
        close();
      }
    });
  }

  function initDrawers(scope = document) {
    scope.querySelectorAll('[data-ft-drawer-trigger]').forEach((btn) => {
      if (btn.dataset.ftDrawerBound) return;
      btn.dataset.ftDrawerBound = '1';
      const targetId = btn.dataset.ftDrawerTrigger;
      const backdrop = document.getElementById(targetId);
      if (!backdrop) return;
      const close = () => backdrop.setAttribute('data-open', 'false');
      btn.addEventListener('click', () => {
        backdrop.setAttribute('data-open', 'true');
        playTick(620);
      });
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) close();
      });
      backdrop.querySelectorAll('[data-ft-drawer-close]').forEach((c) => c.addEventListener('click', close));
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && backdrop.getAttribute('data-open') === 'true') close();
      });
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

  function initLofiToggles(scope = document) {
    scope.querySelectorAll('[data-ft-lofi-toggle]').forEach((btn) => {
      if (btn.dataset.ftLofiBound) return;
      btn.dataset.ftLofiBound = '1';
      btn.addEventListener('click', () => {
        const next = !isLofi();
        setLofi(next);
        playTick(next ? 420 : 680);
      });
    });
  }

  function init(scope = document) {
    initSpotlights(scope);
    initSegmented(scope);
    initOdometers(scope);
    initRulers(scope);
    initParallax(scope);
    initReveals(scope);
    initCmdk(scope);
    initDrawers(scope);
    initLofiToggles(scope);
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
