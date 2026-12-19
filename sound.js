/* CALC/01 · key click sounds
   The browser makes the sound live (Web Audio API), so there are no audio
   files to download. Nothing plays until the first key press.            */
var Sound = (function () {
  var AudioCtx = window.AudioContext || window.webkitAudioContext;
  var ctx = null, out = null, noiseBuffer = null;
  var enabled = true;

  function start() {
    if (!AudioCtx) return false;
    if (!ctx) {
      ctx = new AudioCtx();
      out = ctx.createGain();
      out.gain.value = 0.6;
      out.connect(ctx.destination);
      // 0.2 seconds of white noise, reused for every click
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  // A short burst of filtered noise: the "tick" of plastic
  function tick(freq, length, volume, delay) {
    var t = ctx.currentTime + (delay || 0);
    var src = ctx.createBufferSource();
    var filter = ctx.createBiquadFilter();
    var gain = ctx.createGain();
    src.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.2;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter); filter.connect(gain); gain.connect(out);
    src.start(t); src.stop(t + length + 0.02);
  }

  // A falling low tone: the "thock" of the key hitting the bottom
  function thock(from, to, length, volume) {
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain); gain.connect(out);
    osc.start(t); osc.stop(t + length + 0.02);
  }

  return {
    // kind: 'number', 'op' or 'equals'. Each sounds a little different.
    press: function (kind) {
      if (!enabled || !start()) return;
      var pitch = kind === 'op' ? 1.15 : kind === 'equals' ? 0.85 : 1;
      tick(3800 * pitch, 0.018, 0.9);          // sharp click
      tick(1400 * pitch, 0.035, 0.5, 0.004);   // body of the click
      thock(220 * pitch, 70, 0.06, 0.55);      // low bottom-out
    },
    release: function () {
      if (!enabled || !ctx) return;
      tick(5200, 0.012, 0.35);                 // light clack on the way up
    },
    toggle: function () { enabled = !enabled; return enabled; }
  };
})();
