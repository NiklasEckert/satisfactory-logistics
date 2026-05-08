import {
  DragDropContext,
  Draggable,
  Droppable,
  type DropResult,
} from '@hello-pangea/dnd';
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Collapse,
  Group,
  Menu,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import {
  IconChevronDown,
  IconChevronRight,
  IconDotsVertical,
  IconPencil,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react';
import { useCallback, useMemo } from 'react';
import { v4 } from 'uuid';
import { useStore } from '@/core/zustand';
import { ProgressChip } from '@/factories/components/ProgressChip';
import type { Factory, FactoryProgressStatus } from '@/factories/Factory';
import { FactoryGridCard } from '@/factories/list/FactoryGridCard';
import { useGameKanbanSections } from '@/games/gamesSlice';
import { useGameFactories } from '@/games/store/gameFactoriesSelectors';

const KANBAN_STATUSES: FactoryProgressStatus[] = [
  'draft',
  'todo',
  'in_progress',
  'done',
];

const UNASSIGNED_SECTION_ID = '__unassigned__';
const UNASSIGNED_SECTION_NAME = 'Unassigned';

const DROPPABLE_SEPARATOR = '::';

function buildDroppableId(
  sectionId: string,
  status: FactoryProgressStatus,
): string {
  return `${sectionId}${DROPPABLE_SEPARATOR}${status}`;
}

function parseDroppableId(
  droppableId: string,
): { sectionId: string; status: FactoryProgressStatus } | null {
  const idx = droppableId.indexOf(DROPPABLE_SEPARATOR);
  if (idx === -1) return null;
  return {
    sectionId: droppableId.slice(0, idx),
    status: droppableId.slice(
      idx + DROPPABLE_SEPARATOR.length,
    ) as FactoryProgressStatus,
  };
}

interface KanbanSectionView {
  id: string;
  name: string;
  collapsed: boolean;
  /** True for the implicit Unassigned bucket; it can't be renamed or deleted. */
  isUnassigned: boolean;
}

export const FactoriesKanban = () => {
  const gameId = useStore(state => state.games.selected);
  const factories = useGameFactories(gameId);
  const sections = useGameKanbanSections();

  const sectionViews: KanbanSectionView[] = useMemo(() => {
    // The Unassigned bucket is always rendered first so factories
    // without a section don't disappear when no sections exist yet.
    return [
      {
        id: UNASSIGNED_SECTION_ID,
        name: UNASSIGNED_SECTION_NAME,
        collapsed: false,
        isUnassigned: true,
      },
      ...sections.map(section => ({
        id: section.id,
        name: section.name,
        collapsed: section.collapsed,
        isUnassigned: false,
      })),
    ];
  }, [sections]);

  /**
   * Map of `${sectionId}::${status}` → factories in that column, sorted
   * by `boardIndex`. Computing once per render keeps each column
   * render cheap and gives us deterministic indices for the
   * `Draggable.index` prop.
   */
  const factoriesByColumn = useMemo(() => {
    const map = new Map<string, Factory[]>();
    for (const section of sectionViews) {
      for (const status of KANBAN_STATUSES) {
        map.set(buildDroppableId(section.id, status), []);
      }
    }
    for (const factory of factories) {
      const sectionId = factory.kanbanSectionId ?? UNASSIGNED_SECTION_ID;
      const status: FactoryProgressStatus = factory.progress ?? 'draft';
      const key = buildDroppableId(sectionId, status);
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(factory);
      } else {
        // Stale `kanbanSectionId` (deleted section, older sync). Fall
        // back to Unassigned so the card stays visible.
        const fallbackKey = buildDroppableId(UNASSIGNED_SECTION_ID, status);
        map.get(fallbackKey)!.push(factory);
      }
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          (a.boardIndex ?? Number.MAX_VALUE) -
          (b.boardIndex ?? Number.MAX_VALUE),
      );
    }
    return map;
  }, [sectionViews, factories]);

  const handleAddSection = () => {
    if (!gameId) return;
    let sectionName = 'New section';
    modals.openConfirmModal({
      title: 'New Kanban section',
      size: 'sm',
      children: (
        <TextInput
          autoFocus
          data-tutorial-id="kanban-new-section-input"
          placeholder="Section name"
          defaultValue={sectionName}
          onChange={e => {
            sectionName = e.currentTarget.value;
          }}
        />
      ),
      labels: { confirm: 'Create', cancel: 'Cancel' },
      onConfirm: () => {
        const trimmed = sectionName.trim() || 'New section';
        useStore.getState().createKanbanSection(v4(), trimmed, gameId);
      },
    });
  };

  /**
   * Single drag-end handler for every (section, status) Droppable in
   * the board. Updates progress, kanbanSectionId and boardIndex in one
   * Immer patch so subscribers (and the persisted shape) only see one
   * post-drop state. Reordering inside the same column updates only
   * `boardIndex`; cross-section drops also flip
   * `kanbanSectionId`. `parentFactoryId` is intentionally left
   * untouched, so a Kanban move never breaks the parent / child link.
   */
  const onDragEnd = useCallback(
    (result: DropResult) => {
      const { source, destination, draggableId } = result;
      if (!destination) return;
      if (
        source.droppableId === destination.droppableId &&
        source.index === destination.index
      ) {
        return;
      }
      const from = parseDroppableId(source.droppableId);
      const to = parseDroppableId(destination.droppableId);
      if (!from || !to) return;
      if (!KANBAN_STATUSES.includes(to.status)) return;

      const sourceColIds = (
        factoriesByColumn.get(source.droppableId) ?? []
      ).map(f => f.id);

      // Build the destination column id list after the move. When the
      // drag stays inside one column, source and destination are the
      // same array and we splice in place.
      const sameColumn = source.droppableId === destination.droppableId;
      const destColIds = sameColumn
        ? sourceColIds
        : (factoriesByColumn.get(destination.droppableId) ?? []).map(f => f.id);

      const sourceIdx = sourceColIds.indexOf(draggableId);
      if (sourceIdx !== -1) sourceColIds.splice(sourceIdx, 1);
      destColIds.splice(destination.index, 0, draggableId);

      // Map factory id → new boardIndex for both columns. Same-column
      // drags only need the destination map (sourceColIds === destColIds).
      const newBoardIndices = new Map<string, number>();
      destColIds.forEach((id, index) => newBoardIndices.set(id, index));
      if (!sameColumn) {
        sourceColIds.forEach((id, index) => newBoardIndices.set(id, index));
      }

      useStore.getState().updateFactories(factory => {
        if (factory.id === draggableId) {
          factory.progress = to.status;
          factory.kanbanSectionId =
            to.sectionId === UNASSIGNED_SECTION_ID ? null : to.sectionId;
        }
        const nextIndex = newBoardIndices.get(factory.id);
        if (nextIndex != null) {
          factory.boardIndex = nextIndex;
        }
      });
    },
    [factoriesByColumn],
  );

  return (
    <Stack gap="md" p="md" data-tutorial-id="factories-kanban">
      <Group justify="flex-end">
        <Button
          data-tutorial-id="kanban-add-section"
          leftSection={<IconPlus size={16} />}
          variant="light"
          onClick={handleAddSection}
        >
          Add section
        </Button>
      </Group>
      <DragDropContext onDragEnd={onDragEnd}>
        {sectionViews.map(section => (
          <KanbanSectionPanel
            key={section.id}
            section={section}
            factoriesByColumn={factoriesByColumn}
          />
        ))}
      </DragDropContext>
    </Stack>
  );
};

interface KanbanSectionPanelProps {
  section: KanbanSectionView;
  factoriesByColumn: Map<string, Factory[]>;
}

function KanbanSectionPanel({
  section,
  factoriesByColumn,
}: KanbanSectionPanelProps) {
  const handleToggleCollapsed = () => {
    if (section.isUnassigned) return; // Unassigned stays expanded
    useStore.getState().toggleKanbanSectionCollapsed(section.id);
  };

  const handleRename = () => {
    if (section.isUnassigned) return;
    let nextName = section.name;
    modals.openConfirmModal({
      title: 'Rename section',
      size: 'sm',
      children: (
        <TextInput
          autoFocus
          defaultValue={section.name}
          placeholder="Section name"
          onChange={e => {
            nextName = e.currentTarget.value;
          }}
        />
      ),
      labels: { confirm: 'Save', cancel: 'Cancel' },
      onConfirm: () => {
        const trimmed = nextName.trim();
        if (!trimmed) return;
        useStore.getState().renameKanbanSection(section.id, trimmed);
      },
    });
  };

  const handleDelete = () => {
    if (section.isUnassigned) return;
    modals.openConfirmModal({
      title: 'Delete section',
      size: 'sm',
      children: (
        <Text size="sm">
          Delete the section <strong>{section.name}</strong>? Factories assigned
          to it will move back to <em>Unassigned</em>.
        </Text>
      ),
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red', leftSection: <IconTrash size={14} /> },
      onConfirm: () => {
        // Cross-slice cleanup: drop the dangling kanbanSectionId on
        // every factory before removing the section itself, so we
        // never persist a reference to a missing section.
        useStore.getState().clearFactoriesKanbanSection(section.id);
        useStore.getState().deleteKanbanSection(section.id);
      },
    });
  };

  const cardCount = KANBAN_STATUSES.reduce((acc, status) => {
    return (
      acc +
      (factoriesByColumn.get(buildDroppableId(section.id, status))?.length ?? 0)
    );
  }, 0);

  return (
    <Box
      data-tutorial-id={
        section.isUnassigned ? 'kanban-section-unassigned' : 'kanban-section'
      }
      style={{
        borderRadius: 'var(--mantine-radius-md)',
        border: '1px solid var(--mantine-color-dark-5)',
        background: 'var(--mantine-color-dark-7)',
      }}
    >
      <Group
        justify="space-between"
        wrap="nowrap"
        px="md"
        py="xs"
        style={{
          borderBottom: section.collapsed
            ? 'none'
            : '1px solid var(--mantine-color-dark-5)',
        }}
      >
        <Group gap="xs" wrap="nowrap">
          <Tooltip
            label={section.collapsed ? 'Expand section' : 'Collapse section'}
            position="top"
          >
            <ActionIcon
              data-tutorial-id="kanban-section-toggle"
              variant="subtle"
              color="gray"
              onClick={handleToggleCollapsed}
              disabled={section.isUnassigned}
              aria-label={
                section.collapsed ? 'Expand section' : 'Collapse section'
              }
            >
              {section.collapsed ? (
                <IconChevronRight size={18} />
              ) : (
                <IconChevronDown size={18} />
              )}
            </ActionIcon>
          </Tooltip>
          <Text fw={600} size="md">
            {section.name}
          </Text>
          <Badge size="sm" variant="light" color="gray">
            {cardCount}
          </Badge>
        </Group>
        {!section.isUnassigned && (
          <Menu shadow="md" position="bottom-end" withinPortal>
            <Menu.Target>
              <ActionIcon
                data-tutorial-id="kanban-section-actions"
                variant="subtle"
                color="gray"
                aria-label="Section actions"
              >
                <IconDotsVertical size={16} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item
                leftSection={<IconPencil size={16} stroke={1.5} />}
                onClick={handleRename}
              >
                Rename
              </Menu.Item>
              <Menu.Divider />
              <Menu.Item
                color="red"
                leftSection={<IconTrash size={16} stroke={1.5} />}
                onClick={handleDelete}
              >
                Delete section
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        )}
      </Group>
      <Collapse expanded={!section.collapsed}>
        <Group align="flex-start" gap="md" wrap="nowrap" p="md">
          {KANBAN_STATUSES.map(status => {
            const droppableId = buildDroppableId(section.id, status);
            const columnFactories = factoriesByColumn.get(droppableId) ?? [];
            return (
              <KanbanColumn
                key={status}
                status={status}
                droppableId={droppableId}
                factories={columnFactories}
              />
            );
          })}
        </Group>
      </Collapse>
    </Box>
  );
}

interface KanbanColumnProps {
  status: FactoryProgressStatus;
  droppableId: string;
  factories: Factory[];
}

/** Indentation step for subfactory cards inside a Kanban column. */
const SUBFACTORY_INDENT = 'var(--mantine-spacing-md)';

function KanbanColumn({ status, droppableId, factories }: KanbanColumnProps) {
  return (
    <Droppable droppableId={droppableId}>
      {(droppableProvided, droppableSnapshot) => (
        <Stack
          ref={droppableProvided.innerRef}
          {...droppableProvided.droppableProps}
          gap="sm"
          p="sm"
          style={{
            flex: 1,
            minWidth: 220,
            minHeight: 120,
            borderRadius: 'var(--mantine-radius-sm)',
            background: droppableSnapshot.isDraggingOver
              ? 'var(--mantine-color-dark-6)'
              : 'var(--mantine-color-dark-8)',
            transition: 'background 120ms ease',
          }}
        >
          <ProgressChip status={status} size="lg" variant="light" />
          {factories.map((factory, index) => (
            <Draggable key={factory.id} draggableId={factory.id} index={index}>
              {(draggableProvided, draggableSnapshot) => (
                <div
                  ref={draggableProvided.innerRef}
                  {...draggableProvided.draggableProps}
                  {...draggableProvided.dragHandleProps}
                  style={{
                    ...draggableProvided.draggableProps.style,
                    // Subfactories sit one indent step in so the
                    // parent / child relation reads at a glance.
                    // Suppress the offset while dragging so the card
                    // tracks the cursor cleanly across columns.
                    paddingLeft:
                      factory.parentFactoryId && !draggableSnapshot.isDragging
                        ? SUBFACTORY_INDENT
                        : 0,
                  }}
                >
                  <FactoryGridCard
                    id={factory.id}
                    showProgressStatus={false}
                    showParentHint
                  />
                </div>
              )}
            </Draggable>
          ))}
          {droppableProvided.placeholder}
        </Stack>
      )}
    </Droppable>
  );
}
