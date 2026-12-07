// Everything the eye sees: the pitch with its stripes and markings, the stands and the
// crowd, the two teams, the ball, and the scoreboard, the goal banner and the full-time
// panel. The game draws in a fixed 1280x720 space and scales to the window.

import { BALL, FIELD, GOAL_CELEBRATION, MATCH_SECONDS, PALETTE, PLAYER, TEAMS } from './config.js';

const SCREEN_TITLE = 'title';
const SCREEN_PLAY = 'play';
const SCREEN_PAUSED = 'paused';
const SCREEN_OVER = 'over';

export { SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER };

function fmtClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  // The drawing surface is the fixed logical pitch; CSS stretches it to the window.
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');
  let crowd = null;

  /** A fixed crowd: dots with a seat, a colour and a phase, so cheering looks alive. */
  function crowdDots(random) {
    if (crowd) return crowd;
    crowd = [];
    const rows = [
      { y0: 22, y1: 78 },
      { y0: 648, y1: 700 },
    ];
    const colours = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD, PALETTE.crowdB];
    for (const row of rows) {
      for (let x = 46; x < 1234; x += 15) {
        for (let y = row.y0; y < row.y1; y += 16) {
          crowd.push({
            x: x + ((x * 7 + y * 13) % 9) - 4,
            y: y + ((x * 3 + y * 5) % 7) - 3,
            colour: colours[(x + y) % colours.length],
            phase: ((x * 13 + y * 29) % 100) / 100,
          });
        }
      }
    }
    return crowd;
  }

  function drawStands(state, time) {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, FIELD.width, FIELD.top - 14);
    ctx.fillRect(0, FIELD.bottom + 14, FIELD.width, FIELD.height - FIELD.bottom - 14);
    // The advertising boards along the touchlines.
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(0, FIELD.top - 14, FIELD.width, 6);
    ctx.fillRect(0, FIELD.bottom + 8, FIELD.width, 6);
    const dots = crowdDots();
    const cheer = state.crowd;
    for (const dot of dots) {
      const bounce = cheer > 0 ? Math.abs(Math.sin(time * 9 + dot.phase * 12)) * 7 * cheer : 0;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 12;
    const w = (FIELD.right - FIELD.left) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(FIELD.left + i * w, FIELD.top, w + 1, FIELD.bottom - FIELD.top);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(FIELD.left, FIELD.top, FIELD.right - FIELD.left, FIELD.bottom - FIELD.top);
    // Halfway line and centre circle.
    const midX = (FIELD.left + FIELD.right) / 2;
    const midY = (FIELD.top + FIELD.bottom) / 2;
    ctx.beginPath();
    ctx.moveTo(midX, FIELD.top);
    ctx.lineTo(midX, FIELD.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(midX, midY, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(midX, midY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and corner arcs, both ends.
    for (const side of [-1, 1]) {
      const edge = side === -1 ? FIELD.left : FIELD.right;
      const dir = side === -1 ? 1 : -1;
      ctx.strokeRect(
        side === -1 ? edge : edge - 150,
        midY - 150,
        150,
        300,
      );
      ctx.strokeRect(
        side === -1 ? edge : edge - 62,
        midY - 82,
        62,
        164,
      );
      ctx.beginPath();
      ctx.arc(edge + dir * 96, midY, 5, 0, Math.PI * 2);
      ctx.fill();
      for (const cornerY of [FIELD.top, FIELD.bottom]) {
        ctx.beginPath();
        ctx.arc(edge, cornerY, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Goals: frames and netting outside the pitch.
    for (const side of [-1, 1]) {
      const edge = side === -1 ? FIELD.left : FIELD.right;
      const gx0 = side === -1 ? edge - FIELD.goalDepth : edge;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(gx0, midY - FIELD.goalHalf, FIELD.goalDepth, 5);
      ctx.fillRect(gx0, midY + FIELD.goalHalf - 5, FIELD.goalDepth, 5);
      ctx.fillRect(side === -1 ? gx0 : gx0 + FIELD.goalDepth - 5, midY - FIELD.goalHalf, 5, FIELD.goalHalf * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        const y = midY - FIELD.goalHalf + (i * FIELD.goalHalf * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(gx0, y);
        ctx.lineTo(gx0 + FIELD.goalDepth, y);
        ctx.stroke();
      }
    }
  }

  function drawPlayer(player, team, isControlled, time) {
    const bob = player.sprinting ? Math.sin(time * 18 + player.index) * 1.5 : 0;
    // Shadow.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + PLAYER.radius - 2, PLAYER.radius, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Ring under the human's player, and a marker over the ball carrier.
    if (isControlled) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 6 + Math.sin(time * 4) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body: shirt circle, head, shorts hint and a facing tick.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob * 0.3, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = player.skin;
    ctx.beginPath();
    ctx.arc(player.x + player.fx * 3, player.y - 3 + bob * 0.3, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20242c';
    ctx.beginPath();
    ctx.arc(player.x + player.fx * 5, player.y - 5 + bob * 0.3, 6.5, Math.PI, Math.PI * 2);
    ctx.fill();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 5 + bob * 0.3);
    // Kick flash.
    if (player.kickFlash > 0) {
      ctx.strokeStyle = `rgba(242,201,76,${player.kickFlash * 3})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Stamina bar under the controlled player.
    if (isControlled) {
      const w = 44;
      const x = player.x - w / 2;
      const y = player.y + PLAYER.radius + 9;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      roundRect(ctx, x - 1, y - 1, w + 2, 7, 3);
      ctx.fill();
      ctx.fillStyle = player.stamina < PLAYER.tiredAt ? '#e8483f' : '#7fd08a';
      roundRect(ctx, x, y, (w * player.stamina) / 100, 5, 2);
      ctx.fill();
    }
  }

  function drawBall(ball) {
    const lift = ball.lift;
    const scale = 1 + lift / 260;
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x + 3, ball.y + BALL.radius - 1, BALL.radius, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, BALL.radius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20242c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Patches that turn with the ball, so it reads at speed.
    ctx.fillStyle = PALETTE.ballPatch;
    const a = ball.spin;
    for (let i = 0; i < 3; i += 1) {
      const ang = a + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(ang) * 4.5 * scale, ball.y - lift + Math.sin(ang) * 4.5 * scale, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawScoreboard(state) {
    const w = 460;
    const h = 52;
    const x = (FIELD.width - w) / 2;
    const y = 6;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(TEAMS[0].short, x + 118, y + h / 2);
    ctx.textAlign = 'left';
    ctx.fillText(TEAMS[1].short, x + w - 118, y + h / 2);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, x + w / 2, y + h / 2 + 1);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(fmtClock(state.clock), x + w / 2, y + h - 12);
    // Team colour chips.
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillRect(x + 14, y + h / 2 - 8, 16, 16);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillRect(x + w - 30, y + h / 2 - 8, 16, 16);
  }

  function drawHint(state) {
    ctx.fillStyle = 'rgba(16,20,26,0.72)';
    roundRect(ctx, 14, FIELD.height - 34, 780, 24, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const gold = state.controlled;
    ctx.fillText(
      `WASD move · Shift sprint · Space tap pass, hold to shoot · Click aims a kick · Tab switch · ${gold ? `You: ${gold.name}` : ''}`,
      24,
      FIELD.height - 22,
    );
  }

  function drawCharge(state) {
    if (state.charge === null) return;
    const ratio = state.charge / 0.55;
    const w = 220;
    const x = (FIELD.width - w) / 2;
    const y = FIELD.height - 96;
    ctx.fillStyle = 'rgba(16,20,26,0.8)';
    roundRect(ctx, x - 10, y - 10, w + 20, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#39434f';
    roundRect(ctx, x, y, w, 10, 5);
    ctx.fill();
    ctx.fillStyle = ratio > 0.6 ? '#e8483f' : PALETTE.gold;
    roundRect(ctx, x, y, w * ratio, 10, 5);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ratio > 0.6 ? 'SHOT!' : 'Charging…', FIELD.width / 2, y + 24);
  }

  function drawGoalBanner(state, time) {
    if (state.phase !== 'goal') return;
    const progress = Math.min(1, state.phaseTime / 0.5);
    const pop = 1 + (1 - progress) * 0.3;
    ctx.save();
    ctx.translate(FIELD.width / 2, 300);
    ctx.scale(pop, pop);
    ctx.globalAlpha = Math.min(1, state.phaseTime * 3);
    ctx.fillStyle = 'rgba(16,20,26,0.72)';
    roundRect(ctx, -260, -58, 520, 116, 16);
    ctx.fill();
    ctx.fillStyle = PALETTE.banner;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 0, -8);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[state.scorer].name}  ${state.score[0]} – ${state.score[1]}`, 0, 34);
    ctx.restore();
  }

  function drawCentrePanel(title, lines, accent) {
    ctx.fillStyle = 'rgba(10,13,18,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 640;
    const h = 330;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent;
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText(title, FIELD.width / 2, y + 62);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '19px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2, y + 128 + i * 34);
    });
  }

  function drawWorld(state, time) {
    drawStands(state, time);
    drawPitch();
    // Players sorted by y so nearer ones draw over farther ones.
    const all = [
      ...state.teams[0].players.map((p) => ({ p, t: state.teams[0] })),
      ...state.teams[1].players.map((p) => ({ p, t: state.teams[1] })),
    ].sort((a, b) => a.p.y - b.p.y);
    for (const { p, t } of all) {
      drawPlayer(p, t, p === state.controlled, time);
    }
    drawBall(state.ball);
  }

  return {
    draw(state, screen, best, time) {
      ctx.clearRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = '#10141a';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      if (screen === SCREEN_TITLE) {
        drawWorld(state, time);
        drawScoreboard(state);
        drawCentrePanel('SUNSET STRIKERS', [
          'Ember FC vs Harbor Rovers — a 5-a-side sunset derby.',
          'You play the gold-ringed striker. Shape the move, then finish it.',
          'WASD / arrows to move · Space tap to pass, hold to shoot · Click aims a kick',
          'First whistle in two minutes of football. Press Space or click to kick off.',
        ], PALETTE.gold);
      } else if (screen === SCREEN_PLAY) {
        drawWorld(state, time);
        drawScoreboard(state);
        drawHint(state);
        drawCharge(state);
        drawGoalBanner(state, time);
        if (state.messageTime > 0 && state.phase !== 'goal') {
          ctx.fillStyle = PALETTE.text;
          ctx.font = 'bold 22px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.globalAlpha = Math.min(1, state.messageTime);
          ctx.fillText(state.message, FIELD.width / 2, 130);
          ctx.globalAlpha = 1;
        }
      } else if (screen === SCREEN_PAUSED) {
        drawWorld(state, time);
        drawScoreboard(state);
        drawCentrePanel('PAUSED', [
          `${TEAMS[0].short} ${state.score[0]} – ${state.score[1]} ${TEAMS[1].short} · ${fmtClock(state.clock)} left`,
          'Press P or Space to carry on.',
        ], PALETTE.text);
      } else {
        drawWorld(state, time);
        drawScoreboard(state);
        const home = state.score[0];
        const away = state.score[1];
        const result = home > away ? 'EMBER FC WIN THE DERBY!' : away > home ? 'HARBOR ROVERS WIN THE DERBY!' : 'A DERBY DRAW UNDER THE LIGHTS';
        drawCentrePanel('FULL TIME', [
          result,
          `${TEAMS[0].name} ${home} – ${away} ${TEAMS[1].name}`,
          best > 0 ? `Best winning margin this browser: ${best}` : 'No derby won yet on this browser.',
          'Press R or Space for a rematch.',
        ], home === away ? PALETTE.text : PALETTE.gold);
      }
    },
    /** Rebuild the crowd (a new seeded match gets a new crowd). */
    resetCrowd() {
      crowd = null;
    },
  };
}
