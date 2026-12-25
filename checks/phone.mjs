// Run with or without the optional SDK files: node checks/phone.mjs
import assert from 'node:assert/strict';
import { createInput } from '../src/core/input.js';
import { emit } from '../src/core/events.js';
import { createPhoneInput } from '../src/core/phone.js';
import { phoneView } from '../src/ui/phone.js';

const commands = [];
const phone = createPhoneInput((...command) => commands.push(command));
function send(buttons, axes = [], battle = true) {
  phone.receive({ buttons: Array.from({ length: 16 }, (_, i) => +buttons.includes(i)), axes }, battle);
}
const menu = { hidden: true }, canvas = {};
const events = new EventTarget();
globalThis.addEventListener = events.addEventListener.bind(events);
globalThis.document = { getElementById: id => ({ menu, c: canvas })[id], addEventListener, pointerLockElement: null };
let pad;
navigator.getGamepads = () => [pad];
const input = createInput(phone);
emit('flow', { state: 'battle' });

send([2], [0, -1]);
send([], [0, -1]);
const first = input.sample();
assert.equal(first.my, 1);
assert(first.pressed.attack && !first.held.attack);
assert(!input.sample().pressed.attack);
send([3, 5], [1, -1, -1, 1]);
const next = input.sample();
assert(next.pressed.charge && next.held.charge && next.pressed.dodge);
assert.equal(Math.hypot(next.mx, next.my), 1);
assert(next.orbit > 0 && next.tilt > 0);
send([3]);
assert(!input.sample().pressed.charge);
send([0, 1, 4]);
const special = input.sample();
assert(special.pressed.musou && special.pressed.jump && special.pressed.target);

// A lost phone clears both taps and holds, preserving keyboard and physical pad input.
events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyJ' }));
pad = { axes: [-1, 0], buttons: [{ pressed: true }] };
send([3], [0, -1]);
phone.reset();
const local = input.sample();
assert(local.held.attack && local.pressed.jump);
assert(!local.held.charge && !local.pressed.charge);
assert.deepEqual([local.mx, local.my], [-1, 0]);
pad = null;
events.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyJ' }));
const neutral = input.sample();
assert.deepEqual([neutral.mx, neutral.my, neutral.orbit, neutral.tilt], [0, 0, 0, 0]);
assert(!Object.values(neutral.held).some(Boolean));

send([9]);
phone.reset(true);
const nav = (...buttons) => send(buttons, [], false);
nav(9); nav(); nav(12); nav(12); nav(); nav(15); nav(); nav(0); nav(); nav(1);
assert.deepEqual(commands, [['pause'], ['move', -1], ['move', 1], ['ok'], ['back']]);
phone.reset(true);
send([1]);
assert(!input.sample().pressed.musou);
assert.equal(phoneView('battle').faceLabels['face.north'], 'CHARGE');
assert.equal(phoneView('pause').buttons[1].label, 'Resume');
assert.equal(phoneView('result').buttons[1].label, 'Title');
assert.equal(phoneView('prologue').buttons[1].label, 'Skip');
console.log('PASS phone movement, combat edges, local coexistence, drop, held Start, menus and views');
