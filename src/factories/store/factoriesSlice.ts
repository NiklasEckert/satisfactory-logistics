import { useStore } from '@/core/zustand';
import { createSlice } from '@/core/zustand-helpers/slices';
import type { Factory } from '@/factories/Factory';

interface FactoriesSlice {
  factories: Record<string, Factory>;
}

export const factoriesSlice = createSlice({
  name: 'factories',
  value: {
    factories: {},
  } as FactoriesSlice,
  actions: {
    updateFactories: (fn: (factory: Factory) => void) => state => {
      Object.values(state.factories).forEach(factory => {
        fn(factory);
      });
    },
    updateFactory: (id: string, fn: (factory: Factory) => void) => state => {
      fn(state.factories[id]);
    },
    addFactory: (factory: Factory) => state => {
      state.factories[factory.id] = factory;
    },
    createFactory:
      (id: string, factory?: Partial<Omit<Factory, 'id'>>) => state => {
        state.factories[id] = {
          inputs: [],
          outputs: [{ resource: null, amount: null }],
          progress: 'draft',
          ...factory,
          id,
        };
      },
    updateFactoryInputAmount:
      (factoryId: string, inputIndex: number, amount: number) => state => {
        state.factories[factoryId].inputs[inputIndex].amount = amount;
      },
    updateFactoryOutputAmount:
      (factoryId: string, outputIndex: number, amount: number) => state => {
        state.factories[factoryId].outputs[outputIndex].amount = amount;
      },
    setFactoryAllowedBuildings:
      (factoryId: string, allowedBuildings: string[] | null) => state => {
        state.factories[factoryId].allowedBuildings = allowedBuildings;
      },
    toggleFactoryBuilding:
      (factoryId: string, buildingId: string, enabled?: boolean) => state => {
        const factory = state.factories[factoryId];
        if (!factory) return;

        // Initialize with empty array if not set
        if (
          factory.allowedBuildings === undefined ||
          factory.allowedBuildings === null
        ) {
          factory.allowedBuildings = [];
        }

        const index = factory.allowedBuildings.indexOf(buildingId);
        const shouldAdd = enabled ?? index === -1;

        if (shouldAdd && index === -1) {
          factory.allowedBuildings.push(buildingId);
        } else if (!shouldAdd && index !== -1) {
          factory.allowedBuildings.splice(index, 1);
        }
      },
    /**
     * Sets (or clears) the parent factory id, persisting the
     * subfactory / production chain relationship. Pass `null` to
     * promote a subfactory back to a top-level factory. The parent is
     * always another factory inside the same Game; callers are
     * responsible for that invariant.
     */
    setFactoryParent:
      (factoryId: string, parentFactoryId: string | null) => state => {
        const factory = state.factories[factoryId];
        if (!factory) return;
        if (parentFactoryId === factoryId) return; // self-parent guard
        factory.parentFactoryId = parentFactoryId;
      },
    /**
     * Assigns the factory to a Kanban section (or `null` for the
     * implicit "Unassigned" bucket). Caller must ensure the section
     * exists on the owning game; deleting a section calls
     * {@link clearFactoriesKanbanSection} to drop dangling references.
     */
    setFactoryKanbanSection:
      (factoryId: string, kanbanSectionId: string | null) => state => {
        const factory = state.factories[factoryId];
        if (!factory) return;
        factory.kanbanSectionId = kanbanSectionId;
      },
    /**
     * Drops `kanbanSectionId` on every factory pointing at the given
     * section so deleting a section never leaves dangling references.
     */
    clearFactoriesKanbanSection: (sectionId: string) => state => {
      Object.values(state.factories).forEach(factory => {
        if (factory.kanbanSectionId === sectionId) {
          factory.kanbanSectionId = null;
        }
      });
    },
  },
});

export const useFactory = (id: string | null | undefined) =>
  useStore(state => (id ? state.factories.factories[id] : null));
