export class GameAudio {
  constructor(enabled = true) { this.enabled = enabled; this.context = null; this.last = {}; }
  unlock() { if (!this.enabled) return; this.context ??= new (window.AudioContext || window.webkitAudioContext)(); this.context.resume().catch(() => {}); }
  play(kind = 'click') {
    if (!this.enabled || !this.context || this.context.state !== 'running') return;
    const now = this.context.currentTime;
    if (now - (this.last[kind] || -10) < (kind === 'hit' ? 0.14 : 0.04)) return;
    this.last[kind] = now;
    const settings = { click: [540, 380, 0.06, 0.035, 'sine'], place: [330, 550, 0.1, 0.05, 'triangle'], hit: [180, 70, 0.08, 0.028, 'triangle'], magic: [760, 220, 0.24, 0.035, 'sine'], stone: [100, 35, 0.32, 0.07, 'triangle'], start: [260, 520, 0.26, 0.05, 'triangle'], victory: [520, 780, 0.6, 0.065, 'triangle'], defeat: [260, 120, 0.6, 0.05, 'sine'] };
    const [a, b, duration, volume, type] = settings[kind] || settings.click;
    const oscillator = this.context.createOscillator(), gain = this.context.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(a, now); oscillator.frequency.exponentialRampToValueAtTime(b, now + duration);
    gain.gain.setValueAtTime(volume, now); gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain); gain.connect(this.context.destination); oscillator.start(now); oscillator.stop(now + duration);
  }
}
