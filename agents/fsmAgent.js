const mineflayer = require('mineflayer');
const { pathfinder, Movements, goals } = require('mineflayer-pathfinder');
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

// ── FSM States (combat only) ────────────────────────────────
const STATES = {
  SEARCH_MOB:   'SEARCH_MOB',
  APPROACH_MOB: 'APPROACH_MOB',
  ATTACK_MOB:   'ATTACK_MOB',
  FLEE:         'FLEE',
  EAT_FOOD:     'EAT_FOOD',
  IDLE:         'IDLE',
};

function createFSMAgent(taskName, onFinish) {
  const logger     = new Logger('FSMAgent', taskName);
  const taskConfig = config.tasks[taskName];

  const bot = mineflayer.createBot({
    host:     config.host,
    port:     config.port,
    username: `FSM_${taskName}`.slice(0, 16),
    version:  config.version,
    auth:     'offline',
  });

  bot.loadPlugin(pathfinder);

  let currentState = STATES.IDLE;
  let tickInterval = null;
  let taskTimer    = null;
  let isTicking    = false; // guard against overlapping async ticks

  // ── Metrics ────────────────────────────────────────────────
  let mobsKilled   = 0;
  let startPos     = null;
  let maxDistance  = 0;
  let minHealth    = null; // set after status reset, before first tick
  let stateHistory = [];
  let finished     = false;
  let setupDone    = false; // true once FSM is actually running
  let savedResult  = null;

  // ── Spawn ──────────────────────────────────────────────────
  // Uses bot.on (not once) so it fires on BOTH initial spawn AND
  // respawn after death-on-connect. setupDone prevents double setup.
  bot.on('spawn', () => {
    if (finished)  { bot.quit(); return; } // episode over — quit cleanly
    if (setupDone) return;                 // already set up, ignore extra spawns
    setupDone = true;

    logger.log(`FSM Agent spawned for task: ${taskName}`);
    startPos = bot.entity.position.clone();

    const movements = new Movements(bot);
    bot.pathfinder.setMovements(movements);

    resetStatus().then(() => giveEquipment());

    // Wait 1 second for items, equip, then give the server extra time to apply the health reset
    setTimeout(async () => {
      await equipArmor();
      await waitForFullHealth(); // wait until server confirms health=20 before recording
      bot.chat(`/effect clear ${bot.username}`); // remove saturation so it doesn't affect combat
      minHealth = 20; // baseline confirmed — start recording from here
      currentState = STATES.SEARCH_MOB;
      logger.log(`Initial state: ${currentState}`);

      taskTimer = setTimeout(() => {
        logger.log('Task duration reached.');
        finishTask();
      }, taskConfig.duration * 1000);

      tickInterval = setInterval(() => tick(), config.fsmTickInterval);
    }, 1000);
  });

  // ── Reset status ───────────────────────────────────────────
  async function resetStatus() {
    const n = bot.username;
    const { x, y, z } = config.combatArena;
    bot.chat(`/tp ${n} ${x} ${y} ${z}`);
    bot.chat(`/clear ${n}`);
    // await sleep(300);
    bot.chat(`/effect clear ${n}`);
    // await sleep(300);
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

  // ── Main tick ──────────────────────────────────────────────
  async function tick() {
    if (finished || isTicking) return;
    isTicking = true;

    try {
      stateHistory.push(currentState);
      await combatFSM();

      if (minHealth === null || bot.health < minHealth) minHealth = bot.health;
      logger.log(`Health: ${bot.health.toFixed(1)} | State: ${currentState}`);

      if (startPos) {
        const dist = bot.entity.position.distanceTo(startPos);
        if (dist > maxDistance) maxDistance = dist;
      }
    } catch (err) {
      logger.log(`Tick error: ${err.message}`);
    } finally {
      isTicking = false;
    }
  }

  // ──────────────────────────────────────────────────────────
  // COMBAT FSM
  // States: SEARCH_MOB → APPROACH_MOB → ATTACK_MOB → FLEE
  //                                   ↕
  //                               EAT_FOOD
  // ──────────────────────────────────────────────────────────
  async function combatFSM() {
    const health     = bot.health;
    const nearestMob = getNearestMob();
    const mobDist    = nearestMob
      ? bot.entity.position.distanceTo(nearestMob.position)
      : Infinity;

    switch (currentState) {

      case STATES.SEARCH_MOB:
        if (health <= 12 && hasFood())  { transitionTo(STATES.EAT_FOOD); break; }
        if (nearestMob) {
          logger.log(`Found mob: ${nearestMob.name} at distance ${mobDist.toFixed(1)}`);
          transitionTo(STATES.APPROACH_MOB);
        } else {
          wander();
        }
        break;

      case STATES.APPROACH_MOB:
        if (!nearestMob)               { transitionTo(STATES.SEARCH_MOB); break; }
        if (health < 6)                { transitionTo(STATES.FLEE); break; }
        if (health <= 12 && hasFood()) { transitionTo(STATES.EAT_FOOD); break; }
        if (mobDist <= 2.5)            { transitionTo(STATES.ATTACK_MOB); }
        else                           { moveToEntity(nearestMob); }
        break;

      case STATES.ATTACK_MOB:
        if (!nearestMob)               { transitionTo(STATES.SEARCH_MOB); break; }
        if (health < 6)                { transitionTo(STATES.FLEE); break; }
        if (health <= 12 && hasFood()) { transitionTo(STATES.EAT_FOOD); break; }
        if (mobDist > 3.5)             { transitionTo(STATES.APPROACH_MOB); break; }
        bot.attack(nearestMob);
        logger.log(`Attacking ${nearestMob.name}`);
        break;

      case STATES.FLEE:
        if (health < 6)                { fleeFrom(nearestMob); break; } // critically low — keep fleeing
        if (health <= 12 && hasFood()) { transitionTo(STATES.EAT_FOOD); break; }
        if (health > 15) {
          logger.log('Health recovered, resuming combat');
          transitionTo(STATES.SEARCH_MOB);
        } else {
          fleeFrom(nearestMob);
        }
        break;

      case STATES.EAT_FOOD:
        await eatFood();
        // After eating, resume based on whether a mob is still nearby
        if (nearestMob && mobDist <= 3.5) { transitionTo(STATES.ATTACK_MOB); }
        else if (nearestMob)              { transitionTo(STATES.APPROACH_MOB); }
        else                              { transitionTo(STATES.SEARCH_MOB); }
        break;
    }
  }

  // ── Helpers ────────────────────────────────────────────────
  function hasFood() {
    return bot.inventory.items().some(i => i.name === 'cooked_beef');
  }

  function transitionTo(newState) {
    if (newState !== currentState) {
      logger.log(`State: ${currentState} → ${newState}`);
      currentState = newState;
    }
  }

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

  function moveToEntity(entity) {
    bot.pathfinder.setGoal(new goals.GoalFollow(entity, 2), true);
  }

  function fleeFrom(entity) {
    if (!entity) { wander(); return; }
    const pos  = bot.entity.position;
    const away = pos.minus(entity.position).normalize().scaled(10).plus(pos);
    bot.pathfinder.setGoal(new goals.GoalXZ(away.x, away.z));
  }

  function wander() {
    if (bot.pathfinder.isMoving()) return; // already heading somewhere — don't reset goal
    const pos = bot.entity.position;
    bot.pathfinder.setGoal(new goals.GoalXZ(
      pos.x + (Math.random() - 0.5) * 20,
      pos.z + (Math.random() - 0.5) * 20,
    ));
    logger.log('Wandering to search for mobs...');
  }

  // ── Events ─────────────────────────────────────────────────
  bot.on('entityDead', (entity) => {
    if (HOSTILE_MOBS.includes(entity.name)) {
      mobsKilled++;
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
    finishTask();
  });

  bot.on('end',    () => { if (savedResult && onFinish) onFinish(savedResult); });
  bot.on('error',  err     => logger.log(`Error: ${err.message}`));
  bot.on('kicked', reason  => logger.log(`Kicked: ${reason}`));

  // ── Finish ─────────────────────────────────────────────────
  function finishTask() {
    if (finished) return;
    finished = true;
    clearInterval(tickInterval);
    clearTimeout(taskTimer);

    const uniqueStates = [...new Set(stateHistory)];

    logger.setMetric('mobsKilled',          mobsKilled);
    logger.setMetric('maxDistanceTraveled', maxDistance.toFixed(1));
    logger.setMetric('finalHealth',         bot.health);
    logger.setMetric('minHealthReached',    minHealth);
    logger.setMetric('finalFood',           bot.food);
    logger.setMetric('statesVisited',       uniqueStates);

    savedResult = logger.save();

    if (bot.health > 0) {
      bot.quit(); // alive — quit immediately
    }
    // Dead — spawn handler will quit after server-side respawn
  }

  return bot;
}

module.exports = { createFSMAgent };
