import type { GlossaryTexts } from './meta.ts';

/** Glossary in English (our own wording). */
export const GLOSSARY_EN: GlossaryTexts = {
  'fate-question': {
    term: 'Fate Question',
    summary: 'A yes-or-no question to the oracle when you do not know what happens.',
    body: `When the answer to a doubt matters and you are not sure of it, you ask the oracle as a yes-or-no question: “Is anyone in the crypt?”.

You pick the odds based on what you know and roll. The result can be Yes, No or one of their exceptional versions. Interpreting it is up to you: the app only gives you the answer and the reason.

If the answer is obvious or does not matter, there is no need to ask: go with what you expect.`,
  },
  odds: {
    term: 'Odds',
    summary: 'How likely a Yes feels before rolling, from Impossible to Certain.',
    body: `There are nine odds: Impossible, Nearly Impossible, Very Unlikely, Unlikely, 50/50, Likely, Very Likely, Nearly Certain and Certain.

Pick the one that fits the fiction, not the one you would like to happen. If you are torn between two, go with 50/50 or the one closest to your expectation.

Next to each option the app shows the chance of a Yes at the current Chaos.`,
  },
  'fate-chart': {
    term: 'Fate Chart',
    summary: 'Crosses odds and Chaos to give the d100 thresholds.',
    body: `For each odds and Chaos Factor, the Fate Chart gives three numbers: how far a d100 is an Exceptional Yes, how far it is a Yes and where an Exceptional No starts.

You roll the d100 and compare. With more Chaos the thresholds rise and a Yes is easier; with less, the world pushes back harder.`,
  },
  'fate-check': {
    term: 'Fate Check',
    summary: 'An alternative to the chart: 2d10 plus modifiers.',
    body: `Instead of looking up a chart, you roll 2d10 and add one modifier for the odds and another for the Chaos Factor.

- 11 or more: Yes (18 to 20, Exceptional Yes).
- 10 or less: No (2 to 4, Exceptional No).

If both dice match and their value is not higher than the Chaos, a Random Event also happens.`,
  },
  'exceptional-answers': {
    term: 'Exceptional answers',
    summary: 'A Yes or a No that goes beyond what was expected.',
    body: `An Exceptional Yes confirms your expectation and exceeds it: the door is not only open, it is also unguarded.

An Exceptional No strongly contradicts it: either the opposite happens, or the next most expected thing does, more intensely.

Use them to color the scene without breaking the logic of the fiction.`,
  },
  'chaos-factor': {
    term: 'Chaos Factor',
    summary: 'A number from 1 to 9 measuring how out of control the story is.',
    body: `The Chaos Factor reflects how turbulent the adventure is. It starts at 5 and changes at the end of each scene: up if your PC was not in control, down if they were.

High Chaos makes Yes answers, Altered or Interrupt Scenes and Random Events more likely. Low Chaos gives a more orderly story.

It never drops below 1 or rises above 9.`,
  },
  'chaos-flavors': {
    term: 'Chaos variants',
    summary: 'Mid, low or no chaos: Chaos weighs less on answers.',
    body: `These variants compress the effect of the Chaos Factor when reading the Fate Chart or the Fate Check, for more predictable stories.

They only affect answers. Random Events and scene tests still use the real Chaos.`,
  },
  'random-event': {
    term: 'Random Event',
    summary: 'Something unexpected that enters the story.',
    body: `A Random Event shows up when a Fate Question rolls doubles within the Chaos, when a scene is interrupted or when you ask for one.

It is made of a context (what was happening), a focus (what it is about) and a meaning (two words of inspiration). Together they give you a hint; the interpretation is yours.`,
  },
  'event-focus': {
    term: 'Event Focus',
    summary: 'What a Random Event is about: an NPC, a thread, your PC…',
    body: `The focus is rolled on a table and points at a part of the story: a new NPC, an NPC’s action, a thread moving closer or further away, something good or bad for your PC, a remote event or the current context.

If the focus needs a list that is empty, it becomes Current Context. Depending on the settings, you may sometimes choose it instead of rolling.`,
  },
  'meaning-tables': {
    term: 'Meaning Tables',
    summary: 'Random word pairs to inspire your interpretation.',
    body: `The Meaning Tables give two words: Actions (verb and subject), Descriptions (how and in what way) or a themed Elements table (places, characters, objects…).

They are not instructions: read them in light of the scene and keep the first idea that fits. On an Elements table, if the same word comes up twice, that idea weighs double.`,
  },
  lists: {
    term: 'Lists',
    summary: 'The adventure’s threads and characters, with weights and sections.',
    body: `Each list has 25 lines in five sections of five. An important item can take up to three lines, so it comes up more often when rolling.

- A roll first picks the section and then the line.
- If it lands on an empty or crossed-out line, you choose (or roll again).
- When the list fills up, it is cleaned up and rebuilt shorter.

In a big story you can keep several lists of the same kind, for example "City" and "Dungeon". Only one of each kind is in use: the one random events pick from and the one you edit when the scene ends.`,
  },
  'threads-list': {
    term: 'Threads List',
    summary: 'The goals and open plots of your adventure.',
    body: `A thread is something your PC wants to achieve or resolve: rescue someone, find an object, uncover a secret.

Random Events that move or close a thread roll on this list. At the end of each scene you can reinforce the threads that mattered and cross out the ones that no longer count.`,
  },
  'characters-list': {
    term: 'Characters List',
    summary: 'The NPCs and forces that matter in the adventure.',
    body: `This is where non-player characters, groups or organizations with weight in the story go. Your PC is not written here.

NPC Random Events roll on this list to find out who they affect. Reinforce the ones who show up often and cross out the ones who leave the story for good.`,
  },
  'first-scene': {
    term: 'First scene',
    summary: 'How to start the adventure: your idea, an event, words or 4W.',
    body: `The first scene is not tested against the Chaos. You can start with your own idea, with a Random Event, with word pairs from the Meaning Tables or with 4W: one word for who, what, where and why.

It is a good moment to write the first threads and characters on the lists.`,
  },
  'expected-scene': {
    term: 'Expected Scene',
    summary: 'The scene you imagine comes next.',
    body: `Before each scene you think about how it will begin given what has happened, and roll 1d10 against the Chaos Factor.

If the die beats the Chaos, the scene begins as you expected. If not, it is Altered (odd) or Interrupted (even).`,
  },
  'altered-scene': {
    term: 'Altered Scene',
    summary: 'The expected scene, but with something different.',
    body: `When the test rolls odd within the Chaos, the scene changes in some important way. The simplest option is to take the next most likely expectation.

If nothing comes to mind, the Scene Adjustment Table suggests a concrete change, or you can use a Fate Question or the Meaning Tables.`,
  },
  'interrupt-scene': {
    term: 'Interrupt Scene',
    summary: 'Something unexpected replaces the scene you expected.',
    body: `When the test rolls even within the Chaos, the expected scene does not happen: a Random Event sets how it begins instead.

It is how the story takes you down paths you had not foreseen.`,
  },
  'scene-adjustment-table': {
    term: 'Scene Adjustment Table',
    summary: 'A d10 that suggests how to alter a scene.',
    body: `The table suggests removing or adding a character or an object, or reducing or increasing an activity. On 7–10 you make two adjustments.

- If an adjustment makes no sense in the scene, roll it again.
- If the two adjustments contradict each other, keep the first.`,
  },
  bookkeeping: {
    term: 'Bookkeeping',
    summary: 'The housekeeping at the end of each scene.',
    body: `When you close a scene:

1. Write a summary for the journal.
2. Update the lists: add what is new, reinforce what mattered and cross out what no longer counts.
3. Say whether your PC was in control: the Chaos Factor goes up or down accordingly.

Then you think about how the next scene begins.`,
  },
  'npc-behavior': {
    term: 'NPC behavior',
    summary: '“Does the NPC do what I expect?” as a Fate Question.',
    body: `If it is unclear what an NPC will do, phrase what you expect as a question. On a Yes they do it; on an Exceptional Yes, more intensely; on a No, they do the next most expected thing; on an Exceptional No, the opposite or something stronger.

If a Random Event also comes up, the NPC does something extra: roll on the Meaning Tables to find out what.`,
  },
  'npc-statistics': {
    term: 'NPC statistics',
    summary: 'To estimate an NPC’s trait.',
    body: `You propose the value you expect and ask whether the NPC has it. A Yes keeps it, an Exceptional Yes raises it by a quarter, a No lowers it by a quarter and an Exceptional No halves it.

A Random Event points to something special about that trait.`,
  },
  'rpg-rule': {
    term: 'Question as a game rule',
    summary: 'When the oracle stands in for a rule your system lacks.',
    body: `Sometimes you use a Fate Question to settle something your game does not cover. In that case the adventure’s Chaos Factor should not weigh in: it is treated as a neutral 5 and Random Events are ignored unless they make sense.

If your game does not use degrees of success, you can treat exceptional results as a plain Yes or No.`,
  },
  'progress-track': {
    term: 'Progress Track',
    summary: 'Tracks a long thread’s progress up to its conclusion.',
    body: `A long thread can have a 10, 15 or 20-point track split into five-point phases. Progress adds points and each phase should have a Flashpoint; if it does not, the track triggers one.

While the track is active, the thread cannot close by accident. When an investigation stalls, a Discovery Check can move it forward.`,
  },
  'keyed-scenes': {
    term: 'Keyed Scenes',
    summary: '“If X happens, then Y” — set up by you.',
    body: `You define a trigger (a scene counter, a roll or both) and what will happen when it is met. Counters are checked at the end of each scene.

When it triggers, the event enters the next scene, whether Expected, Altered or Interrupted.`,
  },
  'peril-points': {
    term: 'Peril Points',
    summary: 'A few points to dodge an abrupt ending.',
    body: `When a result would end the adventure outright, you can spend a Peril Point so that something less serious happens.

There are few (two by default) and, depending on the settings, they come back at the start of each session.`,
  },
  'prepared-adventure': {
    term: 'Prepared adventure',
    summary: 'Playing an adventure written in advance with Mythic.',
    body: `Scenes follow your script: instead of being altered or interrupted, if the test falls within the Chaos the scene begins with a Random Event.

Events use their own focus table, which includes the adventure Features.`,
  },
  'dice-roller': {
    term: 'Dice roller',
    summary: 'Your own system’s dice (1d20+5, 4d6kh3…).',
    body: `Besides the oracle, you can roll your game’s dice with expressions such as 2d6+1, 1d100 or 4d6kh3 (keep the three highest).

It is not a Mythic rule, but the roll is logged in the adventure like any other.`,
  },
  'verified-log': {
    term: 'Verified log',
    summary: 'Every roll is chained and signed on the server.',
    body: `The server makes every roll and stores each result in a log where each entry depends on the previous one and carries a digital signature. If someone changed or deleted a roll, the chain would no longer add up.

You can download an adventure’s log and check it offline. Rolls made with physical dice are marked as manual.`,
  },
};
