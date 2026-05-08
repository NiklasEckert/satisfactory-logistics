import type { JSONContent } from '@tiptap/react';
import type { LogisticType } from '@/recipes/logistics/LogisticTypes';

export type FactoryProgressStatus =
  | 'draft'
  | 'todo'
  | 'in_progress'
  | 'done'
  | 'disabled';

export const isFactoryDisabled = (
  factory: Pick<Factory, 'progress'> | null | undefined,
) => factory?.progress === 'disabled';

export interface Factory {
  id: string;
  name?: string | null;
  description?: string | null;
  notes?: JSONContent | null;
  inputs: FactoryInput[];
  outputs: FactoryOutput[];
  powerConsumption?: number | null;
  /** Factory-specific building overrides. If set, overrides game-level allowedBuildings */
  allowedBuildings?: string[] | null;
  progress?: FactoryProgressStatus | null;
  boardIndex?: number | null;
  /**
   * Parent factory id when this factory is a subfactory / production
   * chain. `null` (or missing) marks a top-level factory. The parent is
   * always another factory inside the same Game.
   */
  parentFactoryId?: string | null;
  /**
   * Kanban grouping. Points at a {@link KanbanSection} id on the owning
   * Game. `null` (or missing) keeps the factory in the implicit
   * "Unassigned" bucket so existing saves keep rendering unchanged.
   */
  kanbanSectionId?: string | null;
}

export interface FactoryInput {
  factoryId?: string | null;
  resource?: string | null;
  amount?: number | null;
  note?: string | null;
  transport?: LogisticType | null;
  /** @deprecated See constraint = 'exact' */
  forceUsage?: boolean;
  constraint?: FactoryInputConstraint;
}

export type FactoryInputConstraint =
  | 'input' // Limit solver to use at least this amount + allow solver to allocate extra world resources
  | 'exact' // Force solver to use this input in exact amount (ex "force usage")
  | 'max'; // Limit solver to use at most this amount

export interface FactoryOutput {
  resource: string | null;
  amount: number | null;
  somersloops?: number | null;
  objective?: FactoryOutputObjective;
}

export type FactoryOutputObjective = 'default' | 'max';

interface FactoriesSettings {
  noHighlight100PercentUsage?: boolean;
  highlight100PercentColor?: string;
}

export const WORLD_SOURCE_ID = 'WORLD';
