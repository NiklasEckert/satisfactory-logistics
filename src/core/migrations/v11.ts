import type { StoreMigrationPlan } from './planner/StoreMigrationPlan';

/**
 * v11 introduces Kanban sections and subfactory / production-chain
 * relationships.
 *
 * On factories: backfill `parentFactoryId` and `kanbanSectionId` to
 * `null` so the new fields exist on every persisted record. The Kanban
 * board treats a missing / null `kanbanSectionId` as the implicit
 * "Unassigned" bucket, so existing saves keep rendering exactly as
 * before this migration.
 *
 * On games: backfill `kanbanSections` to an empty list. Sections are
 * opt-in (the user creates them from the Kanban view), so an empty list
 * is the correct default for everyone.
 */
export const storeMigrationV11: StoreMigrationPlan = {
  version: 11,
  factory(factory) {
    if (factory.parentFactoryId === undefined) {
      factory.parentFactoryId = null;
    }
    if (factory.kanbanSectionId === undefined) {
      factory.kanbanSectionId = null;
    }
  },
  game(game) {
    if (!game.kanbanSections) {
      game.kanbanSections = [];
    }
  },
} as const;
