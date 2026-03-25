/**
 * CaptchaEngine - The Worst CAPTCHA Ever
 * 8 terrible, hilarious, and intentionally frustrating CAPTCHA implementations.
 * Each CAPTCHA renders into a container and calls onComplete(isCorrect, timeTaken).
 */

const CaptchaEngine = (function () {
  'use strict';

  /** @type {string[]} All available CAPTCHA type identifiers */
  const types = [
    'traffic-lights',
    'ghost-squares',
    'distorted-text',
    'bicycle-parts',
    'disappearing-squares',
    'recursive-captcha',
    'hidden-timer',
    'black-image',
  ];

  /** @type {Map<HTMLElement, { timers: number[], listeners: Array<{el: HTMLElement, type: string, fn: Function}>, destroyed: boolean }>} Cleanup registry */
  const cleanupRegistry = new Map();

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------

  /**
   * Register a timer and return its id.
   * @param {HTMLElement} container
   * @param {Function} fn
   * @param {number} ms
   * @returns {number}
   */
  function addTimer(container, fn, ms) {
    const id = setTimeout(fn, ms);
    const entry = cleanupRegistry.get(container);
    if (entry) entry.timers.push(id);
    return id;
  }

  /**
   * Register an interval and return its id.
   * @param {HTMLElement} container
   * @param {Function} fn
   * @param {number} ms
   * @returns {number}
   */
  function addInterval(container, fn, ms) {
    const id = setInterval(fn, ms);
    const entry = cleanupRegistry.get(container);
    if (entry) entry.timers.push(id);
    return id;
  }

  /**
   * Register an event listener for later cleanup.
   * @param {HTMLElement} container
   * @param {HTMLElement} el
   * @param {string} type
   * @param {Function} fn
   * @param {object} [opts]
   */
  function addListener(container, el, type, fn, opts) {
    el.addEventListener(type, fn, opts);
    const entry = cleanupRegistry.get(container);
    if (entry) entry.listeners.push({ el, type, fn });
  }

  /**
   * Destroy all timers and listeners associated with a container.
   * @param {HTMLElement} container
   */
  function destroy(container) {
    const entry = cleanupRegistry.get(container);
    if (!entry || entry.destroyed) return;
    entry.destroyed = true;
    entry.timers.forEach(function (id) {
      clearTimeout(id);
      clearInterval(id);
    });
    entry.listeners.forEach(function (l) {
      l.el.removeEventListener(l.type, l.fn);
    });
    cleanupRegistry.delete(container);
  }

  /**
   * Initialise cleanup tracking for a container.
   * @param {HTMLElement} container
   */
  function initCleanup(container) {
    cleanupRegistry.set(container, { timers: [], listeners: [], destroyed: false });
  }

  /**
   * Create an element with optional class and inner text.
   * @param {string} tag
   * @param {string} [cls]
   * @param {string} [text]
   * @returns {HTMLElement}
   */
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /**
   * Clear all children from a container.
   * @param {HTMLElement} container
   */
  function clearContainer(container) {
    while (container.firstChild) container.removeChild(container.firstChild);
  }

  /**
   * Generate a random integer in [min, max].
   */
  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Shuffle an array in place (Fisher-Yates).
   * @template T
   * @param {T[]} arr
   * @returns {T[]}
   */
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  // ---------------------------------------------------------------------------
  // Shared DOM helpers
  // ---------------------------------------------------------------------------

  /**
   * Build the standard CAPTCHA chrome (wrapper, title bar, body, footer with
   * verify button). Returns references for the body, button, status area, and
   * the outer wrapper (which gets a `destroy` method).
   * @param {HTMLElement} container
   * @param {string} title
   * @param {Function} onSubmit  Called when the user clicks Verify.
   * @returns {{ wrapper: HTMLElement, body: HTMLElement, button: HTMLButtonElement, status: HTMLElement }}
   */
  function buildChrome(container, title, onSubmit) {
    const wrapper = el('div', 'captcha-wrapper');
    wrapper.style.cssText =
      'border:2px solid #0f0;border-radius:6px;background:#0a0a0a;color:#0f0;font-family:\'Courier New\',monospace;max-width:420px;margin:0 auto;box-shadow:0 0 12px rgba(0,255,0,.35),inset 0 0 6px rgba(0,255,0,.1);overflow:hidden;';

    // Title bar
    const bar = el('div', 'captcha-bar');
    bar.style.cssText =
      'background:#001a00;padding:6px 10px;font-size:11px;letter-spacing:1px;border-bottom:1px solid #0f0;display:flex;align-items:center;gap:6px;';
    const dot = el('span');
    dot.style.cssText = 'display:inline-block;width:8px;height:8px;border-radius:50%;background:#0f0;box-shadow:0 0 4px #0f0;';
    bar.appendChild(dot);
    bar.appendChild(el('span', null, title));
    wrapper.appendChild(bar);

    // Body
    const body = el('div', 'captcha-body');
    body.style.cssText = 'padding:16px;display:flex;flex-direction:column;align-items:center;gap:12px;';
    wrapper.appendChild(body);

    // Status
    const status = el('div', 'captcha-status');
    status.style.cssText = 'min-height:18px;font-size:12px;text-align:center;';
    wrapper.appendChild(status);

    // Footer
    const footer = el('div', 'captcha-footer');
    footer.style.cssText = 'padding:8px 16px;border-top:1px solid #0f0;display:flex;justify-content:flex-end;';
    const button = el('button', 'captcha-verify', 'VERIFY');
    button.style.cssText =
      'background:#003300;color:#0f0;border:1px solid #0f0;padding:6px 20px;font-family:inherit;font-size:13px;cursor:pointer;letter-spacing:2px;border-radius:3px;transition:all .15s;';
    button.addEventListener('mouseenter', function () {
      button.style.background = '#005500';
      button.style.boxShadow = '0 0 8px rgba(0,255,0,.5)';
    });
    button.addEventListener('mouseleave', function () {
      button.style.background = '#003300';
      button.style.boxShadow = 'none';
    });
    footer.appendChild(button);
    wrapper.appendChild(footer);

    container.appendChild(wrapper);

    addListener(container, button, 'click', onSubmit);

    return { wrapper, body, button, status };
  }

  /**
   * Flash the wrapper border to indicate success or failure.
   * @param {HTMLElement} wrapper
   * @param {boolean} correct
   */
  function flashResult(wrapper, correct) {
    const color = correct ? '#0f0' : '#f00';
    wrapper.style.borderColor = color;
    wrapper.style.boxShadow = '0 0 20px ' + color + ', inset 0 0 10px ' + color;
    setTimeout(function () {
      wrapper.style.borderColor = '#0f0';
      wrapper.style.boxShadow = '';
    }, 1200);
  }

  /**
   * Apply CRT glow to a canvas element.
   * @param {HTMLCanvasElement} canvas
   */
  function crtCanvas(canvas) {
    canvas.style.boxShadow = '0 0 6px rgba(0,255,0,.3)';
    canvas.style.border = '1px solid #0f0';
  }

  // ---------------------------------------------------------------------------
  // 1. Traffic Lights
  // ---------------------------------------------------------------------------

  /**
   * @param {HTMLElement} container
   * @param {number} difficulty 1-5
   * @param {Function} onComplete
   */
  function renderTrafficLights(container, difficulty, onComplete) {
    initCleanup(container);
    clearContainer(container);
    const start = Date.now();
    const dotSize = Math.max(1, 4 - difficulty); // 3,2,2,1,1
    const gridSize = 4;
    const total = gridSize * gridSize;
    const numDots = Math.min(1 + Math.floor(difficulty / 2), 3); // 1,1,2,2,3
    const colors = ['#ff0000', '#ffff00', '#00ff00'];
    const answer = new Set();
    while (answer.size < numDots) answer.add(randInt(0, total - 1));
    const selected = new Set();

    const { body, button, status, wrapper } = buildChrome(container, 'TRAFFIC LIGHT DETECTION', function () {
      const correct = answer.size === selected.size && [...answer].every((a) => selected.has(a));
      const time = (Date.now() - start) / 1000;
      flashResult(wrapper, correct);
      status.textContent = correct ? 'VERIFIED' : 'INCORRECT — ' + selected.size + '/' + answer.size + ' detected';
      status.style.color = correct ? '#0f0' : '#f00';
      onComplete(correct, time);
    });

    const grid = el('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(' + gridSize + ',80px);gap:4px;';

    // Pre-render canvases with noise
    const canvases = [];
    for (let i = 0; i < total; i++) {
      const c = document.createElement('canvas');
      c.width = 80;
      c.height = 80;
      c.style.cursor = 'pointer';
      c.style.transition = 'box-shadow .15s';
      crtCanvas(c);
      const ctx = c.getContext('2d');
      // noise background
      for (let x = 0; x < 80; x++) {
        for (let y = 0; y < 80; y++) {
          const v = randInt(40, 80);
          ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // dot
      if (answer.has(i)) {
        const color = colors[i % colors.length];
        const cx = randInt(20, 60);
        const cy = randInt(20, 60);
        ctx.beginPath();
        ctx.arc(cx, cy, dotSize, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        // tiny glow
        if (dotSize >= 2) {
          ctx.beginPath();
          ctx.arc(cx, cy, dotSize + 1, 0, Math.PI * 2);
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.3;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      const idx = i;
      addListener(container, c, 'click', function () {
        if (selected.has(idx)) {
          selected.delete(idx);
          c.style.boxShadow = '0 0 6px rgba(0,255,0,.3)';
        } else {
          selected.add(idx);
          c.style.boxShadow = '0 0 10px #0f0, inset 0 0 6px rgba(0,255,0,.3)';
        }
      });
      canvases.push(c);
      grid.appendChild(c);
    }
    body.appendChild(grid);

    // expose destroy
    container._captchaDestroy = function () { destroy(container); };
  }

  // ---------------------------------------------------------------------------
  // 2. Ghost Squares
  // ---------------------------------------------------------------------------

  function renderGhostSquares(container, difficulty, onComplete) {
    initCleanup(container);
    clearContainer(container);
    const start = Date.now();
    const size = 3 + Math.floor((difficulty - 1) / 2); // 3,3,4,4,5 — clamp
    const gridSize = Math.min(size, 6);
    const total = gridSize * gridSize;
    const ghostIdx = randInt(0, total - 1);
    let chosen = -1;

    const messages = [
      'The ghost was in square {x} the whole time!',
      'You scared the ghost away! It was in square {x}.',
      'The ghost reveals itself... in square {x}!',
      'Boo! The ghost was hiding in square {x}.',
      'Plot twist: the ghost was in square {x}.',
    ];

    const { body, button, status, wrapper } = buildChrome(container, 'GHOST DETECTION v2.1', function () {
      if (chosen === -1) {
        status.textContent = 'Select a square first';
        status.style.color = '#ff0';
        return;
      }
      const correct = chosen === ghostIdx;
      const time = (Date.now() - start) / 1000;
      flashResult(wrapper, correct);
      if (!correct) {
        const msg = messages[randInt(0, messages.length - 1)].replace('{x}', ghostIdx + 1);
        status.textContent = msg;
      } else {
        status.textContent = 'You found the ghost! (Pure luck)';
      }
      status.style.color = correct ? '#0f0' : '#f00';
      onComplete(correct, time);
    });

    const grid = el('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(' + gridSize + ',80px);gap:4px;';

    for (let i = 0; i < total; i++) {
      const sq = el('div');
      sq.style.cssText =
        'width:80px;height:80px;background:#333;border:1px solid #555;cursor:pointer;transition:all .15s;display:flex;align-items:center;justify-content:center;';
      // Add a tiny noise pattern via box-shadow
      sq.style.backgroundImage =
        'repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(255,255,255,.02) 2px,rgba(255,255,255,.02) 4px)';
      const idx = i;
      addListener(container, sq, 'click', function () {
        // deselect previous
        grid.querySelectorAll('.ghost-selected').forEach(function (el) {
          el.classList.remove('ghost-selected');
          el.style.borderColor = '#555';
          el.style.boxShadow = 'none';
        });
        chosen = idx;
        sq.classList.add('ghost-selected');
        sq.style.borderColor = '#0f0';
        sq.style.boxShadow = '0 0 10px rgba(0,255,0,.5)';
      });
      grid.appendChild(sq);
    }
    body.appendChild(grid);

    container._captchaDestroy = function () { destroy(container); };
  }

  // ---------------------------------------------------------------------------
  // 3. Distorted Text
  // ---------------------------------------------------------------------------

  function renderDistortedText(container, difficulty, onComplete) {
    initCleanup(container);
    clearContainer(container);
    const start = Date.now();
    const answer = difficulty <= 2 ? 'captcha' : (difficulty === 3 ? shuffle(['x','k','7','q','2']).join('') : null);

    const { body, button, status, wrapper } = buildChrome(container, 'TEXT VERIFICATION', function () {
      const val = input.value.trim().toLowerCase();
      const time = (Date.now() - start) / 1000;
      let correct;
      if (difficulty >= 5) {
        correct = false; // unsolvable
        status.textContent = 'Nice try. There is no text.';
      } else if (difficulty >= 3) {
        correct = false;
        status.textContent = 'Incorrect. The answer was "' + answer + '". Just kidding, nobody knows.';
      } else {
        correct = val === answer;
        status.textContent = correct ? 'VERIFIED' : 'INCORRECT — hint: try "captcha"';
      }
      status.style.color = correct ? '#0f0' : '#f00';
      flashResult(wrapper, correct);
      onComplete(correct, time);
    });

    // Canvas
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 100;
    crtCanvas(canvas);
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, 300, 100);

    if (difficulty <= 2) {
      // Light distortion — readable
      ctx.font = 'bold 40px Courier New';
      ctx.fillStyle = '#0f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Slight wave distortion
      const text = 'captcha';
      for (let i = 0; i < text.length; i++) {
        const x = 40 + i * 35;
        const y = 50 + Math.sin(i * 0.8) * 8;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((Math.sin(i) * 10 * Math.PI) / 180);
        ctx.fillText(text[i], 0, 0);
        ctx.restore();
      }
    } else if (difficulty <= 4) {
      // Heavy distortion — overlapping characters
      ctx.font = 'bold 50px Courier New';
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
      for (let i = 0; i < 20; i++) {
        ctx.fillStyle = 'rgba(0,' + randInt(150, 255) + ',0,' + (0.3 + Math.random() * 0.5) + ')';
        ctx.save();
        ctx.translate(randInt(20, 280), randInt(10, 90));
        ctx.rotate((randInt(-40, 40) * Math.PI) / 180);
        ctx.fillText(chars[randInt(0, chars.length - 1)], 0, 0);
        ctx.restore();
      }
    } else {
      // Pure noise — impossible
      for (let x = 0; x < 300; x++) {
        for (let y = 0; y < 100; y++) {
          const r = randInt(0, 50);
          const g = randInt(100, 255);
          const b = randInt(0, 50);
          ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Sprinkle random lines
      for (let i = 0; i < 15; i++) {
        ctx.strokeStyle = 'rgba(0,255,0,' + Math.random() * 0.5 + ')';
        ctx.beginPath();
        ctx.moveTo(randInt(0, 300), randInt(0, 100));
        ctx.lineTo(randInt(0, 300), randInt(0, 100));
        ctx.stroke();
      }
    }

    body.appendChild(canvas);

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Enter the text above';
    input.style.cssText =
      'background:#0a0a0a;color:#0f0;border:1px solid #0f0;padding:6px 10px;font-family:inherit;font-size:14px;width:260px;text-align:center;border-radius:3px;outline:none;';
    addListener(container, input, 'focus', function () {
      input.style.boxShadow = '0 0 8px rgba(0,255,0,.4)';
    });
    addListener(container, input, 'blur', function () {
      input.style.boxShadow = 'none';
    });
    body.appendChild(input);

    container._captchaDestroy = function () { destroy(container); };
  }

  // ---------------------------------------------------------------------------
  // 4. Bicycle Parts
  // ---------------------------------------------------------------------------

  function renderBicycleParts(container, difficulty, onComplete) {
    initCleanup(container);
    clearContainer(container);
    const start = Date.now();
    const gridSize = difficulty <= 2 ? 2 : 3;
    const total = gridSize * gridSize;
    // Random correct answers
    const answer = new Set();
    const numCorrect = randInt(1, Math.ceil(total / 2));
    while (answer.size < numCorrect) answer.add(randInt(0, total - 1));
    const selected = new Set();

    const { body, button, status, wrapper } = buildChrome(container, 'BICYCLE IDENTIFICATION', function () {
      const correct = answer.size === selected.size && [...answer].every((a) => selected.has(a));
      const time = (Date.now() - start) / 1000;
      flashResult(wrapper, correct);
      status.textContent = correct ? 'VERIFIED — amazing bicycle recognition' : 'INCORRECT — those were clearly not bicycles';
      status.style.color = correct ? '#0f0' : '#f00';
      onComplete(correct, time);
    });

    const hint = el('div', null, 'Select all images containing a bicycle');
    hint.style.cssText = 'font-size:12px;color:#0a0;margin-bottom:4px;';
    body.appendChild(hint);

    const grid = el('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(' + gridSize + ',80px);gap:4px;';

    for (let i = 0; i < total; i++) {
      const c = document.createElement('canvas');
      c.width = 80;
      c.height = 80;
      c.style.cursor = 'pointer';
      crtCanvas(c);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, 80, 80);

      if (difficulty <= 2) {
        // Somewhat recognizable shapes
        ctx.strokeStyle = '#0a0';
        ctx.lineWidth = 2;
        // Two circles (wheels)
        ctx.beginPath();
        ctx.arc(25, 55, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(55, 55, 15, 0, Math.PI * 2);
        ctx.stroke();
        // Frame
        ctx.beginPath();
        ctx.moveTo(25, 55);
        ctx.lineTo(40, 30);
        ctx.lineTo(55, 55);
        ctx.lineTo(40, 30);
        ctx.lineTo(40, 55);
        ctx.stroke();
      } else if (difficulty <= 4) {
        // Abstract scribbles
        ctx.strokeStyle = 'rgba(0,255,0,' + (0.3 + Math.random() * 0.5) + ')';
        ctx.lineWidth = 1;
        for (let s = 0; s < randInt(5, 15); s++) {
          ctx.beginPath();
          ctx.moveTo(randInt(5, 75), randInt(5, 75));
          ctx.lineTo(randInt(5, 75), randInt(5, 75));
          ctx.stroke();
        }
        // Maybe a circle
        if (Math.random() > 0.5) {
          ctx.beginPath();
          ctx.arc(randInt(20, 60), randInt(20, 60), randInt(8, 18), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        // Identical noise
        for (let x = 0; x < 80; x++) {
          for (let y = 0; y < 80; y++) {
            const v = randInt(0, 60);
            ctx.fillStyle = 'rgb(0,' + v + ',0)';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }

      const idx = i;
      addListener(container, c, 'click', function () {
        if (selected.has(idx)) {
          selected.delete(idx);
          c.style.boxShadow = '0 0 6px rgba(0,255,0,.3)';
        } else {
          selected.add(idx);
          c.style.boxShadow = '0 0 10px #0f0, inset 0 0 6px rgba(0,255,0,.3)';
        }
      });
      grid.appendChild(c);
    }
    body.appendChild(grid);

    container._captchaDestroy = function () { destroy(container); };
  }

  // ---------------------------------------------------------------------------
  // 5. Disappearing Squares
  // ---------------------------------------------------------------------------

  function renderDisappearingSquares(container, difficulty, onComplete) {
    initCleanup(container);
    clearContainer(container);
    const start = Date.now();
    const count = 3 + difficulty; // 4,5,6,7,8
    const disappearRate = [2000, 1500, 1000, 700, 400][difficulty - 1];
    const clickOrder = [];
    const correctOrder = [];
    for (let i = 0; i < count; i++) correctOrder.push(i);
    // Store a shuffled order as the "correct" answer
    shuffle(correctOrder);
    const squares = [];
    let activeSet = new Set(correctOrder);

    const { body, button, status, wrapper } = buildChrome(container, 'SEQUENCE MEMORY', function () {
      const time = (Date.now() - start) / 1000;
      const correct =
        clickOrder.length === count &&
        clickOrder.every(function (v, i) { return v === correctOrder[i]; });
      flashResult(wrapper, correct);
      status.textContent = correct ? 'PERFECT MEMORY' : 'WRONG SEQUENCE';
      status.style.color = correct ? '#0f0' : '#f00';
      onComplete(correct, time);
    });

    const instr = el('div', null, 'Click squares in the order they disappear');
    instr.style.cssText = 'font-size:12px;color:#0a0;margin-bottom:4px;';
    body.appendChild(instr);

    const orderDisplay = el('div');
    orderDisplay.style.cssText = 'font-size:11px;color:#060;min-height:16px;';
    body.appendChild(orderDisplay);

    const row = el('div');
    row.style.cssText = 'display:flex;gap:4px;';

    for (let i = 0; i < count; i++) {
      const sq = el('div');
      sq.style.cssText =
        'width:80px;height:80px;background:#2a2a2a;border:1px solid #0f0;cursor:pointer;transition:opacity .2s,background .2s;display:flex;align-items:center;justify-content:center;font-size:24px;color:#0a0;';
      sq.textContent = i + 1;
      const idx = i;
      addListener(container, sq, 'click', function () {
        if (!activeSet.has(idx)) return;
        clickOrder.push(idx);
        sq.style.opacity = '0.2';
        sq.style.background = '#111';
        activeSet.delete(idx);
        orderDisplay.textContent = 'Clicked: ' + clickOrder.map(function (x) { return x + 1; }).join(' → ');
        if (clickOrder.length === count) {
          button.click();
        }
      });
      squares.push(sq);
      row.appendChild(sq);
    }
    body.appendChild(row);

    // Disappear/reappear cycle
    addInterval(container, function () {
      if (activeSet.size === 0) return;
      // Temporarily hide a random active square
      const activeArr = [...activeSet];
      const hideIdx = activeArr[randInt(0, activeArr.length - 1)];
      squares[hideIdx].style.opacity = '0.15';
      addTimer(container, function () {
        if (activeSet.has(hideIdx)) {
          squares[hideIdx].style.opacity = '1';
        }
      }, disappearRate / 2);
    }, disappearRate);

    container._captchaDestroy = function () { destroy(container); };
  }

  // ---------------------------------------------------------------------------
  // 6. Recursive CAPTCHA
  // ---------------------------------------------------------------------------

  function renderRecursiveCaptcha(container, difficulty, onComplete) {
    initCleanup(container);
    clearContainer(container);
    const start = Date.now();
    const levels = Math.min(2 + difficulty, 5); // 3,4,5,5,5
    let deepestClicked = false;

    const { body, button, status, wrapper } = buildChrome(container, 'RECURSIVE VERIFICATION', function () {
      const time = (Date.now() - start) / 1000;
      const correct = deepestClicked;
      flashResult(wrapper, correct);
      status.textContent = correct ? 'ALL ' + levels + ' LEVELS VERIFIED' : 'You must click the innermost checkbox';
      status.style.color = correct ? '#0f0' : '#f00';
      onComplete(correct, time);
    });

    /**
     * Recursively build nested CAPTCHA layers.
     * @param {HTMLElement} parent
     * @param {number} depth  Current depth (0 = outermost)
     */
    function buildNested(parent, depth) {
      const box = el('div');
      const size = Math.max(60, 320 - depth * 60);
      box.style.cssText =
        'border:1px solid #0f0;padding:8px;background:#080808;position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;width:' +
        size +
        'px;min-height:' +
        (size * 0.7) +
        'px;margin:4px auto;box-shadow:0 0 6px rgba(0,255,0,.2);';

      const label = el('div', null, 'Confirm you\'re not a robot' + (depth > 0 ? ' to '.repeat(depth) + 'confirm you\'re not a robot' : ''));
      label.style.cssText = 'font-size:' + Math.max(8, 13 - depth * 2) + 'px;color:#0a0;text-align:center;';
      box.appendChild(label);

      if (depth < levels - 1) {
        buildNested(box, depth + 1);
      } else {
        // Innermost button
        const btn = el('button', null, "I'm not a robot");
        const btnSize = Math.max(24, 50 - depth * 8);
        btn.style.cssText =
          'background:#003300;color:#0f0;border:1px solid #0f0;padding:4px 8px;font-size:' +
          Math.max(7, 11 - depth) +
          'px;cursor:pointer;font-family:inherit;border-radius:3px;width:' +
          btnSize +
          'px;height:' +
          btnSize +
          'px;display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap;';
        addListener(container, btn, 'click', function (e) {
          e.stopPropagation();
          deepestClicked = true;
          btn.style.background = '#005500';
          btn.textContent = 'VERIFIED';
        });
        box.appendChild(btn);
      }
      parent.appendChild(box);
    }

    buildNested(body, 0);

    container._captchaDestroy = function () { destroy(container); };
  }

  // ---------------------------------------------------------------------------
  // 7. Hidden Timer
  // ---------------------------------------------------------------------------

  function renderHiddenTimer(container, difficulty, onComplete) {
    initCleanup(container);
    clearContainer(container);
    const start = Date.now();

    let waitMin, waitMax, windowSize;
    if (difficulty <= 1) {
      waitMin = 5000; waitMax = 7000; windowSize = 5000;
    } else if (difficulty <= 3) {
      waitMin = 8000; waitMax = 12000; windowSize = 3000;
    } else {
      waitMin = 10000; waitMax = 15000; windowSize = 1000;
    }
    const triggerTime = randInt(waitMin, waitMax);
    const deadline = triggerTime + windowSize;
    let revealed = false;
    let timedOut = false;

    const { body, button, status, wrapper } = buildChrome(container, 'PATIENCE TEST', function () {
      // user-initiated click
      handleClick(false);
    });

    const instr = el('div', null, 'Wait for the right moment, then click the button below.');
    instr.style.cssText = 'font-size:13px;color:#0a0;text-align:center;';
    body.appendChild(instr);

    const clickArea = el('div');
    clickArea.style.cssText =
      'width:200px;height:120px;border:2px solid #0f0;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:16px;color:#0f0;border-radius:4px;transition:all .2s;background:#0a0a0a;';
    clickArea.textContent = 'CLICK ME';
    body.appendChild(clickArea);

    const timerLabel = el('div');
    timerLabel.style.cssText = 'font-size:11px;color:#060;min-height:16px;';
    body.appendChild(timerLabel);

    function handleClick(fromTimeout) {
      if (revealed || timedOut) return;
      revealed = true;
      const elapsed = Date.now() - start;
      const time = elapsed / 1000;
      let correct = elapsed >= triggerTime && elapsed <= deadline;
      let msg;

      if (fromTimeout) {
        timedOut = true;
        correct = false;
        msg = 'You waited too long. We gave up on you.';
      } else if (elapsed < triggerTime) {
        const diff = ((triggerTime - elapsed) / 1000).toFixed(1);
        msg = 'Too early! You clicked ' + diff + ' seconds too soon.';
      } else if (elapsed > deadline) {
        const diff = ((elapsed - deadline) / 1000).toFixed(1);
        msg = 'Too late! You were ' + diff + ' seconds too slow.';
      } else {
        msg = 'Perfect timing!';
      }

      flashResult(wrapper, correct);
      status.textContent = msg;
      status.style.color = correct ? '#0f0' : '#f00';
      clickArea.style.borderColor = correct ? '#0f0' : '#f00';
      clickArea.textContent = correct ? 'VERIFIED' : 'FAILED';
      onComplete(correct, time);
    }

    addListener(container, clickArea, 'click', function () { handleClick(false); });

    // Auto-fail after 30 seconds
    addTimer(container, function () { handleClick(true); }, 30000);

    container._captchaDestroy = function () { destroy(container); };
  }

  // ---------------------------------------------------------------------------
  // 8. Black Image
  // ---------------------------------------------------------------------------

  function renderBlackImage(container, difficulty, onComplete) {
    initCleanup(container);
    clearContainer(container);
    const start = Date.now();
    let answered = false;

    const { body, button, status, wrapper } = buildChrome(container, 'IMAGE RECOGNITION', function () {
      // "Skip" button also fails
      if (!answered) {
        answered = true;
        const time = (Date.now() - start) / 1000;
        flashResult(wrapper, false);
        status.textContent = 'You skipped? There was no stoplight to skip.';
        status.style.color = '#f00';
        onComplete(false, time);
      }
    });

    const instr = el('div', null, 'Find the stoplight in this image');
    instr.style.cssText = 'font-size:13px;color:#0a0;text-align:center;';
    body.appendChild(instr);

    const image = el('div');
    image.style.cssText =
      'width:300px;height:200px;background:#000;border:1px solid #0f0;cursor:crosshair;position:relative;overflow:hidden;';

    // Add barely visible noise to make it look like an image
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 200;
    canvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;';
    const ctx = canvas.getContext('2d');
    for (let x = 0; x < 300; x++) {
      for (let y = 0; y < 200; y++) {
        const v = randInt(0, 8);
        ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
        ctx.fillRect(x, y, 1, 1);
      }
    }
    image.appendChild(canvas);

    addListener(container, image, 'click', function (e) {
      if (answered) return;
      answered = true;
      const time = (Date.now() - start) / 1000;
      flashResult(wrapper, false);
      status.textContent = 'There was no stoplight.';
      status.style.color = '#f00';
      onComplete(false, time);
    });

    body.appendChild(image);

    // Reveal after 10 seconds
    addTimer(container, function () {
      if (!answered) {
        answered = true;
        const time = (Date.now() - start) / 1000;
        flashResult(wrapper, false);
        status.textContent = 'There was no stoplight. The stoplight was the friends we made along the way.';
        status.style.color = '#ff0';
        status.style.fontSize = '11px';
        onComplete(false, time);
      }
    }, 10000);

    container._captchaDestroy = function () { destroy(container); };
  }

  // ---------------------------------------------------------------------------
  // Renderer map
  // ---------------------------------------------------------------------------

  /** @type {Object<string, Function>} */
  const renderers = {
    'traffic-lights': renderTrafficLights,
    'ghost-squares': renderGhostSquares,
    'distorted-text': renderDistortedText,
    'bicycle-parts': renderBicycleParts,
    'disappearing-squares': renderDisappearingSquares,
    'recursive-captcha': renderRecursiveCaptcha,
    'hidden-timer': renderHiddenTimer,
    'black-image': renderBlackImage,
  };

  // ---------------------------------------------------------------------------
  // Hint map
  // ---------------------------------------------------------------------------

  /** @type {Object<string, string>} */
  const hints = {
    'traffic-lights': 'Look very closely at each square',
    'ghost-squares': 'The ghost is in your heart',
    'distorted-text': "Try 'captcha'",
    'bicycle-parts': "Trust your instincts, they're wrong",
    'disappearing-squares': 'Watch carefully and remember the pattern',
    'recursive-captcha': 'Go deeper',
    'hidden-timer': 'Count to 10 in your head',
    'black-image': 'Trust your eyes',
  };

  // ---------------------------------------------------------------------------
  // Difficulty availability
  // ---------------------------------------------------------------------------

  /**
   * Return which CAPTCHA types are available at a given difficulty.
   * All types are available at every difficulty — the implementations adjust
   * internally — but this function can be used by callers to filter.
   *
   * @param {number} difficulty 1-5
   * @returns {string[]}
   */
  function getAvailableTypes(difficulty) {
    // All types available at all difficulties; the renderers handle scaling.
    return types.slice();
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  return {
    types: types,

    /**
     * Render a CAPTCHA into a container element.
     *
     * @param {string} type           One of the type identifiers.
     * @param {HTMLElement} container  DOM element to render into.
     * @param {number} difficulty      1-5
     * @param {Function} onComplete    (isCorrect: boolean, timeTaken: number) => void
     */
    renderCaptcha: function (type, container, difficulty, onComplete) {
      if (!renderers[type]) {
        throw new Error('Unknown CAPTCHA type: ' + type);
      }
      difficulty = Math.max(1, Math.min(5, Math.round(difficulty || 1)));
      // Destroy previous captcha if any
      if (container._captchaDestroy) {
        container._captchaDestroy();
        delete container._captchaDestroy;
      }
      renderers[type](container, difficulty, onComplete);
    },

    /**
     * Return a hint string for the given CAPTCHA type.
     *
     * @param {string} type
     * @returns {string}
     */
    getHint: function (type) {
      return hints[type] || 'No hint available';
    },

    /**
     * Return available CAPTCHA types at the given difficulty.
     *
     * @param {number} difficulty 1-5
     * @returns {string[]}
     */
    getAvailableTypes: getAvailableTypes,
  };
})();
