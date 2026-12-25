"use strict";

(() => {
  const AudioEngine = globalThis.AudioContext || globalThis.webkitAudioContext;
  const preference = "keyform.key-sound";
  let enabled = true;
  try { enabled = localStorage.getItem(preference) !== "off"; } catch {}

  let context;
  let output;
  let buffers;
  let resuming = false;
  let generation = 0;

  function makeClick(kind, variant) {
    const profiles = {
      key: { length: .032, body: 315, tick: 3200, decay: .0058, gain: .78 },
      space: { length: .043, body: 185, tick: 2050, decay: .0088, gain: .89 },
      erase: { length: .030, body: 245, tick: 2460, decay: .0063, gain: .68 }
    };
    const profile = profiles[kind];
    const rate = context.sampleRate;
    const audio = context.createBuffer(1, Math.ceil(rate * profile.length), rate);
    const signal = audio.getChannelData(0);
    const drift = 1 + (variant - 1.5) * .045;
    const tau = Math.PI * 2;
    let lastNoise = 0;
    let fastNoise = 0;
    let slowNoise = 0;
    let peak = 0;

    for (let index = 0; index < signal.length; index += 1) {
      const time = index / rate;
      const noise = Math.random() * 2 - 1;
      fastNoise += .50 * (noise - fastNoise);
      slowNoise += .13 * (noise - slowNoise);
      const snap = (fastNoise - slowNoise) * Math.exp(-time / .0033);
      const contactTime = time - .0033;
      const bottom = contactTime < 0 ? 0 :
        Math.sin(tau * profile.body * drift * contactTime) * Math.exp(-contactTime / profile.decay);
      const mechanism = Math.sin(tau * profile.tick * drift * time) * Math.exp(-time / .0028);
      const tick = (noise - lastNoise) * Math.exp(-time / .0014);
      const edge = Math.min(1, time / .0007, (profile.length - time) / .004);
      const sample = (snap * .74 + bottom * .21 + mechanism * .085 + tick * .13) * edge;
      signal[index] = sample;
      peak = Math.max(peak, Math.abs(sample));
      lastNoise = noise;
    }

    const level = peak ? profile.gain / peak : 0;
    for (let index = 0; index < signal.length; index += 1) signal[index] *= level;
    return audio;
  }

  function open() {
    if (!context) {
      context = new AudioEngine();
      output = context.createGain();
      output.gain.value = enabled ? .115 : 0;
      output.connect(context.destination);
      buffers = Object.fromEntries(["key", "space", "erase"].map((kind) => [
        kind, Array.from({ length: 4 }, (_, variant) => makeClick(kind, variant))
      ]));
    }
  }

  function play(letter) {
    if (!enabled || !AudioEngine) return;
    try {
      open();
      const kind = letter === " " ? "space" : letter === "Backspace" ? "erase" : "key";
      const playClick = () => {
        if (!enabled || context.state !== "running") return;
        const bank = buffers[kind];
        const click = context.createBufferSource();
        click.buffer = bank[Math.floor(Math.random() * bank.length)];
        click.connect(output);
        click.addEventListener("ended", () => click.disconnect(), { once: true });
        click.start();
      };
      if (context.state === "running") playClick();
      else if (!resuming) {
        const current = generation;
        resuming = true;
        context.resume()
          .then(() => { if (current === generation) playClick(); })
          .catch(() => {})
          .finally(() => { resuming = false; });
      }
    } catch {
      // Audio is optional; a restricted browser can still run the exercises.
    }
  }

  window.keyformSound = { play };
  document.addEventListener("DOMContentLoaded", () => {
    const control = document.getElementById("key-sound");
    if (!control) return;

    function update() {
      control.setAttribute("aria-pressed", String(enabled && Boolean(AudioEngine)));
      control.disabled = !AudioEngine;
      control.title = !AudioEngine ? "此浏览器不支持键声" : enabled ? "关闭键声" : "开启键声";
    }

    control.addEventListener("click", () => {
      enabled = !enabled;
      generation += 1;
      try { localStorage.setItem(preference, enabled ? "on" : "off"); } catch {}
      if (context) output.gain.setValueAtTime(enabled ? .115 : 0, context.currentTime);
      update();
      if (enabled) play("");
    });
    update();
  });
})();
