// The ball and the bodies: friction, wall bounces, goal mouths, trapping, and players
// pushing each other apart. Nothing here knows about teams or tactics — only positions,
// velocities and the pitch rectangle.

import { BALL, FIELD, PLAYER } from './config.js';

export const EVENT_GOAL_HOME = 1; // Ember FC scored (right-hand goal)
export const EVENT_GOAL_AWAY = 2; // Harbor Rovers scored (left-hand goal)

/** A fresh ball on the centre spot, still. */
export function createBall() {
  return {
    x: (FIELD.left + FIELD.right) / 2,
    y: (FIELD.top + FIELD.bottom) / 2,
    vx: 0,
    vy: 0,
    // The player dribbling it, or null while it is loose.
    owner: null,
    // The player who last touched it, for the crowd and the commentary line.
    lastTouch: null,
    // How high the ball is drawn, for a shot that rises: 0 on the grass.
    lift: 0,
    liftV: 0,
    spin: 0,
  };
}

/** Kick the ball from `from` toward `target` with `power` (px/s); it leaves its owner. */
export function kickBall(ball, from, target, power, lift = 0) {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * power;
  ball.vy = (dy / len) * power;
  ball.owner = null;
  ball.lastTouch = from;
  ball.lift = 0;
  ball.liftV = lift;
}

/** Move the ball one step. Returns EVENT_GOAL_* when it crosses a goal line in the mouth. */
export function stepBall(ball, dt) {
  if (ball.owner) {
    const owner = ball.owner;
    ball.x = owner.x + owner.fx * BALL.dribbleGap;
    ball.y = owner.y + owner.fy * BALL.dribbleGap;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.lift = 0;
    ball.liftV = 0;
    // Dribbling it over the line counts exactly like shooting it over the line.
    return goalCheck(ball);
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = Math.max(0, 1 - BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // A shot that rises comes back down.
  if (ball.lift > 0 || ball.liftV !== 0) {
    ball.liftV -= 340 * dt;
    ball.lift += ball.liftV * dt;
    if (ball.lift <= 0) {
      ball.lift = 0;
      ball.liftV = 0;
    }
  }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

  const top = FIELD.top + BALL.radius;
  const bottom = FIELD.bottom - BALL.radius;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.6;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }
  const midY = (FIELD.top + FIELD.bottom) / 2;
  const inMouth = Math.abs(ball.y - midY) < FIELD.goalHalf - 2;
  const leftLine = FIELD.left - BALL.radius;
  const rightLine = FIELD.right + BALL.radius;
  if (ball.x < leftLine) {
    if (inMouth) return EVENT_GOAL_AWAY;
    ball.x = leftLine;
    ball.vx = Math.abs(ball.vx) * 0.6;
  } else if (ball.x > rightLine) {
    if (inMouth) return EVENT_GOAL_HOME;
    ball.x = rightLine;
    ball.vx = -Math.abs(ball.vx) * 0.6;
  }
  return 0;
}

/**
 * Has the ball crossed a goal line inside the mouth? Used for a dribbled ball too:
 * the line is the pitch edge itself (the ball's centre crossing it), where a loose
 * ball only counts once its edge is past.
 */
function goalCheck(ball) {
  const midY = (FIELD.top + FIELD.bottom) / 2;
  if (Math.abs(ball.y - midY) >= FIELD.goalHalf - 2) return 0;
  if (ball.x < FIELD.left) return EVENT_GOAL_AWAY;
  if (ball.x > FIELD.right) return EVENT_GOAL_HOME;
  return 0;
}

/**
 * A loose ball that is slow enough and close enough to a player is trapped: that player
 * becomes its owner. Returns the new owner, or null.
 */
export function trapBall(ball, players) {
  if (ball.owner) return null;
  if (Math.hypot(ball.vx, ball.vy) > BALL.trapSpeed) return null;
  let best = null;
  let bestDist = 26;
  for (const player of players) {
    const dist = Math.hypot(ball.x - player.x, ball.y - player.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  if (best) {
    ball.owner = best;
    ball.lastTouch = best;
    ball.vx = 0;
    ball.vy = 0;
  }
  return best;
}

/**
 * What a loose ball does when it meets a body. A slow ball is trapped by whoever is
 * nearest. A firm ball is caught by a teammate of the player who kicked it (a received
 * pass) and blocked by an opponent: a goalkeeper catches it more than half the time and
 * otherwise parries it, an outfield player deflects it at half speed. Returns the new
 * owner (a trap or a keeper's catch), or null when the ball stays loose.
 */
export function resolveBallContact(ball, players, random) {
  if (ball.owner) return null;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed <= BALL.trapSpeed) return trapBall(ball, players);
  let catcher = null;
  let catcherDist = 27;
  let blocker = null;
  let blockerDist = Infinity;
  const passerTeam = ball.lastTouch === null ? -1 : ball.lastTouch.team;
  for (const player of players) {
    const dist = Math.hypot(ball.x - player.x, ball.y - player.y);
    if (player.team === passerTeam) {
      if (dist < catcherDist) {
        catcherDist = dist;
        catcher = player;
      }
    } else {
      // A goalkeeper's reach is longer: hands, not just feet.
      const reach = player.role === 'GK' ? 30 : 24;
      if (dist < reach && dist < blockerDist) {
        blockerDist = dist;
        blocker = player;
      }
    }
  }
  if (catcher && (!blocker || catcherDist <= blockerDist)) {
    ball.owner = catcher;
    ball.lastTouch = catcher;
    ball.vx = 0;
    ball.vy = 0;
    return catcher;
  }
  if (!blocker) return null;
  // A goalkeeper who gets hands to a shot catches it more often than not.
  if (blocker.role === 'GK' && random.next() < 0.7) {
    ball.owner = blocker;
    ball.lastTouch = blocker;
    ball.vx = 0;
    ball.vy = 0;
    return blocker;
  }
  // Otherwise the ball comes off the body: reflect it and take its pace away.
  const nx = (ball.x - blocker.x) / (blockerDist || 1);
  const ny = (ball.y - blocker.y) / (blockerDist || 1);
  const dot = ball.vx * nx + ball.vy * ny;
  const keep = blocker.role === 'GK' ? 0.35 : 0.5;
  ball.vx = (ball.vx - 2 * dot * nx) * keep;
  ball.vy = (ball.vy - 2 * dot * ny) * keep;
  ball.x = blocker.x + nx * (BALL.radius + PLAYER.radius);
  ball.y = blocker.y + ny * (BALL.radius + PLAYER.radius);
  ball.lastTouch = blocker;
  return null;
}

/** Move a player one step toward a desired velocity, with acceleration and the pitch bounds. */
export function stepPlayer(player, wantVx, wantVy, dt) {
  const ax = wantVx - player.vx;
  const ay = wantVy - player.vy;
  const accel = PLAYER.accel * dt;
  const len = Math.hypot(ax, ay);
  if (len > accel) {
    player.vx += (ax / len) * accel;
    player.vy += (ay / len) * accel;
  } else {
    player.vx = wantVx;
    player.vy = wantVy;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const minX = FIELD.left - FIELD.goalDepth + PLAYER.radius;
  const maxX = FIELD.right + FIELD.goalDepth - PLAYER.radius;
  const minY = FIELD.top + PLAYER.radius;
  const maxY = FIELD.bottom - PLAYER.radius;
  // Keep everyone out of the goal frames themselves, except along the mouth.
  const midY = (FIELD.top + FIELD.bottom) / 2;
  if (player.x < FIELD.left + PLAYER.radius && Math.abs(player.y - midY) > FIELD.goalHalf) {
    player.x = FIELD.left + PLAYER.radius;
  }
  if (player.x > FIELD.right - PLAYER.radius && Math.abs(player.y - midY) > FIELD.goalHalf) {
    player.x = FIELD.right - PLAYER.radius;
  }
  player.x = Math.max(minX, Math.min(maxX, player.x));
  player.y = Math.max(minY, Math.min(maxY, player.y));
  if (Math.hypot(player.vx, player.vy) > 30) {
    const speed = Math.hypot(player.vx, player.vy);
    player.fx = player.vx / speed;
    player.fy = player.vy / speed;
  }
  if (player.kickFlash > 0) player.kickFlash -= dt;
}

/** Push overlapping players apart so the pack never stacks on one spot. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}
