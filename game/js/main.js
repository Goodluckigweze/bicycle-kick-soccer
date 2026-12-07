// main.js — Bicycle Kick: the match itself. State machine, shooting, passing,
// crossing, the bicycle kick with its timing window, AI control and scenes.
import { keys, mouse, wasPressed, moveVector, initInput } from './input.js';
import { Ball, PITCH, GOAL, drawBall, keeperSaveChance } from './ball.js';
import { makeTeams, resetPositions, runTeamAI, keeperDive, drawPlayer, HOME, AWAY } from './players.js';
import { drawPitch, drawGoals, makeCrowd } from './pitch.js';
import { drawScoreboard, drawTimingRing, drawBanner, drawMenu, drawFullTime, drawPauseHint, fmtClock } from './ui.js';
import {
  unlockAudio, startCrowdBed, toggleMute, isMuted,
  playKick, playPass, playWhistle, playBicycle, playGoalCheer, playSave, playClick,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
initInput(canvas);

const params = new URLSearchParams(location.search);
const MATCH_SECONDS = params.has('quick') ? 30 : 120;
const AUTOPLAY = params.has('autoplay');

const game = {
  state: 'menu', // menu | play | goal | fulltime
  score: { home: 0, away: 0 },
  clock: MATCH_SECONDS,
  flair: 0,
  excitement: 0,
  teams: makeTeams(),
  ball: new Ball(),
  crowd: makeCrowd(),
  controlled: null,
  charge: 0,
  charging: false,
  goalTimer: 0,
  goalScorer: null,
  banner: null,
  bannerTimer: 0,
  lane: null,
  stats: { shots: 0, bicycles: 0, perfect: 0, passes: 0, saves: 0, scorers: {} },
  lastStealAt: 0,
  aiThinkAt: 0,
  time: 0,
  best: null,
};
try {
  game.best = localStorage.getItem('bicycle-kick-best');
} catch (e) {
  game.best = null;
}

const HOME_GOAL_X = PITCH.x + PITCH.w; // home attacks right
const AWAY_GOAL_X = PITCH.x;

function teamOf(p) {
  return p.team;
}
function allPlayers() {
  return [...game.teams.home, ...game.teams.away];
}
function goalCenterX(team) {
  return team === 'home' ? HOME_GOAL_X : AWAY_GOAL_X;
}
function goalCenterY() {
  return PITCH.y + PITCH.h / 2;
}

function setBanner(text, sub, color, seconds) {
  game.banner = { text, sub, color };
  game.bannerTimer = seconds;
}

function pickControlled() {
  const ball = game.ball;
  const outfield = game.teams.home.filter((p) => p.role !== 'GK');
  let best = outfield[0];
  let bestD = Infinity;
  for (const p of outfield) {
    const d = ball.owner === p ? 0 : p.distTo(ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (game.controlled !== best) {
    if (game.controlled) game.controlled.controlled = false;
    game.controlled = best;
    best.controlled = true;
  }
}

// ---- actions: pass, cross, shoot, bicycle kick ----

function bestPassTarget(passer) {
  const mates = (passer.team === 'home' ? game.teams.home : game.teams.away)
    .filter((p) => p !== passer && p.role !== 'GK');
  const dirX = mouse.x > 0 && mouse.clicked ? mouse.clickX - passer.x : passer.faceX;
  const dirY = mouse.x > 0 && mouse.clicked ? mouse.clickY - passer.y : passer.faceY;
  const dl = Math.hypot(dirX, dirY) || 1;
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - passer.x;
    const dy = m.y - passer.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx * dirX + dy * dirY) / (d * dl);
    const forward = passer.team === 'home' ? dx : -dx;
    const score = align * 2 + forward / 500 - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function passBall(passer, towardX, towardY) {
  let target;
  if (towardX !== undefined) {
    // A click pass goes to the teammate nearest the clicked spot.
    const mates = (passer.team === 'home' ? game.teams.home : game.teams.away)
      .filter((p) => p !== passer && p.role !== 'GK');
    target = mates.reduce((a, p) => (p.distTo(towardX, towardY) < a.distTo(towardX, towardY) ? p : a), mates[0]);
  } else {
    target = bestPassTarget(passer);
  }
  if (!target) return;
  const tx = towardX !== undefined ? towardX : target.x + target.vx * 0.25;
  const ty = towardY !== undefined ? towardY : target.y + target.vy * 0.25;
  const dx = tx - game.ball.x;
  const dy = ty - game.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(560, 300 + d * 0.55);
  game.ball.kick((dx / d) * speed, (dy / d) * speed, 0, passer.team);
  game.ball.passTarget = target;
  game.lane = { x1: passer.x, y1: passer.y, x2: tx, y2: ty, t: 0.6 };
  playPass();
  if (passer.team === 'home') game.stats.passes++;
  passer.flash = 1;
}

function crossBall(passer) {
  const gx = goalCenterX(passer.team);
  const cy = goalCenterY();
  // Land it on the penalty spot, slightly toward the near post.
  const tx = gx + (passer.team === 'home' ? -95 : 95);
  const ty = cy + (Math.random() < 0.5 ? -42 : 42);
  const dx = tx - game.ball.x;
  const dy = ty - game.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const flight = 0.95;
  game.ball.kick((dx / d) * (d / flight) * 0.92, (dy / d) * (d / flight) * 0.92, 300, passer.team);
  game.lane = { x1: passer.x, y1: passer.y, x2: tx, y2: ty, t: 0.9, cross: true };
  playPass();
  if (passer.team === 'home') game.stats.passes++;
  setBanner('CROSS IN!', 'meet it in the air — SPACE for the bicycle kick', '#7CFC9A', 1.2);
}

function inCrossingZone(p) {
  const attacking = p.team === 'home' ? p.x > PITCH.x + PITCH.w * 0.68 : p.x < PITCH.x + PITCH.w * 0.32;
  const wide = p.y < PITCH.y + 110 || p.y > PITCH.y + PITCH.h - 110;
  return attacking && wide;
}

function shootBall(shooter, power, bicycle, timing) {
  const gx = goalCenterX(shooter.team);
  const cy = goalCenterY();
  // Aim at a corner: the further from the keeper, the better the angle.
  const cornerY = cy + (game.ball.y < cy ? -52 : 52) * (0.6 + Math.random() * 0.4);
  const dx = gx - game.ball.x;
  const dy = cornerY - game.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = bicycle ? 560 + power * 320 : 380 + power * 340;
  const vz = bicycle ? 150 + power * 130 : power * 150;
  game.ball.kick((dx / d) * speed, (dy / d) * speed, vz, shooter.team);
  game.ball.shot = { bicycle, timing, power, team: shooter.team };
  game.ball.lastShot = { scorer: shooter.name, team: shooter.team };
  if (shooter.team === 'home') {
    game.stats.shots++;
    if (bicycle) game.stats.bicycles++;
    if (timing === 'perfect') game.stats.perfect++;
  }
  if (bicycle) {
    playBicycle();
    game.flair = Math.min(100, game.flair + 25);
    setBanner(
      timing === 'perfect' ? 'BICYCLE KICK — PERFECT!' : 'BICYCLE KICK!',
      timing === 'perfect' ? 'unstoppable. the keeper had no chance.' : 'an overhead finish!',
      timing === 'perfect' ? '#ffd700' : '#ff8c42',
      1.4,
    );
  } else {
    playKick(power);
    game.flair = Math.min(100, game.flair + 4);
  }
  shooter.flash = 1;
}

// The bicycle-kick window: ball high, falling, close to the player.
function bicycleWindow(p) {
  const b = game.ball;
  if (b.owner || p.flip > 0) return null;
  const d = p.distTo(b.x, b.y);
  if (d > 46 || b.z < 10 || b.z > 78) return null;
  // Timing: best when the ball is falling through 30 high.
  const timing01 = Math.max(0, 1 - Math.abs(b.z - 30) / 42);
  return { timing01, descending: b.vz < 0 };
}

function tryBicycleKick(p) {
  const win = bicycleWindow(p);
  if (!win) return false;
  const timing = win.timing01 > 0.88 ? 'perfect' : win.timing01 > 0.55 ? 'good' : 'early';
  const power = game.flair >= 100 ? 1.35 : 0.7 + win.timing01 * 0.5;
  p.startFlip(p.faceX >= 0 ? 1 : -1);
  shootBall(p, power, true, timing);
  if (game.flair >= 100) game.flair = 0;
  return true;
}

// Any AI outfielder near a falling ball may go for the overhead, not just
// the dribbler: this is how bicycle kicks happen in a real match.
function aiBicycleAttempts(dt) {
  for (const p of allPlayers()) {
    if (p.role === 'GK' || p === game.ball.owner) continue;
    if (!AUTOPLAY && p === game.controlled) continue;
    if (bicycleWindow(p) && Math.random() < dt * 6) tryBicycleKick(p);
  }
}

// ---- goals, restarts, full time ----

function onGoal(team) {
  game.score[team]++;
  const lastShot = game.ball.lastShot;
  const scorer = lastShot && lastShot.team === team ? lastShot.scorer : null;
  if (scorer) {
    game.stats.scorers[scorer] = (game.stats.scorers[scorer] || 0) + 1;
    game.goalScorer = scorer;
  }
  game.flair = Math.min(100, game.flair + 10);
  game.excitement = 1;
  playGoalCheer();
  setBanner('GOAL!', `${team === 'home' ? HOME.name : AWAY.name} score — ${game.score.home} - ${game.score.away}`, '#ffd700', 2.2);
  game.state = 'goal';
  game.goalTimer = 2.4;
  game.goalTeam = team;
}

function onOut(side) {
  // Behind the line outside the mouth: a goal kick for the defending team.
  const defending = side === 'left' ? 'away' : 'home';
  const team = defending === 'home' ? game.teams.home : game.teams.away;
  const taker = team.find((p) => p.role === 'DF');
  game.ball.reset(goalCenterX(defending) + (defending === 'home' ? -120 : 120), goalCenterY() + 60);
  game.ball.owner = taker;
  taker.x = game.ball.x - 16;
  taker.y = game.ball.y;
  setBanner('GOAL KICK', `${defending === 'home' ? HOME.name : AWAY.name} restart from the back`, '#9fc3ab', 1.2);
}

function kickoff(concedingTeam) {
  const taker = resetPositions(game.teams, concedingTeam);
  game.ball.reset(480, goalCenterY());
  game.ball.owner = taker;
  game.state = 'play';
  pickControlled();
}

function endMatch() {
  game.state = 'fulltime';
  playWhistle(true);
  const s = game.score;
  const result = `${HOME.short} ${s.home}-${s.away} ${AWAY.short}`;
  try {
    const prev = localStorage.getItem('bicycle-kick-best');
    if (!prev || s.home > parseInt(prev.split('-')[0], 10)) {
      localStorage.setItem('bicycle-kick-best', `${s.home}-${s.away}`);
      game.best = `${s.home}-${s.away}`;
    }
  } catch (e) {
    /* storage unavailable; the result still shows */
  }
  void result;
}

function topScorer() {
  let best = null;
  let goals = 0;
  for (const [name, g] of Object.entries(game.stats.scorers)) {
    if (g > goals) {
      goals = g;
      best = name;
    }
  }
  return best ? `${best} (${goals})` : 'no scorer yet';
}

// ---- human control ----

function humanControl(dt) {
  const p = game.controlled;
  if (!p) return;
  const mv = moveVector();
  p.sprinting = !!keys.sprint && (mv.x !== 0 || mv.y !== 0);
  if (p.flip === 0) {
    const scale = game.ball.owner === p ? 0.88 : 1;
    p.move(mv.x * scale, mv.y * scale, dt);
  }

  // Mouse click: pass toward the clicked spot.
  if (mouse.clicked) {
    mouse.clicked = false;
    if (game.ball.owner === p) {
      if (inCrossingZone(p)) crossBall(p);
      else passBall(p, mouse.clickX, mouse.clickY);
    }
  }

  // X: pass, or cross from the wing.
  if (wasPressed('pass') && game.ball.owner === p) {
    if (inCrossingZone(p)) crossBall(p);
    else passBall(p);
  }

  // SPACE: bicycle kick under a high ball, else charge a shot.
  if (wasPressed('shoot')) {
    if (game.ball.owner === p) {
      game.charging = true;
      game.charge = 0;
    } else if (bicycleWindow(p)) {
      tryBicycleKick(p);
    }
  }
  if (game.charging) {
    if (keys.shoot && game.ball.owner === p) {
      game.charge = Math.min(1, game.charge + dt / 0.6);
    } else {
      game.charging = false;
      if (game.ball.owner === p) shootBall(p, 0.25 + game.charge * 0.75, false, null);
      game.charge = 0;
    }
  }
}

function opponentsNearest(p) {
  const foes = p.team === 'home' ? game.teams.away : game.teams.home;
  return Math.min(...foes.map((q) => q.distTo(p.x, p.y)));
}

// ---- simple AI decisions with the ball ----

function aiDecide(p, dt) {
  const b = game.ball;
  if (b.owner !== p) return;
  // Near a high ball? Go for the overhead.
  if (bicycleWindow(p) && Math.random() < dt * 6) {
    tryBicycleKick(p);
    return;
  }
    const gx = goalCenterX(p.team);
    const distGoal = Math.hypot(gx - p.x, goalCenterY() - p.y);
    if (distGoal < 220 && Math.random() < dt * 0.55) {
      shootBall(p, 0.55 + Math.random() * 0.4, false, null);
      return;
    }
    if (inCrossingZone(p) && Math.random() < dt * 0.7) {
      crossBall(p);
      return;
    }
    // Under pressure, move the ball on instead of dribbling into a tackle.
    const nearestOpp = opponentsNearest(p);
    const passRate = nearestOpp < 55 ? 2.6 : 0.7;
    if (Math.random() < dt * passRate) {
      passBall(p);
      return;
    }
  // Dribble toward goal.
  const dx = gx - p.x;
  const dy = goalCenterY() - p.y;
  const d = Math.hypot(dx, dy) || 1;
  p.sprinting = distGoal > 200;
  p.move((dx / d) * 0.9, (dy / d) * 0.9, dt);
}

// ---- possession, steals, keeper saves ----

function updatePossession(dt) {
  const b = game.ball;
  const now = game.time;
  if (!b.owner && b.z < 20 && Math.hypot(b.vx, b.vy) < 430) {
    // Nearest player gathers a loose ball.
    let best = null;
    let bestD = 17;
    for (const p of allPlayers()) {
      if (p.role === 'GK') continue;
      const d = p.distTo(b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      b.owner = best;
      b.lastTouch = best.team;
      best.flash = 1;
      game.lastGainAt = now; // a fresh touch cannot be tackled away instantly
      // A completed pass feeds the flair meter.
      if (b.passTarget === best) {
        game.flair = Math.min(100, game.flair + 6);
        b.passTarget = null;
      }
      return;
    }
    // The keeper smothers a slow ball and plays it out.
    for (const p of allPlayers()) {
      if (p.role !== 'GK') continue;
      if (p.distTo(b.x, b.y) < 20) {
        const mates = (p.team === 'home' ? game.teams.home : game.teams.away).filter((q) => q.role === 'DF');
        const mate = mates[0];
        b.kick((mate.x - b.x) * 1.6, (mate.y - b.y) * 1.6, 0, p.team);
        playPass();
        return;
      }
    }
  }
  // Tackles: an opponent touching the dribbler wins the ball, but never in
  // the first beat after a fresh touch.
  if (b.owner && now - game.lastStealAt > 0.5 && now - (game.lastGainAt || 0) > 0.8) {
    for (const p of allPlayers()) {
      if (p.team === b.owner.team || p.role === 'GK') continue;
      if (p.distTo(b.x, b.y) < 14 && Math.random() < dt * 1.6) {
        b.owner = p;
        b.lastTouch = p.team;
        p.flash = 1;
        game.lastStealAt = now;
        game.lastGainAt = now;
        playKick(0.3);
        break;
      }
    }
  }
}

function updateKeeperSaves() {
  const b = game.ball;
  if (!b.shot) return;
  const defendingTeam = b.shot.team === 'home' ? 'away' : 'home';
  const keeper = (defendingTeam === 'home' ? game.teams.home : game.teams.away)[0];
  // The goal under attack is the shooting team's target, not the keeper's own.
  const gx = goalCenterX(b.shot.team);
  const approaching = b.shot.team === 'home' ? b.vx > 0 : b.vx < 0;
  if (approaching && Math.abs(b.x - gx) < 60 && Math.abs(b.y - keeper.y) < 70) {
    const chance = keeperSaveChance(b.shot.power, b.shot.bicycle, b.shot.timing);
    const saved = keeperDive(keeper, b, chance);
    if (saved) {
      // A real parry: the ball clears the area instead of dropping at the
      // striker's feet for a tap-in.
      b.vx = -b.vx * 0.6;
      b.vy = (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 180);
      b.vz = 160;
      b.shot = null;
      game.stats.saves++;
      playSave();
      setBanner('SAVED!', 'the keeper gets a hand to it', '#22d3ee', 1.1);
    } else {
      b.shot = null; // beaten: the ball is going in
    }
  }
}

// ---- scenes for honest screenshots: real renders of real game states ----

function applyScene(name) {
  game.state = 'play';
  const cy = goalCenterY();
  if (name === 'cover') {
    // Mid-bicycle-kick: the controlled forward is upside down, the ball is
    // high on its arc toward goal, the banner is up, score 1-0 at 01:12.
    game.score = { home: 1, away: 0 };
    game.clock = 72;
    game.flair = 64;
    game.excitement = 0.7;
    const fw = game.teams.home[3];
    fw.x = 520;
    fw.y = 430;
    fw.flip = 0.45;
    fw.flipDir = 1;
    fw.faceX = 1;
    game.controlled = fw;
    fw.controlled = true;
    game.ball.x = 545;
    game.ball.y = 425;
    game.ball.z = 52;
    game.ball.vx = 520;
    game.ball.vy = -40;
    game.ball.vz = -70;
    game.ball.shot = { bicycle: true, timing: 'perfect', power: 1.1, team: 'home' };
    game.teams.away[0].x = PITCH.x + PITCH.w - 26;
    game.teams.away[0].y = cy - 30;
    game.teams.away[0].dive = 0.4;
    game.teams.away[0].diveDir = -1;
    setBanner('BICYCLE KICK — PERFECT!', 'unstoppable. the keeper had no chance.', '#ffd700', 999);
  } else if (name === 'play') {
    game.score = { home: 0, away: 0 };
    game.clock = 107;
    game.flair = 18;
    const fw = game.teams.home[3];
    fw.x = 520;
    fw.y = cy + 20;
    game.ball.owner = null;
    game.ball.x = fw.x + 20;
    game.ball.y = fw.y;
    game.ball.z = 34;
    game.ball.vz = -60;
    game.controlled = fw;
    fw.controlled = true;
  } else if (name === 'goal') {
    // A goal just went in: ball in the net, crowd jumping, 2-1 at 00:13.
    game.state = 'goal';
    game.score = { home: 2, away: 1 };
    game.clock = 13;
    game.flair = 82;
    game.excitement = 1;
    game.ball.x = PITCH.x + PITCH.w + 14;
    game.ball.y = cy + 12;
    game.ball.z = 0;
    game.ball.owner = null;
    game.teams.home[3].x = 780;
    game.teams.home[3].y = cy - 40;
    game.teams.away[0].x = PITCH.x + PITCH.w - 26;
    game.teams.away[0].y = cy + 44;
    game.teams.away[0].dive = 0.8;
    game.teams.away[0].diveDir = 1;
    setBanner('GOAL!', 'Sunset Rovers score — 2 - 1', '#ffd700', 999);
  } else if (name === 'fulltime') {
    game.state = 'fulltime';
    game.score = { home: 3, away: 2 };
    game.clock = 0;
    game.stats = { shots: 14, bicycles: 5, perfect: 2, passes: 31, saves: 4, scorers: { Mara: 2, Kofi: 1 } };
  }
}

// ---- update ----

function update(dt) {
  game.time += dt;
  game.excitement = Math.max(0, game.excitement - dt * 0.25);
  if (game.bannerTimer > 0) game.bannerTimer -= dt;
  if (game.lane) {
    game.lane.t -= dt;
    if (game.lane.t <= 0) game.lane = null;
  }
  for (const p of allPlayers()) {
    p.flash = Math.max(0, p.flash - dt * 2);
    p.updateFlip(dt);
    p.updateDive(dt);
  }

  if (game.state === 'menu') {
    if (wasPressed('start') || mouse.clicked) {
      mouse.clicked = false;
      startMatch();
    }
    return;
  }
  if (game.state === 'fulltime') {
    if (wasPressed('restart')) startMatch();
    return;
  }
  if (game.state === 'goal') {
    game.goalTimer -= dt;
    game.ball.update(dt, () => {}, () => {});
    if (game.goalTimer <= 0) kickoff(game.goalTeam === 'home' ? 'away' : 'home');
    return;
  }

  // Play.
  game.clock -= dt;
  if (game.clock <= 0) {
    game.clock = 0;
    endMatch();
    return;
  }

  pickControlled();
  if (AUTOPLAY) {
    // The demo driver plays both sides so a full match runs itself.
    if (game.ball.owner && game.ball.owner.team === 'home') aiDecide(game.ball.owner, dt);
  } else {
    humanControl(dt);
  }
  // AI for the away team always; for the home team everyone but the
  // controlled player (or everyone, under autoplay).
  runTeamAI(game.teams.away, game.teams.home, game.ball, dt, false, HOME_GOAL_X, null);
  runTeamAI(game.teams.home, game.teams.away, game.ball, dt, true, AWAY_GOAL_X, AUTOPLAY ? null : game.controlled);
  if (AUTOPLAY && game.ball.owner && game.ball.owner.team === 'away') aiDecide(game.ball.owner, dt);
  if (!AUTOPLAY && game.ball.owner && game.ball.owner.team === 'away') aiDecide(game.ball.owner, dt);

  updatePossession(dt);
  updateKeeperSaves();
  aiBicycleAttempts(dt);
  game.ball.update(dt, onGoal, onOut);
  if (wasPressed('mute')) toggleMute();
}

function startMatch() {
  game.teams = makeTeams();
  game.ball = new Ball();
  game.score = { home: 0, away: 0 };
  game.clock = MATCH_SECONDS;
  game.flair = 0;
  game.excitement = 0;
  game.stats = { shots: 0, bicycles: 0, perfect: 0, passes: 0, saves: 0, scorers: {} };
  game.banner = null;
  game.bannerTimer = 0;
  game.lane = null;
  game.charge = 0;
  game.charging = false;
  game.lastStealAt = 0;
  game.lastGainAt = game.time;
  const taker = resetPositions(game.teams, 'home');
  game.ball.reset(480, goalCenterY());
  game.ball.owner = taker;
  game.state = 'play';
  playWhistle(false);
  playClick();
  unlockAudio();
  startCrowdBed();
  pickControlled();
}

// ---- draw ----

function draw() {
  drawPitch(ctx, game.time, game.crowd, game.excitement);
  drawGoals(ctx);

  // Pass lane, fading.
  if (game.lane && game.state === 'play') {
    ctx.save();
    ctx.globalAlpha = Math.min(0.9, game.lane.t);
    ctx.strokeStyle = game.lane.cross ? '#ffd700' : '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(game.lane.x1, game.lane.y1);
    ctx.lineTo(game.lane.x2, game.lane.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (game.lane.cross) {
      ctx.fillStyle = '#ffd700';
      ctx.beginPath();
      ctx.arc(game.lane.x2, game.lane.y2, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Players, sorted so lower ones draw over higher ones.
  const players = allPlayers().slice().sort((a, b) => a.y - b.y);
  for (const p of players) {
    const kit = p.team === 'home' ? HOME : AWAY;
    drawPlayer(ctx, p, kit, p === game.controlled && game.state === 'play', true);
  }
  drawBall(ctx, game.ball);

  // Bicycle-kick timing ring over the controlled player.
  if (game.state === 'play' && game.controlled) {
    const win = bicycleWindow(game.controlled);
    if (win) drawTimingRing(ctx, game.ball.x, game.ball.y - game.ball.z - 6, win.timing01);
    // Charge bar while winding up a shot.
    if (game.charging && game.ball.owner === game.controlled) {
      const p = game.controlled;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - 26, p.y - 44, 52, 7);
      ctx.fillStyle = game.charge > 0.8 ? '#ff5a5a' : '#ffd700';
      ctx.fillRect(p.x - 26, p.y - 44, 52 * game.charge, 7);
    }
  }

  drawScoreboard(ctx, game.score, game.clock, game.flair, isMuted());

  if (game.banner && game.bannerTimer > 0) {
    drawBanner(ctx, game.banner.text, game.banner.sub, game.banner.color, game.banner.text.length < 14);
  }
  if (game.state === 'play' && !scene) drawPauseHint(ctx);
  if (game.state === 'menu') drawMenu(ctx, game.best);
  if (game.state === 'fulltime') {
    drawFullTime(ctx, game.score, { ...game.stats, topScorer: topScorer() });
  }
}

// ---- boot ----

canvas.addEventListener('mousedown', () => {
  unlockAudio();
  startCrowdBed();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (scene) {
    // A staged scene is a frozen, honest render of a real game state:
    // the clock still shimmers the crowd, but no play advances.
    game.time += dt;
  } else {
    update(dt);
  }
  draw();
  requestAnimationFrame(frame);
}

const scene = params.get('scene');
if (scene) {
  applyScene(scene);
} else if (AUTOPLAY) {
  startMatch();
}
requestAnimationFrame(frame);

// Test hook: the playtest reads the live match state from here.
window.__game = game;
