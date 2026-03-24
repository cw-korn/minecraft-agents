const { createFSMAgent }      = require('./agents/fsmAgent');
// const { createLLMAgent }      = require('./agents/llmAgent');       // coming soon
// const { createQLAgent }       = require('./agents/qlearningAgent'); // coming soon

// ── CLI Usage ──────────────────────────────────────────────
// node index.js fsm resourceGathering
// node index.js fsm navigation
// node index.js fsm combat

const AGENTS = {
  fsm: createFSMAgent,
};

const TASKS = ['resourceGathering', 'navigation', 'combat'];

const agentName = process.argv[2] || 'random';
const taskName  = process.argv[3] || 'survival';

if (!AGENTS[agentName]) {
  console.error(`Unknown agent: "${agentName}". Available: ${Object.keys(AGENTS).join(', ')}`);
  process.exit(1);
}

if (!TASKS.includes(taskName)) {
  console.error(`Unknown task: "${taskName}". Available: ${TASKS.join(', ')}`);
  process.exit(1);
}

console.log(`\n🤖 Starting: ${agentName} agent on task: ${taskName}\n`);

AGENTS[agentName](taskName, (result) => {
  console.log('\n📊 Final Results:');
  console.log(JSON.stringify(result.metrics, null, 2));
  process.exit(0);
});