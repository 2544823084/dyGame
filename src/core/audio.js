/* 程序化音效（WebAudio）。抖音小游戏内若无 WebAudio 则静默降级，后续可替换为 tt.createInnerAudioContext */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var A = (XY.audio = { mode: 'none', ac: null, master: null, enabled: true, volume: 0.7 });

  A.init = function () {
    if (A.ac) return;
    var Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctor) { A.mode = 'none'; return; }
    try {
      A.ac = new Ctor();
      A.master = A.ac.createGain();
      A.master.gain.value = A.volume;
      A.master.connect(A.ac.destination);
      A.mode = 'webaudio';
    } catch (e) { A.mode = 'none'; }
  };

  A.resume = function () {
    if (!A.ac) A.init();
    if (A.ac && A.ac.state === 'suspended' && A.ac.resume) { try { A.ac.resume(); } catch (e) {} }
  };

  A.setEnabled = function (v) {
    A.enabled = !!v;
    if (A.master) A.master.gain.value = A.enabled ? A.volume : 0;
  };

  function tone(freq, dur, type, gain, slideTo, delay) {
    if (!A.ac || !A.enabled) return;
    var t0 = A.ac.currentTime + (delay || 0);
    var o = A.ac.createOscillator();
    var g = A.ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain || 0.2), t0 + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(A.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, filterFreq, delay) {
    if (!A.ac || !A.enabled) return;
    var t0 = A.ac.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(A.ac.sampleRate * dur));
    var buf = A.ac.createBuffer(1, len, A.ac.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = A.ac.createBufferSource();
    src.buffer = buf;
    var flt = A.ac.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = filterFreq || 1200;
    var g = A.ac.createGain();
    g.gain.value = gain || 0.2;
    src.connect(flt); flt.connect(g); g.connect(A.master);
    src.start(t0);
  }

  var SFX = {
    tap: function () { tone(660, 0.06, 'triangle', 0.12); },
    play: function () { noise(0.12, 0.10, 2600); tone(420, 0.10, 'triangle', 0.06, 620); },
    draw: function () { noise(0.05, 0.05, 3200); },
    hit: function () { noise(0.16, 0.26, 900); tone(150, 0.14, 'sine', 0.18, 60); },
    heavy: function () { noise(0.28, 0.32, 700); tone(110, 0.24, 'sine', 0.22, 42); },
    block: function () { tone(880, 0.10, 'square', 0.08, 1240); noise(0.08, 0.08, 2400); },
    heal: function () { tone(520, 0.18, 'sine', 0.12, 880); tone(780, 0.22, 'sine', 0.08, 1180, 0.06); },
    buff: function () { tone(330, 0.20, 'triangle', 0.10, 520); },
    debuff: function () { tone(300, 0.24, 'sawtooth', 0.07, 160); },
    coin: function () { tone(1040, 0.07, 'square', 0.08, 1040); tone(1560, 0.10, 'square', 0.06, 1560, 0.06); },
    error: function () { tone(180, 0.16, 'sawtooth', 0.10, 120); },
    win: function () { tone(523, 0.16, 'triangle', 0.12); tone(659, 0.16, 'triangle', 0.12, null, 0.12); tone(784, 0.24, 'triangle', 0.12, null, 0.24); },
    lose: function () { tone(392, 0.22, 'sine', 0.12, 300); tone(262, 0.36, 'sine', 0.12, 160, 0.2); },
    levelup: function () { tone(440, 0.12, 'triangle', 0.1); tone(660, 0.12, 'triangle', 0.1, null, 0.1); tone(880, 0.20, 'triangle', 0.1, null, 0.2); },
    turn: function () { tone(300, 0.18, 'triangle', 0.09, 420); }
  };

  A.sfx = function (name) {
    if (!A.enabled) return;
    try { if (SFX[name]) SFX[name](); } catch (e) {}
  };
})();
