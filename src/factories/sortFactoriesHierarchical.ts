import type { Factory } from '@/factories/Factory';

/**
 * Sorts factories so children render directly underneath their parent
 * while keeping the existing top-level ordering stable. Subfactories
 * referencing a missing or non-game-local parent fall back to top-level
 * so we never silently hide a factory because its parent was deleted.
 *
 * Returns an array of `{ factory, depth }`: `depth = 0` for top-level
 * factories, `depth >= 1` for descendants. Views use `depth` for
 * indentation hints.
 */
export interface HierarchicalFactoryEntry {
  factoryId: string;
  depth: number;
}

export function sortFactoriesHierarchical(
  factoryIds: readonly string[],
  factoriesById: Record<string, Factory | undefined>,
): HierarchicalFactoryEntry[] {
  const visible = new Set(factoryIds);
  const childrenByParent = new Map<string | null, string[]>();

  for (const id of factoryIds) {
    const factory = factoriesById[id];
    if (!factory) continue;
    const rawParent = factory.parentFactoryId ?? null;
    // A parent that isn't part of this game (or got deleted) shouldn't
    // hide its children; bucket those under "top-level".
    const parent = rawParent && visible.has(rawParent) ? rawParent : null;
    if (!childrenByParent.has(parent)) childrenByParent.set(parent, []);
    childrenByParent.get(parent)!.push(id);
  }

  const result: HierarchicalFactoryEntry[] = [];
  const seen = new Set<string>();

  function walk(parentId: string | null, depth: number) {
    const ids = childrenByParent.get(parentId);
    if (!ids) return;
    for (const id of ids) {
      // Defensive cycle guard. Set ordering reflects insertion which
      // mirrors the input order, so this also keeps the original
      // ordering stable for top-level factories.
      if (seen.has(id)) continue;
      seen.add(id);
      result.push({ factoryId: id, depth });
      walk(id, depth + 1);
    }
  }

  walk(null, 0);

  // If there were unreachable nodes (cycle or missing-parent edge case
  // not caught above), append them at depth 0 so they stay visible.
  for (const id of factoryIds) {
    if (!seen.has(id)) {
      result.push({ factoryId: id, depth: 0 });
    }
  }

  return result;
}
