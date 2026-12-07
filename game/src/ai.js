// The brains for everyone the human is not driving: chasers press the ball, teammates hold
// a shape that slides toward the play, goalkeepers guard their line and rush a loose ball,
// and whoever has the ball dribbles upfield, passes when pressed and shoots when in range.
// The same module also drives the human's player when a screenshot stages the match.

import { BALL, FIELD, KEEPER, PASS, PLAYER, SHOOT, TEAMS } from './config.js';
import { kickBall } from './physics.js';

function goalCentre(team) {
  // The goal this team attacks.
  const x = team.attack === 1 ? FIELD.right : FIELD.left;
  return { x, y: (FIELD.top + FIELD.bottom) / 2 };
}

function ownGoalCentre(team) {
  const x = team.attack === 1 ? FIELD.left : FIELD.right;
  return { x, y: (FIELD.top + FIELD.bottom) / 2 };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The nearest player of `team` to a point. */
export function nearestTo(team, point) {
  let best = null;
  let bestDist = Infinity;
  for (const player of team.players) {
    const d = dist(player, point);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/** Pick a passing target: the teammate furthest upfield who is also open. */
function pickPass(player, team, opponents, random) {
  const goal = goalCentre(team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === player) continue;
    const forward = (mate.x - player.x) * team.attack;
    if (forward < -30) continue; // never pass backwards into trouble
    const progress = forward / 500;
    let nearestOpp = Infinity;
    for (const opp of opponents.players) {
      nearestOpp = Math.min(nearestOpp, dist(mate, opp));
    }
    const openness = Math.min(nearestOpp, 200) / 200;
    const score = progress * 1.4 + openness + random.next() * 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Where a player without the ball should stand: home spot slid toward the ball. */
function shapeSpot(player, team, ball) {
  const slide = player.role === 'GK' ? 0.12 : 0.34;
  return {
    x: player.homeX + (ball.x - player.homeX) * slide,
    y: player.homeY + (ball.y - player.homeY) * slide,
  };
}

/**
 * Decide one AI player's desired velocity for this step. `controlled` is the human's player
 * (or null when the match is staged); `state` carries the ball and the clock for context.
 * The function also performs kicks: an AI owner passes or shoots, a keeper clears.
 */
export function decidePlayer(player, team, opponents, ball, controlled, state, random, dt) {
  const speed = PLAYER.maxSpeed;
  const goal = goalCentre(team);
  const ownGoal = ownGoalCentre(team);
  const isControlled = controlled === player;
  if (isControlled) return { x: 0, y: 0 };

  const hasBall = ball.owner === player;
  const chasing = !ball.owner && nearestTo(team, ball) === player && player.role !== 'GK';
  const pressing = ball.owner && ball.owner.team !== team.id && nearestTo(team, ball.owner) === player && player.role !== 'GK';

  // --- Goalkeeper -----------------------------------------------------------
  if (player.role === 'GK') {
    const midY = (FIELD.top + FIELD.bottom) / 2;
    const guardX = ownGoal.x + (team.attack === 1 ? KEEPER.lineOffset : -KEEPER.lineOffset);
    // Reaction time: a fresh hard shot freezes the keeper for a beat, so a strike
    // from inside the box beats him and one from distance gives him time to dive.
    const shotAge = state.time - (state.shotTime ?? -99);
    if (!ball.owner && Math.hypot(ball.vx, ball.vy) > 400 && shotAge < 0.1) {
      return { x: 0, y: 0 };
    }
    const loose = !ball.owner && dist(ball, player) < KEEPER.rushDistance && Math.hypot(ball.vx, ball.vy) < 260;
    if (hasBall || loose) {
      if (hasBall) {
        const mate = pickPass(player, team, opponents, random);
        const target = mate ?? { x: (FIELD.left + FIELD.right) / 2, y: player.y };
        kickBall(ball, player, target, KEEPER.clearPower);
        player.kickFlash = 0.25;
        return { x: 0, y: 0 };
      }
      return toward(player, ball, speed * 1.05);
    }
    // A shot flying at the goal: dive for where it will cross the keeper's line.
    const towardOwnGoal = (team.attack === 1 && ball.vx < -350) || (team.attack === -1 && ball.vx > 350);
    if (!ball.owner && towardOwnGoal && Math.hypot(ball.vx, ball.vy) > 350) {
      const timeToLine = Math.abs((guardX - ball.x) / (ball.vx || 1));
      if (timeToLine < 0.6) {
        const crossY = ball.y + ball.vy * timeToLine;
        if (Math.abs(crossY - midY) < FIELD.goalHalf + 30) {
          return toward(player, { x: guardX, y: crossY }, speed * 2.1);
        }
      }
    }
    // Guard the line: stand where the line from the ball to the goal centre meets the
    // keeper's line — that is where a shot at either post passes closest, so the dive
    // from there is short.
    const along = (guardX - ball.x) / ((ownGoal.x - ball.x) || 1);
    const clamped = Math.max(0, Math.min(1, along));
    const lineY = ball.y + (midY - ball.y) * clamped;
    const guardY = Math.max(midY - FIELD.goalHalf + 10, Math.min(midY + FIELD.goalHalf - 10, lineY));
    return toward(player, { x: guardX, y: guardY }, speed * 1.35);
  }

  // --- With the ball: dribble, pass under pressure, shoot in range ----------
  if (hasBall) {
    const goalDist = dist(player, goal);
    const pressure = opponents.players.reduce((min, opp) => Math.min(min, dist(player, opp)), Infinity);
    // A player who has just received the ball takes a touch first: no instant pass or
    // shot, so the game flows instead of pinging between feet.
    const held = state.time - (state.ownerSince ?? 0);
    if (held >= 0.3) {
      // In range, shoot — but not every time: a forward under no pressure may still
      // slip a pass through instead, and a shot from the edge of range is a gamble.
      // Like a human's charged shot, it goes for a corner, not the keeper's chest.
      if (goalDist < SHOOT.range && Math.abs(player.y - goal.y) < 140 && random.next() < 0.7) {
        const corner = random.next() < 0.5 ? -1 : 1;
        const aim = { x: goal.x, y: goal.y + corner * random.range(38, 62) };
        kickBall(ball, player, aim, SHOOT.maxPower - 160, 90);
        player.kickFlash = 0.25;
        return { x: 0, y: 0 };
      }
      if (pressure < 70) {
        const mate = pickPass(player, team, opponents, random);
        if (mate) {
          const lead = {
            x: mate.x + mate.vx * PASS.lead,
            y: mate.y + mate.vy * PASS.lead,
          };
          const power = Math.min(PASS.maxPower, Math.max(PASS.minPower, dist(player, mate) * 1.5));
          kickBall(ball, player, lead, power);
          player.kickFlash = 0.25;
          return { x: 0, y: 0 };
        }
      }
    }
    // Dribble upfield, steering around the nearest opponent. A player with the ball
    // cannot run at full pace: the press can catch a dribbler, but not a free runner.
    // In space the carrier sprints; with a marker tight, it is a jog.
    const opp = opponents.players.reduce((a, b) => (dist(player, a) < dist(player, b) ? a : b));
    const away = Math.atan2(player.y - opp.y, player.x - opp.x);
    const dribble = {
      x: goal.x + Math.cos(away) * 90,
      y: goal.y + Math.sin(away) * 120,
    };
    const clear = dist(player, opp) > 70;
    const dribbleSpeed = clear ? PLAYER.sprintSpeed * 0.72 : speed * 0.85;
    return toward(player, dribble, dribbleSpeed);
  }

  // --- Chasing a loose ball, or pressing its carrier -------------------------
  if (chasing) return toward(player, { x: ball.x + ball.vx * 0.18, y: ball.y + ball.vy * 0.18 }, speed * 1.06);
  if (pressing) return toward(player, ball.owner, speed * 1.22);

  // --- Holding shape --------------------------------------------------------
  const spot = shapeSpot(player, team, ball);
  // A forward whose team has the ball pushes up; a defender whose team lost it drops back.
  if (ball.owner && ball.owner.team === team.id && player.role === 'FW') {
    spot.x += team.attack * 60;
  }
  if (ball.owner && ball.owner.team !== team.id && player.role === 'DF') {
    // Goal-side: get between the carrier and the goal instead of ball-watching,
    // but stay close to the ball — never run past it to the goal line.
    const toGoal = { x: ownGoal.x - ball.x, y: ownGoal.y - ball.y };
    const len = Math.hypot(toGoal.x, toGoal.y) || 1;
    const back = Math.min(110, dist(ball, ownGoal) * 0.5);
    const side = player.index === 1 ? -1 : 1;
    spot.x = ball.x + (toGoal.x / len) * back;
    spot.y = ball.y + (toGoal.y / len) * back + side * 22;
    spot.x = Math.max(FIELD.left + 20, Math.min(FIELD.right - 20, spot.x));
    spot.y = Math.max(FIELD.top + 20, Math.min(FIELD.bottom - 20, spot.y));
  }
  const d = dist(player, spot);
  if (d < 12) return { x: 0, y: 0 };
  return toward(player, spot, speed * 0.82);
}

function toward(player, target, speed) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const len = Math.hypot(dx, dy) || 1;
  // Ease off near the target instead of flying past it: a keeper diving for a shot
  // has to arrive at the crossing point, not through it.
  const arrive = Math.min(1, len / 60);
  return { x: (dx / len) * speed * arrive, y: (dy / len) * speed * arrive };
}

/** The AI's pass choice, shared by the human's tap-to-pass: nearest good teammate ahead. */
export function humanPassTarget(player, team, opponents, random) {
  return pickPass(player, team, opponents, random);
}
