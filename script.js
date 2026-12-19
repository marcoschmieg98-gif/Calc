/* CALC/01 · calculator logic, key presses and 3D tilt */
(function () {
  var device = document.getElementById('device');
  var stage = document.getElementById('stage');
  var floorShadow = document.getElementById('floorShadow');
  var valueEl = document.getElementById('value');
  var memoryEl = document.getElementById('memory');
  var led = document.getElementById('led');

  /* =========================================================
     1. Build each key as a little 3D box (top + 4 sides)
     ========================================================= */
  var keys = document.querySelectorAll('.key');
  // Function keys each get their own see-through color. Number keys stay clear.
  var COLORS = { 'C': 215, '/': 280, '*': 330, '-': 45, '+': 150, '=': 18 };  // hue on the color wheel
  keys.forEach(function (key) {
    var hue = COLORS[key.dataset.key];
    if (hue !== undefined) {
      key.style.setProperty('--top',  'hsla(' + hue + ', 90%, 58%, .4)');
      key.style.setProperty('--side', 'hsla(' + hue + ', 90%, 55%, .55)');
      key.style.setProperty('--line', 'hsla(' + hue + ', 80%, 45%, .75)');
    }

    var label = key.textContent;
    key.textContent = '';
    ['k-n', 'k-s', 'k-e', 'k-w'].forEach(function (cls) {
      var side = document.createElement('span');
      side.className = cls;
      key.appendChild(side);
    });
    var top = document.createElement('span');
    top.className = 'k-top';
    top.textContent = label;
    key.appendChild(top);
  });

  /* =========================================================
     2. Calculator: digits, decimal point, + − × ÷, C and =
     ========================================================= */
  var current = '0';     // number on the screen
  var previous = null;   // number before the operator
  var operator = null;   // '+', '-', '*' or '/'
  var startNew = false;  // true right after an operator or =
  var MAX_DIGITS = 12;
  var SYMBOLS = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  function format(n) {
    if (!isFinite(n)) return 'Error';
    var text = String(parseFloat(n.toPrecision(10)));
    if (text.length > 13) text = n.toExponential(4);
    return text;
  }

  function calculate(a, b, op) {
    a = parseFloat(a); b = parseFloat(b);
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '*') return a * b;
    if (op === '/') return b === 0 ? NaN : a / b;
    return b;
  }

  function show() {
    valueEl.textContent = current;
    valueEl.classList.toggle('small', current.length > 9);
    memoryEl.innerHTML = operator ? previous + ' ' + SYMBOLS[operator] : '&nbsp;';
  }

  function input(k) {
    if (current === 'Error' && k !== 'C') { current = '0'; previous = null; operator = null; }

    if (/[0-9]/.test(k)) {
      if (startNew || current === '0') current = k;
      else if (current.replace(/[-.]/g, '').length < MAX_DIGITS) current += k;
      startNew = false;
    } else if (k === '.') {
      if (startNew) { current = '0.'; startNew = false; }
      else if (current.indexOf('.') === -1) current += '.';
    } else if (SYMBOLS[k]) {
      if (operator && !startNew) current = format(calculate(previous, current, operator));
      previous = current;
      operator = current === 'Error' ? null : k;
      startNew = true;
    } else if (k === '=') {
      if (operator) {
        current = format(calculate(previous, startNew ? previous : current, operator));
        operator = null; previous = null;
      }
      startNew = true;
    } else if (k === 'C') {
      current = '0'; previous = null; operator = null; startNew = false;
    }
    show();
  }

  /* =========================================================
     3. Pressing keys: mouse, touch and real keyboard
     ========================================================= */
  function kindOf(key) {
    if (key.classList.contains('fn-equals')) return 'equals';
    if (key.classList.contains('fn-op') || key.classList.contains('fn-clear')) return 'op';
    return 'number';
  }

  function pressDown(key) {
    if (key.classList.contains('is-down')) return;
    key.classList.add('is-down');
    Sound.press(kindOf(key));
    led.classList.add('off');
    input(key.dataset.key);
  }

  function pressUp(key) {
    if (!key.classList.contains('is-down')) return;
    key.classList.remove('is-down');
    led.classList.remove('off');
    Sound.release();
  }

  keys.forEach(function (key) {
    key.addEventListener('pointerdown', function (e) {
      e.preventDefault();            // keeps the page from scrolling or selecting
      e.stopPropagation();           // a key press is not a tilt-drag
      pressDown(key);
    });
    key.addEventListener('pointerup', function () { pressUp(key); });
    key.addEventListener('pointerleave', function () { pressUp(key); });
    key.addEventListener('pointercancel', function () { pressUp(key); });
    // Space on a focused key (Tab navigation) fires a click with detail 0
    key.addEventListener('click', function (e) {
      if (e.detail !== 0) return;
      pressDown(key);
      setTimeout(function () { pressUp(key); }, 90);
    });
  });

  // Real keyboard -> which on-screen key
  function keyFor(e) {
    var k = e.key;
    if (k === 'Enter') k = '=';
    if (k === 'Escape' || k === 'Delete' || k === 'Backspace' || k === 'c' || k === 'C') k = 'C';
    if (k === ',') k = '.';
    if (k === 'x' || k === 'X') k = '*';
    return document.querySelector('.key[data-key="' + (k === '"' ? '' : k) + '"]');
  }

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var key = keyFor(e);
    if (!key) return;
    e.preventDefault();
    if (!e.repeat) pressDown(key);
  });
  document.addEventListener('keyup', function (e) {
    var key = keyFor(e);
    if (key) pressUp(key);
  });


  /* =========================================================
     4. Spin: click (or touch) and hold, then drag to turn it.
        On release it springs back to the front.
     ========================================================= */
  var BASE_X = 0, BASE_Y = 0;              // resting angle: straight on, facing you
  var target = { x: BASE_X, y: BASE_Y };   // where it wants to be
  var now = { x: BASE_X, y: BASE_Y };      // where it is
  var speed = { x: 0, y: 0 };
  var drag = null;
  var running = false;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function animate() {
    if (drag) {
      // While dragging it follows your hand closely
      now.x += (target.x - now.x) * 0.35;
      now.y += (target.y - now.y) * 0.35;
      speed.x = speed.y = 0;
    } else {
      // A spring: pulls toward the target and overshoots a tiny bit
      speed.x = (speed.x + (target.x - now.x) * 0.07) * 0.76;
      speed.y = (speed.y + (target.y - now.y) * 0.07) * 0.76;
      now.x += speed.x;
      now.y += speed.y;
    }
    device.style.setProperty('--rx', now.x.toFixed(2) + 'deg');
    device.style.setProperty('--ry', now.y.toFixed(2) + 'deg');
    floorShadow.style.setProperty('--sx', (-Math.sin((now.y - BASE_Y) * Math.PI / 180) * 40).toFixed(1) + 'px');

    var moving = Math.abs(target.x - now.x) > 0.02 || Math.abs(target.y - now.y) > 0.02 ||
                 Math.abs(speed.x) > 0.02 || Math.abs(speed.y) > 0.02;
    if (moving || drag) requestAnimationFrame(animate);
    else running = false;            // stop the loop when still: saves battery
  }
  function aim(x, y) {
    target.x = x;
    target.y = y;
    if (reduceMotion && !drag) { now.x = x; now.y = y; }
    if (!running) { running = true; requestAnimationFrame(animate); }
  }

  // Only turns while the button (or finger) is held down
  stage.addEventListener('pointermove', function (e) {
    if (!drag) return;
    aim(clamp(drag.x - (e.clientY - drag.startY) * 0.5, -80, 80),
        drag.y + (e.clientX - drag.startX) * 0.6);   // left/right can spin all the way round
  });

  // Drag anywhere that is not a key
  stage.addEventListener('pointerdown', function (e) {
    drag = { startX: e.clientX, startY: e.clientY, x: now.x, y: now.y };
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    stage.style.cursor = 'grabbing';
  });
  function endDrag() {
    if (!drag) return;
    drag = null;
    stage.style.cursor = '';
    // Take the shortest way home, even after spinning round several times
    now.y = BASE_Y + ((((now.y - BASE_Y) % 360) + 540) % 360 - 180);
    aim(BASE_X, BASE_Y);
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  /* =========================================================
     5. Fit the calculator on small screens
     ========================================================= */
  function fit() {
    var scale = Math.min(1, (window.innerWidth - 24) / 380, (window.innerHeight - 40) / 660);
    document.documentElement.style.setProperty('--fit', scale.toFixed(3));
  }
  window.addEventListener('resize', fit);
  fit();
  show();
})();
