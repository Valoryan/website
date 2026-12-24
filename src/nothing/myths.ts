import type { Kind } from './sky';

/** [name, story]. The kind comes from the geometry, so a ladle is at least ladle-shaped. */
export const myths: Record<Kind, [string, string][]> = {
  line: [
    ['The Queue', 'Nobody remembers what it is for. They joined because there was already a queue, and by the time anyone thought to ask, leaving would have meant losing their place.'],
    ['The Oar', 'A rower put it down for a moment to look at the stars. The boat is somewhere below the horizon, going in circles.'],
    ['The Washing Line', 'The moon hung her sheets here once. They blew away in the first wind, and we have been calling them clouds.'],
  ],
  tall: [
    ['The Heron', 'It has been standing still for nine thousand years. The Fish knows it is there. By now it is a matter of pride on both sides.'],
    ['The Staircase', 'Built by someone who wanted to be nearer the moon. The last step is missing, and they are still up there deciding whether that was a mistake.'],
    ['The Question', 'Somebody asked it at a dinner, and nobody had a good answer. It was hung up here until one of them did.'],
    ['The Crack', 'The sky was dropped once, early on, and glued back together. If you know where to look you can see the join.'],
  ],
  wide: [
    ['The River', 'It was told to find the sea by the shortest way. It took the scenic one, and the sea has stopped asking.'],
    ['The Dog’s Walk', 'The owner’s path was a straight line beside it, and has faded. The dog’s was more interesting, so it was kept.'],
    ['The Sleeper', 'It lay down for five minutes. The mountains were put in later, so as not to wake it.'],
  ],
  three: [
    ['The Sail', 'The ship sank and the sail did not notice. It has made excellent time since.'],
    ['The Tent', 'Two people pitched it for a single night, to find out what the dark was like. They have not come out to say.'],
  ],
  four: [
    ['The Door', 'It only opens from the other side. Every few hundred years something knocks, and to be polite we knock back.'],
    ['The Kite', 'A child let go of the string on purpose, to see whether it would come back. This is it, on its way.'],
  ],
  ring: [
    ['The Lake', 'The only still water in the sky. Birds that fly at night have been known to try to land on it.'],
    ['The Island', 'Sailors steered home by it for centuries. None of them had been there, and no two drew it in the same place.'],
    ['The Crown', 'Made for a king who had the sense to try it on first. He said it was a little large, and went back to his garden.'],
  ],
  tail: [
    ['The Ladle', 'A giant used it to serve the Milky Way, and was not asked to serve anything again.'],
    ['The Key', 'It fits the Door. The two have never been up on the same night.'],
    ['The Fish', 'This is the one the Heron is waiting for. It has seen the Heron. It has all the time in the world.'],
    ['The Magnifying Glass', 'An astronomer looked through it for patterns in the stars, and found so many that they had to go and lie down.'],
  ],
  fork: [
    ['The Argument', 'Two travelers reached a fork in the road. One said left. They are both still there.'],
    ['The Antler', 'The deer sheds it every winter and grows a new sky. Nobody has seen the deer, but the evidence is felt to be strong.'],
    ['The Upside-Down Tree', 'It was planted from above. The roots are doing well, and the fruit lands on the moon.'],
  ],
  web: [
    ['The Bicycle', 'Someone leaned it against the horizon and said they would only be a minute.'],
    ['The Spectacles', 'Dropped by whoever was counting the stars. Every total since then has been a guess.'],
    ['The Net', 'Made to catch the Fish. The Fish was consulted on the size of the holes.'],
    ['The Map', 'It is a map of the sky at full size. It is perfectly accurate and has never helped anyone.'],
  ],
};
