// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=kickoff|play|goal|fulltime (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL } from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESTART,
  ACTION_SWITCH,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let prevKickHeld = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and goals.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    renderer.resetCrowd();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(false);
    announce('Kick-off. Ember FC against Harbor Rovers.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const margin = Math.abs(world.state.score[0] - world.state.score[1]);
    if (world.state.score[0] > world.state.score[1] && margin > best) {
      best = margin;
      saveBest(best);
    }
    audio.whistle(true);
    const s = world.state.score;
    announce(`Full time. Ember FC ${s[0]}, Harbor Rovers ${s[1]}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_SWITCH && screen === SCREEN_PLAY) {
      world.switchControl();
      announce(`You are ${world.state.controlled.name}.`);
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const kickHeld = input.kickDown();
    const human = {
      move: input.move(),
      sprint: input.sprinting(),
      kickHeld,
      kickPressed: kickHeld && !prevKickHeld,
      kickReleased: !kickHeld && prevKickHeld,
      click: input.takeClick(),
    };
    prevKickHeld = kickHeld;
    if (screen === SCREEN_TITLE) {
      // The title screen shows the squads in kick-off shape, idle: the match must not
      // start (and its clock must not run) behind the panel.
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, human);
    if (events & EVENT_GOAL) {
      audio.goalCheer();
      const s = world.state.score;
      announce(`Goal! Ember FC ${s[0]}, Harbor Rovers ${s[1]}.`);
    } else if (events & EVENT_FULLTIME) {
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Strikers. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
