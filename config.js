require('dotenv').config();

module.exports = {
//   host: process.env.MINECRAFT_HOST || 'localhost',
  host: 'localhost',
  port: parseInt(process.env.MINECRAFT_PORT) || 25565,
  version: '1.21.11',

  // Task settings
  tasks: {
    resourceGathering: { duration: 60 },  // seconds to gather blocks
    navigation:        { duration: 60 },  // seconds to explore/travel
    combat:            { duration: 60 },  // seconds to fight mobs
  },

  // FSM agent - how often it re-evaluates state (ms)
  fsmTickInterval: 500,

  // LLM agent - how often it asks Claude for a decision (ms)
  llmTickInterval: 2000,

  // Q-learning agent settings
  qlearning: {
    tickInterval: 500,
    alpha: 0.1,        // learning rate
    gamma: 0.9,        // discount factor
    epsilon: 0.3,      // exploration rate
  },
};