// Race state: grid, countdown, laps, positions, timing, finish — and the
// deterministic posed scenes the screenshots are taken from (?shot=...).
import { clamp } from './util.js';
import { createCar } from './car.js';
import { pointAt } from './track.js';

export const TOTAL_LAPS = 3;

const ROSTER = [
  { name: 'YOU', color: '#ff7a1a', accent: '#ffffff', isPlayer: true, lineOffset: 0, aiSkill: 1 },
  { name: 'MARA', color: '#2f7fe0', accent: '#bfe0ff', lineOffset: -26, aiSkill: 0.985 },
  { name: 'JUNO', color: '#37b24d', accent: '#c8f5cf', lineOffset: 26, aiSkill: 0.97 },
  { name: 'VEX', color: '#9b59d0', accent: '#e6ccff', lineOffset: 0, aiSkill: 0.955 },
];

export function createRace(track) {
  const cars = [];
  // 2x2 grid behind the start line, player at the back — the race is a fight
  // through the field, not a procession from pole.
  const slots = [
    { back: 70, side: -30 },
    { back: 70, side: 30 },
    { back: 140, side: -30 },
    { back: 140, side: 30 },
  ];
  // Grid order: MARA, JUNO, VEX, YOU (player last).
  const order = [1, 2, 3, 0];
  for (let s = 0; s < 4; s++) {
    const spec = ROSTER[order[s]];
    const slot = slots[s];
    const p = pointAt(track, -slot.back);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    cars.push(createCar({
      ...spec,
      x: p.x + nx * slot.side,
      y: p.y + ny * slot.side,
      angle: p.angle,
      progress: -slot.back,
      hint: p.index,
      lapStart: 0,
    }));
  }
  return {
    track,
    cars,
    player: cars[3],
    state: 'title', // title | countdown | racing | finished
    countdownT: 0,
    raceTime: 0,
    lapStart: 0,
    lastLapMs: 0,
    message: '',
    messageT: 0,
    finishShown: false,
    frozen: false,
    shotName: null,
  };
}

export function startCountdown(race) {
  race.state = 'countdown';
  race.countdownT = 3.4;
  race.raceTime = 0;
  race.lapStart = 0;
  for (const c of race.cars) {
    c.progress = c.progress; // keep grid offsets
    c.lap = 1;
    c.finished = false;
    c.finishTime = Infinity;
    c.bestLap = Infinity;
    c.vx = 0;
    c.vy = 0;
  }
}

export function showMessage(race, text, seconds) {
  race.message = text;
  race.messageT = seconds;
}

// Rank key: finished cars by finish time, the rest by progress.
export function positions(race) {
  const ranked = [...race.cars].sort((a, b) => {
    const ka = a.finished ? 1e12 - a.finishTime : a.progress;
    const kb = b.finished ? 1e12 - b.finishTime : b.progress;
    return kb - ka;
  });
  return ranked;
}

export function playerPosition(race) {
  return positions(race).indexOf(race.player) + 1;
}

export function updateRace(race, dt) {
  if (race.messageT > 0) race.messageT -= dt;
  if (race.state === 'countdown') {
    race.countdownT -= dt;
    if (race.countdownT <= 0) {
      race.state = 'racing';
      race.raceTime = 0;
      race.lapStart = 0;
      showMessage(race, 'GO!', 0.9);
    }
    return;
  }
  if (race.state !== 'racing' && race.state !== 'finished') return;
  race.raceTime += dt;
  const total = race.track.total;
  for (const car of race.cars) {
    const lapNow = Math.floor(car.progress / total) + 1;
    if (!car.finished && lapNow > car.lap) {
      const lapMs = (race.raceTime - car.lapStart) * 1000;
      car.lastLapTime = lapMs;
      if (lapMs < car.bestLap) car.bestLap = lapMs;
      car.lap = lapNow;
      car.lapStart = race.raceTime;
      if (car.isPlayer) {
        if (lapNow === TOTAL_LAPS) showMessage(race, 'FINAL LAP', 2.2);
        else if (lapNow <= TOTAL_LAPS) showMessage(race, `LAP ${lapNow}/${TOTAL_LAPS}`, 1.4);
      }
    }
    if (!car.finished && car.progress >= TOTAL_LAPS * total) {
      car.finished = true;
      car.finishTime = race.raceTime;
      if (car.isPlayer) {
        race.state = 'finished';
        race.finishShown = true;
      }
    }
  }
}

// ---- Posed screenshot scenes (deterministic, no input needed) ----
// Each scene sets the cars, the clock and the overlay so one render frame
// already shows the game at its best. The loop runs with dt = 0 afterwards.
export function poseShot(race, name) {
  const track = race.track;
  const total = track.total;
  race.shotName = name;
  race.frozen = true;
  const place = (car, dist, side, speed, angleOff = 0) => {
    const p = pointAt(track, dist);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    car.x = p.x + nx * side;
    car.y = p.y + ny * side;
    car.angle = p.angle + angleOff;
    car.progress = dist;
    car.hint = p.index;
    car.vx = Math.cos(car.angle) * speed;
    car.vy = Math.sin(car.angle) * speed;
    car.lateral = side;
    car.offTrack = Math.abs(side) > 50;
    car.drifting = false;
    car.speedKmh = Math.abs(speed) * 0.32;
    car._lastAlong = p.index >= 0 ? track.dist[p.index] : 0;
  };
  const you = race.player;
  const mara = race.cars[0];
  const juno = race.cars[1];
  const vex = race.cars[2];
  if (name === 'start') {
    race.state = 'countdown';
    race.countdownT = 1.05; // red light "1" showing
    race.raceTime = 0;
    place(you, -140, 30, 0);
    place(mara, -70, -30, 0);
    place(juno, -70, 30, 0);
    place(vex, -140, -30, 0);
    you.lap = 1;
    mara.lap = 1;
    juno.lap = 1;
    vex.lap = 1;
  } else if (name === 'race') {
    race.state = 'racing';
    race.raceTime = 68.4;
    race.lapStart = 41.2;
    you.lap = 2;
    mara.lap = 2;
    juno.lap = 2;
    vex.lap = 2;
    you.bestLap = 41200;
    place(you, total * 0.44, -8, 540);
    place(mara, total * 0.44 + 95, 22, 545);
    place(juno, total * 0.44 - 150, -30, 520);
    place(vex, total * 0.44 + 260, 10, 530);
    race.message = '';
  } else if (name === 'battle') {
    race.state = 'racing';
    race.raceTime = 96.8;
    race.lapStart = 55.1;
    you.lap = 2;
    mara.lap = 2;
    juno.lap = 2;
    vex.lap = 2;
    you.bestLap = 41200;
    // Side by side through the hairpin, player drifting on the inside.
    const d = total * 0.55;
    place(you, d, -30, 430, 0.22);
    you.drifting = true;
    you.speedKmh = 138;
    place(mara, d + 18, 24, 445, -0.05);
    place(juno, d - 190, -10, 460);
    place(vex, d + 320, 0, 470);
    race.message = '';
  } else if (name === 'finish') {
    race.state = 'finished';
    race.raceTime = 132.847;
    race.finishShown = true;
    you.lap = 3;
    you.finished = true;
    you.finishTime = 132.847;
    you.bestLap = 40800;
    you.lastLapTime = 41300;
    mara.lap = 3;
    mara.finished = true;
    mara.finishTime = 134.102;
    juno.lap = 3;
    juno.finished = true;
    juno.finishTime = 135.94;
    vex.lap = 3;
    vex.finished = true;
    vex.finishTime = 137.455;
    place(you, TOTAL_LAPS * total + 60, -6, 560);
    place(mara, TOTAL_LAPS * total - 240, 20, 540);
    place(juno, TOTAL_LAPS * total - 520, -24, 520);
    place(vex, TOTAL_LAPS * total - 800, 8, 510);
    race.message = '';
  }
  return race;
}
