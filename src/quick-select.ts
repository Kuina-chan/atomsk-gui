// Composition formulas for the quick-selection tool. No Electron dependency, so the parser and
// the plan builder can be unit-tested and run by the main process.

/** One `<species><percentage>` pair of a formula such as `Al80Cu20`. */
export interface CompositionEntry {
  species: string;
  percent: number;
}

/** What one substitution step does, for the summary the GUI shows. */
export interface QuickStep {
  /** Species the selected atoms become. */
  target: string;
  /** Percentage of the source species selected in this step. */
  percent: number;
  /** Number of atoms selected when the atom count could be determined. */
  count?: number;
}

/** The atomsk options a quick selection adds, plus what the summary needs. */
export interface QuickPlan {
  /** Species the atoms are taken from. */
  source: string;
  /** Total number of atoms before the substitution, when atomsk could count them. */
  totalAtoms?: number;
  steps: QuickStep[];
  options: OptionInvocation[];
}

/** Species symbols are one uppercase letter optionally followed by one lowercase letter. */
const FORMULA_PART = /([A-Z][a-z]?)(\d+(?:\.\d+)?)/g;
const PERCENT_TOLERANCE = 0.1;

/**
 * Parses `<species><decimal number>` pairs such as `Al80Cu20` or `Fe50Ni30.5Cr19.5`.
 * Every character must belong to a pair, so a misspelled species is reported instead of
 * silently dropped from the composition.
 */
export function parseComposition(text: string): CompositionEntry[] {
  const formula = text.trim();
  if (formula === '') throw new Error('Enter a composition formula, e.g. Al80Cu20.');

  const entries: CompositionEntry[] = [];
  const seen = new Set<string>();
  let position = 0;
  const part = new RegExp(FORMULA_PART.source, 'g');
  for (let match = part.exec(formula); match; match = part.exec(formula)) {
    if (match.index !== position) {
      throw new Error(`Cannot read "${formula.slice(position, match.index)}" in "${formula}". Use <species><percentage>, e.g. Al80Cu20.`);
    }
    const species = match[1];
    const percent = Number(match[2]);
    if (seen.has(species)) throw new Error(`Species ${species} appears more than once in "${formula}".`);
    if (!Number.isFinite(percent) || percent <= 0) throw new Error(`${species} must have a percentage greater than 0.`);
    seen.add(species);
    entries.push({ species, percent });
    position = part.lastIndex;
  }
  if (position !== formula.length) {
    throw new Error(`Cannot read "${formula.slice(position)}" in "${formula}". Use <species><percentage>, e.g. Al80Cu20.`);
  }
  if (entries.length < 2) {
    throw new Error('A composition needs at least two species, e.g. Al80Cu20.');
  }
  const sum = entries.reduce((total, entry) => total + entry.percent, 0);
  if (Math.abs(sum - 100) > PERCENT_TOLERANCE) {
    throw new Error(`The percentages add up to ${Number(sum.toFixed(6))}; they must add up to 100.`);
  }
  return entries;
}

/** `0.5` -> "0.5", `20` -> "20", `28.571428...` -> "28.571429". */
function numberText(value: number): string {
  return String(Number(value.toFixed(6)));
}

/** Whole atom counts matching the percentages as closely as possible and adding up to `total`. */
function allocateCounts(entries: CompositionEntry[], total: number): Map<string, number> {
  const exact = entries.map((entry) => (entry.percent / 100) * total);
  const whole = exact.map(Math.floor);
  let remaining = total - whole.reduce((sum, count) => sum + count, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - whole[index] }))
    .sort((first, second) => second.remainder - first.remainder);
  for (let index = 0; remaining > 0; index++, remaining--) {
    whole[byRemainder[index % byRemainder.length].index]++;
  }
  return new Map(entries.map((entry, index) => [entry.species, whole[index]]));
}

/**
 * Builds the atomsk options that turn a `source` crystal into the requested composition:
 * `-select random <N> <source>` followed by `-substitute <source> <species>` for every other
 * species. `totalAtoms` is the atom count after the preceding options (including `-duplicate`)
 * and `initial` the count per species; when they are missing, the percentages are passed to
 * atomsk instead of absolute counts.
 */
export function planQuickSelection(
  entries: CompositionEntry[],
  source: string,
  totalAtoms?: number,
  initial?: Record<string, number>,
): QuickPlan {
  if (!entries.some((entry) => entry.species === source)) {
    throw new Error(`${source} is not part of the composition.`);
  }
  const others = entries.filter((entry) => entry.species !== source);
  if (others.length === 0) {
    throw new Error('The composition needs at least one species other than the selected one.');
  }

  if (totalAtoms !== undefined) {
    if (!Number.isInteger(totalAtoms) || totalAtoms <= 0) {
      throw new Error('The atom count must be a positive whole number.');
    }
    const counts = allocateCounts(entries, totalAtoms);
    const present = initial ?? { [source]: totalAtoms };
    const presentTotal = Object.values(present).reduce((sum, count) => sum + count, 0);
    if (presentTotal !== totalAtoms) {
      throw new Error(`The species counts add up to ${presentTotal}, not to the ${totalAtoms} atoms counted.`);
    }
    const known = new Set(entries.map((entry) => entry.species));
    const unknown = Object.entries(present).find(([species, count]) => count > 0 && !known.has(species));
    if (unknown) {
      throw new Error(`The structure contains ${unknown[0]}, which is not in the formula. Remove it first.`);
    }

    const steps: QuickStep[] = [];
    for (const entry of others) {
      const target = counts.get(entry.species) ?? 0;
      const current = present[entry.species] ?? 0;
      const count = target - current;
      if (count < 0) {
        throw new Error(
          `The structure already contains ${current} ${entry.species} atoms, more than the formula's ${target}. ` +
          `Choose another species to select from, or remove ${entry.species} first.`);
      }
      if (target === 0) {
        throw new Error(
          `There are only ${totalAtoms} atoms, too few to substitute any atom with ${entry.species}. ` +
          'Add a -duplicate option before the quick selection to make the crystal larger.');
      }
      if (count > 0) steps.push({ target: entry.species, percent: entry.percent, count });
    }
    if (steps.length === 0) {
      throw new Error('The structure already has the requested composition.');
    }
    const targetSource = counts.get(source) ?? 0;
    const substituted = steps.reduce((sum, step) => sum + (step.count ?? 0), 0);
    const available = present[source] ?? 0;
    if (substituted > available) {
      throw new Error(
        `The formula needs ${substituted} ${source} atoms, but the structure only has ${available}. ` +
        `Choose another species to select from.`);
    }
    if (available - substituted !== targetSource) {
      throw new Error(`The formula cannot be reached from the current ${source} atoms; choose another species to select from.`);
    }
    const options: OptionInvocation[] = [];
    for (const step of steps) {
      options.push({ flag: '-select', arguments: ['random', String(step.count), source] });
      options.push({ flag: '-substitute', arguments: [source, step.target] });
    }
    return { source, totalAtoms, steps, options };
  }

  // No atom count: the source fills the cell at the start, so the first step asks for its
  // percentage of that 100%. Each later step takes its share of whatever source atoms remain.
  const steps: QuickStep[] = [];
  const options: OptionInvocation[] = [];
  let remaining = 100;
  for (const entry of others) {
    const percent = (entry.percent / remaining) * 100;
    remaining -= entry.percent;
    steps.push({ target: entry.species, percent });
    options.push({ flag: '-select', arguments: ['random', `${numberText(percent)}%`, source] });
    options.push({ flag: '-substitute', arguments: [source, entry.species] });
  }
  return { source, steps, options };
}
