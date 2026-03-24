const mineflayer = require('mineflayer');
const { pathfinder, Movements, goals } = require('mineflayer-pathfinder');
const config = require('../config');
const Logger = require('../logger');

// ── FSM States ─────────────────────────────────────────────
const STATES = {
  // Combat states
  SEARCH_MOB:   'SEARCH_MOB',
  APPROACH_MOB: 'APPROACH_MOB',
  ATTACK_MOB:   'ATTACK_MOB',
  FLEE:         'FLEE',

  // Resource gathering states
  SEARCH_BLOCK: 'SEARCH_BLOCK',
  MOVE_TO_BLOCK:'MOVE_TO_BLOCK',
  MINE_BLOCK:   'MINE_BLOCK',

  // Navigation states
  EXPLORE:      'EXPLORE',
  AVOID_DANGER: 'AVOID_DANGER',

  // Shared
  IDLE:         'IDLE',
};

function createFSMAgent(taskName, onFinish) {
  const logger = new Logger('FSMAgent', taskName);
  const taskConfig = config.tasks[taskName];

  const bot = mineflayer.createBot({
    host: config.host,
    port: config.port,
    username: `FSM_${taskName}`.slice(0, 16),
    version: config.version,
    auth: 'offline',
  });

  bot.loadPlugin(pathfinder);

  let currentState = STATES.IDLE;
  let tickInterval = null;
  let taskTimer = null;

  // ── Metrics ────────────────────────────────────────────────
  let blocksCollected = 0;
  let mobsKilled = 0;
  let startPos = null;
  let maxDistance = 0;
  let stateHistory = [];
  let isMining = false;
  let finished = false;

  // ── Spawn ──────────────────────────────────────────────────
  bot.once('spawn', () => {
    logger.log(`FSM Agent spawned for task: ${taskName}`);
    startPos = bot.entity.position.clone();

    const movements = new Movements(bot);
    movements.canDig = true;
    bot.pathfinder.setMovements(movements);

    // Set initial state based on task
    if (taskName === 'combat')            currentState = STATES.SEARCH_MOB;
    else if (taskName === 'resourceGathering') currentState = STATES.SEARCH_BLOCK;
    else if (taskName === 'navigation')   currentState = STATES.EXPLORE;

    logger.log(`Initial state: ${currentState}`);

    taskTimer = setTimeout(() => {
      logger.log('Task duration reached.');
      finishTask();
    }, taskConfig.duration * 1000);

    tickInterval = setInterval(() => tick(), config.fsmTickInterval);
  });

  // ── Main tick ──────────────────────────────────────────────
  function tick() {
    stateHistory.push(currentState);

    if (taskName === 'combat')            combatFSM();
    else if (taskName === 'resourceGathering') gatherFSM();
    else if (taskName === 'navigation')   navigationFSM();

    // Track distance for all tasks
    if (startPos) {
      const dist = bot.entity.position.distanceTo(startPos);
      if (dist > maxDistance) maxDistance = dist;
    }
  }

  // ──────────────────────────────────────────────────────────
  // COMBAT FSM
  // States: SEARCH_MOB → APPROACH_MOB → ATTACK_MOB → FLEE
  // ──────────────────────────────────────────────────────────
  function combatFSM() {
    const health = bot.health;
    const nearestMob = getNearestMob();
    const mobDist = nearestMob
      ? bot.entity.position.distanceTo(nearestMob.position)
      : Infinity;

    switch (currentState) {

      case STATES.SEARCH_MOB:
        if (nearestMob) {
          logger.log(`Found mob: ${nearestMob.name} at distance ${mobDist.toFixed(1)}`);
          transitionTo(STATES.APPROACH_MOB);
        } else {
          // Wander to find mobs
          wander();
        }
        break;

      case STATES.APPROACH_MOB:
        if (!nearestMob) { transitionTo(STATES.SEARCH_MOB); break; }
        if (health < 6)  { transitionTo(STATES.FLEE); break; }
        if (mobDist <= 2.5) {
          transitionTo(STATES.ATTACK_MOB);
        } else {
          moveToEntity(nearestMob);
        }
        break;

      case STATES.ATTACK_MOB:
        if (!nearestMob) { transitionTo(STATES.SEARCH_MOB); break; }
        if (health < 6)  { transitionTo(STATES.FLEE); break; }
        if (mobDist > 3.5) { transitionTo(STATES.APPROACH_MOB); break; }
        bot.attack(nearestMob);
        logger.log(`Attacking ${nearestMob.name}`);
        break;

      case STATES.FLEE:
        if (health > 15) {
          logger.log('Health recovered, resuming combat');
          transitionTo(STATES.SEARCH_MOB);
        } else {
          fleeFrom(nearestMob);
        }
        break;
    }
  }

  // ──────────────────────────────────────────────────────────
  // RESOURCE GATHERING FSM
  // States: SEARCH_BLOCK → MOVE_TO_BLOCK → MINE_BLOCK
  // ──────────────────────────────────────────────────────────
  const VALUABLE_BLOCKS = ['oak_log', 'birch_log', 'spruce_log', 'stone', 'coal_ore', 'iron_ore', 'grass_block', 'dirt'];

  function gatherFSM() {
    const nearestBlock = getNearestBlock(VALUABLE_BLOCKS);
    const blockDist = nearestBlock
      ? bot.entity.position.distanceTo(nearestBlock.position)
      : Infinity;

    switch (currentState) {

      case STATES.SEARCH_BLOCK:
        if (nearestBlock) {
          logger.log(`Found block: ${nearestBlock.name} at distance ${blockDist.toFixed(1)}`);
          transitionTo(STATES.MOVE_TO_BLOCK);
        } else {
          wander();
        }
        break;

      case STATES.MOVE_TO_BLOCK:
        if (!nearestBlock) { transitionTo(STATES.SEARCH_BLOCK); break; }
        if (blockDist <= 3) {
          transitionTo(STATES.MINE_BLOCK);
        } else {
          bot.pathfinder.setGoal(
            new goals.GoalBlock(
              nearestBlock.position.x,
              nearestBlock.position.y,
              nearestBlock.position.z
            )
          );
        }
        break;

      case STATES.MINE_BLOCK:
        if (!nearestBlock || blockDist > 4) {
          isMining = false;
          transitionTo(STATES.SEARCH_BLOCK);
          break;
        }
        if (!isMining) {
          isMining = true;
          bot.dig(nearestBlock).then(() => {
            blocksCollected++;
            logger.log(`Mined block. Total: ${blocksCollected}`);
            isMining = false;
            transitionTo(STATES.SEARCH_BLOCK);
          }).catch(() => {
            isMining = false;
            transitionTo(STATES.SEARCH_BLOCK);
          });
        }
        break;
    }
  }

  // ──────────────────────────────────────────────────────────
  // NAVIGATION FSM
  // States: EXPLORE ↔ AVOID_DANGER
  // ──────────────────────────────────────────────────────────
  let exploreTarget = null;

  function navigationFSM() {
    const health = bot.health;
    const nearestMob = getNearestMob();
    const mobDist = nearestMob
      ? bot.entity.position.distanceTo(nearestMob.position)
      : Infinity;

    switch (currentState) {

      case STATES.EXPLORE:
        if (health < 8 || mobDist < 5) {
          transitionTo(STATES.AVOID_DANGER);
          break;
        }
        // Pick a new explore target if none or reached
        if (!exploreTarget || bot.entity.position.distanceTo(exploreTarget) < 3) {
          exploreTarget = getExploreTarget();
          logger.log(`New explore target: ${JSON.stringify(exploreTarget)}`);
        }
        bot.pathfinder.setGoal(
          new goals.GoalXZ(exploreTarget.x, exploreTarget.z)
        );
        break;

      case STATES.AVOID_DANGER:
        if (health > 15 && mobDist > 8) {
          transitionTo(STATES.EXPLORE);
        } else {
          fleeFrom(nearestMob);
        }
        break;
    }
  }

  // ── Helpers ────────────────────────────────────────────────
  function transitionTo(newState) {
    if (newState !== currentState) {
      logger.log(`State: ${currentState} → ${newState}`);
      currentState = newState;
    }
  }

  function getNearestMob() {
    const hostileMobs = ['zombie', 'skeleton', 'creeper', 'spider', 'enderman', 'witch'];
    const candidates = Object.values(bot.entities).filter(e =>
      e !== bot.entity &&
      hostileMobs.includes(e.name) &&
      bot.entity.position.distanceTo(e.position) < 20
    );
    if (candidates.length === 0) return null;
    return candidates.reduce((nearest, e) =>
      bot.entity.position.distanceTo(e.position) <
      bot.entity.position.distanceTo(nearest.position) ? e : nearest
    );
  }

  function getNearestBlock(blockNames) {
    for (const name of blockNames) {
      const block = bot.findBlock({
        matching: bot.registry.blocksByName[name]?.id,
        maxDistance: 16,
      });
      if (block) return block;
    }
    return null;
  }

  function moveToEntity(entity) {
    bot.pathfinder.setGoal(
      new goals.GoalFollow(entity, 2), true
    );
  }

  function fleeFrom(entity) {
    if (!entity) { wander(); return; }
    const pos = bot.entity.position;
    const away = pos.minus(entity.position).normalize().scaled(10).plus(pos);
    bot.pathfinder.setGoal(new goals.GoalXZ(away.x, away.z));
  }

  function wander() {
    const pos = bot.entity.position;
    const target = {
      x: pos.x + (Math.random() - 0.5) * 20,
      z: pos.z + (Math.random() - 0.5) * 20,
    };
    bot.pathfinder.setGoal(new goals.GoalXZ(target.x, target.z));
  }

  function getExploreTarget() {
    const pos = bot.entity.position;
    return {
      x: pos.x + (Math.random() - 0.5) * 40,
      z: pos.z + (Math.random() - 0.5) * 40,
    };
  }

  // ── Events ─────────────────────────────────────────────────
  bot.on('entityDead', (entity) => {
    const hostileMobs = ['zombie', 'skeleton', 'creeper', 'spider', 'enderman'];
    if (hostileMobs.includes(entity.name)) {
      mobsKilled++;
      logger.log(`Mob killed: ${entity.name}. Total: ${mobsKilled}`);
    }
  });

  bot.on('death', () => {
    logger.log('Bot died!');
    finishTask();
  });

  bot.on('error', (err) => logger.log(`Error: ${err.message}`));
  bot.on('kicked', (reason) => logger.log(`Kicked: ${reason}`));

  // ── Finish ─────────────────────────────────────────────────
  function finishTask() {
    if (finished) return;
    finished = true;
    clearInterval(tickInterval);
    clearTimeout(taskTimer);

    // Count unique states visited
    const uniqueStates = [...new Set(stateHistory)];

    logger.setMetric('blocksCollected', blocksCollected);
    logger.setMetric('mobsKilled', mobsKilled);
    logger.setMetric('maxDistanceTraveled', maxDistance.toFixed(1));
    logger.setMetric('finalHealth', bot.health);
    logger.setMetric('finalFood', bot.food);
    logger.setMetric('statesVisited', uniqueStates);

    const result = logger.save();
    bot.quit();
    if (onFinish) onFinish(result);
  }

  return bot;
}

module.exports = { createFSMAgent };