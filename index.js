const { createFSMAgent } = require('./agents/fsmAgent');
const { createQLAgent }  = require('./agents/qlearningAgent');

// ── CLI Usage ───────────────────────────────────────────────
// node index.js qlearning combat   ← Q-learning agent (learning)
// node index.js fsm combat         ← FSM agent (baseline)

const AGENTS = {
  fsm:       createFSMAgent,
  qlearning: createQLAgent,
};

const TASKS = ['combat'];

const agentName = process.argv[2];
const taskName  = process.argv[3];

if (!agentName || !AGENTS[agentName]) {
  console.error(`Unknown agent: "${agentName}". Available: ${Object.keys(AGENTS).join(', ')}`);
  process.exit(1);
}

if (!taskName || !TASKS.includes(taskName)) {
  console.error(`Unknown task: "${taskName}". Available: ${TASKS.join(', ')}`);
  process.exit(1);
}

console.log(`\n🤖 Starting: ${agentName} agent on task: ${taskName}\n`);

AGENTS[agentName](taskName, (result) => {
  console.log('\n📊 Final Results:');
  console.log(JSON.stringify(result.metrics, null, 2));
  process.exit(0);
});
