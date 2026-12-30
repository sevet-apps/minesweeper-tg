/* Spark · «Как играть». Анимируем локальный пример, не запуская партию.
   Координаты камеры, клеток и касаний заданы в одном кадре 360 × 390. */
(function () {
    'use strict';
    if (window.SparkGuide) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const calm = () => reduce?.matches || document.body.classList.contains('lite-mode') || !Element.prototype.animate;
    const tg = window.Telegram?.WebApp;
    const haptic = kind => {
        try {
            if (localStorage.getItem('vibration') === 'false') return;
            if (kind === 'select') tg?.HapticFeedback?.selectionChanged();
            else tg?.HapticFeedback?.impactOccurred('light');
        } catch (_) {}
    };
    const lang = () => typeof currentLang === 'string' ? currentLang : 'ru';
    const UI = {
        ru: { next: 'Дальше', play: 'Играть', close: 'Закрыть', guide: 'Как играть' },
        en: { next: 'Next', play: 'Play', close: 'Close', guide: 'How to play' },
    };
    const ui = key => (UI[lang()] || UI.en)[key];
    const glide = 'cubic-bezier(.36,0,.12,1)';
    const settle = 'cubic-bezier(.22,1,.36,1)';
    const spring = 'cubic-bezier(.34,1.56,.64,1)';
    const scale = n => `scale(${n})`;
    const home = [180, 195, 1];
    // Map a point in the game to the centre of the frame. The pivot never changes.
    const pose = ([x, y, k]) => `translate3d(${180 - x * k}px,${195 - y * k}px,0) scale(${k})`;
    const project = ([x, y], [cx, cy, k]) => [180 + (x - cx) * k, 195 + (y - cy) * k];

    /* Все дорожки сцены идут по одним часам Web Animations. Между повторами
       не меняем DOM и не читаем размеры увеличенных или движущихся элементов. */
    function timeline(stage, duration, still) {
        const cam = stage.querySelector('.gd-cam');
        const tracks = [];
        let clockFrame = 0, updateClock, playing = false;
        function track(node, prop, keys) {
            const frames = keys.map(([ms, value, easing = 'linear']) => ({
                offset: ms / duration, easing, ...(prop ? { [prop]: value } : value)
            }));
            if (frames[0].offset > 0) frames.unshift({ ...frames[0], offset: 0 });
            if (frames.at(-1).offset < 1) frames.push({ ...frames.at(-1), offset: 1 });
            if (!node.animate) {
                const { offset, easing, ...styles } = frames.filter(f => f.offset * duration <= still).at(-1);
                Object.assign(node.style, styles);
                return;
            }
            const animation = node.animate(frames, { duration, iterations: Infinity, fill: 'both' });
            animation.pause();
            tracks.push(animation);
        }
        const move = (node, keys) => track(node, 'transform', keys);
        const fade = (node, keys) => track(node, 'opacity', keys);
        function camera(...keys) {
            move(cam, keys.map(([ms, view]) => [ms, pose(view), glide]));
        }
        function show(node, enter, leave, ms = 260) {
            fade(node, [[enter, 0], [enter + ms, 1], [leave, 1], [leave + ms, 0]]);
        }
        function pop(node, ms, until) {
            show(node, ms, until, 170);
            move(node, [[ms, scale(.44), spring], [ms + 375, scale(1)], [until, scale(1)], [until + 200, scale(.84)]]);
        }

        // Gram, 9.18–9.85 s (60 fps). The rim contracts with the finger.
        // A 500 ms hold matches the input threshold in initSaper.
        function touch(point, view, down, { hold = false, surface } = {}) {
            const [x, y] = project(point, view);
            const ring = document.createElement('i');
            ring.className = 'gd-touch';
            ring.style.left = x + 'px';
            ring.style.top = y + 'px';
            stage.appendChild(ring);
            const up = down + (hold ? 500 : 100);
            const motion = [
                [down - 370, .51, settle], [down - 155, 1],
                [down - 134, 1, 'cubic-bezier(.42,0,.38,1)'], [down, .53],
                [up, .53, 'cubic-bezier(.2,.52,.33,1)'], [up + 235, .87]
            ];
            move(ring, motion.map(([ms, k, ease]) => [ms, scale(k), ease]));
            fade(ring, [[down - 370, 0], [down - 205, 1], [up, 1], [up + 235, 0]]);
            if (hold) {
                ring.innerHTML = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength="100"/></svg>';
                track(ring.firstChild.firstChild, 'strokeDashoffset', [[down, 100], [up, 0]]);
                fade(ring.firstChild, [[down, 0], [down + 55, 1], [up, 1], [up + 105, 0]]);
            }
            if (surface) {
                const sample = frostSample(surface, point, view[2]);
                ring.prepend(sample);
                move(sample, motion.map(([ms, k, ease]) => [ms, scale(1 / k), ease]));
            }
        }
        function press(node, down, ms = 100) {
            move(node, [[down - 100, scale(1), glide], [down, scale(.9)], [down + ms, scale(.9), spring], [down + ms + 275, scale(1)]]);
        }
        function clockTick() {
            if (!playing || !updateClock) return;
            updateClock((tracks[0].currentTime || 0) % duration);
            clockFrame = requestAnimationFrame(clockTick);
        }
        function pause() {
            playing = false;
            cancelAnimationFrame(clockFrame);
            for (const track of tracks) track.pause();
        }
        function reset() {
            pause();
            const time = calm() ? still : 0;
            for (const track of tracks) track.currentTime = time;
            updateClock?.(time);
        }
        function play() {
            if (calm() || playing || document.hidden || document.documentElement?.hasAttribute('data-spark-away')) return;
            playing = true;
            for (const track of tracks) track.play();
            clockTick();
        }
        return {
            cam, move, fade, camera, show, pop, touch, press, play, pause, reset, track,
            clock(fn) { updateClock = fn; },
            destroy() { pause(); for (const track of tracks) track.cancel(); }
        };
    }

    /* Пример «Легко» — одна раскладка на все шаги. Индексы слева направо.
       У клетки 15 семь открытых соседей и только одна закрытая диагональ, 8. */
    const MINES = new Set([3, 7, 8, 19, 29]);
    const cellPoint = i => [180 + (i % 6 - 2.5) * 43, 180 + (Math.floor(i / 6) - 2.5) * 43];
    const cells = Array.from({ length: 36 }, (_, i) => i);
    const around = cells.map(i => cells.filter(j => i !== j && Math.abs(i % 6 - j % 6) <= 1 &&
        Math.abs(Math.floor(i / 6) - Math.floor(j / 6)) <= 1));
    const numbers = around.map(adjacent => adjacent.filter(i => MINES.has(i)).length);
    function firstWave(start) {
        const steps = new Map([[start, 0]]);
        for (const [i, step] of steps) {
            if (numbers[i]) continue;
            for (const j of around[i]) {
                if (!MINES.has(j) && !steps.has(j)) steps.set(j, step + 1);
            }
        }
        return steps;
    }
    const opening = firstWave(21);

    // Clone only the presentation. Neither real IDs nor click handlers belong
    // in the guide, and an example must never change the selected difficulty.
    function copyUi(source, className) {
        const node = source.cloneNode(true);
        node.classList.add(className);
        for (const child of [node, ...node.querySelectorAll('*')]) {
            for (const name of ['id', 'data-spark-onclick', 'aria-pressed', 'aria-labelledby']) child.removeAttribute(name);
            if (child.tagName === 'BUTTON') child.tabIndex = -1;
        }
        return node;
    }
    // A masked sample of just the touched surface works even in WebViews
    // without backdrop blur. Use the same colours and moving selection as the
    // scene. No pixel reads, asset loads, or per-frame layout measurements.
    function frostSample(surface, point, zoom) {
        const sample = document.createElement('span');
        sample.className = 'gd-sample';
        const paint = document.createElement('span');
        paint.className = 'gd-paint';
        const src = document.createElement('span');
        src.className = 'gd-sample-plane';
        src.style.transform = `scale(${zoom}) translate(${-point[0]}px,${-point[1]}px)`;
        const copy = surface.cloneNode(false);
        const sudoku = surface.classList.contains('sudo-board');
        if (sudoku || surface.classList.contains('gd-sudo-pad')) src.classList.add('gd-sudoku-paper');
        if (sudoku || surface.classList.contains('gd-saper')) {
            // At these zoom levels the blur only reaches the neighbouring cells.
            const columns = sudoku ? 9 : 6;
            const reach = sudoku ? 60 : 43;
            for (const tile of surface.children) {
                if (sudoku && tile.dataset.idx === undefined) continue;
                const i = Number(sudoku ? tile.dataset.idx : tile.dataset.i);
                const [x, y] = sudoku ? sudokuPoint(i) : cellPoint(i);
                if (Math.abs(x - point[0]) > reach || Math.abs(y - point[1]) > reach) continue;
                const cell = tile.cloneNode(true);
                cell.style.gridArea = `${1 + Math.floor(i / columns)} / ${1 + i % columns}`;
                copy.appendChild(cell);
            }
        } else if (surface.classList.contains('wordle-keyboard')) {
            // The ring only spans a few keys. Keep row heights and column
            // indices so the blurred colours stay lined up with the keyboard.
            for (const [r, row] of [...surface.children].entries()) {
                if (row.classList.contains('wordle-submit-btn')) {
                    copy.appendChild(row.cloneNode(true));
                    continue;
                }
                const strip = row.cloneNode(false);
                for (const [c, key] of [...row.children].entries()) {
                    const [x, y] = keyPoint(r, c);
                    if (Math.abs(x - point[0]) > 79 || Math.abs(y - point[1]) > 88) continue;
                    const cap = key.cloneNode(true);
                    cap.style.gridColumn = c + 1;
                    strip.appendChild(cap);
                }
                copy.appendChild(strip);
            }
        } else {
            for (const item of surface.children) {
                const includeContent = !item.classList.contains('gd-game-title');
                copy.appendChild(item.cloneNode(includeContent));
            }
        }
        src.appendChild(copy);
        paint.appendChild(src);
        sample.appendChild(paint);
        return sample;
    }
    function board(t, { last = false, flags = [], seconds = 0, start = 0, stop = Infinity, reset, mark } = {}) {
        const hud = copyUi(document.querySelector('#saperFlags').parentElement.parentElement, 'gd-hud');
        const counter = hud.firstElementChild.firstElementChild;
        const timer = hud.lastElementChild.firstElementChild;
        const count = MINES.size - flags.length;
        counter.textContent = count;
        let oldTime = -1;
        t.clock(ms => {
            const elapsed = Math.max(0, Math.min(ms, stop) - start);
            const time = elapsed === stop - start ? elapsed : Math.floor(elapsed / 32);
            if (oldTime === time) return;
            oldTime = time;
            timer.textContent = seconds === 0 && !elapsed ? '000.000' : (seconds + elapsed / 1000).toFixed(3);
        });
        t.fade(timer, [[0, .35], [210, 1], [reset, 1], [reset + 255, .35]]);
        if (mark != null) {
            const value = document.createElement('span');
            value.textContent = count - 1;
            counter.after(value);
            counter.className = value.className = 'gd-count';
            t.fade(counter, [[mark, 1], [mark + 95, 0], [reset, 0], [reset + 175, 1]]);
            t.fade(value, [[mark, 0], [mark + 95, 1], [reset, 1], [reset + 175, 0]]);
            t.move(hud.firstElementChild, [[mark, scale(1), settle], [mark + 180, scale(1.2), glide], [mark + 520, scale(1)]]);
        }
        const grid = document.createElement('div');
        grid.className = 'grid gd-saper';
        const tiles = cells.map(i => {
            const tile = document.createElement('div');
            tile.className = 'cell';
            tile.dataset.i = i;
            const open = last ? !MINES.has(i) : opening.has(i);
            if (open) {
                tile.classList.add('revealed');
                if (numbers[i]) {
                    tile.classList.add('c-' + numbers[i]);
                    tile.textContent = numbers[i];
                }
            } else if (flags.includes(i)) tile.innerHTML = ICON_FLAG;
            grid.appendChild(tile);
            return tile;
        });
        const toggle = copyUi(document.querySelector('#saper-screen .segment-control'), 'gd-toggle');
        t.cam.append(hud, grid, toggle);
        const items = toggle.querySelectorAll('.segment-item');
        items.forEach((item, i) => item.classList.toggle('active', i === 0));
        toggle.firstElementChild.style.transform = 'none';
        return { grid, tiles, toggle, items };
    }
    function uncover(t, tile, when, reset) {
        const cover = document.createElement('div');
        cover.className = 'gd-cover';
        cover.innerHTML = '<div class="cell"></div>';
        tile.appendChild(cover);
        // Only the lid moves. The number and its cell remain perfectly still.
        const shut = { opacity: 1, transform: scale(1) };
        t.track(cover, null, [
            [when - 65, shut, glide],
            [when + 30, { opacity: .98, transform: scale(.91) }, settle],
            [when + 280, { opacity: 0, transform: scale(.65) }],
            [reset, { opacity: 0, transform: scale(.92) }, glide],
            [reset + 365, shut]
        ]);
    }
    function markMine(t, tile, when, reset) {
        tile.innerHTML = ICON_FLAG;
        t.pop(tile.firstElementChild, when, reset);
    }

    function openCells(t) {
        const { tiles, grid } = board(t, { start: 1080, reset: 3970 });
        const aim = [198, 198, 1.76];
        t.camera([330, home], [945, aim], [1180, aim], [2110, home]);
        for (const [i, step] of opening) {
            const distance = Math.hypot(i % 6 - 3, Math.floor(i / 6) - 3);
            const delay = step * 73 + distance * 27;
            uncover(t, tiles[i], 1080 + delay, 4110 - delay * .56);
        }
        t.touch(cellPoint(21), aim, 1010, { surface: grid });
    }

    function readNumber(t) {
        const { grid, tiles } = board(t, { seconds: 2, reset: 5050 });
        const aim = [...cellPoint(15), 1.93];
        t.camera([260, home], [1090, aim], [3960, aim], [4950, home]);
        const rim = document.createElement('i');
        rim.className = 'gd-neighbours';
        grid.appendChild(rim);
        const focus = document.createElement('i');
        focus.className = 'gd-focus';
        tiles[15].appendChild(focus);
        t.show(focus, 610, 3980);
        t.move(tiles[15], [[780, scale(1)], [1050, scale(1.11), glide], [1480, scale(1)]]);
        t.show(rim, 1020, 3820, 355);
        const hint = document.createElement('div');
        hint.className = 'gd-hint';
        hint.innerHTML = ICON_MINE;
        tiles[8].appendChild(hint);
        t.show(hint, 1910, 3700);
        t.move(hint, [[1910, scale(.68), spring], [2370, scale(1)]]);
    }

    function holdFlag(t) {
        const { tiles, grid } = board(t, { seconds: 5, mark: 1690, reset: 4020 });
        const aim = [166, 125, 1.69];
        t.camera([220, home], [955, aim], [2010, aim], [2890, home]);
        t.touch(cellPoint(8), aim, 1190, { surface: grid, hold: true });
        t.press(tiles[8], 1190, 500);
        markMine(t, tiles[8], 1690, 3980);
    }

    function flagMode(t) {
        const { tiles, grid, toggle, items } = board(t, { seconds: 8, flags: [8], mark: 2810, reset: 6000 });
        const mode = [180, 277, 1.24];
        const aim = [141, 196, 1.68];
        t.camera([200, home], [800, mode], [1430, mode], [2300, aim], [3080, aim],
            [3890, mode], [4470, mode], [5270, home]);
        t.touch([233, 353], mode, 1030, { surface: toggle });
        t.touch(cellPoint(19), aim, 2720, { surface: grid });
        t.touch([127, 353], mode, 4140, { surface: toggle });
        t.press(items[1], 1030);
        t.press(tiles[19], 2720);
        t.press(items[0], 4140);
        markMine(t, tiles[19], 2810, 5940);
        slide(t, toggle, 'X', 0, 1, 1120, 4230);
    }

    // Same spacing and spring as #saperGlider and #saperDifficultyGlider.
    function slide(t, toggle, axis, from, to, start, end) {
        const at = i => `translate${axis}(${100 * i}%)`;
        const items = toggle.querySelectorAll('.segment-item');
        // The small colour sample under each tap follows the real glider.
        const gliders = t.cam.parentElement.querySelectorAll('.segment-glider');
        for (const glider of gliders) t.move(glider, [[start, at(from), spring],
            [start + 460, at(to)], [end, at(to), spring], [end + 460, at(from)]]);
        for (const i of [from, to]) {
            const before = i === from ? '#fff' : 'var(--ui-muted)';
            const after = i === to ? '#fff' : 'var(--ui-muted)';
            t.track(items[i], 'color', [[start, before], [start + 200, after], [end, after], [end + 200, before]]);
        }
    }

    function win(t) {
        const seconds = 17.346, stop = 1180;
        const { tiles, grid } = board(t, { last: true, flags: [...MINES], seconds, stop, reset: 4700 });
        const aim = [140, 168, 1.68];
        t.camera([235, home], [860, aim], [1220, aim], [2070, home]);
        uncover(t, tiles[13], stop, 4550);
        t.touch(cellPoint(13), aim, 1090, { surface: grid });
        const result = document.createElement('div');
        result.className = 'gd-win sr';
        result.innerHTML = `<div class="sr-title"></div><div class="sr-value"><b class="sr-num">${(seconds + stop / 1000).toFixed(3)}</b><small class="sr-unit"></small></div>`;
        result.querySelector('.sr-title').textContent = tGame('victory');
        result.querySelector('.sr-unit').textContent = tGame('sec');
        t.cam.appendChild(result);
        t.show(result, 1840, 4130, 290);
        t.move(result, [[1840, 'translateY(24px) scale(.8)', spring], [2370, 'translateY(0) scale(1)'],
            [4130, 'translateY(0) scale(1)'], [4450, 'translateY(-8px) scale(.95)']]);
        confetti(t, 1730);
    }

    // A short, deterministic burst confined to the card. No canvas or requests.
    function confetti(t, at, top = 297) {
        for (let i = 0; i < 22; i++) {
            const bit = document.createElement('i');
            bit.className = 'gd-bit';
            bit.style.top = top + 'px';
            const x = (1 - 2 * (i % 2)) * (44 + (i * 43) % 133);
            const y = 110 + (i * 29) % 158;
            const start = at + (i % 5) * 55;
            t.cam.appendChild(bit);
            t.show(bit, start, start + 1130, 210);
            t.move(bit, [[start, 'translate(0,0) rotate(0deg)', 'cubic-bezier(.14,.66,.36,1)'],
                [start + 520, `translate(${x * .79}px,${-y}px) rotate(${180 + 11 * i}deg)`, 'cubic-bezier(.4,0,.8,.42)'],
                [start + 1410, `translate(${x}px,50px) rotate(${460 + 21 * i}deg)`]]);
        }
    }
    const tGame = key => t(key);

    function sizePicker(t, id) {
        const sheet = document.getElementById(id);
        const panel = document.createElement('div');
        panel.className = 'gd-sizes';
        const title = copyUi(sheet.querySelector('.ui-sheet-heading h2'), 'gd-game-title');
        const icon = sheet.querySelector('.jc-sheet-icon');
        if (icon) title.prepend(copyUi(icon, 'gd-icon'));
        const picker = copyUi(sheet.querySelector('.segment-control.vertical'), 'gd-picker');
        const options = picker.querySelectorAll('.segment-item');
        options.forEach((item, i) => {
            item.classList.remove('selected');
            item.classList.toggle('active', i === 1);
        });
        panel.append(title, picker);
        t.cam.appendChild(panel);
        return { sheet, panel, picker, options };
    }

    function difficulty(t) {
        const { panel, picker, options } = sizePicker(t, 'modalSaper');
        const aim = [180, 157, 1.085];
        t.camera([230, home], [945, aim], [1910, aim], [2730, home]);
        t.touch([180, 146], aim, 1210, { surface: panel });
        t.press(options[0], 1210);
        slide(t, picker, 'Y', 1, 0, 1300, 3910);
    }

    const steps = [
        [openCells, 4560, 2670], [readNumber, 5460, 2820], [holdFlag, 4430, 3240],
        [flagMode, 6380, 3880], [win, 5110, 2950], [difficulty, 4820, 2980]
    ];
    const copy = {
        ru: [
            ['Открой первую клетку', 'Нажми на любую клетку. Первый ход безопасен, а пустые клетки рядом откроются сами.'],
            ['Где спрятана мина?', 'Цифра показывает, сколько мин рядом, даже по диагонали. Возле «1» закрыта одна клетка. В ней и мина.'],
            ['Поставь флажок', 'Зажми клетку с миной на полсекунды. Флажок защитит её от случайного нажатия.'],
            ['Флажки в одно касание', 'Выбери «Флаг» и отмечай мины коротким нажатием. Чтобы снова открывать клетки, нажми «Копать».'],
            ['Как победить', 'Открой все безопасные клетки. Если откроешь мину, проиграешь. Флажки ставить необязательно.'],
            ['Выбери сложность', 'Начни с уровня «Легко». На поле 6 × 6 всего 5 мин. У каждого размера поля свой рекорд.']
        ],
        en: [
            ['Open your first cell', 'Tap any cell. Your first move is always safe. Neighbouring empty cells open automatically.'],
            ['Where is the mine?', 'The number counts nearby mines, including diagonals. This 1 has just one covered neighbour. That’s the mine.'],
            ['Place a flag', 'Hold the cell for half a second to flag the mine. A flag keeps you from opening the cell by accident.'],
            ['Flag with a tap', 'Select Flag and tap each mine to mark it. Switch back to Dig to open cells again.'],
            ['How to win', 'Open every safe cell. Opening a mine ends the game. You don’t need to flag every mine to win.'],
            ['Choose a difficulty', 'Try Easy first. The 6 × 6 board hides 5 mines. Each board size has its own best time.']
        ]
    };

    // Одна партия на все карточки. Поле, раскладка, всплывающие буквы и
    // проверка слов общие с игрой. В примере нет доступа к текущему ответу.
    const example = { first: 'СТОЛБ', answer: 'СЛОВО' };
    const keyPoint = (row, col) => [17 + (col + .5) * 326 / 11, 224 + row * 44];
    const typingView = [184, 201, 1.045];
    const enterView = [180, 267, 1.28];
    const rowView = [180, 113, 1.2];

    function wordleTable(t, { keyboard = false, checked = false } = {}) {
        const board = copyUiShell('wordleBoard');
        renderWordleBoard(board, example.first.length);
        const rows = [...board.children];
        const result = checkWordleGuess(example.first, example.answer);
        t.cam.appendChild(board);
        const keys = new Map();
        let pad;
        if (keyboard) {
            pad = copyUiShell('wordleKeyboard');
            renderWordleKeyboard(pad);
            t.cam.appendChild(pad);
            for (const [r, row] of [...pad.querySelectorAll('.wordle-kb-row')].entries()) {
                for (const [c, key] of [...row.children].entries()) {
                    keys.set(key.textContent, { key, point: keyPoint(r, c) });
                }
            }
            // Frame the two live rows over the keyboard. Reveal the rest of
            // the six-row board as the keyboard moves down after submission.
            for (const row of rows.slice(2)) row.style.opacity = 0;
        }
        if (checked) {
            [...rows[0].children].forEach((tile, i) => {
                const letter = example.first[i];
                tile.textContent = letter;
                markWordleTile(tile, result[i]);
                keys.get(letter)?.key.classList.add(result[i]);
            });
        }
        return { board, rows, result, pad, keys };
    }

    function copyUiShell(id) {
        const node = document.getElementById(id).cloneNode(false);
        node.removeAttribute('id');
        return node;
    }

    function confirmPicker(t, { panel, picker, options }, play, pickY, playY) {
        panel.appendChild(play);
        const pickView = [180, 153, 1.1];
        const playView = [180, 252, 1.14];
        t.camera([220, home], [810, pickView], [1460, pickView], [2160, playView],
            [2730, playView], [3470, home]);
        t.touch([147, pickY], pickView, 1110, { surface: panel });
        t.press(options[0], 1110);
        t.touch([250, playY], playView, 2510, { surface: panel });
        t.press(play, 2510);
        slide(t, picker, 'Y', 1, 0, 1200, 3800);
        t.track(panel, null, [
            [2700, { transform: 'translateY(0)', opacity: 1 }, glide],
            [3160, { transform: 'translateY(106px)', opacity: 0 }],
            [4490, { transform: 'translateY(48px)', opacity: 0 }, settle],
            [5050, { transform: 'translateY(0)', opacity: 1 }]
        ]);
    }

    function wordLength(t) {
        const menu = sizePicker(t, 'modalWordle');
        const { sheet, picker, options } = menu;
        picker.before(copyUi(sheet.querySelector('#wordleLengthLabel'), 'gd-length'));
        for (const item of options) {
            item.firstElementChild.textContent = wordleLetterCount(Number(item.dataset.length));
            item.lastElementChild.textContent = '';
        }
        const play = copyUi(sheet.querySelector('#wordlePlay'), 'gd-play');
        play.textContent = tGame('play');
        confirmPicker(t, menu, play, 126, 349);
        const { rows } = wordleTable(t);
        rows.forEach((row, i) => {
            const start = 2900 + i * 57;
            t.show(row, start, 4260 + i * 28, 245);
            t.move(row, [[start, 'translateY(36px)', settle], [start + 485, 'translateY(0)']]);
        });
    }

    // Render the moving hint below the matching cell. A hint is never
    // entered for the player, and disappears as that position is typed.
    function hintLetter(t, tile, letter, appear, typed, reset) {
        tile.classList.add('ghost');
        const hint = document.createElement('span');
        hint.textContent = letter;
        tile.appendChild(hint);
        if (appear) {
            t.show(hint, appear, reset, 260);
            t.move(hint, [[appear, 'translateY(-38%)', settle], [appear + 260, 'translateY(0)']]);
        } else if (typed) {
            t.fade(hint, [[typed - 1, 1], [typed, 0], [reset + 150, 0], [reset + 325, 1]]);
        }
    }

    function letterFace(tile, letter, state) {
        const face = document.createElement('span');
        face.className = 'wordle-tile ' + state;
        face.textContent = letter;
        tile.appendChild(face);
        return face;
    }

    // Keep the 100 ms typing pop, 400 ms flip, 300 ms stagger and the
    // winning bounce on the same seekable clock as the camera.
    function wordRow(t, row, word, { typed = [], reveal, won = false, reset }) {
        const marks = reveal && checkWordleGuess(word, example.answer);
        [...row.children].forEach((tile, i) => {
            if (i >= word.length) return;
            const at = typed[i];
            const face = letterFace(tile, word[i], 'filled');
            const motion = [];
            if (at) {
                t.fade(face, [[at - 1, 0], [at, 1], [reset, 1], [reset + 170, 0]]);
                motion.push([at, scale(1), 'ease'], [at + 50, scale(1.1), 'ease'], [at + 100, scale(1)]);
            }
            if (reveal) {
                const flip = reveal + i * 300;
                const back = letterFace(tile, word[i], marks[i]);
                t.fade(back, [[flip + 199, 0], [flip + 200, 1], [reset, 1], [reset + 170, 0]]);
                motion.push([flip, 'rotateX(0deg)', 'ease'], [flip + 200, 'rotateX(90deg)', 'ease'],
                    [flip + 400, 'rotateX(0deg)']);
                if (won) {
                    const start = reveal + 1900 + i * 100;
                    for (const [ms, y] of [[0, 0], [100, 0], [200, -15], [250, 3], [300, -8], [400, 2], [500, 0]]) {
                        motion.push([start + ms, 'translateY(' + y + 'px)', 'ease']);
                    }
                }
            }
            if (motion.length) t.move(tile, motion);
        });
    }

    function typeLetters(t, table, word, start, from, to, submit) {
        const { pad, keys } = table;
        const typed = [];
        const caps = [];
        for (let i = from; i < to; i++) {
            const { key, point } = keys.get(word[i]);
            const down = start + (i - from) * 590;
            t.touch(point, typingView, down, { surface: pad });
            typed[i] = down + 100;
            caps.push({ key, down });
        }
        if (submit) {
            t.touch([250, 361], enterView, submit, { surface: pad });
            t.press(pad.querySelector('.wordle-submit-btn'), submit);
        }
        // Take all glass samples before inserting the temporary key previews.
        for (const { key, down } of caps) {
            const preview = wordlePreview.cloneNode(true);
            attachWordlePreview(key, preview);
            t.fade(preview, [[down - 25, 0], [down + 10, 1], [down + 165, 1], [down + 222, 0]]);
            t.move(preview, [[down - 25, 'scale(.92,.8)', 'ease-out'], [down + 40, scale(1)]]);
        }
        return typed;
    }

    function submitView(t, table, submit, reset) {
        t.camera([90, home], [635, typingView], [submit - 770, typingView],
            [submit - 245, enterView], [submit + 175, enterView], [submit + 900, rowView],
            [reset - 230, rowView], [reset + 460, home]);
        t.move(table.pad, [[submit + 205, 'translateY(0)', glide], [submit + 850, 'translateY(240px)'],
            [reset - 95, 'translateY(240px)', glide], [reset + 460, 'translateY(0)']]);
        for (const [i, row] of table.rows.slice(2).entries()) t.show(row, submit + 380 + i * 62, reset - 120, 265);
    }

    function firstWord(t) {
        const table = wordleTable(t, { keyboard: true });
        const submit = 4170, reset = 6620;
        const typed = typeLetters(t, table, example.first, 850, 0, 5, submit);
        submitView(t, table, submit, reset);
        wordRow(t, table.rows[0], example.first, { typed, reveal: submit + 590, reset });
        table.result.forEach((state, i) => {
            if (state === 'correct') hintLetter(t, table.rows[1].children[i], example.first[i], submit + 2190, 0, reset);
        });
    }

    function correctPlace(t) {
        const { rows, result } = wordleTable(t);
        const focus = [153, 108, 1.55];
        t.camera([140, home], [890, rowView], [2240, rowView], [3080, focus], [4010, focus], [5040, home]);
        wordRow(t, rows[0], example.first, { reveal: 580, reset: 4800 });
        result.forEach((state, i) => {
            if (state === 'correct') {
                hintLetter(t, rows[1].children[i], example.first[i], 2180 + i * 58, 0, 4610);
                const stop = 2950 + i * 100;
                t.move(rows[1].children[i], [[stop, scale(1), 'ease'], [stop + 190, scale(1.09), settle], [stop + 560, scale(1)]]);
            } else {
                t.fade(rows[0].children[i], [[2150, 1], [2710, .35], [4010, .35], [4680, 1]]);
            }
        });
    }

    function secondRow(t, table, typed, reset, reveal) {
        const { rows, result } = table;
        const word = reveal ? example.answer : example.answer.slice(0, 2);
        result.forEach((state, i) => {
            if (state === 'correct' && (typed[i] || i >= word.length)) {
                hintLetter(t, rows[1].children[i], example.first[i], 0, typed[i], reset);
            }
        });
        wordRow(t, rows[1], word, { typed, reset, reveal, won: !!reveal });
    }

    function wrongPlace(t) {
        const table = wordleTable(t, { keyboard: true, checked: true });
        const start = [207, 113, 1.55], end = [153, 111, 1.55];
        t.camera([140, home], [815, start], [1410, start], [2120, typingView],
            [3240, typingView], [3990, end], [4600, end], [5390, home]);
        const amber = table.rows[0].children[table.result.indexOf('present')];
        t.move(amber, [[600, scale(1), 'ease'], [915, scale(1.13), settle], [1410, scale(1)]]);
        const typed = typeLetters(t, table, example.answer, 2400, 0, 2);
        secondRow(t, table, typed, 4880);
    }

    function greyKeys(t) {
        const table = wordleTable(t, { keyboard: true, checked: true });
        secondRow(t, table, []);
        const top = [180, 118, 1.18], bottom = [222, 276, 1.53];
        t.camera([130, home], [880, top], [1540, top], [2490, bottom], [3670, bottom], [4710, home]);
        table.result.forEach((state, i) => {
            if (state !== 'absent') return;
            const tile = table.rows[0].children[i];
            const key = table.keys.get(example.first[i]).key.firstElementChild;
            const delay = i * 70;
            for (const [node, at, until] of [[tile, 630 + delay, 1550], [key, 2300 + delay, 3560]]) {
                const focus = document.createElement('i');
                focus.className = 'gd-focus';
                node.appendChild(focus);
                t.show(focus, at, until, 185);
                t.move(node, [[at, scale(1), 'ease'], [at + 230, scale(1.12), settle], [at + 680, scale(1)]]);
            }
        });
    }

    function solveWord(t) {
        const table = wordleTable(t, { keyboard: true, checked: true });
        const submit = 3040, reset = 6930;
        const typed = typeLetters(t, table, example.answer, 850, 2, 5, submit);
        submitView(t, table, submit, reset);
        secondRow(t, table, typed, reset, submit + 590);
        confetti(t, 5290, 214);
    }

    const wordleSteps = [
        [wordLength, 5100, 1560], [firstWord, 7140, 3610], [correctPlace, 5160, 3520],
        [wrongPlace, 5460, 3440], [greyKeys, 4830, 3050], [solveWord, 7460, 6870]
    ];
    const wordleCopy = {
        ru: [
            ['Угадай слово', 'У тебя 6 попыток. Выбери длину слова от 5 до 8 букв и нажми «Играть».'],
            ['Первое слово', 'Набери существительное в единственном числе и нажми «Ввод». Попробуем «СТОЛБ».'],
            ['Зелёные буквы', '«С» и «О» уже на своих местах. Их тени в следующей строке подскажут, куда вписать эти буквы.'],
            ['Переставь букву', 'Жёлтая «Л» есть в слове, но не на четвёртом месте. Попробуем поставить её второй.'],
            ['Сверяйся с клавиатурой', 'Серых «Т» и «Б» в слове нет. Клавиатура запоминает цвета всех проверенных букв.'],
            ['Слово угадано!', 'Буквы могут повторяться. В слове «СЛОВО» две «О». Вся строка зелёная — это победа!']
        ],
        en: [
            ['Guess the word', 'You have 6 tries. Choose a word length from 5 to 8 letters and tap Play.'],
            ['Your first guess', 'Type a Russian noun in the singular and tap Enter. Let’s try СТОЛБ.'],
            ['Green means correct', 'С and О are in the right spots. Their outlines in the next row show where to type them again.'],
            ['Move the yellow letter', 'Л is in the word, but not in fourth place. Let’s try it in the second spot.'],
            ['Check the keyboard', 'The grey letters Т and Б aren’t in the word. The keyboard remembers the colours of all the letters you’ve tried.'],
            ['You got it!', 'Letters can repeat. СЛОВО has two О’s. When the entire row turns green, you win!']
        ]
    };

    // Судоку. Одна задача «Легко» с 30 пропусками, решаемая без догадок.
    // В средней строке нет 5. После неё в центре остаётся только 4.
    const sudokuPuzzle = [
        '500600910', '670000308', '008342067',
        '050761403', '426803791', '710920050',
        '900500284', '287010635', '045286100'
    ].join('').split('').map(Number);
    const sudokuSolution = [
        '534678912', '672195348', '198342567',
        '859761423', '426853791', '713924856',
        '961537284', '287419635', '345286179'
    ].join('').split('').map(Number);
    const middle = 40, lastCell = 50;
    const sudokuPoint = i => [60 + (i % 9) * 30, 61 + Math.floor(i / 9) * 30];
    const digitPoint = digit => [180 + (digit - 5) * 32, 351];
    const middleView = [180, 181, 1.21];
    const padView = [180, 288, 1.55];

    function sudokuTable(t, { selected = 0, filled = false, last = false } = {}) {
        const values = last ? sudokuSolution.slice() : sudokuPuzzle.slice();
        if (filled) values[middle] = sudokuSolution[middle];
        if (last) values[lastCell] = 0;
        const game = document.createElement('div');
        game.className = 'gd-sudoku-game';
        const bar = copyUi(document.querySelector('#sudoku-screen .game-top-bar'), 'gd-sudo-header');
        // In Telegram the native Back button replaces the in-game menu link.
        if (tg?.BackButton?.show) bar.querySelector('.back-btn').style.visibility = 'hidden';
        const lives = bar.querySelector('.lives-box');
        const count = lives.lastElementChild;
        count.textContent = last ? '1/3' : '0/3';
        count.style.color = last ? 'var(--danger)' : 'var(--text-color)';
        const grid = copyUiShell('sudokuBoard');
        grid.classList.add('gd-sudo-board');
        buildSudokuBoard(grid, values);
        const tiles = [...grid.children];
        tiles.forEach((tile, i) => {
            if (values[i] && !sudokuPuzzle[i]) tile.className = 'sudo-cell user-val correct';
            if (selected && values[i] === selected) tile.classList.add('same-num');
        });
        const pad = copyUi(document.getElementById('sudokuNumpad'), 'gd-sudo-pad');
        const buttons = [...pad.children];
        buttons.forEach((button, i) => {
            const n = i + 1;
            button.classList.toggle('active-digit', selected === n);
            button.classList.toggle('disabled', values.filter(value => value === n).length === 9);
        });
        game.append(bar, grid, pad);
        t.cam.appendChild(game);
        return { game, bar, grid, pad, tiles, buttons, lives, count, values };
    }

    function sudokuStart(t) {
        const menu = sizePicker(t, 'modalSudoku');
        const label = copyUi(menu.sheet.querySelector('[data-i18n="chooseDifficulty"]'), 'gd-length');
        label.removeAttribute('style');
        menu.picker.before(label);
        const play = copyUi(menu.sheet.querySelector('.btn-main'), 'gd-play');
        confirmPicker(t, menu, play, 148, 319);
        const { game } = sudokuTable(t);
        t.show(game, 2960, 4340, 290);
        t.move(game, [[2960, 'translateY(50px) scale(.93)', settle], [3560, 'translateY(0) scale(1)']]);
    }

    function sudokuBand(t, grid, part, start, end) {
        const band = document.createElement('i');
        band.className = 'gd-sudo-band gd-sudo-' + part;
        grid.appendChild(band);
        const narrow = part === 'row' ? 'scaleX(.55)' : part === 'column' ? 'scaleY(.55)' : scale(.82);
        t.show(band, start, end, 265);
        t.move(band, [[start, narrow, settle], [start + 475, scale(1)]]);
    }

    // Hide the controls before the camera crops the score or the tops of the keys.
    function frameGrid(t, { bar, pad }, start, barBack, padBack = barBack) {
        for (const [node, end] of [[bar, barBack], [pad, padBack]]) {
            t.fade(node, [[start, 1], [start + 180, 0], [end, 0], [end + 225, 1]]);
        }
    }

    function sudokuRules(t) {
        const table = sudokuTable(t);
        const { grid } = table;
        const box = [180, 181, 2.26];
        t.camera([140, home], [880, middleView], [2880, middleView], [3810, box], [4550, box], [5450, home]);
        frameGrid(t, table, 140, 5090);
        sudokuBand(t, grid, 'row', 430, 1550);
        sudokuBand(t, grid, 'column', 1740, 2920);
        sudokuBand(t, grid, 'box', 3130, 4620);
    }

    function focusBlank(t, tile, start, end) {
        const outline = document.createElement('i');
        outline.className = 'gd-focus';
        tile.appendChild(outline);
        t.show(outline, start, end, 210);
        t.move(outline, [[start, scale(.65), spring], [start + 385, scale(1)]]);
    }

    function chooseDigit(t, table, digit, down, until) {
        const { buttons, pad, tiles, values } = table;
        const button = buttons[digit - 1];
        t.touch(digitPoint(digit), padView, down, { surface: pad });
        const active = button.cloneNode(true);
        active.classList.add('active-digit');
        button.appendChild(active);
        t.show(active, down + 55, until, 140);
        t.move(active, [[down + 55, scale(.92), spring], [down + 295, scale(1.1)]]);
        t.press(button, down);
        tiles.forEach((tile, i) => {
            if (values[i] !== digit) return;
            tile.classList.add('same-num');
            t.track(tile, 'backgroundColor', [[down + 75, 'transparent'], [down + 195, 'var(--sudoku-same)'],
                [until, 'var(--sudoku-same)'], [until + 200, 'transparent']]);
        });
    }

    function sudokuChoose(t) {
        const table = sudokuTable(t);
        t.camera([100, home], [770, middleView], [1700, middleView], [2620, padView],
            [3220, padView], [4140, home]);
        frameGrid(t, table, 100, 3910, 1930);
        chooseDigit(t, table, 5, 2980, 5180);
        sudokuBand(t, table.grid, 'row', 370, 1710);
        focusBlank(t, table.tiles[middle], 860, 1970);
        focusBlank(t, table.tiles[middle], 3790, 5100);
    }

    // Only the new digit moves. The underlying cell and the 3 × 3 dividers
    // stay in place, and the touch sample is captured before the move.
    function enterDigit(t, table, index, view, down, reset, mistake = false) {
        const { grid, tiles } = table;
        t.touch(sudokuPoint(index), view, down, { surface: grid });
        const entry = document.createElement('span');
        entry.className = 'sudo-cell gd-sudo-entry ' + (mistake ? 'error' : 'user-val correct same-num');
        const digit = document.createElement('span');
        digit.textContent = mistake ? 5 : sudokuSolution[index];
        entry.appendChild(digit);
        tiles[index].appendChild(entry);
        const at = down + 100;
        if (mistake) {
            digit.className = 'shake-digit';
            t.fade(entry, [[at - 1, 0], [at, 1], [at + 360, 1], [at + 400, 0]]);
            t.move(digit, [0, -3, 3, -3, 3, 0].map((x, i) => [at + i * 60, 'translateX(' + x + 'px)', 'ease-in-out']));
        } else {
            t.fade(entry, [[at - 1, 0], [at, 1], [reset, 1], [reset + 230, 0]]);
            t.move(digit, [[at, scale(.5)], [at + 150, scale(1.2)], [at + 300, scale(1)]]);
        }
        return entry;
    }

    function sudokuPlace(t) {
        const table = sudokuTable(t, { selected: 5 });
        const aim = [180, 181, 2.24];
        t.camera([220, home], [1150, aim], [2300, aim], [3220, middleView], [3820, middleView], [4560, home]);
        frameGrid(t, table, 190, 4140);
        enterDigit(t, table, middle, aim, 1570, 4340);
        focusBlank(t, table.tiles[middle], 485, 1340);
        sudokuBand(t, table.grid, 'row', 2770, 3740);
    }

    function sudokuMistake(t) {
        const table = sudokuTable(t, { selected: 5, filled: true });
        const aim = [184, 185, 2.32], countView = [211, 106, 1.52];
        t.camera([200, home], [1030, aim], [2250, aim], [3220, countView], [3990, countView], [4880, home]);
        frameGrid(t, table, 160, 2880, 4660);
        enterDigit(t, table, lastCell, aim, 1520, 0, true);
        sudokuBand(t, table.grid, 'box', 445, 1180);
        const { lives, count } = table;
        const changed = document.createElement('span');
        changed.textContent = '1/3';
        changed.style.color = 'var(--danger)';
        changed.style.position = 'absolute';
        changed.style.right = '0';
        lives.style.position = 'relative';
        lives.appendChild(changed);
        t.fade(count, [[1620, 1], [1690, 0], [4660, 0], [4880, 1]]);
        t.fade(changed, [[1620, 0], [1690, 1], [4660, 1], [4880, 0]]);
        t.move(lives, [[2950, scale(1), settle], [3280, scale(1.13), glide], [3820, scale(1)]]);
    }

    function sudokuWin(t) {
        const table = sudokuTable(t, { last: true });
        const aim = [195, 196, 2.09];
        t.camera([100, home], [730, padView], [1340, padView], [2260, aim],
            [3070, aim], [4030, home]);
        t.fade(table.bar, [[60, 1], [240, 0], [3810, 0], [4010, 1]]);
        chooseDigit(t, table, 4, 1070, 2990);
        const entry = enterDigit(t, table, lastCell, aim, 2600, 5810);
        focusBlank(t, table.tiles[lastCell], 1740, 2320);
        t.track(entry, 'backgroundColor', [[2990, 'var(--sudoku-same)'], [3190, 'transparent']]);
        t.fade(table.buttons[3], [[3000, 1], [3240, .3], [5790, .3], [6020, 1]]);
        const result = document.createElement('div');
        result.className = 'gd-win sr';
        result.innerHTML = '<div class="sr-title"></div><div class="sr-text"></div><div class="sr-stats"><div class="sr-stat"><b>+1</b><span></span></div></div>';
        result.querySelector('.sr-title').textContent = tGame('victory');
        result.querySelector('.sr-text').textContent = tGame('sudokuSolved');
        result.querySelector('.sr-stat span').textContent = tGame('numWins');
        t.cam.appendChild(result);
        t.show(result, 3980, 5520, 280);
        t.move(result, [[3980, 'translateY(25px) scale(.8)', spring], [4520, 'translateY(0) scale(1)'],
            [5520, 'translateY(0) scale(1)'], [5810, 'translateY(-8px) scale(.95)']]);
        confetti(t, 3780);
    }

    const sudokuSteps = [
        [sudokuStart, 5100, 1820], [sudokuRules, 5530, 3960], [sudokuChoose, 5530, 4400],
        [sudokuPlace, 4690, 3420], [sudokuMistake, 5010, 1940], [sudokuWin, 6120, 5450]
    ];
    const sudokuCopy = {
        ru: [
            ['Первая партия', 'Заполни пустые клетки цифрами от 1 до 9. Выбери «Легко» и нажми «Начать».'],
            ['Без повторов', 'Цифры от 1 до 9 не должны повторяться ни в строке, ни в столбце, ни в квадрате 3 × 3.'],
            ['Какой цифры нет?', 'В средней строке не хватает пятёрки. Нажми «5» внизу, и игра подсветит все пятёрки на поле.'],
            ['Впиши пятёрку', 'Нажми на пустую клетку в центре. Пятёрка останется выбранной. Чтобы снять выбор, нажми «5» ещё раз.'],
            ['Следи за ошибками', 'В этом квадрате уже есть пятёрка. Лишняя цифра мигнёт красным и исчезнет. Третья ошибка завершит игру.'],
            ['Последний ход', 'В центральном квадрате не хватает четвёрки. Выбери «4» и нажми на последнюю пустую клетку. Победа!']
        ],
        en: [
            ['Your first puzzle', 'Fill the empty cells with numbers from 1 to 9. Choose Easy and tap Start.'],
            ['No repeats', 'Each row, column and 3 × 3 box must contain every number from 1 to 9 exactly once.'],
            ['Which number is missing?', 'The middle row is missing a 5. Tap 5 below the board to highlight all the fives.'],
            ['Place the 5', 'Tap the empty cell in the centre. The number stays selected. Tap 5 again to deselect it.'],
            ['Watch your mistakes', 'This box already has a 5. The extra digit flashes red and disappears. A third mistake ends the game.'],
            ['One last move', 'The centre box is missing a 4. Select 4 and tap the last empty cell to win.']
        ]
    };

    const GUIDES = {
        saper: { sheet: 'modalSaper', pattern: 'bgPatternSaper', steps, copy },
        wordle: { sheet: 'modalWordle', pattern: 'bgPatternWordle', steps: wordleSteps, copy: wordleCopy },
        sudoku: { sheet: 'modalSudoku', resume: 'modalSudokuResume', pattern: 'bgPattern', steps: sudokuSteps, copy: sudokuCopy }
    };
    let active = null;
    function close() {
        if (!active) return false;
        const { root, scenes, previous, clean } = active;
        active = null;
        clean();
        root.inert = true;
        root.classList.remove('show');
        for (const scene of scenes.values()) scene.pause();
        if (previous?.isConnected) previous.focus({ preventScroll: true });
        const remove = () => {
            root.remove();
            for (const scene of scenes.values()) scene.destroy();
        };
        if (calm()) remove();
        else setTimeout(remove, 510);
        return true;
    }

    function open(game) {
        if (!Object.hasOwn(GUIDES, game)) return;
        close();
        const guide = GUIDES[game];
        const previous = document.activeElement;
        const pages = guide.copy[lang()] || guide.copy.en;
        const root = document.createElement('div');
        root.className = `gd-overlay jc-g-${game}`;
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', ui('guide'));
        root.innerHTML = `
            <div class="gd-sheet">
                <button class="gd-close" type="button" aria-label="${ui('close')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
                <div class="gd-viewport" aria-live="polite"><div class="gd-track">${pages.map(([title, text]) => `
                    <section class="gd-card" aria-hidden="true">
                        <div class="gd-art" aria-hidden="true" inert><div class="gd-stage"><div class="gd-cam"></div></div></div>
                        <h2 class="gd-title">${title}</h2>
                        <p class="gd-text">${text}</p>
                    </section>`).join('')}
                </div></div>
                <div class="gd-dots" aria-hidden="true">${pages.map(() => '<i></i>').join('')}</div>
                <button class="gd-next" type="button"><span class="gd-fill"></span><span class="gd-next-text"></span></button>
            </div>`;
        if (game === 'wordle') root.classList.add('gd-wordle');
        const pattern = document.getElementById(guide.pattern)?.style.backgroundImage;
        if (pattern) root.style.setProperty('--gd-pattern', pattern);
        const vp = root.querySelector('.gd-viewport');
        const track = root.querySelector('.gd-track');
        const cards = [...track.children];
        const dots = root.querySelector('.gd-dots').children;
        const button = root.querySelector('.gd-next');
        const exit = root.querySelector('.gd-close');
        const art = cards[0].querySelector('.gd-art');
        const scenes = new Map();
        const last = pages.length - 1;
        let index = 0, drag = null;
        function prepare(i) {
            if (i < 0 || i > last) return;
            if (scenes.has(i)) { scenes.get(i).reset(); return; }
            const [draw, duration, still] = guide.steps[i];
            const stage = cards[i].querySelector('.gd-stage');
            const scene = timeline(stage, duration, still);
            draw(scene);
            scenes.set(i, scene);
            scene.reset();
        }
        const updateScale = () => {
            const ratio = Math.min(art.clientWidth / 344, art.clientHeight / 390);
            root.style.setProperty('--gd-scale', ratio);
        };
        function go(i, silent = false) {
            root.classList.toggle('is-calm', !!calm());
            track.classList.remove('is-dragging');
            const to = Math.max(0, Math.min(last, i));
            track.style.transform = `translate3d(${-to * 100}%,0,0)`;
            if (to === index && !silent) { scenes.get(index)?.play(); return; }
            scenes.get(index)?.pause();
            index = to;
            if (drag?.preview !== index || !scenes.has(index)) prepare(index);
            cards.forEach((card, k) => {
                card.classList.toggle('is-active', k === index);
                card.setAttribute('aria-hidden', String(k !== index));
                dots[k].classList.toggle('on', k === index);
            });
            button.lastElementChild.textContent = index === last ? ui('play') : ui('next');
            button.firstElementChild.replaceWith(button.firstElementChild.cloneNode());
            button.classList.toggle('is-filling', !calm());
            button.classList.toggle('is-ready', !!calm());
            scenes.get(index).play();
            if (!silent) haptic('select');
        }

        // Real swipes move the cards with the finger. A short drag springs back.
        function begin(x, y, id) {
            const box = vp.getBoundingClientRect();
            drag = { x, y, id, start: performance.now(), box, width: box.width, dx: 0, moved: false };
        }
        function move(x, y) {
            if (!drag) return;
            const dx = x - drag.x, dy = y - drag.y;
            if (!drag.moved) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
                if (Math.abs(dx) <= Math.abs(dy)) { drag = null; return; }
                drag.moved = true;
                track.classList.add('is-dragging');
                scenes.get(index).pause();
                if (!calm() && drag.y < drag.box.top + art.clientHeight) {
                    const ring = drag.ring = document.createElement('i');
                    ring.className = 'gd-swipe';
                    ring.appendChild(document.createElement('i')).className = 'gd-touch';
                    ring.setAttribute('aria-hidden', 'true');
                    vp.appendChild(ring);
                }
            }
            if (drag.ring) {
                drag.ring.style.transform = `translate3d(${x - drag.box.left}px,${y - drag.box.top}px,0) scale(var(--gd-scale))`;
            }
            const preview = index + (dx < 0 ? 1 : -1);
            if (preview !== drag.preview) {
                drag.preview = preview;
                prepare(preview);
            }
            const edge = (index === 0 && dx > 0) || (index === last && dx < 0);
            drag.dx = edge ? dx * .16 : dx;
            if (!calm()) track.style.transform = `translate3d(calc(${-index * 100}% + ${drag.dx}px),0,0)`;
        }
        function finish(cancel = false) {
            if (!drag) return;
            const { dx, moved, start, width, ring } = drag;
            if (!moved) { drag = null; return; }
            if (ring) {
                ring.classList.add('is-out');
                setTimeout(() => ring.remove(), 260);
            }
            const quick = performance.now() - start < 280;
            const pass = !cancel && Math.abs(dx) > Math.min(82, width * (quick ? .09 : .21));
            go(index + (pass ? (dx < 0 ? 1 : -1) : 0));
            drag = null;
        }
        vp.addEventListener('pointerdown', e => {
            if (!e.isPrimary || e.button !== 0) return;
            begin(e.clientX, e.clientY, e.pointerId);
            vp.setPointerCapture(e.pointerId);
        });
        vp.addEventListener('pointermove', e => { if (drag?.id === e.pointerId) move(e.clientX, e.clientY); });
        vp.addEventListener('pointerup', e => { if (drag?.id === e.pointerId) finish(); });
        vp.addEventListener('pointercancel', () => finish(true));
        vp.addEventListener('lostpointercapture', () => finish(true));
        function keydown(e) {
            if (!['Escape', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            if (e.key === 'Escape') close();
            else if (e.key === 'Tab') (document.activeElement === button ? exit : button).focus({ preventScroll: true });
            else go(index + (e.key === 'ArrowLeft' ? -1 : 1));
        }
        const visibility = () => {
            const scene = scenes.get(index);
            if (document.hidden || document.documentElement?.hasAttribute('data-spark-away')) scene?.pause();
            else scene?.play();
        };
        const motionChanged = () => go(index, true);
        const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(updateScale) : null;
        const resume = guide.resume && document.getElementById(guide.resume);
        const modal = resume?.classList.contains('visible') ? resume : document.getElementById(guide.sheet);
        const wasInert = modal.inert;
        active = { root, scenes, previous, clean() {
            resize?.disconnect();
            window.removeEventListener('resize', updateScale);
            window.removeEventListener('keydown', keydown, true);
            document.removeEventListener('visibilitychange', visibility);
            document.removeEventListener('spark:activity', visibility);
            reduce?.removeEventListener?.('change', motionChanged);
            modal.inert = wasInert;
        } };
        exit.onclick = close;
        root.addEventListener('click', e => { if (e.target === root) close(); });
        button.onclick = () => {
            if (index < last) go(index + 1);
            else {
                close();
                if (modal.classList.contains('visible')) haptic('light');
                else if (game === 'wordle') startWordle();
                else if (game === 'sudoku') startSudokuCheck();
                else openGameModal(game);
            }
        };
        window.addEventListener('keydown', keydown, true);
        document.addEventListener('visibilitychange', visibility);
        document.addEventListener('spark:activity', visibility);
        reduce?.addEventListener?.('change', motionChanged);
        modal.inert = true;
        document.body.appendChild(root);
        updateScale();
        resize?.observe(art);
        if (!resize) window.addEventListener('resize', updateScale);
        go(0, true);
        requestAnimationFrame(() => {
            if (active?.root !== root) return;
            root.classList.add('show');
            button.focus({ preventScroll: true });
        });
        haptic('light');
    }

    function mountInfo(g, heading) {
        if (!heading || heading.querySelector('.gd-info')) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'gd-info';
        b.setAttribute('aria-label', ui('guide'));
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 11v5.5"/><circle cx="12" cy="7.6" r=".6" class="dot"/></svg>';
        b.onclick = () => open(g);
        heading.insertBefore(b, heading.querySelector('.ui-close'));
    }

    function mountButtons() {
        for (const [g, guide] of Object.entries(GUIDES)) {
            mountInfo(g, document.querySelector(`#${guide.sheet} .ui-sheet-heading`));
            if (guide.resume) mountInfo(g, document.querySelector(`#${guide.resume} .gd-resume-heading`));
        }
    }
    window.SparkGuide = { open, close, has: g => Object.hasOwn(GUIDES, g) };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountButtons);
    else mountButtons();
})();
