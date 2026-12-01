const test = require('node:test');
const assert = require('node:assert/strict');

const { nextAction, advancePosition, frameIndex, initializeSesame } = require('../js/sesame.js');

class Element {
    constructor(width = 0) {
        this.clientWidth = width;
        this.dataset = {};
        this.style = {
            properties: {},
            setProperty(name, value) { this.properties[name] = value; },
            getPropertyValue(name) { return this.properties[name] ?? ''; },
        };
        this.attributes = {};
        this.listeners = {};
        this.disabled = false;
        this.textContent = '';
    }

    addEventListener(name, listener) { (this.listeners[name] ??= []).push(listener); }
    dispatch(name) { for (const listener of this.listeners[name] ?? []) listener(); }
    setAttribute(name, value) { this.attributes[name] = value; }
    querySelector(selector) { return selector === '.sesame-sprite' ? this.sprite : null; }
}

function fixture(options = {}) {
    const stage = new Element(options.width ?? 208);
    const cat = new Element(options.catWidth ?? 56);
    const sprite = new Element();
    const html = { lang: options.lang ?? 'en' };
    cat.sprite = sprite;
    stage.dataset.sesameImage = 'assets/sesame/actions.webp';
    if (!options.noStories) stage.dataset.sesameStoriesImage = 'assets/sesame/stories.webp';
    const document = {
        documentElement: html,
        hidden: false,
        querySelector(selector) {
            return ({ '[data-sesame-stage]': stage })[selector] ?? null;
        },
        addEventListener(name, listener) { (this.listeners[name] ??= []).push(listener); },
        listeners: {},
        dispatch(name) { for (const listener of this.listeners[name] ?? []) listener(); },
    };
    stage.querySelector = selector => selector === '[data-sesame-cat]' ? cat : null;
    const pending = new Map();
    let nextId = 0;
    let observer;
    let resizeObserver;
    let mediaListener;
    let storiesImage;
    const media = { matches: false, addEventListener(_name, fn) { mediaListener = fn; } };
    class Image {
        set src(value) {
            if (value === stage.dataset.sesameStoriesImage) {
                storiesImage = this;
                if (options.storiesPending) return;
                if (options.storiesFail) { this.onerror?.(); return; }
            }
            if (options.imageFails) this.onerror?.(); else this.onload?.();
        }
    }
    const window = {
        Math: { random: options.random ?? Math.random },
        requestAnimationFrame(fn) { const id = ++nextId; pending.set(id, fn); return id; },
        cancelAnimationFrame(id) { pending.delete(id); },
        matchMedia() { return media; },
        MutationObserver: class { constructor(fn) { observer = fn; } observe() {} },
        ResizeObserver: class { constructor(fn) { resizeObserver = fn; } observe() {} },
        Image,
    };
    return {
        stage, cat, sprite, html, document, window, pending, media,
        frame(time) { const [id, fn] = pending.entries().next().value ?? []; if (id) { pending.delete(id); fn(time); } },
        language(value) { html.lang = value; observer?.(); },
        resize(width) { stage.clientWidth = width; resizeObserver?.(); },
        reduce(value) { media.matches = value; mediaListener?.(); },
        loadStories() { storiesImage?.onload?.(); },
    };
}

// Step through visible time; hidden/reduced-motion frames have no scheduled callback.
function startClock(f) {
    let time = 0;
    initializeSesame(f.document, f.window);
    f.frame(time);
    return {
        advance(ms) {
            f.frame(time); // seed a frame after a click or resuming a paused clock
            const end = time + ms;
            while (time < end) f.frame(time = Math.min(time + 100, end));
        },
        skip(ms) { f.frame(time += ms); },
        action: () => f.cat.dataset.action,
    };
}

test('quiet opening, complete routines and a quiet intermission on both sheets', () => {
    for (const [draw, beats] of [
        [0, [['sleep', 10800], ['stretch', 2560]]],
        [0.3, [['run', 2240], ['miss', 1920]]],
        [0.65, [['tail', 1640], ['stretch', 1280]]],
        [0.9, [['box', 3800]]],
    ]) {
        const f = fixture({ random: () => draw });
        const clock = startClock(f);
        clock.advance(11999);
        assert.equal(clock.action(), 'idle');
        clock.advance(1);
        for (const [pose, duration] of beats) {
            assert.equal(clock.action(), pose);
            clock.advance(duration - 1);
            assert.equal(clock.action(), pose);
            if (['miss', 'box', 'tail'].includes(pose)) {
                assert.equal(parseFloat(f.sprite.style.backgroundPosition), 100);
            }
            clock.advance(1);
        }
        assert.equal(clock.action(), 'idle');
        clock.advance(15999);
        assert.equal(clock.action(), 'idle');
        const remaining = Math.round(draw * 12000) + 1;
        clock.advance(remaining);
        assert.notEqual(clock.action(), 'idle');
        assert.notEqual(clock.action(), beats[0][0], 'avoid replaying the same scene twice');
    }
});

test('interrupting an automatic run discards its queued pounce; every click renews 20s', () => {
    const f = fixture({ random: () => 0.3 });
    const clock = startClock(f);
    clock.advance(12000);
    assert.equal(clock.action(), 'run');
    f.cat.dispatch('click');
    assert.equal(clock.action(), 'wave');
    clock.advance(19999);
    assert.equal(clock.action(), 'wave');
    f.cat.dispatch('click');
    clock.advance(10000);
    f.language('zh-CN');
    assert.equal(f.cat.attributes.title, '芝麻');
    assert.match(f.cat.attributes['aria-label'], /跳跃/);
    clock.advance(9999);
    assert.equal(clock.action(), 'jump');
    clock.advance(1);
    assert.equal(clock.action(), 'idle');
});

test('paused time never uses up a routine or a manual hold', () => {
    const f = fixture({ random: () => 0 });
    const clock = startClock(f);
    clock.advance(11900);
    f.document.hidden = true;
    f.document.dispatch('visibilitychange');
    clock.skip(60000);
    f.document.hidden = false;
    f.document.dispatch('visibilitychange');
    clock.advance(99);
    assert.equal(clock.action(), 'idle');
    clock.advance(1);
    assert.equal(clock.action(), 'sleep');
    f.reduce(true);
    f.cat.dispatch('click');
    assert.equal(clock.action(), 'scratch');
    clock.skip(60000);
    f.reduce(false);
    clock.advance(19999);
    assert.equal(clock.action(), 'scratch');
    clock.advance(1);
    assert.equal(clock.action(), 'idle');
});

test('late story sheet never interrupts a classic-only nap; it can supply the next routine', () => {
    const f = fixture({ storiesPending: true, random: () => 0.9 });
    const clock = startClock(f);
    clock.advance(12000);
    assert.equal(clock.action(), 'sleep');
    f.loadStories();
    clock.advance(10800);
    assert.equal(clock.action(), 'stretch');
    clock.advance(2560);
    assert.equal(clock.action(), 'idle');
    clock.advance(26800);
    assert.equal(clock.action(), 'box');
});

test('click cycle appends the four stories after treat and returns to idle', () => {
    const actions = ['idle', 'run', 'wave', 'jump', 'stretch', 'sleep', 'scratch', 'treat', 'puff', 'miss', 'tail', 'box', 'idle'];
    for (let i = 0; i < actions.length - 1; i++) {
        assert.equal(nextAction(actions[i]), actions[i + 1]);
    }
});

test('movement stays in stage and reverses at both ends', () => {
    assert.deepEqual(advancePosition(0, 1, 1, 100), { x: 22, facing: 1 });
    assert.deepEqual(advancePosition(95, 1, 1, 100), { x: 83, facing: -1 });
    assert.deepEqual(advancePosition(4, -1, 1, 100), { x: 18, facing: 1 });
    assert.deepEqual(advancePosition(50, 1, 1, 0), { x: 0, facing: 1 });
});

test('sprite frames retain the timing of the original actions', () => {
    assert.equal(frameIndex('idle', 0), 0);
    assert.equal(frameIndex('run', 420), 3);
    assert.equal(frameIndex('wave', 440), 2);
    assert.equal(frameIndex('jump', 540), 3);
});

test('classic actions keep the same eight rows and four-frame sheet', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    for (const y of [0, 14.285714, 28.571429, 42.857143, 57.142857, 71.428571, 85.714286, 100]) {
        assert.equal(f.cat.dataset.sheet, 'classic');
        const [column, row] = f.sprite.style.backgroundPosition.split(' ').map(Number.parseFloat);
        assert.equal(column, 0);
        assert.ok(Math.abs(row - y) < 0.00001, `expected row at ${y}%, got ${row}%`);
        f.cat.dispatch('click');
    }
});

test('each story visits six columns on its own row without moving the button', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    f.cat.dispatch('click');
    f.frame(0);
    f.frame(100);
    const x = f.cat.style.getPropertyValue('--sesame-x');
    assert.ok(Number.parseFloat(x) > 0);
    for (let i = 0; i < 6; i++) f.cat.dispatch('click'); // treat
    let time = 100;
    for (const [action, y] of [['puff', 0], ['miss', 33], ['tail', 67], ['box', 100]]) {
        f.cat.dispatch('click');
        assert.equal(f.cat.dataset.action, action);
        assert.equal(f.cat.dataset.sheet, 'stories');
        const columns = new Set();
        for (let i = 0; i < 125; i++) {
            f.frame(time += 20);
            const [col, row] = f.sprite.style.backgroundPosition.split(' ').map(Number.parseFloat);
            assert.equal(Math.round(row), y);
            columns.add(col);
            assert.equal(f.cat.style.getPropertyValue('--sesame-x'), x);
        }
        assert.deepEqual([...columns], [0, 20, 40, 60, 80, 100]);
    }
    f.cat.dispatch('click');
    assert.equal(f.cat.dataset.action, 'idle');
    assert.equal(f.cat.dataset.sheet, 'classic');
    assert.equal(f.sprite.style.backgroundPosition, '0% 0%');
});

test('quick movement leads into longer comic holds before each story loops', () => {
    for (const [action, duration, payoff] of [
        ['puff', 1840, [4]], ['miss', 1920, [4, 5]], ['tail', 1640, [5]], ['box', 1900, [5]],
    ]) {
        const counts = [0, 0, 0, 0, 0, 0];
        for (let t = 0; t < duration; t += 10) counts[frameIndex(action, t)]++;
        for (const frame of payoff) {
            assert.ok(counts[frame] >= 2 * counts[2], `${action}: hold pose ${frame} longer than the action`);
        }
        assert.equal(frameIndex(action, duration - 1), 5);
        assert.equal(frameIndex(action, duration), 0);
    }
});

test('reduced motion shows meaningful stills and both languages describe the stories', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    f.reduce(true);
    for (let i = 0; i < 7; i++) f.cat.dispatch('click');
    for (const [column, en, zh] of [
        [80, /puff/i, /炸毛|蓬/], [100, /miss/i, /扑空/],
        [100, /tail/i, /尾巴/], [100, /box/i, /箱/],
    ]) {
        f.cat.dispatch('click');
        assert.equal(Number.parseFloat(f.sprite.style.backgroundPosition), column);
        assert.match(f.cat.attributes['aria-label'], en);
        assert.equal(f.cat.attributes.title, 'Sesame');
        f.language('zh-CN');
        assert.match(f.cat.attributes['aria-label'], zh);
        assert.equal(f.cat.attributes.title, '芝麻');
        assert.equal(f.pending.size, 0);
        f.language('en');
    }
});

test('missing, failed or pending story images never interrupt the eight classic actions', () => {
    for (const options of [{ noStories: true }, { storiesFail: true }, { storiesPending: true }]) {
        const f = fixture(options);
        initializeSesame(f.document, f.window);
        for (const action of ['idle', 'run', 'wave', 'jump', 'stretch', 'sleep', 'scratch', 'treat', 'idle']) {
            assert.equal(f.cat.dataset.action, action);
            assert.equal(f.cat.disabled, false);
            f.cat.dispatch('click');
        }
        if (options.storiesPending) {
            f.loadStories();
            assert.equal(f.cat.dataset.action, 'run');
            for (let i = 0; i < 7; i++) f.cat.dispatch('click');
            assert.equal(f.cat.dataset.action, 'puff');
        }
    }
});

test('stretch, sleep, scratch and treat animate through four frames without leaving the running position', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    f.cat.dispatch('click'); // run
    let time = 0;
    f.frame(time);
    f.frame(time += 100);
    const location = f.cat.style.getPropertyValue('--sesame-x');
    assert.ok(Number.parseFloat(location) > 0);
    f.cat.dispatch('click'); // wave
    f.cat.dispatch('click'); // jump
    for (const action of ['stretch', 'sleep', 'scratch', 'treat']) {
        f.cat.dispatch('click');
        assert.equal(f.cat.dataset.action, action);
        const columns = new Set();
        for (let i = 0; i <= 40; i++) {
            f.frame(time += 100);
            columns.add(Math.round(Number.parseFloat(f.sprite.style.backgroundPosition)));
            assert.equal(f.cat.style.getPropertyValue('--sesame-x'), location);
        }
        assert.deepEqual([...columns], [0, 33, 67, 100]);
    }
});

test('curled sleep rises gradually, settles, and freezes under reduced motion', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    for (let i = 0; i < 5; i++) f.cat.dispatch('click');
    assert.equal(f.cat.dataset.action, 'sleep');
    const sample = () => Number(f.sprite.style.getPropertyValue('--sesame-breath-height'));
    const heights = [];
    for (let time = 0; time <= 3600; time += 100) {
        f.frame(time);
        heights.push(sample());
    }
    // At phone size, the sleeping silhouette is ~28px tall. Its rise should
    // be visible (over 3px), without a single conspicuous jump.
    assert.ok((heights[18] - heights[0]) * 28 > 3);
    assert.ok(heights[9] > heights[0] && heights[9] < heights[18]);
    assert.ok(heights[27] < heights[18] && heights[27] > heights[36]);
    assert.ok(Math.abs(heights[36] - heights[0]) < 0.001);
    assert.ok(heights.every((h, i) => !i || Math.abs(h - heights[i - 1]) * 28 < 1));
    f.frame(3700);
    f.reduce(true);
    const frozen = sample();
    f.frame(4900);
    assert.equal(sample(), frozen);
    assert.equal(f.pending.size, 0);
});

test('controller cycles action and bounds movement using actual widths', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    assert.equal(f.cat.dataset.action, 'idle');
    assert.equal(f.cat.style.getPropertyValue('--sesame-x'), '0px');
    f.cat.dispatch('click');
    assert.equal(f.cat.dataset.action, 'run');
    f.frame(0);
    for (let time = 100; time <= 1000; time += 100) f.frame(time);
    assert.ok(Math.abs(Number.parseFloat(f.cat.style.getPropertyValue('--sesame-x')) - 22) < 0.001);
    f.resize(60);
    assert.equal(f.cat.style.getPropertyValue('--sesame-x'), '4px');
});

test('reduced motion and hidden tab cancel frames and resume without drift', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    f.cat.dispatch('click');
    f.frame(0);
    f.reduce(true);
    assert.equal(f.pending.size, 0);
    assert.equal(f.stage.dataset.paused, 'true');
    f.reduce(false);
    f.frame(200000);
    assert.equal(f.cat.style.getPropertyValue('--sesame-x'), '0px');
    f.document.hidden = true;
    f.document.dispatch('visibilitychange');
    assert.equal(f.pending.size, 0);
    f.document.hidden = false;
    f.document.dispatch('visibilitychange');
    f.frame(400000);
    assert.equal(f.cat.style.getPropertyValue('--sesame-x'), '0px');
});

test('controller initializes without a pause button', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    assert.equal(f.cat.dataset.action, 'idle');
    assert.equal(f.pending.size, 1);
});

test('mouse click plays the selected action and run resumes travel after pointer leaves', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    f.cat.dispatch('pointerenter');
    f.cat.dispatch('pointerdown');
    f.cat.dispatch('focus');
    f.cat.dispatch('click');
    f.frame(0);
    f.frame(100);
    f.frame(200);
    assert.equal(f.cat.dataset.action, 'run');
    assert.deepEqual(f.sprite.style.backgroundPosition.split(' ').map(Number.parseFloat).map(Math.round), [33, 14]);
    assert.equal(f.cat.style.getPropertyValue('--sesame-x'), '0px');
    f.cat.dispatch('pointerleave');
    assert.equal(f.stage.dataset.paused, 'false');
    f.frame(300);
    assert.ok(Number.parseFloat(f.cat.style.getPropertyValue('--sesame-x')) > 0);
});

test('keyboard focus holds travel while action frames keep playing', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    f.cat.dispatch('focus');
    f.cat.dispatch('click');
    f.frame(0);
    f.frame(100);
    f.frame(200);
    assert.equal(f.cat.style.getPropertyValue('--sesame-x'), '0px');
    assert.deepEqual(f.sprite.style.backgroundPosition.split(' ').map(Number.parseFloat).map(Math.round), [33, 14]);
    assert.equal(f.stage.dataset.paused, 'false');
    f.cat.dispatch('blur');
    f.frame(300);
    assert.ok(Number.parseFloat(f.cat.style.getPropertyValue('--sesame-x')) > 0);
});

test('a pointer press that did not focus the cat does not misclassify later keyboard focus', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    f.cat.dispatch('pointerdown');
    f.cat.dispatch('pointerup');
    f.cat.dispatch('focus');
    f.cat.dispatch('click');
    f.frame(0);
    f.frame(100);
    assert.equal(f.cat.style.getPropertyValue('--sesame-x'), '0px');
});

test('language labels update without resetting current action', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    assert.equal(f.cat.attributes.title, 'Sesame');
    f.cat.dispatch('click');
    const english = f.cat.attributes['aria-label'];
    f.language('zh-CN');
    assert.equal(f.cat.dataset.action, 'run');
    assert.notEqual(f.cat.attributes['aria-label'], english);
    assert.match(f.cat.attributes['aria-label'], /芝麻/);
    assert.equal(f.cat.attributes.title, '芝麻');
    f.cat.dispatch('click');
    assert.equal(f.cat.attributes.title, '芝麻');
});

test('initializing twice does not duplicate handlers or frame loops', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    initializeSesame(f.document, f.window);
    f.cat.dispatch('click');
    assert.equal(f.cat.dataset.action, 'run');
    assert.equal(f.pending.size, 1);
});

test('new actions have English and Chinese accessible descriptions but a name-only tooltip', () => {
    const f = fixture();
    initializeSesame(f.document, f.window);
    f.reduce(true);
    for (let i = 0; i < 3; i++) f.cat.dispatch('click'); // jump
    for (const [en, zh] of [[/stretch/i, /伸/], [/sleep/i, /睡/], [/scratch/i, /抓/], [/lick.*treat/i, /舔.*猫条/]]) {
        f.cat.dispatch('click');
        assert.match(f.cat.attributes['aria-label'], en);
        assert.equal(f.cat.attributes.title, 'Sesame');
        f.language('zh-CN');
        assert.match(f.cat.attributes['aria-label'], zh);
        assert.equal(f.cat.attributes.title, '芝麻');
        assert.equal(f.pending.size, 0);
        f.language('en');
    }
});

test('failed image disables cat with localized accessible fallback', () => {
    const f = fixture({ imageFails: true, lang: 'zh-CN' });
    initializeSesame(f.document, f.window);
    assert.equal(f.cat.disabled, true);
    assert.equal(f.stage.dataset.unavailable, 'true');
    assert.match(f.cat.attributes['aria-label'], /^芝麻.*暂不可用$/);
    assert.equal(f.cat.attributes.title, '芝麻');
});
