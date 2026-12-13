// 2D Fourier transform demo.
// Plain JavaScript, no libraries.

(function () {
  'use strict';

  var GRID_PX = 300;     // about how wide each picture is, in CSS pixels
  var GRID_COLOR = '#666';
  var EPS = 1e-6;        // a magnitude below this counts as zero

  var N;                 // grid size (N x N cells)

  // The drawing. Values go from -1 to +1. Index is y * N + x.
  var img;

  // The DFT result. Index is v * N + u, with u and v from 0 to N - 1.
  var re, im, tmpRe, tmpIm;

  // cos and sin of 2*pi*k/N
  var COS, SIN;

  var opts = { log: true, center: true };
  var sel = { u: 1, v: 0 };   // selected frequency (index 0..N-1)
  var brush = 1;              // value that a click paints
  var currentPreset = null;   // example on the pad, or null after an edit

  function allocate(n) {
    var k;
    N = n;
    img = new Float64Array(N * N);
    re = new Float64Array(N * N);
    im = new Float64Array(N * N);
    tmpRe = new Float64Array(N * N);
    tmpIm = new Float64Array(N * N);
    COS = new Float64Array(N);
    SIN = new Float64Array(N);
    for (k = 0; k < N; k++) {
      COS[k] = Math.cos(2 * Math.PI * k / N);
      SIN[k] = Math.sin(2 * Math.PI * k / N);
    }
  }

  allocate(20);

  // ---------------------------------------------------------------
  // DFT
  // F(u,v) = sum over x,y of f(x,y) * exp(-i*2*pi*(u*x + v*y)/N)
  // Done as a 1D DFT along each row, then along each column.
  // ---------------------------------------------------------------

  function dft() {
    var x, y, u, v, k, sr, si, a, b, c, s;

    for (y = 0; y < N; y++) {
      for (u = 0; u < N; u++) {
        sr = 0;
        si = 0;
        for (x = 0; x < N; x++) {
          a = img[y * N + x];
          if (a === 0) continue;
          k = (u * x) % N;
          sr += a * COS[k];
          si -= a * SIN[k];
        }
        tmpRe[y * N + u] = sr;
        tmpIm[y * N + u] = si;
      }
    }

    for (u = 0; u < N; u++) {
      for (v = 0; v < N; v++) {
        sr = 0;
        si = 0;
        for (y = 0; y < N; y++) {
          k = (v * y) % N;
          a = tmpRe[y * N + u];
          b = tmpIm[y * N + u];
          c = COS[k];
          s = -SIN[k];
          sr += a * c - b * s;
          si += a * s + b * c;
        }
        // Remove rounding noise. Without this, the phase of a negative
        // real number jumps between -pi and +pi.
        if (Math.abs(sr) < 1e-9) sr = 0;
        if (Math.abs(si) < 1e-9) si = 0;
        re[v * N + u] = sr;
        im[v * N + u] = si;
      }
    }
  }

  function magAt(i) {
    return Math.sqrt(re[i] * re[i] + im[i] * im[i]);
  }

  function phaseAt(i) {
    return Math.atan2(im[i], re[i]);
  }

  // Display row/column -> frequency index, and back.
  // With "center" on, display cell floor(N/2) is frequency 0.
  function freqIndex(d) {
    return opts.center ? (d - Math.floor(N / 2) + N) % N : d;
  }

  function displayIndex(k) {
    return opts.center ? (k + Math.floor(N / 2)) % N : k;
  }

  // Frequency index 0..N-1 -> signed frequency.
  // N = 20 gives -10..9. N = 15 gives -7..7.
  function signed(k) {
    return k < Math.ceil(N / 2) ? k : k - N;
  }

  // ---------------------------------------------------------------
  // Grid drawing on a canvas
  // ---------------------------------------------------------------

  function Grid(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
  }

  // Size the canvas in device pixels so the grid lines stay sharp.
  // Small cells get no grid lines.
  Grid.prototype.resize = function () {
    var dpr = window.devicePixelRatio || 1;
    var cellCss = Math.max(3, Math.floor(GRID_PX / N));
    this.cell = Math.max(2, Math.round(cellCss * dpr));
    this.line = cellCss >= 7 ? Math.max(1, Math.round(dpr)) : 0;
    this.size = N * this.cell + this.line;
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    this.canvas.style.width = (this.size / dpr) + 'px';
    this.canvas.style.height = (this.size / dpr) + 'px';
  };

  Grid.prototype.draw = function (colorAt) {
    var ctx = this.ctx;
    var r, c;
    ctx.fillStyle = GRID_COLOR;
    ctx.fillRect(0, 0, this.size, this.size);
    for (r = 0; r < N; r++) {
      for (c = 0; c < N; c++) {
        ctx.fillStyle = colorAt(r, c);
        ctx.fillRect(c * this.cell + this.line, r * this.cell + this.line,
                     this.cell - this.line, this.cell - this.line);
      }
    }
  };

  // Draw a box around one cell.
  Grid.prototype.mark = function (r, c, color) {
    var ctx = this.ctx;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, 2 * this.line);
    ctx.strokeRect(c * this.cell, r * this.cell,
                   this.cell + this.line, this.cell + this.line);
  };

  // Mouse or touch position -> cell row and column.
  Grid.prototype.cellAt = function (e) {
    var rect = this.canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) * this.size / rect.width;
    var y = (e.clientY - rect.top) * this.size / rect.height;
    var c = Math.floor((x - this.line / 2) / this.cell);
    var r = Math.floor((y - this.line / 2) / this.cell);
    return { r: clamp(r), c: clamp(c) };
  };

  function clamp(i) {
    return Math.max(0, Math.min(N - 1, i));
  }

  function gray(t) {
    var g = Math.round(255 * Math.max(0, Math.min(1, t)));
    return 'rgb(' + g + ',' + g + ',' + g + ')';
  }

  // Cell value -> color. +1 = white, 0 = black, -1 = blue.
  function valueColor(v) {
    var a;
    if (v >= 0) return gray(v);
    a = Math.min(1, -v);
    return 'rgb(' + Math.round(40 * a) + ',' + Math.round(110 * a) + ',' +
           Math.round(255 * a) + ')';
  }

  // Phase -pi..pi -> color. 0 = red, pi/2 = yellow-green,
  // +-pi = cyan, -pi/2 = purple.
  function phaseColor(p) {
    var h = (p * 180 / Math.PI + 360) % 360;
    return 'hsl(' + h.toFixed(1) + ',100%,50%)';
  }

  // ---------------------------------------------------------------
  // Page elements
  // ---------------------------------------------------------------

  var padGrid = new Grid(document.getElementById('pad'));
  var magGrid = new Grid(document.getElementById('mag'));
  var phaseGrid = new Grid(document.getElementById('phase'));
  var waveGrid = new Grid(document.getElementById('wave'));
  var keyCanvas = document.getElementById('phaseKey');

  var el = {
    magMax: document.getElementById('magMax'),
    magScale: document.getElementById('magScale'),
    infoUV: document.getElementById('infoUV'),
    infoMag: document.getElementById('infoMag'),
    infoPhase: document.getElementById('infoPhase'),
    infoStripes: document.getElementById('infoStripes'),
    infoNote: document.getElementById('infoNote'),
    axisNotes: document.querySelectorAll('.axisNote')
  };

  // Color bar for the phase, with labels.
  function drawPhaseKey() {
    var dpr = window.devicePixelRatio || 1;
    var w = padGrid.size;                 // same width as the grids
    var h = Math.round(30 * dpr);
    var bar = Math.round(12 * dpr);
    var ctx = keyCanvas.getContext('2d');
    var x, labels, i, lx;

    keyCanvas.width = w;
    keyCanvas.height = h;
    keyCanvas.style.width = (w / dpr) + 'px';
    keyCanvas.style.height = (h / dpr) + 'px';

    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    for (x = 0; x < w; x++) {
      ctx.fillStyle = phaseColor(-Math.PI + 2 * Math.PI * (x + 0.5) / w);
      ctx.fillRect(x, 0, 1, bar);
    }
    ctx.strokeStyle = GRID_COLOR;
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, w - 1, bar - 1);

    labels = ['−π', '−π/2', '0', 'π/2', 'π'];
    ctx.fillStyle = '#000';
    ctx.font = Math.round(12 * dpr) + 'px Arial, Helvetica, sans-serif';
    ctx.textBaseline = 'top';
    for (i = 0; i < labels.length; i++) {
      lx = (w - 1) * i / 4;
      ctx.textAlign = i === 0 ? 'left' : (i === 4 ? 'right' : 'center');
      ctx.fillText(labels[i], lx, bar + Math.round(3 * dpr));
    }
  }

  function resizeAll() {
    padGrid.resize();
    magGrid.resize();
    phaseGrid.resize();
    waveGrid.resize();
    drawPhaseKey();
  }

  // Put the grid size into the page text.
  function updateSizeText() {
    var i;
    var a = document.querySelectorAll('.sizeN');
    var b = document.querySelectorAll('.sizeN2');
    var lo = document.querySelectorAll('.freqLow');
    var hi = document.querySelectorAll('.freqHigh');
    for (i = 0; i < a.length; i++) a[i].textContent = N;
    for (i = 0; i < b.length; i++) b[i].textContent = N * N;
    for (i = 0; i < lo.length; i++) lo[i].textContent = minus(-Math.floor(N / 2));
    for (i = 0; i < hi.length; i++) hi[i].textContent = Math.ceil(N / 2) - 1;
  }

  // ---------------------------------------------------------------
  // Draw everything
  // ---------------------------------------------------------------

  function render() {
    var i, m, max = 0, scale;

    dft();

    padGrid.draw(function (r, c) {
      return valueColor(img[r * N + c]);
    });

    for (i = 0; i < N * N; i++) {
      m = magAt(i);
      if (m > max) max = m;
    }
    scale = opts.log ? Math.log(1 + max) : max;

    magGrid.draw(function (r, c) {
      var m = magAt(freqIndex(r) * N + freqIndex(c));
      if (scale === 0) return '#000';
      return gray((opts.log ? Math.log(1 + m) : m) / scale);
    });

    phaseGrid.draw(function (r, c) {
      var j = freqIndex(r) * N + freqIndex(c);
      if (magAt(j) < EPS) return '#000';
      return phaseColor(phaseAt(j));
    });

    magGrid.mark(displayIndex(sel.v), displayIndex(sel.u), '#f00');
    phaseGrid.mark(displayIndex(sel.v), displayIndex(sel.u), '#fff');

    el.magMax.textContent = format(max);
    el.magScale.textContent = opts.log ?
      'Log scale: log(1 + |F|).' : 'Linear scale.';
    for (i = 0; i < el.axisNotes.length; i++) {
      el.axisNotes[i].textContent = opts.center ?
        'Middle cell: u = 0, v = 0. u increases to the right. v increases down.' :
        'Top-left cell: u = 0, v = 0. u increases to the right. v increases down.';
    }

    renderWave();
  }

  function renderWave() {
    var i = sel.v * N + sel.u;
    var m = magAt(i);
    var hasPhase = m >= EPS;
    var p = hasPhase ? phaseAt(i) : 0;
    var su = signed(sel.u);
    var sv = signed(sel.v);
    var note;

    waveGrid.draw(function (r, c) {
      return valueColor(Math.cos(2 * Math.PI * (sel.u * c + sel.v * r) / N + p));
    });

    el.infoUV.textContent = 'u = ' + minus(su) + ', v = ' + minus(sv);
    el.infoMag.textContent = '|F| = ' + format(m);
    el.infoPhase.textContent = hasPhase ?
      minus(p.toFixed(3)) + ' rad (' + minus((p * 180 / Math.PI).toFixed(1)) + '°)' :
      'none (the magnitude is 0)';

    if (su === 0 && sv === 0) {
      el.infoStripes.textContent = 'none (constant)';
      note = 'This is the zero-frequency cell. Its wave is flat. ' +
             'Its magnitude is the sum of all cell values. In a ' +
             'black-and-white drawing, this sum is the number of white cells.';
    } else {
      el.infoStripes.textContent = 'repeat every ' +
        (N / Math.sqrt(su * su + sv * sv)).toFixed(2) + ' cells';
      if (!hasPhase) {
        note = 'Your drawing does not contain this wave. ' +
               'The wave picture uses phase 0.';
      } else {
        note = 'The magnitude tells how much of this wave is in your ' +
               'drawing. The phase moves the stripes across the grid.';
      }
      note += ' The cell at (' + minus(signed((N - sel.u) % N)) + ', ' +
              minus(signed((N - sel.v) % N)) + ') has the same stripes ' +
              'and the opposite phase.';
    }
    el.infoNote.textContent = note;
  }

  function format(x) {
    return (Math.round(x * 1000) / 1000).toString();
  }

  // Use a real minus sign in place of the hyphen.
  function minus(x) {
    return String(x).replace('-', '−');
  }

  // ---------------------------------------------------------------
  // Drawing with the mouse or a finger
  // ---------------------------------------------------------------

  var painting = false;
  var paintValue = 1;
  var last = null;

  function setCell(r, c) {
    if (img[r * N + c] === paintValue) return false;
    img[r * N + c] = paintValue;
    currentPreset = null;
    return true;
  }

  // Set all cells on the straight line from a to b, so a fast mouse
  // move does not leave gaps.
  function paintLine(a, b) {
    var dr = Math.abs(b.r - a.r), dc = Math.abs(b.c - a.c);
    var sr = a.r < b.r ? 1 : -1, sc = a.c < b.c ? 1 : -1;
    var err = dc - dr, e2;
    var r = a.r, c = a.c;
    var changed = false;
    for (;;) {
      if (setCell(r, c)) changed = true;
      if (r === b.r && c === b.c) break;
      e2 = 2 * err;
      if (e2 > -dr) { err -= dr; c += sc; }
      if (e2 < dc) { err += dc; r += sr; }
    }
    return changed;
  }

  padGrid.canvas.addEventListener('pointerdown', function (e) {
    var p = padGrid.cellAt(e);
    e.preventDefault();
    painting = true;
    // A cell that already has the brush value starts an erase.
    // Any other cell starts a paint.
    paintValue = Math.abs(img[p.r * N + p.c] - brush) < 0.25 ? 0 : brush;
    last = p;
    padGrid.canvas.setPointerCapture(e.pointerId);
    if (setCell(p.r, p.c)) render();
  });

  padGrid.canvas.addEventListener('pointermove', function (e) {
    var p;
    if (!painting) return;
    p = padGrid.cellAt(e);
    if (p.r === last.r && p.c === last.c) return;
    if (paintLine(last, p)) render();
    last = p;
  });

  function stopPainting() {
    painting = false;
    last = null;
  }
  padGrid.canvas.addEventListener('pointerup', stopPainting);
  padGrid.canvas.addEventListener('pointercancel', stopPainting);

  // ---------------------------------------------------------------
  // Select a frequency in the magnitude or phase picture
  // ---------------------------------------------------------------

  function watchSpectrum(grid) {
    function pick(e) {
      var p = grid.cellAt(e);
      var u = freqIndex(p.c);
      var v = freqIndex(p.r);
      if (u === sel.u && v === sel.v) return;
      sel.u = u;
      sel.v = v;
      render();
    }
    grid.canvas.addEventListener('pointermove', pick);
    grid.canvas.addEventListener('pointerdown', pick);
  }
  watchSpectrum(magGrid);
  watchSpectrum(phaseGrid);

  // ---------------------------------------------------------------
  // Example drawings
  // ---------------------------------------------------------------

  // Sizes for the examples. The values in the comments are for N = 20.
  function geometry() {
    var g = {};
    g.c = Math.floor(N / 2);                // middle cell: 10
    g.side = 2 * Math.floor(N / 8) + 1;     // side of the square: 5
    g.radius = 0.225 * N;                   // radius of the circle: 4.5
    g.period = stripePeriod();              // stripe period: 10
    g.on = Math.floor(g.period / 2);        // white cells per period: 5
    g.mid = (g.on - 1) / 2;                 // middle of the first white band: 2
    g.sigma = 0.075 * N;                    // width of the blurred dot: 1.5
    return g;
  }

  // The largest divisor of N that is at most N / 2. Stripes with this
  // period repeat evenly across the edge of the grid.
  function stripePeriod() {
    var p;
    for (p = Math.floor(N / 2); p > 1; p--) {
      if (N % p === 0) return p;
    }
    return N;
  }

  function square(x, y, g) {
    var h = (g.side - 1) / 2;
    return Math.abs(x - g.c) <= h && Math.abs(y - g.c) <= h ? 1 : 0;
  }

  function dotsEvery5(x, y) {
    return x % 5 === 0 && y % 5 === 0 ? 1 : 0;
  }

  // f gives the value of each cell. If blur is set, the drawing is
  // blurred by that amount and then scaled so the largest value is 1.
  var presets = {
    // Shapes
    clear: { f: function () { return 0; } },
    dot: { f: function (x, y) { return x === 0 && y === 0 ? 1 : 0; } },
    diagonal: { f: function (x, y) { return x === y ? 1 : 0; } },
    square: { f: square },
    circle: { f: function (x, y, g) {
      var dx = x - g.c, dy = y - g.c;
      return dx * dx + dy * dy <= g.radius * g.radius ? 1 : 0;
    } },
    random: { f: function () { return Math.random() < 0.3 ? 1 : 0; } },

    // Repeating patterns
    hstripes: { f: function (x, y, g) { return y % g.period < g.on ? 1 : 0; } },
    vstripes: { f: function (x, y, g) { return x % g.period < g.on ? 1 : 0; } },
    checker: { f: function (x, y) { return (x + y) % 2 === 0 ? 1 : 0; } },
    dots4: { f: function (x, y) { return x % 4 === 0 && y % 4 === 0 ? 1 : 0; } },
    dots5: { f: dotsEvery5 },
    stagger: { f: function (x, y) {
      return (x % 4 === 0 && y % 4 === 0) || (x % 4 === 2 && y % 4 === 2) ? 1 : 0;
    } },
    lines: { f: function (x, y) { return x % 5 === 0 || y % 5 === 0 ? 1 : 0; } },
    squares: { f: function (x, y) { return x % 5 < 2 && y % 5 < 2 ? 1 : 0; } },

    // Smooth (gray) drawings
    bdot: { f: function (x, y, g) {
      var dx = x - g.c, dy = y - g.c;
      return Math.exp(-(dx * dx + dy * dy) / (2 * g.sigma * g.sigma));
    } },
    bsquare: { f: square, blur: function () { return N / 20; } },
    smooth: { f: function (x, y, g) {
      // Same period and position as the vertical stripes
      return 0.5 + 0.5 * Math.cos(2 * Math.PI * (x - g.mid) / g.period);
    } },
    bdots: { f: dotsEvery5, blur: function () { return 0.8; } },

    // Drawings with negative values
    pair: { f: function (x, y, g) {
      if (y !== g.c) return 0;
      if (x === g.c - 1) return 1;
      if (x === g.c + 1) return -1;
      return 0;
    } },
    wave: { f: function (x, y, g) {
      // Same period and position as the smooth vertical stripes
      return Math.cos(2 * Math.PI * (x - g.mid) / g.period);
    } },
    edge: { f: function (x, y, g) {
      var d = Math.abs(x - g.c) + Math.abs(y - g.c);
      if (d === 0) return 1;
      if (d === 1) return -0.25;
      return 0;
    } },
    pmchecker: { f: function (x, y) { return (x + y) % 2 === 0 ? 1 : -1; } }
  };

  function loadPreset(name) {
    var p = presets[name];
    var g = geometry();
    var x, y, i, max = 0;
    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        img[y * N + x] = p.f(x, y, g);
      }
    }
    if (p.blur) {
      blurImage(p.blur());
      for (i = 0; i < N * N; i++) max = Math.max(max, Math.abs(img[i]));
      if (max > 0) {
        for (i = 0; i < N * N; i++) img[i] /= max;
      }
    }
    currentPreset = name;
    render();
  }

  // Gaussian blur with width sigma (in cells). The blur wraps around
  // the edges, the same way the DFT treats the grid as repeating.
  function blurImage(sigma) {
    var r = Math.ceil(3 * sigma);
    var kernel = [];
    var sum = 0;
    var tmp = new Float64Array(N * N);
    var i, x, y, s;

    for (i = -r; i <= r; i++) {
      kernel.push(Math.exp(-i * i / (2 * sigma * sigma)));
      sum += kernel[i + r];
    }
    for (i = 0; i < kernel.length; i++) kernel[i] /= sum;

    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        s = 0;
        for (i = -r; i <= r; i++) s += kernel[i + r] * img[y * N + wrap(x + i)];
        tmp[y * N + x] = s;
      }
    }
    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        s = 0;
        for (i = -r; i <= r; i++) s += kernel[i + r] * tmp[wrap(y + i) * N + x];
        img[y * N + x] = s;
      }
    }
  }

  function wrap(i) {
    return ((i % N) + N) % N;
  }

  // Move, rotate, invert, negate, blur or round the drawing.
  // Moves wrap around the edges.
  function changeDrawing(how) {
    var old = img.slice();
    var x, y, sx, sy, i, v;

    if (how === 'blur') {
      blurImage(0.8);
    } else if (how === 'round') {
      // Set each cell to the nearest of -1, 0 and +1.
      for (i = 0; i < N * N; i++) {
        v = img[i];
        img[i] = v >= 0.5 ? 1 : (v <= -0.5 ? -1 : 0);
      }
    } else if (how === 'negate') {
      for (i = 0; i < N * N; i++) img[i] = -img[i];
    } else if (how === 'invert') {
      for (i = 0; i < N * N; i++) img[i] = 1 - img[i];
    } else {
      for (y = 0; y < N; y++) {
        for (x = 0; x < N; x++) {
          sx = x;
          sy = y;
          if (how === 'left') sx = (x + 1) % N;
          if (how === 'right') sx = (x - 1 + N) % N;
          if (how === 'up') sy = (y + 1) % N;
          if (how === 'down') sy = (y - 1 + N) % N;
          if (how === 'rotate') { sx = y; sy = N - 1 - x; }  // clockwise
          img[y * N + x] = old[sy * N + sx];
        }
      }
    }
    currentPreset = null;
    render();
  }

  // ---------------------------------------------------------------
  // Grid size
  // ---------------------------------------------------------------

  function setSize(n) {
    var oldN = N;
    var old = img;
    var preset = currentPreset;
    var su = signed(sel.u);
    var sv = signed(sel.v);
    var x, y;

    allocate(n);

    // Keep the selected frequency if the new grid has it.
    if (su < -Math.floor(N / 2) || su > Math.ceil(N / 2) - 1 ||
        sv < -Math.floor(N / 2) || sv > Math.ceil(N / 2) - 1) {
      su = 1;
      sv = 0;
    }
    sel.u = (su + N) % N;
    sel.v = (sv + N) % N;

    resizeAll();
    updateSizeText();

    // An example is made again at the new size. A hand drawing is
    // scaled to the new size (each new cell copies the nearest old cell).
    if (preset) {
      loadPreset(preset);
      return;
    }
    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        img[y * N + x] = old[Math.floor(y * oldN / N) * oldN + Math.floor(x * oldN / N)];
      }
    }
    render();
  }

  // ---------------------------------------------------------------
  // Buttons and options
  // ---------------------------------------------------------------

  var buttons = document.querySelectorAll('button');
  for (var b = 0; b < buttons.length; b++) {
    buttons[b].addEventListener('click', function () {
      if (this.getAttribute('data-preset')) loadPreset(this.getAttribute('data-preset'));
      if (this.getAttribute('data-change')) changeDrawing(this.getAttribute('data-change'));
    });
  }

  var brushes = document.querySelectorAll('input[name=brush]');
  for (var j = 0; j < brushes.length; j++) {
    brushes[j].addEventListener('change', function () {
      if (this.checked) brush = parseFloat(this.value);
    });
    if (brushes[j].checked) brush = parseFloat(brushes[j].value);
  }

  document.getElementById('optSize').addEventListener('change', function () {
    setSize(parseInt(this.value, 10));
  });

  document.getElementById('optLog').addEventListener('change', function () {
    opts.log = this.checked;
    render();
  });

  document.getElementById('optCenter').addEventListener('change', function () {
    opts.center = this.checked;
    render();
  });

  // Redraw at the new pixel density when the user zooms the page.
  window.addEventListener('resize', function () {
    resizeAll();
    render();
  });

  // Start with an example so the page is not empty. A browser can keep
  // the old size choice after a reload, so read it first.
  var startSize = parseInt(document.getElementById('optSize').value, 10);
  if (startSize !== N) allocate(startSize);
  resizeAll();
  updateSizeText();
  loadPreset('square');
})();
