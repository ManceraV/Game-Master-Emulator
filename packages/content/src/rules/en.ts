import { TOR_RULES_EN } from '../tor/rules.ts';
import type { RuleCatalog } from './types.ts';

/** Rule catalog in English (our own wording). */
export const RULES_EN: RuleCatalog = {
  'DICE.ROLL': {
    title: 'Die roll',
    line: 'd{sides} for {purpose}: {result}.',
    explanation:
      'Every roll is made by the server with a cryptographic generator and stored in the adventure log. If you use physical dice, the roll is marked as manual.',
  },

  'FATE.ODDS': {
    title: 'Odds',
    line: 'Odds chosen: {odds} ({method}).',
    explanation:
      'Before rolling you decide how likely a Yes feels, based on what you know about the scene. Your expectation sets the starting point; the die only confirms it or surprises you.',
  },
  'FATE.CHART.LOOKUP': {
    title: 'Fate Chart',
    line: '{odds} at Chaos {effectiveChaosFactor}: Yes on {yes} or less (exceptional up to {exceptionalYes}); Exceptional No from {exceptionalNo}.',
    variants: {
      noExceptionalYes:
        '{odds} at Chaos {effectiveChaosFactor}: Yes on {yes} or less (no Exceptional Yes); Exceptional No from {exceptionalNo}.',
      noExceptionalNo:
        '{odds} at Chaos {effectiveChaosFactor}: Yes on {yes} or less (exceptional up to {exceptionalYes}); no Exceptional No.',
    },
    explanation:
      'The Fate Chart crosses the odds with the Chaos Factor and gives three thresholds for the d100: how far an Exceptional Yes goes, how far a Yes goes and where an Exceptional No starts. The higher the Chaos, the easier a Yes.',
  },
  'FATE.CHAOS_FLAVOR': {
    title: 'Chaos variant',
    line: '{flavor}: Chaos {chaosFactor} counts as {effectiveChaosFactor} when reading the chart.',
    explanation:
      'The mid, low and no-chaos variants soften the effect of the Chaos Factor on answers, for more predictable stories. They only change the chart lookup: Random Events and scene tests still use the real Chaos.',
  },
  'FATE.CHECK.MODIFIERS': {
    title: 'Fate Check modifiers',
    line: 'Modifiers: {oddsModifier} for the odds and {chaosModifier} for Chaos; {modifier} in total.',
    explanation:
      'The Fate Check rolls 2d10 instead of using the chart. The odds and the Chaos Factor become modifiers added to the dice: the higher they are, the easier a Yes.',
  },
  'FATE.ANSWER': {
    title: 'Answer',
    line: 'The d100 rolled {roll} (Yes up to {yes}) → {answer}.',
    variants: {
      check: 'The 2d10 add up to {dice}; with {modifier} that makes {total} → {answer}.',
    },
    explanation:
      'The roll is compared with the thresholds. A Yes confirms what you expected and a No leads to the next most expected thing. Exceptional results go further: an Exceptional Yes exceeds the expectation and an Exceptional No strongly contradicts it.',
  },
  'FATE.EXCEPTIONAL_IGNORED': {
    title: 'No degrees of success',
    line: 'No degrees of success: {rawAnswer} counts as {answer}.',
    explanation:
      'When the question stands in for a rule of your game and you chose not to use degrees of success, exceptional results count as a plain Yes or No. That way the answer fits a system that only knows success and failure.',
  },
  'FATE.RANDOM_EVENT.CHECK': {
    title: 'Is there a Random Event?',
    line: 'Doubles of {doubles}, higher than Chaos {chaosFactor}: no Random Event.',
    variants: {
      noDoubles: 'The roll is not a double: no Random Event.',
      triggered: 'Doubles of {doubles} ≤ Chaos {chaosFactor}: Random Event!',
    },
    explanation:
      'If the d100 rolls a double (11, 22, 33…) and its digit is not higher than the Chaos Factor, a Random Event happens on top of the answer. With the Fate Check, both d10 showing the same number counts. More Chaos, more surprises.',
  },
  'FATE.AS_RPG_RULE': {
    title: 'Question as a game rule',
    line: 'The question stands in for a rule of your game: Chaos {chaosFactor} is treated as {treatedAs} and events are ignored.',
    explanation:
      'Sometimes a Fate Question works as a rule your system lacks (do I find the clue?, does the lock give way?). The adventure’s Chaos Factor should not weigh in, so a neutral 5 is used, and a Random Event only counts if it makes sense.',
  },

  'EVENT.FOCUS.ROLL': {
    title: 'Event focus',
    line: 'Event focus: d100 = {roll} → {focus}.',
    explanation:
      'The focus tells you what the Random Event is about: an NPC, a thread, your PC, something far away or what is happening right now. It is rolled on the focus table and then interpreted with the Meaning Tables.',
  },
  'EVENT.FOCUS.CHOSEN': {
    title: 'Chosen focus',
    line: 'Focus chosen by you: {focus}.',
    explanation:
      'Depending on the campaign settings you may choose the focus instead of rolling it, always or once every five scenes. It lets you steer the story while keeping the surprise of the meaning.',
  },
  'EVENT.FOCUS.EMPTY_LIST_FALLBACK': {
    title: 'Empty list',
    line: '{focus} needs the {list}, but it is empty: the focus becomes Current Context.',
    explanation:
      'Some foci point at an item on a list. If that list is still empty, the event centers on what is happening in the scene.',
  },
  'EVENT.FOCUS.PREPARED': {
    title: 'Prepared adventure focus',
    line: 'Focus (prepared adventure table): d100 = {roll} → {focus}.',
    explanation:
      'In a prepared adventure, events build on what you already wrote: its focus table includes the adventure Features and leaves out the foci that would break the script. Whatever comes up is read through your notes, not from scratch.',
  },

  'MEANING.ROLL': {
    title: 'Meaning Tables',
    line: '{tableId}: {first} · {second}.',
    explanation:
      'Two random words inspire your reading of an event, a scene or any open question. They are not orders: read them in light of what is happening and keep the first idea that fits.',
  },
  'MEANING.DOUBLED': {
    title: 'Doubled result',
    line: '“{word}” came up twice: interpret it more intensely.',
    explanation:
      'On an Elements table you roll twice on the same list. If the same word comes up, that idea weighs double: give it more strength.',
  },
  'MEANING.4W': {
    title: '4W',
    line: '4W with who: {who}; what: {what}; where: {where}; why: {why}.',
    explanation:
      'To start an adventure with no prior idea, you roll one word for who, what, where and why. Together they sketch the first scene.',
  },

  'LIST.ROLL.SECTION': {
    title: 'List section',
    line: 'Section die d{die} = {roll} → section {section}.',
    explanation:
      'Lists have 25 lines in five sections. You first roll to find the section; the die depends on how many sections are in use.',
  },
  'LIST.ROLL.LINE': {
    title: 'List line',
    line: 'd10 = {roll} → line {line}: the item written there comes up.',
    explanation:
      'Within the section you roll a d10 and halve it to pick the line. An item written several times takes more lines, so it comes up more often.',
  },
  'LIST.ROLL.CHOOSE': {
    title: 'Empty line',
    line: 'd10 = {roll} → line {line} is empty or crossed out: choose an item from the list yourself.',
    explanation:
      'If the roll lands on a line with no item, you pick the one that best fits the scene, or roll again if you set it up that way. Empty lines leave room for you to decide what matters most right now.',
  },
  'LIST.ROLL.EMPTY': {
    title: 'Empty list',
    line: 'The {list} is empty: there is nothing to roll.',
    explanation:
      'You cannot pick at random from a list with no items. Add threads or characters as they show up in the story.',
  },
  'LIST.ADD': {
    title: 'Add to list',
    line: 'Written on the {list}, line {line} ({entries} of 3 entries).',
    explanation:
      'When a scene ends you write down the threads and characters that mattered. Each extra entry for the same item makes it more likely to come up, up to three.',
  },
  'LIST.MAX_WEIGHT': {
    title: 'Maximum entries',
    line: 'It already has {entries} entries and the maximum is {max}: no more are added.',
    explanation:
      'An item cannot take more than three lines, so that none takes over the list. The new entry is not written, but the item stays in play with the ones it has.',
  },
  'LIST.FULL': {
    title: 'Full list',
    line: 'The {list} is full: time to clean it up.',
    explanation:
      'When all 25 lines are taken, the list is rebuilt: items that no longer matter are removed and each one keeps a single entry, or two if it had three. Until then nothing new fits.',
  },
  'LIST.REMOVE': {
    title: 'Remove from list',
    line: '{removedEntries} entries crossed out on the {list}.',
    explanation:
      'An item that stops mattering is crossed out. Its lines stay empty until the next cleanup, and if a roll lands on them you choose.',
  },
  'LIST.CLEANUP': {
    title: 'List cleanup',
    line: '{list} cleanup: from {before} entries to {after}.',
    explanation:
      'Cleanup leaves a fresh, compact list: one entry per item and two for those that had three. It is a good moment to merge or retire items.',
  },

  'SCENE.TEST': {
    title: 'Expected Scene test',
    line: '1d10 = {roll}, higher than Chaos {chaosFactor} → {type}.',
    variants: {
      altered: '1d10 = {roll} ≤ Chaos {chaosFactor} and odd → {type}.',
      interrupt: '1d10 = {roll} ≤ Chaos {chaosFactor} and even → {type}.',
    },
    explanation:
      'Before each scene you picture how it will begin and roll 1d10. If it beats the Chaos Factor, the scene is the one you expected. If not, it is Altered (odd: something changes) or Interrupted (even: a Random Event replaces it).',
  },
  'SCENE.ADJUSTMENT': {
    title: 'Scene Adjustment Table',
    line: 'Scene adjustment: d10 = {roll} → {adjustments}.',
    variants: { makeTwo: 'Scene adjustment: d10 = {roll}, two adjustments → {adjustments}.' },
    explanation:
      'If an Altered Scene gives you no ideas, this table suggests a concrete change: remove or add a character or an object, or change the intensity of an activity. On 7–10 you make two adjustments.',
  },
  'SCENE.ADJUSTMENT.REROLL': {
    title: 'Adjustment rerolled',
    line: 'The adjustment is rerolled: {reason}.',
    variants: {
      makeTwoAgain: 'Another {roll} while making two adjustments: it is ignored and rolled again.',
    },
    explanation:
      'An adjustment that makes no sense in the scene (removing a character who is not there, for example) is rolled again. A 7–10 is also rerolled if it comes up while you are already making two adjustments.',
  },
  'SCENE.ADJUSTMENT.CONFLICT': {
    title: 'Conflicting adjustments',
    line: '“{second}” contradicts “{first}”: only the first one stays.',
    explanation:
      'If the two adjustments cancel each other out (adding and removing the same thing), the first one wins. The second is dropped so the change makes sense.',
  },
  'SCENE.PREPARED_TEST': {
    title: 'Prepared adventure scene test',
    line: '1d10 = {roll}, higher than Chaos {chaosFactor} → the scene is the one you prepared.',
    variants: {
      randomEvent:
        '1d10 = {roll} ≤ Chaos {chaosFactor} → the prepared scene begins with a Random Event.',
    },
    explanation:
      'In a prepared adventure, scenes follow your script. Instead of being altered or interrupted, if the die does not beat the Chaos the scene begins with a Random Event.',
  },

  'CHAOS.ADJUST': {
    title: 'Chaos Factor adjustment',
    line: '{mode} mode: your PC was not in control of the scene → Chaos {delta}.',
    variants: {
      inControl: '{mode} mode: your PC was in control of the scene → Chaos {delta}.',
      randomDown: '{mode} mode: d10 = {roll} ≤ Chaos {chaosFactor} → Chaos {delta}.',
      randomUp: '{mode} mode: d10 = {roll} > Chaos {chaosFactor} → Chaos {delta}.',
    },
    explanation:
      'At the end of each scene the Chaos Factor goes up if things got out of hand and down if you kept control. High Chaos makes Yes answers, Altered Scenes and Random Events more likely.',
  },
  'CHAOS.CLAMP': {
    title: 'Chaos limit',
    line: 'Chaos would become {attempted}, outside 1–9: it stays at {chaosFactor}.',
    explanation:
      'The Chaos Factor is always between 1 and 9. An adjustment that would push it out of that range is not applied.',
  },

  'NPC.BEHAVIOR': {
    title: 'NPC behavior',
    line: '{answer} → {guidance}.',
    variants: {
      additionalAction:
        '{answer} → {guidance}. The Random Event is also an extra action by the NPC.',
    },
    explanation:
      'To find out whether an NPC does what you expect, you ask the oracle. A No does not mean they stand still: they do the next most expected thing, and if nothing comes to mind the Meaning Tables help.',
  },
  'NPC.STATISTIC': {
    title: 'NPC statistic',
    line: 'Expected value {expected} × {multiplier} = {suggestedValue}.',
    variants: {
      specialCondition:
        'Expected value {expected} × {multiplier} = {suggestedValue}, and the Random Event adds a special condition.',
    },
    explanation:
      'When you do not know how high an NPC’s trait is, you propose a value and ask whether they have it. A Yes keeps it, a No lowers it and exceptional results push it to the extremes.',
  },

  'TRACK.PROGRESS': {
    title: 'Track progress',
    line: 'Progress Track ({kind}): +{points} points.',
    explanation:
      'The Progress Track measures how far a long thread is from being resolved. Each important step adds points; when it fills up, the conclusion arrives.',
  },
  'TRACK.FLASHPOINT': {
    title: 'Flashpoint',
    line: 'Flashpoint in phase {phase}: +{points} points.',
    explanation:
      'A Flashpoint is a decisive dramatic moment for the thread. It adds points and marks the phase in which it happens.',
  },
  'TRACK.PHASE_FLASHPOINT': {
    title: 'Flashpoint triggered by the track',
    line: 'Reached {threshold} points with no Flashpoint in phase {phase}: the track triggers one (Random Event, Current Context).',
    explanation:
      'Each five-point phase should have its Flashpoint. If one ends without any, the track itself triggers it as a Random Event tied to the thread.',
  },
  'TRACK.CONCLUSION': {
    title: 'Conclusion',
    line: '{points} of {length} points: the track is full and the thread’s conclusion arrives.',
    explanation:
      'When the track fills up, a Random Event focused on the current context drives the thread to its resolution. From then on the track takes no more progress.',
  },
  'TRACK.PLOT_ARMOR': {
    title: 'Protected thread',
    line: 'This thread has an active Progress Track: it cannot close; interpret the event without closing it.',
    explanation:
      'While a thread’s track is open, nothing closes it early. If an event asks to close it, read it as a twist that complicates it or brings it closer, without ending it.',
  },
  'TRACK.DISCOVERY.QUESTION': {
    title: 'Discovery Check',
    line: 'Is something discovered? Odds: {odds}.',
    explanation:
      'When an investigation stalls, you ask whether you discover something useful. The odds are never below 50/50: actively searching always has a chance.',
  },
  'TRACK.DISCOVERY.TABLE': {
    title: 'Discovery table',
    line: '1d10 = {roll} + {progressPoints} points = {total} → {kind} (+{points}).',
    explanation:
      'On a Yes you roll 1d10 and add the track points: the further along you are, the better the findings. Then interpret the discovery with the Meaning Tables.',
  },
  'TRACK.DISCOVERY.BLOCKED': {
    title: 'No more discoveries',
    line: 'Exceptional No: no more Discovery Checks this scene.',
    explanation:
      'An Exceptional No closes that path for now: you cannot try again until the next scene. Think of a lead going cold or a door shutting.',
  },

  'KEYED.COUNTER': {
    title: 'Keyed Scene counter',
    line: 'Counter {delta}: now at {value} of {threshold}.',
    explanation:
      'A Keyed Scene is an “if X happens, then Y” you set up yourself. Its counter goes up at the end of the scenes in which the condition is met.',
  },
  'KEYED.TRIGGER': {
    title: 'Keyed Scene trigger',
    line: 'Roll {roll} ≤ {atMost}: the Keyed Scene happens in the next scene.',
    variants: {
      notTriggered: 'Roll {roll} > {atMost}: the Keyed Scene does not trigger yet.',
      counterOnly: 'The condition is met: the Keyed Scene happens in the next scene.',
    },
    explanation:
      'When the counter reaches its goal, the Keyed Scene triggers (sometimes after an extra roll) and its event enters the next scene, whatever kind it is. If the extra roll fails, it keeps waiting.',
  },

  'PERIL.SPENT': {
    title: 'Peril Point',
    line: 'You spend a Peril Point: {remaining} left.',
    explanation:
      'Peril Points avoid an outcome that would end the adventure outright: instead of the catastrophe, something less serious happens. There are few, so use them wisely.',
  },
  'PERIL.REPLENISH': {
    title: 'Peril Points replenished',
    line: 'New session: Peril Points go from {from} to {to}.',
    explanation:
      'If you set it up this way, each new play session restores all your Peril Points. Otherwise, the points you spend do not come back.',
  },

  'DICE.EXPRESSION': {
    title: 'Your system’s roll',
    line: '{expression} = {total}.',
    explanation:
      'A generic roller for your own game’s dice (for example 1d20+5 or 4d6kh3). It is not an oracle rule, but it is logged like any other roll.',
  },
  ...TOR_RULES_EN,
};
