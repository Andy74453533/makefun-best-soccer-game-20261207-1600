// The match itself: the clock, the score, the controlled player, stamina, and the human's
// kicks — a tap passes to a teammate, holding Space charges a shot at the goal, and a click
// aims a kick at that spot. A goal freezes play for a celebration, then a fresh kick-off;
// when the clock hits zero the match ends and the result stands.

import {
  BALL,
  FIELD,
  GOAL_CELEBRATION,
  MATCH_SECONDS,
  PASS,
  PLAYER,
  SHOOT,
  STEP,
  TACKLE,
  TEAMS,
} from './config.js';
import { createBall, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, kickBall, resolveBallContact, separatePlayers, stepBall, stepPlayer } from './physics.js';
import { createTeams, resetKickoff } from './teams.js';
import { decidePlayer, humanPassTarget, nearestTo } from './ai.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;

export function createWorld(random) {
  const teams = createTeams(random);
  const state = {
    teams,
    ball: createBall(),
    random,
    clock: MATCH_SECONDS,
    // Seconds of live play, for the first-touch hold time.
    time: 0,
    // When the current owner took the ball.
    ownerSince: 0,
    // When the last hard kick was struck, for the keeper's reaction time.
    shotTime: -99,
    prevOwner: null,
    score: [0, 0],
    phase: PHASE_KICKOFF,
    phaseTime: 0,
    // The human's player: an Ember FC forward, switched to whoever is nearest the ball.
    controlled: teams[0].players[3],
    // Seconds Space has been held, for a charged shot; null while not charging.
    charge: null,
    chargeMax: false,
    crowd: 0,
    scorer: null,
    message: '',
    messageTime: 0,
    best: 0,
    // Set by screenshots: the whole match is driven by the AI.
    auto: false,
    // Seconds since the kick-off whistle, for the title-screen demo behind it.
    demoTime: 0,
  };
  return {
    state,
    random,
    reset() {
      const fresh = createWorld(random);
      state.teams = fresh.state.teams;
      state.ball = fresh.state.ball;
      state.clock = MATCH_SECONDS;
      state.time = 0;
      state.ownerSince = 0;
      state.shotTime = -99;
      state.prevOwner = null;
      state.score = [0, 0];
      state.phase = PHASE_KICKOFF;
      state.phaseTime = 0;
      state.controlled = state.teams[0].players[3];
      state.charge = null;
      state.chargeMax = false;
      state.crowd = 0;
      state.scorer = null;
      state.message = '';
      state.messageTime = 0;
      state.auto = fresh.state.auto;
      state.demoTime = 0;
    },
    startMatch() {
      state.phase = PHASE_PLAY;
      state.phaseTime = 0;
      state.message = 'Kick-off!';
      state.messageTime = 1.6;
    },
    /** Hand control to the teammate nearest the ball (after a switch, a goal, a pass). */
    switchControl() {
      const home = state.teams[0];
      const best = nearestTo(home, state.ball);
      if (best && best.role !== 'GK') state.controlled = best;
    },
    /**
     * One fixed step of the match. `human` carries the human's movement, sprint, kick and
     * click for this frame (ignored while staged). Returns EVENT_* flags.
     */
    step(dt, human) {
      const s = state;
      if (s.phase === PHASE_FULLTIME) {
        idlePlayers(s, dt);
        return EVENT_NONE;
      }
      if (s.phase === PHASE_KICKOFF) {
        s.phaseTime += dt;
        idlePlayers(s, dt);
        if (s.phaseTime > 0.9) this.startMatch();
        return EVENT_NONE;
      }
      if (s.phase === PHASE_GOAL) {
        s.phaseTime += dt;
        s.crowd = Math.max(s.crowd, 1);
        // Everyone holds where they are and the ball stays in the net: the celebration
        // is a frozen moment, then a fresh kick-off.
        if (s.phaseTime >= GOAL_CELEBRATION) {
          const conceded = s.scorer === 0 ? 1 : 0;
          const taker = resetKickoff(s.teams, conceded);
          s.ball = createBall();
          s.ball.owner = taker;
          s.controlled = s.teams[0].players[3];
          s.phase = PHASE_KICKOFF;
          s.phaseTime = 0;
          s.scorer = null;
        }
        return EVENT_NONE;
      }

      // --- Live play ---------------------------------------------------------
      s.clock -= dt;
      s.time += dt;
      if (s.messageTime > 0) s.messageTime -= dt;
      s.crowd = Math.max(0, s.crowd - dt * 0.25);

      const controlled = s.auto ? null : s.controlled;
      const allPlayers = [...s.teams[0].players, ...s.teams[1].players];

      // The human's player, or the AI when staged.
      if (controlled) {
        driveHuman(s, human, dt);
      }
      for (const team of s.teams) {
        const opponents = s.teams[team.id === 0 ? 1 : 0];
        for (const player of team.players) {
          if (player === controlled) continue;
          const want = decidePlayer(player, team, opponents, s.ball, controlled, s, random, dt);
          stepPlayer(player, want.x, want.y, dt);
        }
      }
      separatePlayers(allPlayers);

      // A tackle: an opponent glued to the carrier can poke the ball loose.
      // Near the goal the defence smothers the ball: nobody walks it in.
      if (s.ball.owner) {
        const carrier = s.ball.owner;
        const tacklers = s.teams[carrier.team === 0 ? 1 : 0].players;
        let nearest = null;
        let nearestDist = TACKLE.radius;
        for (const opp of tacklers) {
          const d = Math.hypot(opp.x - carrier.x, opp.y - carrier.y);
          if (d < nearestDist) {
            nearestDist = d;
            nearest = opp;
          }
        }
        const attackedGoal = {
          x: carrier.team === 0 ? FIELD.right : FIELD.left,
          y: (FIELD.top + FIELD.bottom) / 2,
        };
        const goalDist = Math.hypot(carrier.x - attackedGoal.x, carrier.y - attackedGoal.y);
        const rate = goalDist < TACKLE.nearGoalDistance ? TACKLE.nearGoalRate : TACKLE.rate;
        if (nearest && random.next() < rate * dt) {
          const dx = carrier.x - nearest.x;
          const dy = carrier.y - nearest.y;
          const len = Math.hypot(dx, dy) || 1;
          s.ball.owner = null;
          s.ball.vx = (dx / len) * 200;
          s.ball.vy = (dy / len) * 200;
          s.ball.lastTouch = nearest;
        }
      }

      // The keeper smothers a ball dribbled into its arms: close to its own goal,
      // anyone carrying the ball within reach loses it outright. Nobody walks it in.
      for (const team of s.teams) {
        const keeper = team.players[0];
        const carrier = s.ball.owner;
        if (carrier && carrier.team !== team.id) {
          const keeperGoal = {
            x: team.attack === 1 ? FIELD.left : FIELD.right,
            y: (FIELD.top + FIELD.bottom) / 2,
          };
          const nearKeeper = Math.hypot(carrier.x - keeper.x, carrier.y - keeper.y) < 40;
          const nearGoal = Math.hypot(carrier.x - keeperGoal.x, carrier.y - keeperGoal.y) < 180;
          if (nearKeeper && nearGoal) {
            s.ball.owner = keeper;
            s.ball.lastTouch = keeper;
            s.ball.vx = 0;
            s.ball.vy = 0;
          }
        }
      }

      // The human's kicks: a click aims at a spot, Space taps pass, holding charges a shot.
      if (controlled) {
        if (human.click && s.ball.owner === controlled) {
          aimKick(s, controlled, human.click);
        }
        if (human.kickPressed && s.ball.owner === controlled) {
          s.charge = 0;
        }
        if (human.kickHeld && s.charge !== null && s.ball.owner === controlled) {
          s.charge = Math.min(SHOOT.chargeTime, s.charge + dt);
          s.chargeMax = s.charge >= SHOOT.chargeTime;
        }
        if (human.kickReleased && s.charge !== null) {
          // Only shoot or pass with a ball still at your feet: a tackle during the
          // wind-up cancels the kick instead of striking a ball already lost.
          if (s.ball.owner === controlled) releaseKick(s, controlled);
          s.charge = null;
          s.chargeMax = false;
        }
      }

      // The ball: dribbled, loose, trapped, blocked, or in the net.
      let goalEvent = stepBall(s.ball, dt);
      // A dribbled ball over the line is a goal outright: only a shot can be saved.
      const dribbledIn = s.ball.owner !== null;
      if (s.ball.owner === null) {
        const trapped = resolveBallContact(s.ball, allPlayers, random);
        if (trapped && trapped.team === 0 && !s.auto) {
          // A teammate trapped it: hand the human the ball when it is theirs.
          if (trapped === s.controlled || nearestTo(s.teams[0], s.ball) === trapped) s.controlled = trapped;
        }
      }
      if (s.ball.owner !== s.prevOwner) {
        s.ownerSince = s.time;
        if (s.ball.owner === null && Math.hypot(s.ball.vx, s.ball.vy) > 400) s.shotTime = s.time;
        s.prevOwner = s.ball.owner;
      }
      // A save on the line still counts as a save: if the keeper caught the shot or
      // parried it back into play after it crossed, there is no goal.
      if (goalEvent !== 0 && !dribbledIn) {
        const toRight = goalEvent === EVENT_GOAL_HOME;
        const saved = s.ball.owner !== null || (toRight ? s.ball.vx < 0 : s.ball.vx > 0);
        if (saved) goalEvent = 0;
      }
      if (goalEvent === EVENT_GOAL_HOME || goalEvent === EVENT_GOAL_AWAY) {
        const scorerTeam = goalEvent === EVENT_GOAL_HOME ? 0 : 1;
        s.score[scorerTeam] += 1;
        s.scorer = scorerTeam;
        s.phase = PHASE_GOAL;
        s.phaseTime = 0;
        s.crowd = 1;
        s.message = `${TEAMS[scorerTeam].name} score! ${s.score[0]} – ${s.score[1]}`;
        s.messageTime = GOAL_CELEBRATION;
        s.charge = null;
        return EVENT_GOAL;
      }
      if (s.clock <= 0) {
        s.clock = 0;
        s.phase = PHASE_FULLTIME;
        s.phaseTime = 0;
        s.message = '';
        return EVENT_FULLTIME;
      }
      return EVENT_NONE;
    },
  };
}

/** A click aims a kick at that spot: a shot when it is toward goal, else a firm pass. */
function aimKick(s, player, point) {
  const team = s.teams[player.team];
  const goal = {
    x: team.attack === 1 ? FIELD.right : FIELD.left,
    y: (FIELD.top + FIELD.bottom) / 2,
  };
  const towardGoal = Math.abs(point.x - goal.x) < 130 && Math.abs(point.y - goal.y) < 220;
  const dist = Math.hypot(point.x - player.x, point.y - player.y);
  const power = towardGoal
    ? Math.min(SHOOT.maxPower, Math.max(SHOOT.minPower, dist * 1.6))
    : Math.min(PASS.maxPower, Math.max(PASS.minPower, dist * 1.5));
  const lift = towardGoal ? 70 : 0;
  kickBall(s.ball, player, point, power, lift);
  player.kickFlash = 0.25;
  if (player.team === 0) {
    const next = nearestTo(s.teams[0], s.ball);
    if (next && next.role !== 'GK') s.controlled = next;
  }
}

/** Space released: a short hold passes, a full hold shoots at the goal. */
function releaseKick(s, player) {
  const team = s.teams[player.team];
  const goal = {
    x: team.attack === 1 ? FIELD.right : FIELD.left,
    y: (FIELD.top + FIELD.bottom) / 2,
  };
  if (s.charge >= SHOOT.chargeTime * 0.6) {
    const power = SHOOT.minPower + (SHOOT.maxPower - SHOOT.minPower) * (s.charge / SHOOT.chargeTime);
    // A charged shot goes for a corner, not the keeper's chest: the keeper covers the
    // middle, so the corners are where goals live. The mouse aims anywhere; Space
    // picks a corner for you.
    const corner = s.random.next() < 0.5 ? -1 : 1;
    const aim = { x: goal.x, y: goal.y + corner * s.random.range(38, 62) };
    kickBall(s.ball, player, aim, power, 90);
  } else {
    const mate = humanPassTarget(player, team, s.teams[team.id === 0 ? 1 : 0], s.random);
    if (mate) {
      const lead = { x: mate.x + mate.vx * PASS.lead, y: mate.y + mate.vy * PASS.lead };
      const power = Math.min(PASS.maxPower, Math.max(PASS.minPower, Math.hypot(lead.x - player.x, lead.y - player.y) * 1.5));
      kickBall(s.ball, player, lead, power);
      s.controlled = mate;
    } else {
      // Nobody ahead: nudge it upfield instead.
      kickBall(s.ball, player, { x: player.x + team.attack * 200, y: player.y }, PASS.minPower);
    }
  }
  player.kickFlash = 0.25;
}

/** Drive the human's player from the input state, spending stamina on sprints. */
function driveHuman(s, human, dt) {
  const player = s.controlled;
  const move = human.move;
  const wantSprint = human.sprint && player.stamina > 0 && (move.x !== 0 || move.y !== 0);
  const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.maxSpeed;
  if (wantSprint) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    player.sprinting = true;
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    player.sprinting = false;
  }
  // Tired legs: below the line a sprint is just a jog.
  const tired = player.stamina < PLAYER.tiredAt;
  const capped = wantSprint && tired ? PLAYER.maxSpeed * 0.92 : speed;
  // Dribbling costs pace, as it does for the AI: a sprint with the ball is slower
  // than a sprint without it, so the press can catch a carrier.
  const withBall = s.ball.owner === player;
  const dribbleCap = withBall ? 0.72 : 1;
  stepPlayer(player, move.x * capped * dribbleCap, move.y * capped * dribbleCap, dt);
}

/** Players drift gently when the match is not live (kick-off, goal, full time). */
function idlePlayers(s, dt) {
  const allPlayers = [...s.teams[0].players, ...s.teams[1].players];
  for (const player of allPlayers) {
    const dx = player.homeX - player.x;
    const dy = player.homeY - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) {
      stepPlayer(player, (dx / d) * 60, (dy / d) * 60, dt);
    } else {
      stepPlayer(player, 0, 0, dt);
    }
  }
  separatePlayers(allPlayers);
}
