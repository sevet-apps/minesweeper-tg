/* Local mix of supplied editing sounds and Kenney's CC0 effects. One decode, no move-time fetch.
   Slots are baked by scripts/build-block-sounds.py. Times below are Web Audio seconds. */
(function (root) {
    'use strict';
    const slots = ['lift','catch','rush','bloom','soft','pop','wood','chips','glass','shards',
        'crisp','crunch','metal','rings','pulse','zap','felt','rustle','stone','gravel','chime'];
    const motion = root.BBMaterialMotion || (typeof module !== 'undefined' && require('./motion'));
    const stride = .48;
    const url = root.document?.currentScript?.src;
    const material = {
        classic: 'wood', jelly: 'soft', wool: 'felt', gem: 'glass', paint: 'soft',
        cheese: 'crisp', honey: 'soft', porcelain: 'glass', wood: 'wood', candy: 'crisp',
        ice: 'glass', neon: 'pulse', bubble: 'soft', sakura: 'felt', cosmos: 'pulse',
        melon: 'soft', gold: 'metal', wafer: 'crisp', brick: 'stone', pixel: 'pulse',
        heart: 'glass', jade: 'glass', biscuit: 'crisp', denim: 'felt', citrus: 'soft',
        lava: 'stone', chip: 'metal',
    };
    const register = { classic: 1.16, bubble: 1.24, honey: .84, gold: 1.08, jade: .83, gem: 1.09,
        cosmos: .79, wafer: 1.13, sakura: 1.21, lava: .81, pixel: 1.27, melon: .88, citrus: 1.12 };
    const mix = (action, id, { combo = 0, lines = 1, impact = 80, all = false, variant = 0 } = {}) => {
        const surface = material[id] || 'soft';
        const rate = (register[id] || 1) * [1, .973, 1.032, .99][variant % 4];
        if (action === 'pickup') return [['lift', .55, 1 / Math.sqrt(rate), 0]];
        if (action === 'place') return [[surface, .8, rate, 0]];
        if (action === 'select') return [[surface, .58, rate, 0]];
        if (action !== 'clear') return [];
        const crack = slots[slots.indexOf(surface) + 1];
        const rise = 1 + .022 * Math.min(9, Math.max(0, combo - 1));
        const count = Math.min(3, lines);
        const timing = motion.rewardTiming(lines, combo, all);
        const cues = [
            [surface, .67, rate * .95, 0],
            ['rush', timing ? .13 : .185, .96 + count * .045, .025],
            [crack, timing ? .47 : .65, rate * Math.sqrt(rise), impact / 1000],
        ];
        if (timing) {
            // Leave room after the impact. The recordings peak 110 and 75 ms into each note.
            const pitch = all ? 1.125 : lines >= 3 ? 1.06 : 1;
            cues.push(['bloom', .62, pitch, timing.rise / 1000],
                ['chime', .48, pitch, (timing.points + 51) / 1000],
                ['chime', .16, pitch * 2 / 3, (timing.release + 150) / 1000]);
        } else {
            cues.push(['catch', .32, rise, .395]);
        }
        return cues;
    };
    let loading, bank, lead = 0, master, variant = 0;
    const voices = new Map();
    function prepare(ctx) {
        if (loading || !url) return loading;
        loading = root.fetch(new URL('touch.mp3?v=2026123103', url))
            .then(r => { if (!r.ok) throw Error('sound'); return r.arrayBuffer(); })
            .then(bytes => ctx.decodeAudioData(bytes))
            .then(decoded => {
                if (decoded.duration + .001 < stride * slots.length) throw Error('short audio');
                // A few WebViews expose MP3 priming samples instead of trimming them.
                const pcm = decoded.getChannelData(0);
                const first = pcm.subarray(0, Math.round(decoded.sampleRate * .055)).findIndex(x => Math.abs(x) > .025);
                lead = Math.max(0, first / decoded.sampleRate - .0003);
                bank = decoded;
            })
            .catch(() => { loading = null; });
        return loading;
    }
    function stop() {
        for (const voice of voices.keys()) { try { voice.stop(); } catch (_) {} }
        voices.clear();
    }
    function setVolume(value) {
        if (master) master.gain.value = value / 100;
        if (!value) stop();
    }
    function play(ctx, volume, action, id, info) {
        if (!volume) return true;
        if (!bank) return false;
        if (!master) { master = ctx.createGain(); master.connect(ctx.destination); }
        setVolume(volume);
        if (action === 'pickup' || action === 'select') variant = (variant + 1) % 4;
        const now = ctx.currentTime;
        // Do not play a previous caption's delayed notes over the next move.
        // Already sounding notes are allowed to decay naturally.
        for (const [voice, start] of voices) {
            if (start > now) { voice.stop(); voices.delete(voice); }
        }
        for (const [name, level, rate, delay] of mix(action, id, { ...info, variant })) {
            if (voices.size >= 12) {
                const oldest = voices.keys().next().value;
                oldest.stop(); voices.delete(oldest);
            }
            const src = ctx.createBufferSource(), gain = ctx.createGain();
            src.buffer = bank;
            src.playbackRate.value = rate;
            gain.gain.value = level;
            src.connect(gain); gain.connect(master);
            src.onended = () => { voices.delete(src); src.disconnect(); gain.disconnect(); };
            src.start(now + delay, lead + slots.indexOf(name) * stride, .46);
            voices.set(src, name === 'chime' || name === 'bloom' ? now + delay : 0);
        }
        return true;
    }
    const api = { prepare, play, setVolume, stop, mix };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root.document) root.BBSound = api;
})(typeof window !== 'undefined' ? window : globalThis);
