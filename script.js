const {
  Document, Packer, Paragraph, TextRun, HeadingLevel,
  AlignmentType, LevelFormat, BorderStyle,
} = require('docx');
const fs = require('fs');

// ── Helpers ─────────────────────────────────────────────────

function heading(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 400, after: 80 },
    children: [new TextRun({ text, font: 'Arial', size: 28, bold: true, color: '0D9488' })],
  });
}

function slideLabel(number, title) {
  return new Paragraph({
    spacing: { before: 560, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0', space: 6 } },
    children: [
      new TextRun({ text: `Slide ${number}  `, font: 'Arial', size: 22, bold: true, color: '1E293B' }),
      new TextRun({ text: title, font: 'Arial', size: 22, bold: false, color: '64748B', italics: true }),
    ],
  });
}

function para(text, opts = {}) {
  return new Paragraph({
    spacing: { before: 80, after: 80 },
    children: [new TextRun({
      text,
      font: 'Arial',
      size: opts.size || 24,
      color: opts.color || '334155',
      italics: opts.italic || false,
      bold: opts.bold || false,
    })],
  });
}

function note(text) {
  return new Paragraph({
    spacing: { before: 80, after: 80 },
    indent: { left: 360 },
    children: [new TextRun({
      text: `💡 ${text}`,
      font: 'Arial',
      size: 20,
      color: '94A3B8',
      italics: true,
    })],
  });
}

function spacer() {
  return new Paragraph({ spacing: { before: 120, after: 0 }, children: [new TextRun('')] });
}

// ── Content ──────────────────────────────────────────────────

const slides = [
  {
    num: 1,
    title: 'Title',
    lines: [
      "Hello everyone. My name is [your name], and today I'll be presenting my M1 practice research from Ikeda Laboratory at JAIST.",
      "The project is called \"A Rule-Based Agent for Minecraft Combat,\" and it's about building and evaluating an AI agent that can fight mobs inside the game Minecraft.",
      "The main idea was to start with a rule-based approach — called a Finite State Machine — as a baseline, and then later compare it against a learning-based agent.",
    ],
    note: null,
  },
  {
    num: 2,
    title: 'Project Overview',
    lines: [
      "So, the main research goal is to build an agent that can fight hostile mobs in Minecraft and measure how well it performs — things like how many mobs it kills, how much health it loses, and how it behaves in different situations.",
      "Originally, the plan was much broader. I was going to build three different agents: one rule-based, one that uses machine learning, and one that uses a large language model through an API called Groq. And I planned to test them across three different tasks — combat, farming, and crafting.",
      "But as the project went on, I had to make some changes. The LLM approach turned out to be too expensive and too slow for real-time control, so I dropped it. I also decided to narrow the scope to just combat, since that's the most interesting and well-defined task.",
      "So where things stand now: I have the FSM agent built and tested, the arena setup is still in progress, and Q-learning is something I plan to tackle next.",
    ],
    note: null,
  },
  {
    num: 3,
    title: 'Direction Changes',
    lines: [
      "I want to be transparent about how the project evolved, because it didn't go in a straight line.",
      "It started with a big scope — three agents, three tasks. But the first major change was dropping the LLM agent. Groq had strict rate limits, and the latency was too high for a game that runs in real time. Every action needs to happen within milliseconds, and an API call just couldn't keep up with that.",
      "The second change was narrowing the tasks down to just combat. Farming and crafting added a lot of complexity without adding much to the core comparison I was trying to make.",
      "The third thing, which I'm actually proud of, is everything I've learned along the way. I spent a lot of time learning how Minecraft's command system works — things like command blocks, redstone, and how to automate in-game setup. That knowledge is going to be really important when I run the actual experiments.",
    ],
    note: "This is a good moment to be relaxed and honest — the direction changes show real research judgment, not failure.",
  },
  {
    num: 4,
    title: 'Finite State Machine Agent',
    lines: [
      "Let me explain how the FSM agent actually works.",
      "It's a rule-based controller, meaning all of its behavior is hard-coded by hand. There's no learning involved. The agent moves between four states depending on what's happening in the game.",
      "It starts by searching for mobs — just wandering around until it detects a hostile mob within 20 blocks. Once it finds one, it switches to the approach state and pathfinds toward it. When it gets close enough — about two and a half blocks — it starts attacking.",
      "If the bot takes too much damage and its health drops below 6, it switches to a flee state and runs away. Once it recovers back up to 15 health, it goes back to searching.",
      "The agent is also given iron armor, an iron sword, and some cooked beef. If its health drops below 12 during a fight, it will automatically stop and eat before continuing.",
    ],
    note: "You can point to the state names on the slide as you describe each one.",
  },
  {
    num: 5,
    title: 'Technical Infrastructure',
    lines: [
      "One of the bigger parts of this project was building the infrastructure to run experiments properly.",
      "The most important piece is the reset pipeline. Before every single run, the bot goes through nine steps to make sure it starts in a clean, identical state: it teleports to the arena, its inventory is cleared, all effects are removed, and then health and food are restored using Minecraft status effects. After the health is confirmed at full, those effects are also cleared so the combat starts from a clean baseline.",
      "I also built a logging system that records key metrics for every run — things like how many mobs the bot killed, how low its health got, how far it traveled, and which states it visited.",
      "The whole thing runs on Node.js using a library called Mineflayer, which lets you control a Minecraft bot programmatically. All results are saved to JSON files so they can be analyzed later.",
    ],
    note: "If someone asks why the reset pipeline is so detailed — explain that without it, health or effects from the previous run could carry over and make the results meaningless.",
  },
  {
    num: 6,
    title: 'Key Technical Challenges',
    lines: [
      "I want to talk about some of the real problems I ran into, because debugging these taught me a lot.",
      "The hardest one was getting the health reset to work reliably. I originally used a command to give the bot instant health, but that turned out to be inconsistent in this version of Minecraft. I ended up replacing it with a regeneration effect combined with a saturation effect, and added a function that waits until the health actually reaches 20 before allowing combat to start.",
      "Another problem was the bot getting stuck in the search state. It kept resetting its pathfinding goal every half second, so it never actually moved far enough to find any mobs. The fix was simple — just check if it's already moving before setting a new goal.",
      "There were also issues with mob kills not being counted correctly, and with the minimum health tracker recording stale data from the previous run. Both of those came down to the data not being reset properly at the start of each episode.",
    ],
    note: "Don't rush through this slide — these are real engineering problems and showing you solved them is valuable.",
  },
  {
    num: 7,
    title: 'Current Status',
    lines: [
      "I want to be honest about where things are right now.",
      "On the positive side: the FSM agent is fully built and tested. The reset pipeline works correctly. The bot equips itself, eats when it's low on health, logs all the metrics, and behaves consistently across runs.",
      "I've also spent a significant amount of time learning the Minecraft tooling — command syntax, command blocks, and redstone — which I'll need to build and automate the arena.",
      "What hasn't happened yet: the arena itself isn't built, the experiments haven't been run, and there's no data to analyze. The Q-learning agent is also still in the future.",
      "So this is very much an infrastructure and preparation phase. The foundation is solid, but the actual experiments are still ahead.",
    ],
    note: "It's okay to be direct here. Reviewers appreciate honesty about what's done and what's not.",
  },
  {
    num: 8,
    title: 'Future Work',
    lines: [
      "Looking ahead, there are four main things I want to do.",
      "First, build the combat arena. I'll use command blocks and redstone to create a controlled space where mobs spawn automatically and the environment stays consistent.",
      "Second, run the FSM experiments. Once the arena is ready, I'll run a series of standardized episodes and collect data on all the metrics I've been logging.",
      "Third — and this is the bigger goal — implement the Q-learning agent. The idea is to have an agent that learns from experience instead of following fixed rules. The interesting question is whether a learning-based approach can eventually outperform the hand-crafted FSM.",
      "And finally, compare and analyze the results. Things like average kills per episode, how often the bot survived, and how each agent's behavior differs over time.",
      "That's the end of my presentation. Thank you for listening, and I'm happy to take any questions.",
    ],
    note: "End with a pause and a smile — don't rush the 'thank you' line.",
  },
];

// ── Build document ───────────────────────────────────────────

const children = [
  heading('Presenter Script'),
  para('Minecraft Combat Agent — FSM Baseline & Future Directions', { bold: true, size: 26 }),
  para('JAIST Ikeda Laboratory  ·  April 2026', { color: '94A3B8' }),
  spacer(),
  para(
    'Read naturally — don\'t rush. Pause between slides to let the audience absorb the visuals. Aim for about 2 minutes per slide.',
    { italic: true, color: '94A3B8' }
  ),
];

slides.forEach(({ num, title, lines, note: tip }) => {
  children.push(slideLabel(num, title));
  lines.forEach(line => {
    children.push(para(line));
    children.push(spacer());
  });
  if (tip) {
    children.push(note(tip));
  }
});

// ── Write file ───────────────────────────────────────────────

const doc = new Document({
  styles: {
    default: {
      document: { run: { font: 'Arial', size: 24 } },
    },
    paragraphStyles: [
      {
        id: 'Heading1',
        name: 'Heading 1',
        basedOn: 'Normal',
        next: 'Normal',
        quickFormat: true,
        run: { size: 32, bold: true, font: 'Arial', color: '0D9488' },
        paragraph: { spacing: { before: 240, after: 120 }, outlineLevel: 0 },
      },
    ],
  },
  sections: [{
    properties: {
      page: {
        size: { width: 12240, height: 15840 },
        margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
      },
    },
    children,
  }],
});

Packer.toBuffer(doc).then(buffer => {
  fs.writeFileSync('presenter-script.docx', buffer);
  console.log('✓ Saved: presenter-script.docx');
});
