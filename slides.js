const pptxgen = require('pptxgenjs');

// ── Palette — minimal two-tone ──────────────────────────────
const C = {
  black:  '1E293B',   // headings
  body:   '334155',   // body text
  muted:  '94A3B8',   // captions / labels
  accent: '0D9488',   // teal — used sparingly
  line:   'E2E8F0',   // divider lines
  white:  'FFFFFF',
};

// ── Shared helpers ───────────────────────────────────────────
const MARGIN = 0.6;   // slide left/right margin
const W      = 10 - MARGIN * 2;   // usable width = 8.8"

// Draw a single horizontal rule
function rule(s, y, color) {
  s.addShape('rect', {
    x: MARGIN, y, w: W, h: 0.02,
    fill: { color: color || C.line },
    line: { color: color || C.line, width: 0 },
  });
}

// Section label above title (small caps-style)
function label(s, text) {
  s.addText(text.toUpperCase(), {
    x: MARGIN, y: 0.32, w: W, h: 0.25,
    fontSize: 9, color: C.accent, bold: true,
    fontFace: 'Calibri', charSpacing: 2, margin: 0,
  });
}

// Slide title + rule below
function title(s, text) {
  s.addText(text, {
    x: MARGIN, y: 0.6, w: W, h: 0.72,
    fontSize: 28, bold: true, color: C.black,
    fontFace: 'Georgia', margin: 0,
  });
  rule(s, 1.38, C.accent);
}

// Body text helper
function body(s, x, y, w, h, textOrRuns, opts = {}) {
  s.addText(textOrRuns, {
    x, y, w, h,
    fontSize: opts.size || 12, color: opts.color || C.body,
    fontFace: 'Calibri', valign: 'top', margin: 0,
    ...opts,
  });
}

// ═══════════════════════════════════════════════════════════
// Slide 1 — Title
// ═══════════════════════════════════════════════════════════
function slide01(pres) {
  const s = pres.addSlide();

  // Thin accent bar at top
  s.addShape('rect', {
    x: 0, y: 0, w: 10, h: 0.08,
    fill: { color: C.accent }, line: { color: C.accent, width: 0 },
  });

  s.addText('Comparing AI Agent Approaches\nin Minecraft Combat', {
    x: MARGIN, y: 1.1, w: W, h: 1.9,
    fontSize: 38, bold: true, color: C.black,
    fontFace: 'Georgia', lineSpacingMultiple: 1.2, margin: 0,
  });

  s.addText('A Rule-Based Agent for Minecraft Combat', {
    x: MARGIN, y: 3.1, w: W, h: 0.5,
    fontSize: 20, color: C.accent, italic: true,
    fontFace: 'Georgia', margin: 0,
  });

  rule(s, 3.72);

  s.addText('School of Information Science, JAIST  ·  Ikeda Laboratory  ·  April 2026', {
    x: MARGIN, y: 3.88, w: W, h: 0.35,
    fontSize: 11, color: C.muted, fontFace: 'Calibri', margin: 0,
  });
}

// ═══════════════════════════════════════════════════════════
// Slide 2 — Project Overview
// ═══════════════════════════════════════════════════════════
function slide02(pres) {
  const s = pres.addSlide();
  label(s, 'Overview');
  title(s, 'Project Overview');

  // Goal
  s.addText('Research Goal', {
    x: MARGIN, y: 1.55, w: W, h: 0.3,
    fontSize: 11, bold: true, color: C.accent, fontFace: 'Calibri', margin: 0,
  });
  s.addText(
    'Build and evaluate a rule-based FSM agent in a standardized Minecraft combat environment, measuring kills, survivability, and behavioral patterns. A learning-based agent (Q-learning) is planned as a next step.',
    { x: MARGIN, y: 1.88, w: W, h: 0.7, fontSize: 12, color: C.body, fontFace: 'Calibri', margin: 0 }
  );

  rule(s, 2.72);

  // Three columns
  const cols = [
    {
      head: 'Original Scope',
      items: ['FSM + Q-learning + LLM (Groq)', '3 tasks: combat, farming, crafting'],
    },
    {
      head: 'What Changed',
      items: ['LLM dropped — API cost & rate limits', 'Farming & crafting removed', 'Focus narrowed to combat only'],
    },
    {
      head: 'Current Focus',
      items: ['FSM combat agent (implemented)', 'Combat-only, single arena', 'Q-learning agent (planned)'],
    },
  ];

  cols.forEach(({ head, items }, i) => {
    const x = MARGIN + i * (W / 3);
    const cw = W / 3 - 0.15;
    s.addText(head, { x, y: 2.88, w: cw, h: 0.3, fontSize: 11, bold: true, color: C.black, fontFace: 'Georgia', margin: 0 });
    s.addText(
      items.map((t, j) => ({ text: t, options: j < items.length - 1 ? { bullet: true, breakLine: true } : { bullet: true } })).flat(),
      { x, y: 3.22, w: cw, h: 2.2, fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0 }
    );
  });
}

// ═══════════════════════════════════════════════════════════
// Slide 3 — Direction Changes
// ═══════════════════════════════════════════════════════════
function slide03(pres) {
  const s = pres.addSlide();
  label(s, 'Journey');
  title(s, 'Direction Changes');

  const steps = [
    { num: '1', head: 'Initial Design', text: 'Three agents (FSM, Q-learning, LLM) across three task environments: combat, farming, crafting.' },
    { num: '2', head: 'LLM Agent Dropped', text: 'Groq API rate limits and per-request latency made real-time Minecraft control impractical. Cost was also a concern.' },
    { num: '3', head: 'Tasks Narrowed to Combat', text: 'Farming and crafting removed to keep the comparison focused and reduce setup complexity.' },
    { num: '4', head: 'Infrastructure Built', text: 'Built the FSM agent, full experiment reset pipeline, metrics logging, and learned Minecraft command blocks, command syntax, and redstone for arena setup.' },
  ];

  steps.forEach(({ num, head, text }, i) => {
    const y = 1.58 + i * 1.0;

    // Number
    s.addText(num, {
      x: MARGIN, y, w: 0.35, h: 0.35,
      fontSize: 13, bold: true, color: C.accent,
      fontFace: 'Georgia', align: 'center', margin: 0,
    });

    // Heading
    s.addText(head, {
      x: MARGIN + 0.45, y: y + 0.01, w: W - 0.45, h: 0.3,
      fontSize: 13, bold: true, color: C.black,
      fontFace: 'Georgia', margin: 0,
    });

    // Body
    s.addText(text, {
      x: MARGIN + 0.45, y: y + 0.35, w: W - 0.45, h: 0.52,
      fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0,
    });

    if (i < steps.length - 1) rule(s, y + 0.93);
  });
}

// ═══════════════════════════════════════════════════════════
// Slide 4 — FSM Agent
// ═══════════════════════════════════════════════════════════
function slide04(pres) {
  const s = pres.addSlide();
  label(s, 'FSM Agent');
  title(s, 'Finite State Machine Agent');

  // Left column — description
  const lw = 3.8;
  s.addText('Design', { x: MARGIN, y: 1.55, w: lw, h: 0.28, fontSize: 11, bold: true, color: C.accent, fontFace: 'Calibri', margin: 0 });
  s.addText(
    'A deterministic, rule-based controller. State transitions are hard-coded by hand — no learning. Serves as the baseline for comparison.',
    { x: MARGIN, y: 1.87, w: lw, h: 0.75, fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0 }
  );

  s.addText('States & Logic', { x: MARGIN, y: 2.72, w: lw, h: 0.28, fontSize: 11, bold: true, color: C.accent, fontFace: 'Calibri', margin: 0 });

  const states = [
    ['SEARCH_MOB',   'Wander until a hostile mob is detected within 20 blocks'],
    ['APPROACH_MOB', 'Pathfind toward the nearest mob'],
    ['ATTACK_MOB',   'Melee attack when within 2.5 blocks'],
    ['FLEE',         'Retreat when HP < 6; resume when HP > 15'],
  ];
  states.forEach(([name, desc], i) => {
    const y = 3.05 + i * 0.55;
    s.addText(name, { x: MARGIN, y, w: 1.7, h: 0.3, fontSize: 9.5, bold: true, color: C.black, fontFace: 'Consolas', margin: 0 });
    s.addText(desc,  { x: MARGIN + 1.75, y, w: lw - 1.75, h: 0.45, fontSize: 10.5, color: C.body, fontFace: 'Calibri', margin: 0 });
  });

  // Vertical divider
  s.addShape('rect', { x: MARGIN + lw + 0.3, y: 1.5, w: 0.02, h: 4.0, fill: { color: C.line }, line: { color: C.line, width: 0 } });

  // Right column — transition summary
  const rx = MARGIN + lw + 0.5;
  const rw = W - lw - 0.5;
  s.addText('Transitions', { x: rx, y: 1.55, w: rw, h: 0.28, fontSize: 11, bold: true, color: C.accent, fontFace: 'Calibri', margin: 0 });

  const transitions = [
    'SEARCH → APPROACH  when mob detected',
    'APPROACH → ATTACK  when distance ≤ 2.5 blocks',
    'ATTACK → FLEE      when HP < 6',
    'FLEE → SEARCH      when HP > 15',
    'Any → SEARCH       when mob disappears',
  ];
  s.addText(
    transitions.map((t, i) => ({ text: t, options: i < transitions.length - 1 ? { bullet: true, breakLine: true } : { bullet: true } })).flat(),
    { x: rx, y: 1.88, w: rw, h: 2.0, fontSize: 11, color: C.body, fontFace: 'Consolas', margin: 0 }
  );

  s.addText('Equipment', { x: rx, y: 4.0, w: rw, h: 0.28, fontSize: 11, bold: true, color: C.accent, fontFace: 'Calibri', margin: 0 });
  s.addText('Iron sword  ·  Full iron armor  ·  10× cooked beef', { x: rx, y: 4.32, w: rw, h: 0.3, fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0 });
  s.addText('Eats when HP ≤ 12; re-equips sword after eating', { x: rx, y: 4.66, w: rw, h: 0.3, fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0 });
}

// ═══════════════════════════════════════════════════════════
// Slide 6 — Infrastructure
// ═══════════════════════════════════════════════════════════
function slide06(pres) {
  const s = pres.addSlide();
  label(s, 'Infrastructure');
  title(s, 'Technical Infrastructure');

  // Left — reset pipeline
  const lw = 4.1;
  s.addText('Experiment Reset Pipeline (per run)', {
    x: MARGIN, y: 1.55, w: lw, h: 0.28, fontSize: 11, bold: true, color: C.accent, fontFace: 'Calibri', margin: 0,
  });

  const resetSteps = [
    '/tp — teleport to fixed arena coordinates',
    '/clear — remove all inventory items',
    '/effect clear — wipe all potion effects',
    '/effect give regeneration (30s, lvl 5)',
    '/effect give saturation (30s, lvl 255)',
    '/give — iron sword + armor + 10× cooked beef',
    'bot.equip() — auto-equip armor + sword',
    'waitForFullHealth() — wait until HP = 20',
    '/effect clear — remove saturation (clean start)',
  ];
  s.addText(
    resetSteps.map((t, i) => ({ text: t, options: i < resetSteps.length - 1 ? { bullet: true, breakLine: true } : { bullet: true } })).flat(),
    { x: MARGIN, y: 1.88, w: lw, h: 3.5, fontSize: 10.5, color: C.body, fontFace: 'Calibri', margin: 0 }
  );

  // Divider
  s.addShape('rect', { x: MARGIN + lw + 0.3, y: 1.5, w: 0.02, h: 4.0, fill: { color: C.line }, line: { color: C.line, width: 0 } });

  // Right — metrics + tech
  const rx = MARGIN + lw + 0.5;
  const rw = W - lw - 0.5;

  s.addText('Metrics Logged Per Episode', { x: rx, y: 1.55, w: rw, h: 0.28, fontSize: 11, bold: true, color: C.accent, fontFace: 'Calibri', margin: 0 });
  s.addText([
    { text: 'Mobs killed', options: { bullet: true, breakLine: true } },
    { text: 'Final health', options: { bullet: true, breakLine: true } },
    { text: 'Min health reached', options: { bullet: true, breakLine: true } },
    { text: 'Final food level', options: { bullet: true, breakLine: true } },
    { text: 'Max distance traveled', options: { bullet: true, breakLine: true } },
    { text: 'FSM states visited per episode', options: { bullet: true } },
  ], { x: rx, y: 1.88, w: rw, h: 2.1, fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0 });

  rule(s, 4.08);

  s.addText('Tech Stack', { x: rx, y: 4.22, w: rw, h: 0.28, fontSize: 11, bold: true, color: C.accent, fontFace: 'Calibri', margin: 0 });
  s.addText([
    { text: 'Minecraft Java 1.21.11  (offline mode)', options: { bullet: true, breakLine: true } },
    { text: 'Mineflayer + mineflayer-pathfinder', options: { bullet: true, breakLine: true } },
    { text: 'Node.js — custom logger, JSON output', options: { bullet: true } },
  ], { x: rx, y: 4.54, w: rw, h: 0.95, fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0 });
}

// ═══════════════════════════════════════════════════════════
// Slide 7 — Challenges
// ═══════════════════════════════════════════════════════════
function slide07(pres) {
  const s = pres.addSlide();
  label(s, 'Challenges');
  title(s, 'Key Technical Challenges');

  const items = [
    {
      head: 'Health reset unreliable',
      text: '/effect give instant_health was inconsistent in 1.21.11. Replaced with regeneration (lvl 5) + saturation (lvl 255) and a waitForFullHealth() Promise with a 30-second fallback.',
    },
    {
      head: 'SEARCH_MOB state stuck',
      text: 'wander() reset the pathfinder goal every 500ms tick, so the bot never moved far enough to find mobs. Fixed by skipping if bot.pathfinder.isMoving() is already true.',
    },
    {
      head: 'Mob kills not counting',
      text: 'entityDead used entity.type === "mob" which was unreliable. Fixed by checking against a module-level HOSTILE_MOBS list with all 35+ hostile mob names.',
    },
    {
      head: 'minHealthReached recording stale data',
      text: 'minHealth was initialized too early, carrying over health from the previous run. Fixed to be null on start and set to 20 only after waitForFullHealth() confirms a clean baseline.',
    },
    {
      head: 'Tick overlap during eating',
      text: 'bot.consume() is async (~100ms). Added an isTicking guard so a new tick cannot fire while the previous one is still awaiting food consumption.',
    },
  ];

  items.forEach(({ head, text }, i) => {
    const y = 1.55 + i * 0.82;
    s.addText(head, { x: MARGIN, y, w: W, h: 0.28, fontSize: 11, bold: true, color: C.black, fontFace: 'Georgia', margin: 0 });
    s.addText(text,  { x: MARGIN, y: y + 0.3, w: W, h: 0.42, fontSize: 10.5, color: C.body, fontFace: 'Calibri', margin: 0 });
    if (i < items.length - 1) rule(s, y + 0.77);
  });
}

// ═══════════════════════════════════════════════════════════
// Slide 8 — Current Status
// ═══════════════════════════════════════════════════════════
function slide08(pres) {
  const s = pres.addSlide();
  label(s, 'Status');
  title(s, 'Current Status');

  const lw = (W - 0.4) / 2;
  const rx = MARGIN + lw + 0.4;

  // Done heading
  s.addText('Completed', { x: MARGIN, y: 1.55, w: lw, h: 0.3, fontSize: 13, bold: true, color: C.accent, fontFace: 'Georgia', margin: 0 });
  rule(s, 1.9, C.accent);

  const done = [
    'FSM agent — fully implemented & tested',
    'Comprehensive experiment reset (9 steps)',
    'Auto-equip armor + weapon each run',
    'Health-based eating behavior',
    'Full metrics logging per episode',
    'Learned Minecraft commands, command\nblocks, and redstone for arena setup',
  ];
  s.addText(
    done.map((t, i) => ({ text: t, options: i < done.length - 1 ? { bullet: true, breakLine: true } : { bullet: true } })).flat(),
    { x: MARGIN, y: 1.98, w: lw, h: 3.42, fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0 }
  );

  // Divider
  s.addShape('rect', { x: MARGIN + lw + 0.18, y: 1.5, w: 0.02, h: 4.0, fill: { color: C.line }, line: { color: C.line, width: 0 } });

  // Pending heading
  s.addText('Pending', { x: rx, y: 1.55, w: lw, h: 0.3, fontSize: 13, bold: true, color: C.muted, fontFace: 'Georgia', margin: 0 });
  rule(s, 1.9, C.muted);

  const pending = [
    'Combat arena not yet built in-world',
    'Mob spawner & arena design pending',
    'Experiment runs not yet started',
    'No data collected or analyzed yet',
    'Q-learning agent (planned future work)',
  ];
  s.addText(
    pending.map((t, i) => ({ text: t, options: i < pending.length - 1 ? { bullet: true, breakLine: true } : { bullet: true } })).flat(),
    { x: rx, y: 1.98, w: lw, h: 2.2, fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0 }
  );
}

// ═══════════════════════════════════════════════════════════
// Slide 9 — Next Steps
// ═══════════════════════════════════════════════════════════
function slide09(pres) {
  const s = pres.addSlide();
  label(s, 'Next Steps');
  title(s, 'Future Work');

  const steps = [
    { num: '1', head: 'Build the Arena', text: 'Construct the combat arena in-world using command blocks and redstone for automated mob spawning. Set the fixed spawn coordinates in config.js.' },
    { num: '2', head: 'Run FSM Experiments', text: 'Execute standardized runs with the FSM agent (target: 10+ episodes). Use the reset pipeline to ensure identical starting conditions every run.' },
    { num: '3', head: 'Implement Q-Learning Agent', text: 'Develop a Q-learning agent as a learning-based alternative. Train it in the same arena under the same conditions for a fair comparison.' },
    { num: '4', head: 'Analyze & Compare', text: 'Compare mobs killed, survival rate, and min health between FSM and Q-learning. Evaluate whether a learning agent can outperform the hand-crafted baseline.' },
  ];

  steps.forEach(({ num, head, text }, i) => {
    const y = 1.55 + i * 0.97;
    s.addText(num + '.', { x: MARGIN, y, w: 0.4, h: 0.32, fontSize: 14, bold: true, color: C.accent, fontFace: 'Georgia', margin: 0 });
    s.addText(head, { x: MARGIN + 0.45, y: y + 0.01, w: W - 0.45, h: 0.32, fontSize: 13, bold: true, color: C.black, fontFace: 'Georgia', margin: 0 });
    s.addText(text,  { x: MARGIN + 0.45, y: y + 0.37, w: W - 0.45, h: 0.48, fontSize: 11, color: C.body, fontFace: 'Calibri', margin: 0 });
    if (i < steps.length - 1) rule(s, y + 0.9);
  });
}

// ═══════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════
async function main() {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_16x9';
  pres.title  = 'Comparing AI Agent Approaches in Minecraft Combat';
  pres.author = 'JAIST Ikeda Laboratory';

  slide01(pres);
  slide02(pres);
  slide03(pres);
  slide04(pres);
  slide06(pres);
  slide07(pres);
  slide08(pres);
  slide09(pres);

  await pres.writeFile({ fileName: 'minecraft-agents-presentation.pptx' });
  console.log('✓ Saved: minecraft-agents-presentation.pptx');
}

main().catch(console.error);
