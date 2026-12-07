// The screenshot scenes behind ?shot=kickoff|play|goal|fulltime. Each one plays the real
// rules forward from a fresh world with the AI driving both teams, so every frame is what
// a real match looks like and the same seed always stages the same frame. The goal scene
// plays until someone scores; the full-time scene plays a whole two-minute match.

import { MATCH_SECONDS, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 300;
const FULLTIME_LIMIT_SECONDS = 600;
const NO_HUMAN = { move: { x: 0, y: 0 }, sprint: false, kickHeld: false, kickPressed: false, kickReleased: false, click: null };

/** Run the world forward `seconds` of auto play, or until `stopAt` fires. */
function simulate(world, seconds, stopAt) {
  const steps = Math.ceil(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const event = world.step(STEP, NO_HUMAN);
    if (stopAt && (event & stopAt)) return event;
    if (world.state.phase === PHASE_FULLTIME) return EVENT_FULLTIME;
  }
  return 0;
}

/**
 * Play a whole match out, however many goals it holds: celebrations and kick-offs eat
 * clock time too, so a fixed step budget would stop mid-match.
 */
function simulateFullMatch(world) {
  const steps = Math.ceil(FULLTIME_LIMIT_SECONDS / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, NO_HUMAN);
    if (world.state.phase === PHASE_FULLTIME) return;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * result to show. Any other name stages the kick-off.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  state.auto = true;
  if (name !== 'play' && name !== 'goal' && name !== 'fulltime') {
    state.phase = 'kickoff';
    state.phaseTime = 0.9;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    simulate(world, PLAY_SECONDS, 0);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    simulate(world, GOAL_LIMIT_SECONDS, EVENT_GOAL);
    // Let the celebration bloom for a beat so the banner and the crowd are mid-cheer.
    for (let i = 0; i < 0.8 / STEP; i += 1) world.step(STEP, NO_HUMAN);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // fulltime: play the whole match out.
  simulateFullMatch(world);
  const margin = Math.abs(state.score[0] - state.score[1]);
  return { screen: SCREEN_OVER, best: margin };
}
