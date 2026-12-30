/* Local mix of supplied editing sounds and Kenney's CC0 effects. One decode, no move-time fetch.
   Slots are baked by scripts/build-block-sounds.py. Times below are Web Audio seconds. */
(function (root) {
    'use strict';
    const slots = ['lift','catch','rush','bloom','soft','pop','wood','chips','glass','shards',
        'crisp','crunch','metal','rings','pulse','zap','felt','rustle','stone','gravel'];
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
        const cues = [
            [surface, .67, rate * .95, 0],
            ['rush', .16 + .025 * count, .96 + count * .045, .025],
            [crack, .65, rate * Math.sqrt(rise), impact / 1000],
        ];
        if (count > 1) cues.push([crack, .32, rate * .82, impact / 1000 + .09]);
        // The last detail lands when the score lights arrive. Never stack both rewards.
        cues.push(all ? ['bloom', .84, 1.02, .38] : ['catch', .27 + count * .05, rise, .395]);
        return cues;
    };
    let loading, bank, lead = 0, master, variant = 0;
    const voices = new Set();
    function prepare(ctx) {
        if (loading || !url) return loading;
        loading = root.fetch(new URL('touch.mp3?v=2026123102', url))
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
        for (const voice of voices) { try { voice.stop(); } catch (_) {} }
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
        for (const [name, level, rate, delay] of mix(action, id, { ...info, variant })) {
            if (voices.size >= 12) {
                const oldest = voices.values().next().value;
                oldest.stop(); voices.delete(oldest);
            }
            const src = ctx.createBufferSource(), gain = ctx.createGain();
            src.buffer = bank;
            src.playbackRate.value = rate;
            gain.gain.value = level;
            src.connect(gain); gain.connect(master);
            src.onended = () => { voices.delete(src); src.disconnect(); gain.disconnect(); };
            src.start(now + delay, lead + slots.indexOf(name) * stride, .46);
            voices.add(src);
        }
        return true;
    }
    const api = { prepare, play, setVolume, stop, mix };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root.document) root.BBSound = api;
})(typeof window !== 'undefined' ? window : globalThis);
