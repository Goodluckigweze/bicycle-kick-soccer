// players.js — the two teams: formations, chasing, marking, diving keepers,
// sprint stamina, and the bicycle-kick flip itself.
import { PITCH, GOAL } from './ball.js';

export const HOME = {
  name: 'SUNSET ROVERS',
  short: 'SUN',
  shirt: '#ffcf3d',
  trim: '#1c1c1c',
  shorts: '#1c4ed8',
  skin: ['#8d5a3b', '#c68e5e', '#5d3a22', '#e8b98a', '#7a4a2b'],
};
export const AWAY = {
  name: 'HARBOUR ATHLETIC',
  short: 'HAR',
  shirt: '#22d3ee',
  trim: '#083344',
  shorts: '#0f172a',
  skin: ['#c68e5e', '#5d3a22', '#e8b98a', '#8d5a3b', '#7a4a2b'],
};

const NAMES_HOME = ['Kofi', 'Ada', 'Tunde', 'Mara', 'Zeke'];
const NAMES_AWAY = ['Lars', 'Nia', 'Omar', 'Petra', 'Jules'];

export class Player {
  constructor(team, role, x, y, name, skin) {
    this.team = team; // 'home' | 'away'
    this.role = role; // 'GK' | 'DF' | 'FW'
    this.homeX = x;
    this.homeY = y;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.faceX = team === 'home' ? 1 : -1;
    this.faceY = 0;
    this.name = name;
    this.skin = skin;
    this.stamina = 100;
    this.sprinting = false;
    this.flip = 0; // bicycle-kick flip progress, 0 = not flipping, 1 = done
    this.flipDir = 1;
    this.dive = 0; // keeper dive progress
    this.diveDir = 0;
    this.controlled = false;
    this.flash = 0; // highlight timer after a touch
  }

  get speed() {
    const base = this.role === 'GK' ? 150 : 172;
    return this.sprinting && this.stamina > 0 ? base * 1.45 : base;
  }

  move(dx, dy, dt) {
    const len = Math.hypot(dx, dy);
    if (len > 0.01) {
      this.faceX = dx / len;
      this.faceY = dy / len;
      const s = this.speed;
      this.x += (dx / len) * s * dt;
      this.y += (dy / len) * s * dt;
      if (this.sprinting) this.stamina = Math.max(0, this.stamina - 26 * dt);
    }
    this.stamina = Math.min(100, this.stamina + (this.sprinting ? 0 : 14 * dt));
    this.clampToPitch();
  }

  clampToPitch() {
    const m = 14;
    this.x = Math.max(PITCH.x + m, Math.min(PITCH.x + PITCH.w - m, this.x));
    this.y = Math.max(PITCH.y + m, Math.min(PITCH.y + PITCH.h - m, this.y));
  }

  // The bicycle kick: the player leaves the ground and flips. While the
  // flip runs the player cannot move; the boot meets the ball at the top.
  startFlip(dir) {
    if (this.flip > 0) return false;
    this.flip = 0.0001;
    this.flipDir = dir;
    return true;
  }

  updateFlip(dt) {
    if (this.flip > 0) {
      this.flip += dt / 0.55;
      if (this.flip >= 1) this.flip = 0;
    }
  }

  updateDive(dt) {
    if (this.dive > 0) {
      this.dive += dt / 0.5;
      if (this.dive >= 1) this.dive = 0;
    }
  }

  distTo(x, y) {
    return Math.hypot(this.x - x, this.y - y);
  }
}

export function makeTeams() {
  const cy = PITCH.y + PITCH.h / 2;
  const home = [
    new Player('home', 'GK', PITCH.x + 26, cy, NAMES_HOME[0], HOME.skin[0]),
    new Player('home', 'DF', PITCH.x + 210, PITCH.y + 110, NAMES_HOME[1], HOME.skin[1]),
    new Player('home', 'DF', PITCH.x + 210, PITCH.y + PITCH.h - 110, NAMES_HOME[2], HOME.skin[2]),
    new Player('home', 'FW', PITCH.x + 400, PITCH.y + 150, NAMES_HOME[3], HOME.skin[3]),
    new Player('home', 'FW', PITCH.x + 400, PITCH.y + PITCH.h - 150, NAMES_HOME[4], HOME.skin[4]),
  ];
  const away = [
    new Player('away', 'GK', PITCH.x + PITCH.w - 26, cy, NAMES_AWAY[0], AWAY.skin[0]),
    new Player('away', 'DF', PITCH.x + PITCH.w - 210, PITCH.y + 110, NAMES_AWAY[1], AWAY.skin[1]),
    new Player('away', 'DF', PITCH.x + PITCH.w - 210, PITCH.y + PITCH.h - 110, NAMES_AWAY[2], AWAY.skin[2]),
    new Player('away', 'FW', PITCH.x + PITCH.w - 400, PITCH.y + 150, NAMES_AWAY[3], AWAY.skin[3]),
    new Player('away', 'FW', PITCH.x + PITCH.w - 400, PITCH.y + PITCH.h - 150, NAMES_AWAY[4], AWAY.skin[4]),
  ];
  return { home, away };
}

export function resetPositions(teams, kickoffTeam) {
  const fresh = makeTeams();
  for (let i = 0; i < 5; i++) {
    Object.assign(teams.home[i], fresh.home[i], { stamina: 100, flip: 0, dive: 0 });
    Object.assign(teams.away[i], fresh.away[i], { stamina: 100, flip: 0, dive: 0 });
  }
  // Kickoff: one forward stands on the ball.
  const taker = kickoffTeam === 'home' ? teams.home[4] : teams.away[4];
  taker.x = 480;
  taker.y = PITCH.y + PITCH.h / 2 - 18;
  return taker;
}

// ---- team AI: chase, support, mark, and the keeper's dive ----

function steerToward(p, tx, ty, dt, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return;
  p.sprinting = sprint && d > 90;
  p.move(dx / d, dy / d, dt);
}

export function runTeamAI(team, opponents, ball, dt, isHome, attackGoalX, controlled) {
  const myGoalX = isHome ? PITCH.x : PITCH.x + PITCH.w;
  for (const p of team) {
    if (p === controlled) continue;
    if (p === ball.owner) continue; // the dribbler is driven by the human or aiDecide
    p.updateFlip(dt);
    p.updateDive(dt);
    if (p.role === 'GK') {
      runKeeperAI(p, ball, dt, myGoalX);
      continue;
    }
    const ballLoose = !ball.owner;
    const myBall = ball.owner && ball.owner.team === (isHome ? 'home' : 'away');
    const dBall = p.distTo(ball.x, ball.y);
    if (ballLoose || !myBall) {
      // Nearest outfielder chases; the rest hold shape and mark up.
      const chasers = team.filter((q) => q.role !== 'GK');
      const nearest = chasers.reduce((a, b) => (a.distTo(ball.x, ball.y) < b.distTo(ball.x, ball.y) ? a : b));
      if (p === nearest) {
        steerToward(p, ball.x, ball.y, dt, true);
      } else {
        const mark = opponents.find((o) => o.role === 'FW') || opponents[0];
        const mx = (p.homeX + mark.x) / 2;
        const my = (p.homeY + mark.y) / 2;
        steerToward(p, mx, my, dt, false);
      }
    } else {
      // We have it: push up, offer a lane, stay goal-side of the ball.
      const push = isHome ? 120 : -120;
      const tx = Math.max(PITCH.x + 60, Math.min(PITCH.x + PITCH.w - 60, p.homeX + push * 0.4));
      const ty = p.homeY + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.25;
      steerToward(p, tx, ty, dt, false);
    }
    // Face the ball when idle-ish.
    if (Math.hypot(p.vx, p.vy) < 1) {
      p.faceX = ball.x >= p.x ? 1 : -1;
      p.faceY = 0;
    }
  }
}

function runKeeperAI(p, ball, dt, myGoalX) {
  const cy = PITCH.y + PITCH.h / 2;
  const dir = myGoalX < 480 ? 1 : -1;
  const guardX = myGoalX + dir * 18;
  // Track the ball's height line, but stay near the mouth.
  const ty = Math.max(cy - GOAL.half + 8, Math.min(cy + GOAL.half - 8, ball.y * 0.7 + cy * 0.3));
  steerToward(p, guardX, ty, dt, false);
  p.faceX = dir;
  p.faceY = 0;
}

// Keeper reaction to a shot: returns true when the dive gets there.
export function keeperDive(keeper, ball, saveChance) {
  if (Math.random() < saveChance) {
    keeper.dive = 0.0001;
    keeper.diveDir = ball.y > keeper.y ? 1 : -1;
    return true;
  }
  return false;
}

// ---- drawing ----

export function drawPlayer(ctx, p, teamKit, isControlled, showRing) {
  const flipAngle = p.flip > 0 ? p.flip * Math.PI * 2 * p.flipDir : 0;
  const lift = p.flip > 0 ? Math.sin(p.flip * Math.PI) * 26 : 0;
  const diveShift = p.dive > 0 ? Math.sin(p.dive * Math.PI) * 26 * p.diveDir : 0;
  const x = p.x;
  const y = p.y - lift + diveShift * 0.4;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 10, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (showRing && isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(x, p.y, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.save();
  ctx.translate(x, y);
  if (flipAngle !== 0) ctx.rotate(flipAngle);
  if (p.dive > 0) ctx.rotate(p.diveDir * 1.2);

  // Legs.
  ctx.strokeStyle = teamKit.shorts;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const step = p.flip > 0 ? 0 : Math.sin(performance.now() / 180 + p.x) * 3;
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(-4, 12 + step);
  ctx.moveTo(0, 2);
  ctx.lineTo(4, 12 - step);
  ctx.stroke();

  // Body (shirt).
  ctx.fillStyle = teamKit.shirt;
  ctx.strokeStyle = teamKit.trim;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-8, -8, 16, 13, 5);
  ctx.fill();
  ctx.stroke();
  // Shirt number stripe.
  ctx.fillStyle = teamKit.trim;
  ctx.fillRect(-2, -5, 4, 4);

  // Head.
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(0, -13, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Hair.
  ctx.fillStyle = '#1c1410';
  ctx.beginPath();
  ctx.arc(0, -15, 6.5, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Name tag + stamina for the controlled player.
  if (isControlled) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.font = 'bold 10px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name.toUpperCase(), x, p.y - 26);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 14, p.y - 23, 28, 3);
    ctx.fillStyle = p.stamina > 30 ? '#7CFC9A' : '#ffb020';
    ctx.fillRect(x - 14, p.y - 23, 28 * (p.stamina / 100), 3);
  }
}
