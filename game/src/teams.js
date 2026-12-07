// The two squads: who they are, where they stand at kick-off, and how they reset after a
// goal. A team attacks one goal; its formation spots are mirrored when it attacks left, so
// both squads are built from the same table.

import { FIELD, FORMATION, PLAYER_NAMES, TEAMS } from './config.js';

function pitchPoint(team, spot) {
  const x = team.attack === 1 ? spot.x : 1 - spot.x;
  return {
    x: FIELD.left + x * (FIELD.right - FIELD.left),
    y: FIELD.top + spot.y * (FIELD.bottom - FIELD.top),
  };
}

function makePlayer(team, index, random) {
  const spot = FORMATION[index];
  const home = pitchPoint(team, spot);
  return {
    team: team.id,
    index,
    role: spot.role,
    name: PLAYER_NAMES[team.id][index],
    number: index + 1,
    x: home.x,
    y: home.y,
    vx: 0,
    vy: 0,
    homeX: home.x,
    homeY: home.y,
    // Where the player is facing, as a unit vector; attackers look upfield.
    fx: team.attack,
    fy: 0,
    stamina: 100,
    sprinting: false,
    kickFlash: 0,
    skin: random.pick(team.skin),
  };
}

/** Build both squads fresh, in kick-off shape. */
export function createTeams(random) {
  return TEAMS.map((team) => ({
    ...team,
    players: FORMATION.map((_, index) => makePlayer(team, index, random)),
  }));
}

/** Put both squads back in kick-off shape; `kickedOff` is the team that just conceded. */
export function resetKickoff(teams, conceded) {
  for (const team of teams) {
    for (const player of team.players) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.fx = team.attack;
      player.fy = 0;
      player.stamina = 100;
      player.kickFlash = 0;
    }
  }
  // The team that conceded takes the kick-off: its forwards step up to the centre spot.
  const taker = teams[conceded];
  const midX = (FIELD.left + FIELD.right) / 2;
  const midY = (FIELD.top + FIELD.bottom) / 2;
  taker.players[3].x = midX - 26;
  taker.players[3].y = midY - 14;
  taker.players[4].x = midX - 26;
  taker.players[4].y = midY + 14;
  return taker.players[3];
}
