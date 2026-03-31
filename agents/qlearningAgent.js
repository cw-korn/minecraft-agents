const mineflayer = require('mineflayer');
const { pathfinder, Movements } = require('mineflayer-pathfinder');
const fs   = require('fs');
const path = require('path');
const config = require('../config');
const Logger = require('../logger');

// ── Hostile mob list ───────────────────────────────────────
const HOSTILE_MOBS = [
  // Undead
  'zombie', 'zombie_villager', 'husk', 'drowned', 'zombie_horse',
  'skeleton', 'stray', 'wither_skeleton', 'skeleton_horse',
  'phantom', 'zoglin',
  // Arthropods
  'spider', 'cave_spider', 'silverfish', 'endermite',
  // Illagers & friends
  'creeper', 'witch', 'pillager', 'vindicator', 'evoker', 'illusioner',
  'vex', 'ravager',
  // Nether
  'blaze', 'ghast', 'magma_cube', 'hoglin',
  'piglin', 'piglin_brute', 'zombified_piglin',
  // End
  'enderman', 'shulker', 'guardian', 'elder_guardian',
  // Misc
  'slime', 'warden', 'breeze',
];

// ── Action space ───────────────────────────────────────────
// Raw player-style controls — no pathfinder.
// The agent learns which physical input to press each tick.
const ACTIONS = ['attack', 'moveForward', 'moveBack', 'moveLeft', 'moveRight', 'jump', 'idle'];

// ── Persistence paths ──────────────────────────────────────
const RESULTS_DIR  = path.join(__dirname, '../results');
const QTABLE_PATH  = path.join(RESULTS_DIR, 'qtable_combat.json');
const EPSILON_PATH = path.join(RESULTS_DIR, 'epsilon.json');

function createQLAgent(taskName, onFinish) {
  const logger     = new Logger('QLAgent', taskName);
  const taskConfig = config.tasks[taskName];
  const ql         = config.qlearning;

  // Ensure results/ exists before we try to write there
  if (!fs.existsSync(RESULTS_DIR)) fs.mkdirSync(RESULTS_DIR, { recursive: true });

  // ── Load Q-table ──────────────────────────────────────────
  // Persists across runs — the agent gets smarter every episode.
  // Format: { "stateKey": { "action": qValue, ... } }
  let qtable = {};
  if (fs.existsSync(QTABLE_PATH)) {
    qtable = JSON.parse(fs.readFileSync(QTABLE_PATH, 'utf8'));
    logger.log(`Loaded Q-table with ${Object.keys(qtable).length} states`);
  } else {
    logger.log('Starting with a fresh Q-table');
  }

  // ── Load epsilon ──────────────────────────────────────────
  // Epsilon decays each episode: starts at 0.3 (30% random), converges to 0.05.
  // This means early runs explore a lot; later runs exploit what was learned.
  let epsilon = ql.epsilon;
  if (fs.existsSync(EPSILON_PATH)) {
    epsilon = JSON.parse(fs.readFileSync(EPSILON_PATH, 'utf8')).epsilon;
    logger.log(`Loaded epsilon: ${epsilon.toFixed(4)}`);
  }

  // ── Bot ────────────────────────────────────────────────────
  const bot = mineflayer.createBot({
    host:     config.host,
    port:     config.port,
    username: 'QL_combat',
    version:  config.version,
    auth:     'offline',
  });

  bot.loadPlugin(pathfinder);

  // ── Runtime vars ───────────────────────────────────────────
  let mobsKilled   = 0;
  let totalReward  = 0;
  let survivalTime = 0;    // seconds survived this episode
  let finished     = false;
  let isTicking    = false; // guard against overlapping async ticks
  let tickInterval = null;
  let taskTimer    = null;
  let minHealth    = null; // set after status reset, before first tick
  let setupDone    = false; // true once QL agent is actually running
  let savedResult  = null;

  // Carried from previous tick for reward calculation
  let prevState       = null;
  let prevAction      = null;
  let prevHealth      = 20;
  let attackedInRange = false; // did last tick's attack land?

  // ── Spawn ──────────────────────────────────────────────────
  // Uses bot.on (not once) so it fires on BOTH initial spawn AND
  // respawn after death-on-connect. setupDone prevents double setup.
  bot.on('spawn', () => {
    if (finished)  { bot.quit(); return; } // episode over — quit cleanly
    if (setupDone) return;                 // already set up, ignore extra spawns
    setupDone = true;

    logger.log('QL Combat Agent spawned');

    const movements = new Movements(bot);
    bot.pathfinder.setMovements(movements);

    // Reset status then give equipment (awaited so commands don't race)
    resetStatus().then(() => giveEquipment());

    // Wait 1 second for items, equip, then give the server extra time to apply the health reset
    setTimeout(async () => {
      await equipArmor();
      await waitForFullHealth(); // wait until server confirms health=20 before recording
      bot.chat(`/effect clear ${bot.username}`); // remove saturation so it doesn't affect combat
      minHealth = 20; // baseline confirmed — start recording from here
      prevHealth = bot.health;
      logger.log(`Episode starting — epsilon: ${epsilon.toFixed(4)}`);

      taskTimer = setTimeout(() => {
        logger.log('Task duration reached.');
        finishTask();
      }, taskConfig.duration * 1000);

      tickInterval = setInterval(() => tick(), ql.tickInterval);
    }, 1000);
  });

  // ── Reset status ───────────────────────────────────────────
  async function resetStatus() {
    const n = bot.username;
    const { x, y, z } = config.combatArena;
    bot.chat(`/tp ${n} ${x} ${y} ${z}`);
    bot.chat(`/clear ${n}`);
    bot.chat(`/effect clear ${n}`);
    bot.chat(`/effect give ${n} minecraft:regeneration 30 5 true`);
    bot.chat(`/effect give ${n} minecraft:saturation 30 255 true`);
    logger.log(`Status reset: teleported to arena (${x}, ${y}, ${z}), effects cleared, health and food restored`);
  }

  function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

  function waitForFullHealth() {
    return new Promise(resolve => {
      if (bot.health >= 20) { resolve(); return; }
      const onHealth = () => {
        if (bot.health >= 20) {
          bot.off('health', onHealth);
          resolve();
        }
      };
      bot.on('health', onHealth);
      setTimeout(() => { bot.off('health', onHealth); resolve(); }, 30000); // 30s fallback
    });
  }

  // ── Give equipment ─────────────────────────────────────────
  function giveEquipment() {
    const n = bot.username;
    bot.chat(`/give ${n} minecraft:iron_sword 1`);
    bot.chat(`/give ${n} minecraft:iron_helmet 1`);
    bot.chat(`/give ${n} minecraft:iron_chestplate 1`);
    bot.chat(`/give ${n} minecraft:iron_leggings 1`);
    bot.chat(`/give ${n} minecraft:iron_boots 1`);
    bot.chat(`/give ${n} minecraft:cooked_beef 10`);
    logger.log('Equipment requested via /give');
  }

  // ── Equip armor and weapon ──────────────────────────────────
  async function equipArmor() {
    const slots = [
      { name: 'iron_helmet',     dest: 'head'  },
      { name: 'iron_chestplate', dest: 'torso' },
      { name: 'iron_leggings',   dest: 'legs'  },
      { name: 'iron_boots',      dest: 'feet'  },
      { name: 'iron_sword',      dest: 'hand'  },
    ];
    for (const { name, dest } of slots) {
      const item = bot.inventory.items().find(i => i.name === name);
      if (item) {
        try {
          await bot.equip(item, dest);
          logger.log(`Equipped ${name} to ${dest}`);
        } catch (err) {
          logger.log(`Failed to equip ${name}: ${err.message}`);
        }
      } else {
        logger.log(`Item not found in inventory: ${name}`);
      }
    }
  }

  // ── Eat food ───────────────────────────────────────────────
  async function eatFood() {
    const food = bot.inventory.items().find(i => i.name === 'cooked_beef');
    if (!food) return;
    try {
      await bot.equip(food, 'hand');
      await bot.consume();
      // re-equip sword after eating
      const sword = bot.inventory.items().find(i => i.name === 'iron_sword');
      if (sword) await bot.equip(sword, 'hand');
      logger.log(`Ate cooked beef — health: ${bot.health.toFixed(1)}`);
    } catch (err) {
      logger.log(`Failed to eat: ${err.message}`);
    }
  }

  // ── Main tick (async — needs bot.lookAt) ───────────────────
  async function tick() {
    if (finished || isTicking) return;
    isTicking = true;

    try {
      survivalTime += ql.tickInterval / 1000;

      // Eat if health is low and food is available
      if (bot.health <= 12) await eatFood();

      // Step 1 — observe state
      const state = getState();

      // Step 2 — calculate reward for the action taken last tick
      const reward = calculateReward();
      totalReward += reward;

      // Step 3 — update Q-table using the Bellman equation
      if (prevState !== null && prevAction !== null) {
        updateQ(prevState, prevAction, reward, state);
      }

      // Step 4 — choose next action (epsilon-greedy)
      const action = chooseAction(state);
      logger.log(`Health: ${bot.health.toFixed(1)} | State: ${state} | Action: ${action} | Reward: ${reward.toFixed(2)} | ε: ${epsilon.toFixed(3)}`);

      // Step 5 — execute and record whether attack landed
      attackedInRange = false;
      await executeAction(action);

      // Step 6 — save for next tick
      prevState  = state;
      prevAction = action;
      prevHealth = bot.health;
      if (minHealth === null || bot.health < minHealth) minHealth = bot.health;

    } catch (err) {
      logger.log(`Tick error: ${err.message}`);
    } finally {
      isTicking = false;
    }
  }

  // ── State builder ──────────────────────────────────────────
  // State key format: "healthBucket_mobDistBucket_mobHealthBucket"
  // Example: "high_close_mid" means bot is healthy, mob is close, mob is half health
  function getState() {
    // Bot health
    const h = bot.health;
    const healthBucket = h <= 7 ? 'low' : h <= 14 ? 'mid' : 'high';

    // Nearest mob
    const mob     = getNearestMob();
    const mobDist = mob ? bot.entity.position.distanceTo(mob.position) : Infinity;

    // Mob distance bucket
    const mobDistBucket =
      mobDist === Infinity ? 'none'  :
      mobDist <= 3         ? 'close' :
      mobDist <= 8         ? 'mid'   : 'far';

    // Mob health bucket (mob.health is 0–20 for a zombie)
    const mobHealthBucket = getMobHealthBucket(mob);

    return `${healthBucket}_${mobDistBucket}_${mobHealthBucket}`;
  }

  function getMobHealthBucket(mob) {
    if (!mob || mob.health == null) return 'none';
    if (mob.health <= 7)  return 'low';
    if (mob.health <= 14) return 'mid';
    return 'high';
  }

  // ── Reward function ────────────────────────────────────────
  // Evaluated at the START of each tick based on what happened since the last tick.
  function calculateReward() {
    let reward = -0.1; // small tick penalty — encourages the agent to act efficiently

    // Penalise damage taken (proportional)
    const damageTaken = prevHealth - bot.health;
    if (damageTaken > 0) reward -= damageTaken;

    // Reward landing an attack on the mob
    if (attackedInRange) reward += 1;

    return reward;
  }

  // ── Q-table helpers ────────────────────────────────────────

  // Returns Q-value for (state, action), defaulting to 0 for unseen pairs
  function getQ(state, action) {
    if (!qtable[state])                      qtable[state] = {};
    if (qtable[state][action] === undefined) qtable[state][action] = 0;
    return qtable[state][action];
  }

  // Bellman equation: Q(s,a) ← Q(s,a) + α · [r + γ · max_a' Q(s',a') − Q(s,a)]
  // α = learning rate (how fast Q-values update)
  // γ = discount factor (how much future rewards matter)
  function updateQ(state, action, reward, nextState) {
    const currentQ = getQ(state, action);
    const maxNextQ = Math.max(...ACTIONS.map(a => getQ(nextState, a)));
    qtable[state][action] = currentQ + ql.alpha * (reward + ql.gamma * maxNextQ - currentQ);
  }

  // ── Epsilon-greedy action selection ────────────────────────
  // epsilon = probability of choosing a RANDOM action (exploration)
  // 1-epsilon = probability of choosing the BEST known action (exploitation)
  function chooseAction(state) {
    if (Math.random() < epsilon) {
      // Explore: try something random to discover new state-action values
      return ACTIONS[Math.floor(Math.random() * ACTIONS.length)];
    }
    // Exploit: pick the action with the highest Q-value for this state
    return ACTIONS.reduce((best, a) =>
      getQ(state, a) > getQ(state, best) ? a : best
    , ACTIONS[0]);
  }

  // ── Execute action ─────────────────────────────────────────
  // Uses raw control states (forward/back/left/right/jump) — no pathfinder.
  // The bot looks at the mob first so "forward" means "toward mob".
  async function executeAction(action) {
    bot.clearControlStates(); // always reset before setting new ones

    const mob = getNearestMob();

    // Look at mob before acting (except idle)
    if (mob && action !== 'idle') {
      try {
        await bot.lookAt(mob.position.offset(0, mob.height * 0.9, 0));
      } catch (_) { /* entity may have disappeared */ }
    }

    switch (action) {
      case 'attack':
        if (mob) {
          const dist = bot.entity.position.distanceTo(mob.position);
          if (dist < 3.5) {
            bot.attack(mob);
            attackedInRange = true; // reward +1 will be applied next tick
          }
        }
        break;

      case 'moveForward': bot.setControlState('forward', true); break;
      case 'moveBack':    bot.setControlState('back',    true); break;
      case 'moveLeft':    bot.setControlState('left',    true); break;
      case 'moveRight':   bot.setControlState('right',   true); break;
      case 'jump':        bot.setControlState('jump',    true); break;
      case 'idle':        /* all states cleared above */        break;
    }
  }

  // ── Helpers ────────────────────────────────────────────────
  function getNearestMob() {
    const candidates = Object.values(bot.entities).filter(e =>
      e !== bot.entity &&
      HOSTILE_MOBS.includes(e.name) &&
      bot.entity.position.distanceTo(e.position) < 20
    );
    if (!candidates.length) return null;
    return candidates.reduce((nearest, e) =>
      bot.entity.position.distanceTo(e.position) <
      bot.entity.position.distanceTo(nearest.position) ? e : nearest
    );
  }

  // ── Events ─────────────────────────────────────────────────
  bot.on('entityDead', (entity) => {
    if (HOSTILE_MOBS.includes(entity.name)) {
      mobsKilled++;
      totalReward += 10; // large reward for killing a mob
      logger.log(`Mob killed: ${entity.name}. Total: ${mobsKilled}`);
    }
  });

  bot.on('death', () => {
    if (!setupDone) {
      // Bot connected in dead state — ignore, let respawn handle it
      logger.log('Pre-start death detected, waiting for respawn...');
      return;
    }
    logger.log('Bot died!');
    minHealth = 0;
    totalReward -= 20; // large penalty for dying
    finishTask();
  });
  bot.on('end', () => { if (savedResult && onFinish) onFinish(savedResult); });

  bot.on('error',  err    => logger.log(`Error: ${err.message}`));
  bot.on('kicked', reason => logger.log(`Kicked: ${reason}`));

  // ── Finish episode ─────────────────────────────────────────
  function finishTask() {
    if (finished) return;
    finished = true;
    clearInterval(tickInterval);
    clearTimeout(taskTimer);
    bot.clearControlStates();

    // Decay epsilon: agent explores less as it accumulates knowledge
    const newEpsilon = Math.max(0.05, epsilon * 0.95);
    logger.log(`Epsilon: ${epsilon.toFixed(4)} → ${newEpsilon.toFixed(4)}`);
    epsilon = newEpsilon;

    // Save Q-table and epsilon to results/ for next episode
    fs.writeFileSync(QTABLE_PATH,  JSON.stringify(qtable, null, 2));
    fs.writeFileSync(EPSILON_PATH, JSON.stringify({ epsilon }, null, 2));
    logger.log(`Q-table saved — ${Object.keys(qtable).length} states learned`);

    logger.setMetric('mobsKilled',       mobsKilled);
    logger.setMetric('survivalTime',     survivalTime.toFixed(1));
    logger.setMetric('totalReward',      totalReward.toFixed(2));
    logger.setMetric('statesLearned',    Object.keys(qtable).length);
    logger.setMetric('epsilon',          epsilon.toFixed(4));
    logger.setMetric('finalHealth',      bot.health);
    logger.setMetric('minHealthReached', minHealth);

    savedResult = logger.save();

    if (bot.health > 0) {
      // Bot is alive (timeout/other) — safe to quit immediately
      bot.quit();
    }
    // If bot just died (health=0), the spawn handler above will quit
    // AFTER mineflayer auto-respawns, so server saves bot as alive not dead
  }

  return bot;
}

module.exports = { createQLAgent };
