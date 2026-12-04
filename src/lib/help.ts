import type { Mode } from './types';

/** Short explanations shown in tooltips, in one place so the wording stays consistent. */
export const TIPS = {
  // Setting up
  throwOrder:
    'Players throw in the numbered order, three darts each. In a match of several legs, the player who starts moves on by one every leg so nobody always goes first.',
  finish:
    'How a leg has to end. Double out: the dart that takes you to exactly zero must land in the thin outer ring (a double) or the red centre. Straight out: any dart that takes you to exactly zero wins. Straight out is easier for beginners.',
  legs:
    'A leg is one full game from the starting score to a winner. First to 2 legs means the first player to win two games takes the match.',
  stake:
    "Just for fun. Write a forfeit and the result screen shows it next to whoever finishes last. It doesn't change the scoring.",
  rating:
    'A score for how strong a player is, worked out from every finished match. Everyone starts on 1000. Winning takes points from the players you beat, and you take more from someone rated above you than from someone below.',

  // During a match
  left: 'Points this player still needs to take off. The first to reach exactly zero wins the leg.',
  cricketPoints:
    "Points scored by hitting a number you've already closed while at least one other player still has it open. You need at least as many points as everyone else to win.",
  clockTarget:
    'The number this player has to hit next. Single, double or triple all count as one hit. After 20 comes the bull to finish.',
  turnTotal: 'Points scored so far this turn. A turn is three darts.',
  finishHint:
    'One way to reach exactly zero with the darts left this turn. T means triple (inner thin ring), D means double (outer thin ring), a plain number is a single, and Bull is the red centre, worth 50.',
  noFinish:
    "There's no way to reach exactly zero from this score with the darts left. Score what you can and leave an even number for next turn.",
  entering:
    'Tap the board where each dart landed, or switch to Keypad to pick the number. Miss is for a dart that missed the board or bounced out. It still uses up one of the three darts. Undo dart takes back the last dart, even after the turn has passed on.',
  caller: 'Reads each turn\'s score out loud and tells the next player what they need, like the referee at a match.',
  endNow:
    'Stop the match at the end of a round, once everyone has thrown the same number of turns. Whoever is ahead wins: most legs first, then the lowest score left in 501, 301 and 701, the most points in Cricket, or the most targets hit in Around the clock. It counts as a normal win in the table.',
  pause: 'Leave the match screen. The match is saved and you can resume it from the Play tab.',
  marks:
    'How many times a player has hit each number. One line is one hit, a cross is two, and a circled cross is three, which closes the number. A double counts as two hits and a triple as three.',

  // Numbers
  rank: 'Position in the table, ordered by rating.',
  won: 'Matches won out of matches played.',
  winRate: 'Share of matches won.',
  average:
    'Three-dart average: the points a player scores with three darts, on average, in 501, 301 and 701. Higher is better. The most possible is 180.',
  form: 'The last five matches, oldest on the left. A gold square is a win.',
  legsWon: 'Legs (single games) won.',
  bestTurn: 'The most scored with three darts in one turn. The maximum is 180, three triple 20s.',
  tons: 'How many turns scored 100 or more. A score of 100 is called a ton.',
  checkout:
    'The highest score finished from in one turn. A checkout of 40 means the player had 40 left and took it to zero. The biggest possible with a double finish is 170.',
  darts: 'Darts thrown. Fewer darts to win means a better leg.',
  ratingChange: 'How much rating this match added or took away.',
  mpr: 'Marks per round: counting hits per turn of three darts in cricket. Higher is better, and 9 is the most possible.',
  onTarget: 'Share of darts that hit the number the player was aiming for.',
  streak: 'The most matches won in a row.',
  t180: 'Turns that scored the maximum 180, three darts in the triple 20.',
  headToHead: 'This player\'s record against each of the others, counting every match they both played in.',
} as const;

export interface Guide {
  title: string;
  goal: string;
  rules: string[];
  beginner: string;
}

export const GUIDES: Record<Mode, Guide> = {
  x01: {
    title: '501, 301 and 701',
    goal: 'Be the first to bring your score from the starting number down to exactly zero.',
    rules: [
      'Everyone starts on the same number: 501, 301, 701, or any custom number you pick.',
      'Players take turns of three darts. Whatever the three darts score is taken off that player\'s total.',
      'You have to land on exactly zero. With double out, the last dart must also hit a double (the thin outer ring) or the red bull.',
      'Going bust: if you score more than you have left, or leave exactly 1 in a double-out game, or hit zero without a double, your turn ends at once and your score goes back to what it was before that turn.',
      'With straight out, any dart that takes you to exactly zero wins.',
    ],
    beginner:
      'Aim at the 20 wedge to score quickly. The triple 20 is worth 60, the most of any spot on the board. Once you get to 170 or below, the scoreboard shows a way to finish. New to darts? Pick straight out and 301 for shorter, easier games.',
  },
  cricket: {
    title: 'Cricket',
    goal: 'Close all seven targets (15, 16, 17, 18, 19, 20 and the bull) and have at least as many points as everyone else.',
    rules: [
      'Only 15 to 20 and the bull matter. Darts anywhere else do nothing.',
      'Hit a number three times to close it. A single counts as one hit, a double as two and a triple as three. On the bull, the green ring is one hit and the red centre is two.',
      "Once you've closed a number, every further hit on it scores its value in points (20 for a 20, 25 for the bull), but only while at least one other player still has that number open.",
      'When every player has closed a number it is dead and nobody can score on it.',
      'You win the moment you have closed everything and your points are level with or ahead of every other player. If you close everything but are behind on points, keep scoring on numbers the others have open.',
    ],
    beginner:
      'Start with 20 and 19: they are worth the most, so closing them early lets you pile up points while the others catch up. Triples close a number in one dart.',
  },
  clock: {
    title: 'Around the clock',
    goal: 'Hit every number from 1 to 20 in order, then the bull.',
    rules: [
      'Everyone starts by aiming at 1. Hit it and your target moves to 2, then 3, and so on up to 20.',
      'Any part of the number counts: single, double and triple each move you on by one.',
      'Darts that land on a different number do nothing.',
      'You can move on more than once in a turn. Hit 1, 2 and 3 with your three darts and your next target is 4.',
      'After 20 your target is the bull. The green ring or the red centre both count. The first player to hit it wins.',
    ],
    beginner:
      'This is the best game for learning where the numbers are, because scores never have to be added up. The board highlights the wedge to aim for.',
  },
};

/** Words that come up while playing, in the order a beginner meets them. */
export const GLOSSARY: [string, string][] = [
  ['Turn', 'Three darts thrown by one player. Then the next player throws.'],
  ['Leg', 'One full game. A match can be the first to one leg or to several.'],
  ['Single', 'The large black or cream part of a wedge. Scores the number shown at the edge.'],
  ['Double', 'The thin ring around the outside of the board. Scores twice the number. Written D, so D16 is double 16, worth 32.'],
  ['Triple', 'The thin ring halfway in. Scores three times the number. Written T, so T20 is triple 20, worth 60. Also called a treble.'],
  ['Bull', 'The red centre, worth 50. It counts as a double. The green ring around it is worth 25.'],
  ['Bust', 'In 501, 301 and 701: scoring too much, so the turn is cancelled and the score goes back.'],
  ['Checkout', 'The darts that finish a leg, or the score they finished from. Also called a finish or an out.'],
  ['Ton', 'A turn scoring 100 or more. A ton 80 is the maximum 180.'],
  ['Game shot', 'What the caller says when someone wins a leg.'],
];

/** Why a turn went bust, in plain words. */
export function bustReason(left: number, lastDartScore: number, lastWasDouble: boolean): string {
  const after = left - lastDartScore;
  if (after < 0) return `Scored ${lastDartScore} with only ${left} left`;
  if (after === 1) return "Left 1, which can't be finished on a double";
  if (after === 0 && !lastWasDouble) return 'The last dart has to be a double';
  return 'Score goes back';
}
