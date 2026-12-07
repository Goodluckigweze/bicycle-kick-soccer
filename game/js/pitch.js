// pitch.js — the arena: striped grass, marked lines, goals with nets, and
// the crowd in the stands that jumps when the ball crosses the line.
import { PITCH, GOAL } from './ball.js';

const CROWD_COLORS = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#c77dff', '#90be6d', '#f9c74f'];

export function makeCrowd() {
  const fans = [];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 150; i++) {
      fans.push({
        x: 52 + i * 5.8 + (row % 2) * 3,
        y: row === 0 ? 58 + (i % 3) * 9 : 556 + (i % 3) * 9,
        color: CROWD_COLORS[i % CROWD_COLORS.length],
        phase: Math.random() * Math.PI * 2,
        jump: Math.random(),
      });
    }
  }
  return fans;
}

export function drawPitch(ctx, time, crowd, excitement) {
  // Stands background.
  ctx.fillStyle = '#0d2b1a';
  ctx.fillRect(0, 0, 960, 600);

  // Mow stripes.
  for (let i = 0; i < 11; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2a9d4e' : '#248a43';
    ctx.fillRect(PITCH.x + i * (PITCH.w / 11), PITCH.y, PITCH.w / 11 + 1, PITCH.h);
  }

  drawCrowd(ctx, crowd, time, excitement);

  // Pitch markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * 118), PITCH.y + PITCH.h / 2 - 108, 118, 216);
    ctx.strokeRect(Math.min(bx, bx + dir * 48), PITCH.y + PITCH.h / 2 - 56, 48, 112);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(bx + dir * 82, PITCH.y + PITCH.h / 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    const cx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawCrowd(ctx, crowd, time, excitement) {
  for (const fan of crowd) {
    const bounce = excitement > 0
      ? Math.abs(Math.sin(time * 9 + fan.phase)) * 10 * excitement * fan.jump
      : Math.sin(time * 2 + fan.phase) * 1.2;
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - bounce, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.w;
    const gy = cy - GOAL.half;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, gy, GOAL.depth, GOAL.half * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, gy + i * (GOAL.half * 2 / 5));
      ctx.lineTo(gx + GOAL.depth, gy + i * (GOAL.half * 2 / 5));
      ctx.stroke();
    }
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + i * (GOAL.depth / 4), gy);
      ctx.lineTo(gx + i * (GOAL.depth / 4), gy + GOAL.half * 2);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(side === 0 ? PITCH.x : PITCH.x + PITCH.w, gy);
    ctx.lineTo(side === 0 ? PITCH.x : PITCH.x + PITCH.w, gy + GOAL.half * 2);
    ctx.stroke();
  }
}
