// ui.js — everything drawn over the pitch: scoreboard, clock, flair meter,
// the bicycle-kick timing ring, banners, menus and the full-time screen.
import { HOME, AWAY } from './players.js';

export function fmtClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function drawScoreboard(ctx, score, secondsLeft, flair, muted) {
  const cx = 480;
  // Board.
  ctx.fillStyle = 'rgba(6, 24, 14, 0.92)';
  ctx.beginPath();
  ctx.roundRect(cx - 235, 6, 470, 44, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillStyle = HOME.shirt;
  ctx.fillText(HOME.short, cx - 190, 24);
  ctx.fillStyle = AWAY.shirt;
  ctx.fillText(AWAY.short, cx + 190, 24);

  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${score.home}  -  ${score.away}`, cx, 24);

  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillStyle = secondsLeft <= 15 ? '#ff5a5a' : '#ffffff';
  ctx.fillText(fmtClock(secondsLeft), cx + 105, 24);

  // Flair meter along the board's foot: fills on good passes and bicycle
  // attempts; full means the next bicycle kick is a guaranteed screamer.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(cx - 60, 38, 120, 4);
  ctx.fillStyle = flair >= 100 ? '#ffd700' : '#ff8c42';
  ctx.fillRect(cx - 60, 38, 120 * (flair / 100), 4);
  ctx.font = 'bold 8px Verdana, sans-serif';
  ctx.fillStyle = flair >= 100 ? '#ffd700' : '#ffb37a';
  ctx.textAlign = 'right';
  ctx.fillText(flair >= 100 ? 'FLAIR FULL' : 'FLAIR', cx - 66, 40);
  ctx.textAlign = 'center';

  if (muted) {
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.fillStyle = '#9fc3ab';
    ctx.textAlign = 'left';
    ctx.fillText('MUTED (M)', 12, 24);
  }
}

// The shrinking timing ring shown while a bicycle kick is possible:
// press SPACE when the ring closes on the ball for a PERFECT strike.
export function drawTimingRing(ctx, x, y, window01) {
  const r = 34 - window01 * 20;
  ctx.strokeStyle = window01 > 0.75 ? '#ffd700' : '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(12, r), 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText('SPACE!', x, y - 42);
}

export function drawBanner(ctx, text, sub, color, big) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = Math.min(760, 40 + text.length * (big ? 26 : 20));
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.beginPath();
  ctx.roundRect(480 - w / 2, 210, w, big ? 92 : 76, 12);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = `bold ${big ? 44 : 34}px Verdana, sans-serif`;
  ctx.fillText(text, 480, big ? 244 : 240);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillText(sub, 480, big ? 278 : 268);
  }
  ctx.restore();
}

export function drawMenu(ctx, best) {
  ctx.fillStyle = 'rgba(4, 18, 10, 0.78)';
  ctx.fillRect(0, 0, 960, 600);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd700';
  ctx.font = 'bold 58px Verdana, sans-serif';
  ctx.fillText('BICYCLE KICK', 480, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillText('cross it high, finish it upside down', 480, 172);
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillStyle = '#cfe8d4';
  const lines = [
    'A full 5 v 5 match: Sunset Rovers vs Harbour Athletic. Two minutes, one winner.',
    'Work the ball wide, cross it high, and meet it in the air.',
    'Press SPACE under a high ball for a BICYCLE KICK. Time it as the ring closes for PERFECT.',
    'A perfect bicycle kick cannot be saved. Fill the FLAIR meter and the next one is a screamer.',
    '',
    'WASD / arrows: move    X: pass    hold SPACE: shoot    SHIFT: sprint',
    'Click the pitch: pass there    M: mute    R: restart after full time',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 480, 224 + i * 26));
  ctx.fillStyle = '#ffd700';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText('Press ENTER or click to kick off', 480, 452);
  if (best) {
    ctx.fillStyle = '#9fc3ab';
    ctx.font = '15px Verdana, sans-serif';
    ctx.fillText(`Best result so far: ${best}`, 480, 492);
  }
  ctx.fillStyle = '#7fa88c';
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillText('An original game. No real clubs, no real players.', 480, 566);
}

export function drawFullTime(ctx, score, stats) {
  ctx.fillStyle = 'rgba(4, 18, 10, 0.82)';
  ctx.fillRect(0, 0, 960, 600);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd700';
  ctx.font = 'bold 54px Verdana, sans-serif';
  ctx.fillText('FULL TIME', 480, 120);
  const winner = score.home > score.away ? HOME.name : score.away > score.home ? AWAY.name : 'Nobody';
  const line = score.home === score.away
    ? 'A draw. The crowd wanted a winner.'
    : `${winner} win it.`;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillText(line, 480, 168);

  ctx.font = 'bold 46px Verdana, sans-serif';
  ctx.fillStyle = HOME.shirt;
  ctx.fillText(String(score.home), 400, 240);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('-', 480, 240);
  ctx.fillStyle = AWAY.shirt;
  ctx.fillText(String(score.away), 560, 240);
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillStyle = '#cfe8d4';
  ctx.fillText(HOME.name, 400, 282);
  ctx.fillText(AWAY.name, 560, 282);

  ctx.font = '16px Verdana, sans-serif';
  ctx.fillStyle = '#ffffff';
  const rows = [
    `Shots: ${stats.shots}    Bicycle kicks: ${stats.bicycles}    Perfect kicks: ${stats.perfect}    Passes: ${stats.passes}    Saves: ${stats.saves}`,
    `Top scorer: ${stats.topScorer}`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, 480, 340 + i * 30));
  ctx.fillStyle = '#ffd700';
  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.fillText('Press R to play again', 480, 440);
}

export function drawPauseHint(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Click the pitch to pass there. SPACE shoots, and under a high ball it is a bicycle kick.', 12, 588);
}
