// ball.js — the ball: ground physics, height for crosses and shots, goals, restarts.
import { playGoalCheer, playKick, playSave } from './audio.js';

export const PITCH = { x: 40, y: 92, w: 880, h: 448 };
export const GOAL = { half: 70, depth: 26 };

export class Ball {
  constructor() {
    this.reset(480, 316);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.z = 0; // height above the pitch; crosses and shots live here
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.spin = 0;
    this.lastTouch = null; // 'home' | 'away'
    this.owner = null;
    this.trail = [];
  }

  get airborne() {
    return this.z > 14;
  }

  kick(vx, vy, vz, team) {
    this.vx = vx;
    this.vy = vy;
    this.vz = vz;
    this.owner = null;
    this.lastTouch = team;
  }

  update(dt, onGoal, onOut) {
    if (this.owner) {
      // Glued to the dribbler's boot, a step ahead of them.
      const p = this.owner;
      const fx = p.faceX;
      const fy = p.faceY;
      this.x = p.x + fx * 16;
      this.y = p.y + fy * 16;
      this.z = 0;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    if (this.z > 0) this.vz -= 520 * dt; // gravity on high balls
    if (this.z <= 0) {
      this.z = 0;
      this.vz = 0;
    }
    // Ground friction; high balls keep more of their pace.
    const drag = this.z > 0 ? 0.35 : 1.7;
    const f = Math.max(0, 1 - drag * dt);
    this.vx *= f;
    this.vy *= f;
    if (Math.abs(this.vx) < 4) this.vx = 0;
    if (Math.abs(this.vy) < 4) this.vy = 0;
    this.spin += Math.hypot(this.vx, this.vy) * dt * 0.02;

    this.trail.push({ x: this.x, y: this.y, z: this.z });
    if (this.trail.length > 14) this.trail.shift();

    const cy = PITCH.y + PITCH.h / 2;
    const inMouth = Math.abs(this.y - cy) < GOAL.half;

    // Goal mouths: left is away's goal (home attacks right), right is home's goal.
    if (this.x < PITCH.x - 4 && inMouth && this.z < 46) {
      onGoal('away');
      return;
    }
    if (this.x > PITCH.x + PITCH.w + 4 && inMouth && this.z < 46) {
      onGoal('home');
      return;
    }
    // Behind the goal line but outside the mouth: goal kick / corner.
    if (this.x < PITCH.x - 4 || this.x > PITCH.x + PITCH.w + 4) {
      onOut(this.x < PITCH.x ? 'left' : 'right');
      return;
    }
    // Touchlines: the boards bounce the ball back in, arcade style.
    if (this.y < PITCH.y + 7) {
      this.y = PITCH.y + 7;
      this.vy = Math.abs(this.vy) * 0.55;
    }
    if (this.y > PITCH.y + PITCH.h - 7) {
      this.y = PITCH.y + PITCH.h - 7;
      this.vy = -Math.abs(this.vy) * 0.55;
    }
  }
}

// A shot's chance of beating the keeper: bicycle kicks at perfect timing
// are unstoppable, charged ground shots are strong, weak shots get saved.
export function keeperSaveChance(power, isBicycle, timing) {
  if (isBicycle && timing === 'perfect') return 0;
  if (isBicycle) return 0.25;
  return Math.max(0.1, 0.88 - power * 0.5);
}

export function drawBall(ctx, ball) {
  // Shadow stays on the grass so height reads at a glance.
  const shadowScale = Math.max(0.4, 1 - ball.z / 220);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, 9 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Arc trail on high balls: the cross the bicycle kick feeds on.
  if (ball.z > 6) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y - ball.z);
    ctx.lineTo(ball.x - ball.vx * 0.09, ball.y - ball.vy * 0.09 - Math.max(0, ball.z - ball.vz * 0.09));
    ctx.stroke();
  }

  const bx = ball.x;
  const by = ball.y - ball.z;
  const r = 7 + ball.z * 0.02;
  ctx.fillStyle = '#f8f8f2';
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Pentagons that rotate with the ball so spin reads.
  ctx.fillStyle = '#222';
  const a = ball.spin;
  for (let i = 0; i < 3; i++) {
    const ang = a + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(bx + Math.cos(ang) * r * 0.45, by + Math.sin(ang) * r * 0.45, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

export { playGoalCheer, playKick, playSave };
