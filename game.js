/**
 * Worst CAPTCHA Ever — Game Engine
 * Self-contained vanilla JS game engine managing all game state,
 * scoring, lives, streaks, achievements, leaderboard, and UI transitions.
 */

// ─── CaptchaEngine Interface ────────────────────────────────────────────────
// Provided by captchas.js (loaded before this file). See captchas.js for
// the full implementation of renderCaptcha(), getHint(), and types[].

// ─── Game State ─────────────────────────────────────────────────────────────

const gameState = {
  screen: 'landing',
  score: 0,
  highScore: parseInt(localStorage.getItem('captcha_highscore') || '0', 10),
  lives: 3,
  maxLives: 3,
  streak: 0,
  bestStreak: 0,
  currentTier: 1,
  currentCaptchaIndex: 0,
  totalAttempted: 0,
  totalCompleted: 0,
  totalSolveTime: 0,
  bestSolveTime: Infinity,
  rageClicks: 0,
  lastClickTime: 0,
  consecutiveFastClicks: 0,
  rageMeter: 0,
  startTime: null,
  captchaStartTime: null,
  soundEnabled: true,
  hintsUsed: 0,
  achievements: [],
  dailySeed: null,
  captchaStats: {},
  paused: false,
  timerInterval: null,
  captchaTimeLimit: 30,
  captchaTimeRemaining: 30,
  noLivesLostStreak: 0,
  ghostSolves: 0,
  isDailyChallenge: false,
};

// ─── Difficulty Tiers ───────────────────────────────────────────────────────

const TIERS = [
  { name: 'Barely Annoying',     minCaptcha: 1,  basePoints: 100, timer: 30 },
  { name: 'Mildly Infuriating',  minCaptcha: 6,  basePoints: 200, timer: 22 },
  { name: 'Actively Hostile',    minCaptcha: 11, basePoints: 350, timer: 15 },
  { name: 'Pure Evil',           minCaptcha: 16, basePoints: 500, timer: 10 },
  { name: 'Literally Impossible', minCaptcha: 21, basePoints: 750, timer: 7  },
];

// ─── Achievement Definitions ────────────────────────────────────────────────

const ACHIEVEMENT_DEFS = [
  { id: 'certified-human',     name: 'Certified Human',       desc: 'Solve 10 CAPTCHAs',              check: () => gameState.totalCompleted >= 10 },
  { id: 'patience-saint',      name: 'Patience of a Saint',   desc: 'Solve 50 CAPTCHAs',              check: () => gameState.totalCompleted >= 50 },
  { id: 'rage-quitter',        name: 'Rage Quitter',          desc: 'Quit at level 8+',               check: () => gameState.currentCaptchaIndex >= 8 && gameState.lives === 0 },
  { id: 'speed-demon',         name: 'Speed Demon',           desc: 'Solve in under 2 seconds',       check: () => gameState.lastSolveTime != null && gameState.lastSolveTime < 2 },
  { id: 'perfectionist',       name: 'Perfectionist',         desc: 'Get a 10 streak',               check: () => gameState.streak >= 10 },
  { id: 'untouchable',         name: 'Untouchable',           desc: 'No lives lost for 15 CAPTCHAs', check: () => gameState.noLivesLostStreak >= 15 },
  { id: 'ghost-whisperer',     name: 'Ghost Whisperer',       desc: 'Solve 3 ghost CAPTCHAs',        check: () => gameState.ghostSolves >= 3 },
  { id: 'pixel-hunter',        name: 'Pixel Hunter',          desc: 'Solve a traffic light CAPTCHA', check: () => (gameState.captchaStats['traffic-lights']?.completed || 0) >= 1 },
  { id: 'inception',           name: 'Inception',             desc: 'Solve the recursive CAPTCHA',   check: () => (gameState.captchaStats['recursive-captcha']?.completed || 0) >= 1 },
  { id: 'literally-impossible', name: 'Literally Impossible',  desc: 'Reach tier 5',                  check: () => gameState.currentTier >= 5 },
];

// ─── Fake Leaderboard Names ─────────────────────────────────────────────────

const FAKE_NAMES = [
  'xX_BotSlayer_Xx', 'DefinitelyNotARobot', 'CaptchaKing99', 'HumanIshPerson',
  'ClickMaster3000', 'TiredOfSquares', 'RageClickerPro', 'PixelPeeker',
  'GhostsArentReal', 'TrafficLightFan', 'IHaveNoIdea', 'StillClicking',
  'WhyAmIDoingThis', 'CaptchaSurvivor', 'BrainFried42', 'SendHelp123',
  'JustOneMoreTry', 'IAMHUMAN_OK', 'ProveItToMe', 'NotABotISwear',
  'HelpMeImStuck', 'CircleSpinner', 'SquareLover', 'GridGuru',
  'PuzzleMadness', 'CaptchaNinja', 'TiltedAF', 'LagCompensator',
  'RetryWarrior', 'ButtonMasher', 'PixelPerfect', 'ZeroChill',
  'GameOverMan', 'TryHard2024', 'LoadingError404', 'KeyboardWarrior',
];

// ─── Utility Helpers ────────────────────────────────────────────────────────

/**
 * Safely query a DOM element by ID.
 * @param {string} id
 * @returns {HTMLElement|null}
 */
function $(id) {
  return document.getElementById(id);
}

/**
 * Clamp a number between min and max.
 * @param {number} val
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Generate a seeded pseudo-random number from a seed.
 * @param {number} seed
 * @returns {number} value in [0, 1)
 */
function seededRandom(seed) {
  let x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

/**
 * Get today's date as a seed integer (YYYYMMDD).
 * @returns {number}
 */
function getDailySeed() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/**
 * Format seconds as mm:ss.
 * @param {number} seconds
 * @returns {string}
 */
function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ─── Sound System (Web Audio API) ──────────────────────────────────────────

let audioCtx = null;

/**
 * Lazily initialise the AudioContext.
 * @returns {AudioContext}
 */
function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

/**
 * Play a synthesised sound effect.
 * @param {'click'|'success'|'fail'|'levelup'|'gameover'|'achievement'|'rage'} type
 */
function playSound(type) {
  if (!gameState.soundEnabled) return;
  try {
    const ctx = getAudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;

    switch (type) {
      case 'click':
        osc.frequency.setValueAtTime(800, now);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.08);
        break;
      case 'success':
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.1);
        osc.frequency.setValueAtTime(784, now + 0.2);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
        break;
      case 'fail':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(100, now + 0.3);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
        break;
      case 'levelup':
        [523, 659, 784, 1047].forEach((freq, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.connect(g);
          g.connect(ctx.destination);
          o.frequency.setValueAtTime(freq, now + i * 0.1);
          g.gain.setValueAtTime(0.15, now + i * 0.1);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.15);
          o.start(now + i * 0.1);
          o.stop(now + i * 0.1 + 0.15);
        });
        osc.disconnect();
        gain.disconnect();
        return;
      case 'gameover':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(80, now + 1);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1);
        osc.start(now);
        osc.stop(now + 1);
        break;
      case 'achievement':
        [784, 988, 1175].forEach((freq, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'triangle';
          o.connect(g);
          g.connect(ctx.destination);
          o.frequency.setValueAtTime(freq, now + i * 0.12);
          g.gain.setValueAtTime(0.2, now + i * 0.12);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.2);
          o.start(now + i * 0.12);
          o.stop(now + i * 0.12 + 0.2);
        });
        osc.disconnect();
        gain.disconnect();
        return;
      case 'rage':
        osc.type = 'square';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.linearRampToValueAtTime(600, now + 0.15);
        osc.frequency.linearRampToValueAtTime(150, now + 0.3);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
        break;
      default:
        osc.disconnect();
        gain.disconnect();
        return;
    }
  } catch (_) {
    // Audio not available — fail silently
  }
}

// ─── Screen Management ──────────────────────────────────────────────────────

/**
 * Transition to a named screen with a fade animation.
 * @param {'landing'|'game'|'gameover'|'leaderboard'} screenName
 */
function showScreen(screenName) {
  const screens = ['landing', 'game', 'gameover', 'leaderboard'];
  screens.forEach((s) => {
    const el = $(`screen-${s}`);
    if (!el) return;
    if (s === screenName) {
      el.classList.add('active');
    } else {
      el.classList.remove('active');
    }
  });
  gameState.screen = screenName;
}

/**
 * Refresh all HUD elements to reflect current state.
 */
function updateHUD() {
  const scoreEl = $('score');
  if (scoreEl) scoreEl.textContent = gameState.score.toLocaleString();

  const livesEl = $('lives');
  if (livesEl) livesEl.textContent = '\u2764\uFE0F'.repeat(gameState.lives) + '\u2661\uFE0F'.repeat(gameState.maxLives - gameState.lives);

  const streakEl = $('streak');
  if (streakEl) streakEl.textContent = gameState.streak > 0 ? `\uD83D\uDD25 x${gameState.streak}` : '';

  const tierEl = $('tier-badge');
  if (tierEl) {
    const tier = getCurrentTier();
    tierEl.textContent = `Tier ${gameState.currentTier}: ${tier.name}`;
    tierEl.className = `tier-badge tier-${gameState.currentTier}`;
  }

  updateRageMeter(0);
  updateBrainStatus();
  updateTimerDisplay();
}

/**
 * Update the countdown timer display.
 */
function updateTimerDisplay() {
  const timerEl = $('timer');
  if (!timerEl) return;
  const t = gameState.captchaTimeRemaining;
  timerEl.textContent = formatTime(t);
  timerEl.classList.remove('timer-warning', 'timer-critical');
  if (t <= 5) {
    timerEl.classList.add('timer-critical');
  } else if (t <= 10) {
    timerEl.classList.add('timer-warning');
  }
}

// ─── Tier Management ────────────────────────────────────────────────────────

/**
 * Get the current tier object based on currentCaptchaIndex.
 * @returns {{ name: string, minCaptcha: number, basePoints: number, timer: number }}
 */
function getCurrentTier() {
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (gameState.currentCaptchaIndex + 1 >= TIERS[i].minCaptcha) {
      return TIERS[i];
    }
  }
  return TIERS[0];
}

/**
 * Recalculate the current tier and update state if it changed.
 */
function advanceTier() {
  const oldTier = gameState.currentTier;
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (gameState.currentCaptchaIndex + 1 >= TIERS[i].minCaptcha) {
      gameState.currentTier = i + 1;
      break;
    }
  }
  if (gameState.currentTier !== oldTier) {
    playSound('levelup');
    showTierNotification(gameState.currentTier);
    checkAchievements();
  }
}

/**
 * Display a temporary tier-up notification.
 * @param {number} tier
 */
function showTierNotification(tier) {
  const el = document.createElement('div');
  el.className = 'tier-notification';
  el.innerHTML = `<span class="tier-emoji">\u{1F525}</span> Tier ${tier}: ${TIERS[tier - 1].name}`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 400);
  }, 2500);
}

// ─── Game Flow ──────────────────────────────────────────────────────────────

/**
 * Initialise a new game and start the first CAPTCHA.
 * @param {boolean} [daily=false] Whether this is a daily challenge.
 */
function startGame(daily) {
  // Reset state
  gameState.score = 0;
  gameState.lives = gameState.maxLives;
  gameState.streak = 0;
  gameState.bestStreak = 0;
  gameState.currentTier = 1;
  gameState.currentCaptchaIndex = 0;
  gameState.totalAttempted = 0;
  gameState.totalCompleted = 0;
  gameState.totalSolveTime = 0;
  gameState.bestSolveTime = Infinity;
  gameState.rageMeter = 0;
  gameState.rageClicks = 0;
  gameState.consecutiveFastClicks = 0;
  gameState.hintsUsed = 0;
  gameState.achievements = [];
  gameState.captchaStats = {};
  gameState.startTime = Date.now();
  gameState.noLivesLostStreak = 0;
  gameState.ghostSolves = 0;
  gameState.lastSolveTime = null;
  gameState.isDailyChallenge = !!daily;
  gameState.dailySeed = daily ? getDailySeed() : null;
  gameState.paused = false;

  showScreen('game');
  updateHUD();
  spawnCaptcha();
}

/**
 * Pick a CAPTCHA type and render it for the current difficulty.
 */
function spawnCaptcha() {
  const tier = getCurrentTier();
  const container = $('captcha-area');
  if (!container) return;

  container.innerHTML = '';
  gameState.captchaTimeLimit = tier.timer;
  gameState.captchaTimeRemaining = tier.timer;
  gameState.captchaStartTime = Date.now();
  gameState.hintUsedThisCaptcha = false;

  // Select type
  let typeIndex;
  if (gameState.isDailyChallenge && gameState.dailySeed != null) {
    const seed = gameState.dailySeed + gameState.currentCaptchaIndex;
    typeIndex = Math.floor(seededRandom(seed) * CaptchaEngine.types.length);
  } else {
    typeIndex = Math.floor(Math.random() * CaptchaEngine.types.length);
  }
  const type = CaptchaEngine.types[typeIndex];

  // Easter egg: "You win, go home" after 12+ captchas (rare)
  if (gameState.currentCaptchaIndex >= 12 && Math.random() < 0.05) {
    renderEasterEggWin(container);
    startTimer();
    return;
  }

  // Easter egg: "Are you still there?" after 20+
  if (gameState.currentCaptchaIndex >= 20 && Math.random() < 0.06) {
    renderEasterEggStillThere(container);
    startTimer();
    return;
  }

  // Track stats
  if (!gameState.captchaStats[type]) {
    gameState.captchaStats[type] = { attempted: 0, completed: 0, totalTime: 0 };
  }
  gameState.captchaStats[type].attempted++;
  gameState.totalAttempted++;

  // Difficulty label for the renderer (1-5 maps to the tier)
  const difficulty = gameState.currentTier;

  CaptchaEngine.renderCaptcha(type, container, difficulty, function (correct) {
    const timeTaken = (Date.now() - gameState.captchaStartTime) / 1000;
    handleCaptchaResult(correct, timeTaken, type);
  });

  startTimer();
  updateHUD();
}

/**
 * Render the "You win, go home" easter egg CAPTCHA.
 * @param {HTMLElement} container
 */
function renderEasterEggWin(container) {
  container.innerHTML = `
    <div class="captcha-easter-egg">
      <p class="egg-title">\uD83C\uDF89 Congratulations!</p>
      <p>You have proven you are human.</p>
      <p>Go outside. Touch grass.</p>
      <div class="egg-buttons">
        <button id="egg-ok-btn" class="captcha-btn egg-btn-wrong">OK</button>
        <button id="egg-no-btn" class="captcha-btn egg-btn-right">No, I want to suffer</button>
      </div>
    </div>
  `;
  $('egg-ok-btn').addEventListener('click', () => {
    handleCaptchaResult(false, (Date.now() - gameState.captchaStartTime) / 1000, 'easter-egg');
  });
  $('egg-no-btn').addEventListener('click', () => {
    handleCaptchaResult(true, (Date.now() - gameState.captchaStartTime) / 1000, 'easter-egg');
  });
}

/**
 * Render the "Are you still there?" easter egg CAPTCHA.
 * @param {HTMLElement} container
 */
function renderEasterEggStillThere(container) {
  container.innerHTML = `
    <div class="captcha-easter-egg">
      <p class="egg-title">\uD83D\uDC40 Are you still there?</p>
      <p>You've been clicking for a while...</p>
      <div class="egg-buttons">
        <button id="egg-still-yes" class="captcha-btn egg-btn-right">Yes, sadly</button>
        <button id="egg-still-no" class="captcha-btn egg-btn-wrong">No (I'm a ghost)</button>
      </div>
    </div>
  `;
  $('egg-still-yes').addEventListener('click', () => {
    handleCaptchaResult(true, (Date.now() - gameState.captchaStartTime) / 1000, 'easter-egg');
  });
  $('egg-still-no').addEventListener('click', () => {
    handleCaptchaResult(false, (Date.now() - gameState.captchaStartTime) / 1000, 'easter-egg');
  });
}

/**
 * Start the per-CAPTCHA countdown timer.
 */
function startTimer() {
  stopTimer();
  gameState.captchaTimeRemaining = gameState.captchaTimeLimit;
  updateTimerDisplay();

  gameState.timerInterval = setInterval(() => {
    if (gameState.paused) return;
    gameState.captchaTimeRemaining -= 0.1;
    if (gameState.captchaTimeRemaining <= 0) {
      gameState.captchaTimeRemaining = 0;
      stopTimer();
      handleCaptchaResult(false, gameState.captchaTimeLimit, 'timeout');
      return;
    }
    updateTimerDisplay();
  }, 100);
}

/**
 * Stop the countdown timer.
 */
function stopTimer() {
  if (gameState.timerInterval) {
    clearInterval(gameState.timerInterval);
    gameState.timerInterval = null;
  }
}

/**
 * Process the result of a CAPTCHA attempt.
 * @param {boolean} correct
 * @param {number} timeTaken seconds
 * @param {string} [type]
 */
function handleCaptchaResult(correct, timeTaken, type) {
  stopTimer();
  const tier = getCurrentTier();

  if (correct) {
    const streakMult = getStreakMultiplier();
    let points = calculateScore(tier.basePoints, timeTaken, streakMult);

    if (gameState.hintUsedThisCaptcha) {
      points = Math.floor(points * 0.5);
    }

    addScore(points);
    updateStreak(true);
    gameState.totalCompleted++;
    gameState.totalSolveTime += timeTaken;
    gameState.lastSolveTime = timeTaken;
    if (timeTaken < gameState.bestSolveTime) {
      gameState.bestSolveTime = timeTaken;
    }
    gameState.noLivesLostStreak++;

    if (type && gameState.captchaStats[type]) {
      gameState.captchaStats[type].completed++;
      gameState.captchaStats[type].totalTime += timeTaken;
    }

    if (type === 'ghost-squares') {
      gameState.ghostSolves++;
    }

    playSound('success');
    showFloatingPoints(points);
  } else {
    updateStreak(false);
    loseLife();
    playSound('fail');
    showFailFlash();
  }

  gameState.currentCaptchaIndex++;
  advanceTier();
  checkAchievements();

  if (gameState.lives > 0) {
    setTimeout(() => spawnCaptcha(), correct ? 600 : 900);
  } else {
    endGame();
  }
}

/**
 * Remove a life; triggers game over if lives reach zero.
 */
function loseLife() {
  gameState.lives = Math.max(0, gameState.lives - 1);
  gameState.noLivesLostStreak = 0;
  updateHUD();

  // Shake the lives display
  const livesEl = $('lives');
  if (livesEl) {
    livesEl.classList.add('shake');
    setTimeout(() => livesEl.classList.remove('shake'), 400);
  }
}

/**
 * End the game, persist high score, and show game-over screen.
 */
function endGame() {
  stopTimer();
  playSound('gameover');

  // High score
  if (gameState.score > gameState.highScore) {
    gameState.highScore = gameState.score;
    localStorage.setItem('captcha_highscore', String(gameState.highScore));
  }

  // Submit to leaderboard
  submitScore();

  // Populate game-over screen
  const finalScoreEl = $('final-score');
  if (finalScoreEl) finalScoreEl.textContent = gameState.score.toLocaleString();

  const humanityEl = $('humanity-score');
  if (humanityEl) humanityEl.textContent = getHumanityScore() + '%';

  const solvedEl = $('captchas-solved');
  if (solvedEl) solvedEl.textContent = String(gameState.totalCompleted);

  const brainEl = $('brain-status-final');
  if (brainEl) brainEl.textContent = getBrainStatus();

  const highScoreEl = $('high-score');
  if (highScoreEl) highScoreEl.textContent = gameState.highScore.toLocaleString();

  checkAchievements();
  showScreen('gameover');
}

// ─── Scoring ────────────────────────────────────────────────────────────────

/**
 * Compute the score for a single CAPTCHA solve.
 * @param {number} basePoints
 * @param {number} timeTaken seconds
 * @param {number} streakMultiplier
 * @returns {number}
 */
function calculateScore(basePoints, timeTaken, streakMultiplier) {
  // Exponential time bonus: full bonus if solved instantly, decays to 0
  const timeBonus = Math.max(0, basePoints * Math.exp(-timeTaken / 8));
  const raw = (basePoints + timeBonus) * streakMultiplier;
  return Math.max(10, Math.floor(raw));
}

/**
 * Get the current streak multiplier (x1 to x3).
 * @returns {number}
 */
function getStreakMultiplier() {
  if (gameState.streak >= 20) return 3;
  if (gameState.streak >= 15) return 2.5;
  if (gameState.streak >= 10) return 2;
  if (gameState.streak >= 5) return 1.5;
  return 1;
}

/**
 * Add points to score and show a floating animation.
 * @param {number} points
 */
function addScore(points) {
  gameState.score += points;
  updateHUD();
}

/**
 * Show a floating "+N" points indicator on screen.
 * @param {number} points
 */
function showFloatingPoints(points) {
  const el = document.createElement('div');
  el.className = 'floating-points';
  el.textContent = `+${points}`;
  const container = $('captcha-area');
  if (container) {
    const rect = container.getBoundingClientRect();
    el.style.left = rect.left + rect.width / 2 - 20 + 'px';
    el.style.top = rect.top + 'px';
  }
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('float-up'));
  setTimeout(() => el.remove(), 1000);
}

/**
 * Flash the screen red on a wrong answer.
 */
function showFailFlash() {
  const el = document.createElement('div');
  el.className = 'fail-flash';
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('active'));
  setTimeout(() => {
    el.classList.remove('active');
    setTimeout(() => el.remove(), 300);
  }, 200);
}

/**
 * Update the streak counter.
 * @param {boolean} correct
 */
function updateStreak(correct) {
  if (correct) {
    gameState.streak++;
    if (gameState.streak > gameState.bestStreak) {
      gameState.bestStreak = gameState.streak;
    }
  } else {
    gameState.streak = 0;
  }
  updateHUD();
}

// ─── Rage System ────────────────────────────────────────────────────────────

/**
 * Track a click event for rage detection. Call on every user click.
 */
function trackRageClick() {
  const now = Date.now();
  const delta = now - gameState.lastClickTime;
  gameState.lastClickTime = now;

  if (delta < 300) {
    gameState.consecutiveFastClicks++;
    if (gameState.consecutiveFastClicks >= 3) {
      updateRageMeter(8);
      playSound('rage');
    }
  } else {
    gameState.consecutiveFastClicks = 0;
  }
  gameState.rageClicks++;
}

/**
 * Adjust the rage meter and trigger visual effects at thresholds.
 * @param {number} amount positive to increase
 */
function updateRageMeter(amount) {
  gameState.rageMeter = clamp(gameState.rageMeter + amount, 0, 100);

  // Slowly decay
  if (amount === 0) {
    gameState.rageMeter = clamp(gameState.rageMeter - 0.2, 0, 100);
  }

  const el = $('rage-meter');
  if (el) {
    el.style.width = gameState.rageMeter + '%';
    el.classList.remove('rage-low', 'rage-mid', 'rage-high', 'rage-max');
    if (gameState.rageMeter >= 80) {
      el.classList.add('rage-max');
    } else if (gameState.rageMeter >= 50) {
      el.classList.add('rage-high');
    } else if (gameState.rageMeter >= 25) {
      el.classList.add('rage-mid');
    } else {
      el.classList.add('rage-low');
    }
  }
}

/**
 * Calculate a mock "Humanity Score" percentage.
 * Higher score, better streak, lower rage = more human.
 * @returns {number} 0-100
 */
function getHumanityScore() {
  const scoreFactor = Math.min(gameState.score / 5000, 1) * 30;
  const streakFactor = Math.min(gameState.bestStreak / 15, 1) * 25;
  const completionFactor = Math.min(gameState.totalCompleted / 30, 1) * 25;
  const ragePenalty = (gameState.rageMeter / 100) * 20;
  const raw = scoreFactor + streakFactor + completionFactor - ragePenalty + 20;
  return clamp(Math.round(raw), 1, 99);
}

/**
 * Return a textual description of the player's brain state.
 * @returns {'Fine'|'Melting'|'Fried'|'Gone'}
 */
function getBrainStatus() {
  if (gameState.rageMeter >= 80 || gameState.currentTier >= 5) return 'Gone';
  if (gameState.rageMeter >= 50 || gameState.currentTier >= 4) return 'Fried';
  if (gameState.rageMeter >= 25 || gameState.currentTier >= 3) return 'Melting';
  return 'Fine';
}

/**
 * Update the brain status display element.
 */
function updateBrainStatus() {
  const el = $('brain-status');
  if (el) el.textContent = getBrainStatus();
}

// ─── Achievements ───────────────────────────────────────────────────────────

/**
 * Check all achievement conditions and award any newly earned ones.
 */
function checkAchievements() {
  for (const def of ACHIEVEMENT_DEFS) {
    if (gameState.achievements.includes(def.id)) continue;
    try {
      if (def.check()) {
        gameState.achievements.push(def.id);
        showAchievementNotification(def);
        playSound('achievement');
      }
    } catch (_) {
      // Ignore check errors
    }
  }
}

/**
 * Show an achievement notification toast.
 * @param {{ id: string, name: string, desc: string }} achievement
 */
function showAchievementNotification(achievement) {
  const el = document.createElement('div');
  el.className = 'achievement-notification';
  el.innerHTML = `
    <span class="achievement-icon">\uD83C\uDFC6</span>
    <div>
      <strong>${achievement.name}</strong>
      <small>${achievement.desc}</small>
    </div>
  `;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 400);
  }, 3500);
}

// ─── Leaderboard ────────────────────────────────────────────────────────────

/**
 * Retrieve the leaderboard from localStorage, seeding fake entries if empty.
 * @returns {Array<{ name: string, score: number, humanity: number, date: string }>}
 */
function getLeaderboard() {
  const key = gameState.isDailyChallenge
    ? `captcha_leaderboard_daily_${gameState.dailySeed}`
    : 'captcha_leaderboard';
  let board = JSON.parse(localStorage.getItem(key) || 'null');

  if (!board) {
    board = generateFakeLeaderboard();
    localStorage.setItem(key, JSON.stringify(board));
  }

  board.sort((a, b) => b.score - a.score);
  return board.slice(0, 100);
}

/**
 * Generate a set of fake leaderboard entries.
 * @returns {Array<{ name: string, score: number, humanity: number, date: string }>}
 */
function generateFakeLeaderboard() {
  const entries = [];
  const names = [...FAKE_NAMES];
  for (let i = 0; i < 25; i++) {
    const idx = Math.floor(Math.random() * names.length);
    entries.push({
      name: names.splice(idx, 1)[0] || `Player${i}`,
      score: Math.floor(Math.random() * 8000) + 200,
      humanity: Math.floor(Math.random() * 60) + 40,
      date: new Date(Date.now() - Math.random() * 7 * 86400000).toISOString(),
    });
  }
  return entries;
}

/**
 * Submit the current player score to the leaderboard.
 */
function submitScore() {
  const key = gameState.isDailyChallenge
    ? `captcha_leaderboard_daily_${gameState.dailySeed}`
    : 'captcha_leaderboard';
  const board = getLeaderboard();
  board.push({
    name: 'You',
    score: gameState.score,
    humanity: getHumanityScore(),
    date: new Date().toISOString(),
    isPlayer: true,
  });
  board.sort((a, b) => b.score - a.score);
  localStorage.setItem(key, JSON.stringify(board.slice(0, 100)));
}

/**
 * Get the player's rank in the leaderboard.
 * @returns {number} 1-indexed rank
 */
function getPlayerRank() {
  const board = getLeaderboard();
  for (let i = 0; i < board.length; i++) {
    if (board[i].isPlayer) return i + 1;
  }
  return board.length + 1;
}

/**
 * Render the leaderboard into #leaderboard-body.
 */
function renderLeaderboard() {
  const tbody = $('leaderboard-body');
  if (!tbody) return;
  const board = getLeaderboard();
  tbody.innerHTML = '';

  board.forEach((entry, i) => {
    const tr = document.createElement('tr');
    if (entry.isPlayer) tr.classList.add('player-row');
    tr.innerHTML = `
      <td>${i + 1}</td>
      <td>${escapeHtml(entry.name)}</td>
      <td>${entry.score.toLocaleString()}</td>
      <td>${entry.humanity}%</td>
    `;
    tbody.appendChild(tr);
  });
}

/**
 * Escape HTML special characters.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ─── Social / Viral ─────────────────────────────────────────────────────────

/**
 * Generate a shareable text string.
 * @returns {string}
 */
function generateShareText() {
  const humanity = getHumanityScore();
  const brain = getBrainStatus();
  return `I scored ${gameState.score.toLocaleString()} on the Worst CAPTCHA Ever and my humanity is ${humanity}% (brain status: ${brain}). Can you beat me?`;
}

/**
 * Generate a challenge link for sharing.
 * @returns {string}
 */
function generateChallengeLink() {
  const base = window.location.origin + window.location.pathname;
  return `${base}?challenge=${gameState.score}`;
}

/**
 * Copy text to clipboard.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    // Fallback
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      ta.remove();
      return true;
    } catch (__) {
      ta.remove();
      return false;
    }
  }
}

/**
 * Generate HTML for a canvas-ready share card.
 * @returns {string}
 */
function renderShareCard() {
  const humanity = getHumanityScore();
  const brain = getBrainStatus();
  const tier = getCurrentTier();
  return `
    <div class="share-card" style="width:600px;padding:40px;background:#1a1a2e;color:#fff;border-radius:16px;font-family:monospace;text-align:center;">
      <h1 style="margin:0 0 8px;font-size:28px;">\u{1F916} Worst CAPTCHA Ever</h1>
      <p style="font-size:18px;margin:8px 0;">Score: <strong style="color:#facc15;">${gameState.score.toLocaleString()}</strong></p>
      <p style="font-size:16px;margin:8px 0;">Humanity: <strong style="color:#22d3ee;">${humanity}%</strong></p>
      <p style="font-size:16px;margin:8px 0;">Brain Status: <strong style="color:#f87171;">${brain}</strong></p>
      <p style="font-size:14px;margin:8px 0;">Tier ${gameState.currentTier}: ${tier.name}</p>
      <p style="font-size:14px;margin:8px 0;">CAPTCHAs Solved: ${gameState.totalCompleted} | Best Streak: ${gameState.bestStreak}</p>
      <p style="font-size:12px;opacity:0.6;margin-top:16px;">Can you beat me?</p>
    </div>
  `;
}

// ─── Hint System ────────────────────────────────────────────────────────────

/**
 * Use a hint for the current CAPTCHA. Costs 50% of base points.
 */
function useHint() {
  if (gameState.hintUsedThisCaptcha) return;
  gameState.hintUsedThisCaptcha = true;
  gameState.hintsUsed++;

  const hintEl = document.createElement('div');
  hintEl.className = 'hint-overlay';

  // Try to get a type-specific hint from CaptchaEngine
  const container = $('captcha-area');
  const type = container?.dataset?.captchaType;
  let hintText = 'Think carefully...';
  if (type && typeof CaptchaEngine.getHint === 'function') {
    hintText = CaptchaEngine.getHint(type) || hintText;
  }

  hintEl.innerHTML = `<p class="hint-text">\uD83D\uDCA1 ${escapeHtml(hintText)}</p>`;
  if (container) container.appendChild(hintEl);

  setTimeout(() => {
    hintEl.classList.add('fade-out');
    setTimeout(() => hintEl.remove(), 400);
  }, 3000);

  // Disable hint button for this captcha
  const hintBtn = $('hint-btn');
  if (hintBtn) hintBtn.disabled = true;
}

/**
 * Skip the current CAPTCHA. Costs a life.
 */
function skipCaptcha() {
  stopTimer();
  handleCaptchaResult(false, gameState.captchaTimeLimit, 'skip');
}

// ─── Daily Challenge ────────────────────────────────────────────────────────

/**
 * Initialise a daily challenge run.
 */
function initDailyChallenge() {
  gameState.dailySeed = getDailySeed();
  startGame(true);
}

// ─── Pause / Focus Handling ─────────────────────────────────────────────────

/**
 * Pause the game when the window loses focus.
 */
function handleBlur() {
  if (gameState.screen === 'game') {
    gameState.paused = true;
  }
}

/**
 * Resume the game when the window regains focus.
 */
function handleFocus() {
  if (gameState.screen === 'game') {
    gameState.paused = false;
  }
}

// ─── Event Listeners ────────────────────────────────────────────────────────

function bindEvents() {
  // Global click tracking for rage
  document.addEventListener('click', (e) => {
    if (gameState.screen === 'game') {
      trackRageClick();
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (gameState.screen !== 'game') return;

    if (e.key === 'Enter') {
      // Attempt to find and click a submit button
      const submitBtn = document.querySelector('.captcha-submit-btn');
      if (submitBtn) submitBtn.click();
    }

    // Number keys for grid selection
    const num = parseInt(e.key, 10);
    if (num >= 1 && num <= 9) {
      const gridCells = document.querySelectorAll('.captcha-grid-cell');
      if (gridCells[num - 1]) {
        gridCells[num - 1].click();
      }
    }
  });

  // Focus / blur
  window.addEventListener('blur', handleBlur);
  window.addEventListener('focus', handleFocus);

  // UI Buttons
  const startBtn = $('start-btn');
  if (startBtn) startBtn.addEventListener('click', () => startGame(false));

  const playAgainBtn = $('play-again-btn');
  if (playAgainBtn) playAgainBtn.addEventListener('click', () => startGame(false));

  const leaderboardBtn = $('leaderboard-btn');
  if (leaderboardBtn) leaderboardBtn.addEventListener('click', () => {
    renderLeaderboard();
    showScreen('leaderboard');
  });

  const backBtn = $('back-btn');
  if (backBtn) backBtn.addEventListener('click', () => showScreen('landing'));

  const hintBtn = $('hint-btn');
  if (hintBtn) hintBtn.addEventListener('click', useHint);

  const skipBtn = $('skip-btn');
  if (skipBtn) skipBtn.addEventListener('click', skipCaptcha);

  const soundToggle = $('sound-toggle');
  if (soundToggle) soundToggle.addEventListener('click', () => {
    gameState.soundEnabled = !gameState.soundEnabled;
    soundToggle.textContent = gameState.soundEnabled ? '\uD83D\uDD0A' : '\uD83D\uDD07';
    soundToggle.setAttribute('aria-label', gameState.soundEnabled ? 'Mute sounds' : 'Enable sounds');
  });

  const shareBtn = $('share-btn');
  if (shareBtn) shareBtn.addEventListener('click', async () => {
    const text = generateShareText();
    const ok = await copyToClipboard(text);
    if (ok) {
      shareBtn.textContent = 'Copied!';
      setTimeout(() => { shareBtn.textContent = 'Share'; }, 2000);
    }
  });

  const dailyBtn = $('daily-btn');
  if (dailyBtn) dailyBtn.addEventListener('click', () => initDailyChallenge());

  // Detect challenge link
  const params = new URLSearchParams(window.location.search);
  if (params.has('challenge')) {
    const challengeScore = parseInt(params.get('challenge'), 10);
    if (!isNaN(challengeScore)) {
      showChallengeBanner(challengeScore);
    }
  }
}

/**
 * Show a banner indicating the player was challenged.
 * @param {number} targetScore
 */
function showChallengeBanner(targetScore) {
  const banner = document.createElement('div');
  banner.className = 'challenge-banner';
  banner.innerHTML = `\uD83D\uDCE2 You were challenged to beat <strong>${targetScore.toLocaleString()}</strong> points!`;
  const landing = $('screen-landing');
  if (landing) landing.prepend(banner);
}

// ─── Initialisation ─────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  showScreen('landing');

  // Update high score display on landing
  const hsEl = $('high-score-landing');
  if (hsEl) hsEl.textContent = gameState.highScore.toLocaleString();
});
