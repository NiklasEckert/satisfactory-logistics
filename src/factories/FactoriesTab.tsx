import { Container, Divider, SimpleGrid, Space, Stack } from '@mantine/core';
import { useMemo, useState } from 'react';
// import { loadFromRemote } from '../auth/sync/loadFromRemote';
import { useNavigate } from 'react-router-dom';
import { useSession } from '@/auth/authSelectors';
import { useStore } from '@/core/zustand';
import { FactoriesEmptyState } from '@/factories/list/FactoriesEmptyState';
import { FactoriesKanban } from '@/factories/list/FactoriesKanban';
import { FactoryRow } from '@/factories/list/FactoryRow';
import { useGameFactoriesIds } from '@/games/gamesSlice';
import { useGameFactories } from '@/games/store/gameFactoriesSelectors';
import { FactoriesFiltersMenu } from './filters/FactoriesFiltersMenu';
import { FactoryGridCard } from './list/FactoryGridCard';
import { sortFactoriesHierarchical } from './sortFactoriesHierarchical';

export interface IFactoriesTabProps {}

export function FactoriesTab(_props: IFactoriesTabProps) {
  const session = useSession();
  const navigate = useNavigate();

  const gameId = useStore(state => state.games.selected);
  const viewMode = useStore(state => state.factoryView.viewMode ?? 'grid');
  // Bumped only when a remote pull replaces existing local data. Used as
  // part of the spreadsheet row key so uncontrolled inputs (TextInput
  // defaultValue) remount and re-read the new value. Grid and kanban
  // re-render naturally, no remount needed there.
  const remoteSyncEpoch = useStore(
    state => state.factoryView.remoteSyncEpoch ?? 0,
  );

  const [loadingFactories, setLoadingFactories] = useState(false);

  const hasFactories = useStore(
    state =>
      Object.keys(state.games.games).length > 0 &&
      state.games.selected &&
      state.games.games[state.games.selected]?.factoriesIds.length > 0,
  );
  const factoriesIds = useGameFactoriesIds(gameId);
  const factories = useGameFactories(gameId);
  const factoriesById = useStore(state => state.factories.factories);
  const orderedEntries = useMemo(
    () => sortFactoriesHierarchical(factoriesIds, factoriesById),
    [factoriesIds, factoriesById],
  );

  return (
    <div>
      <FactoriesFiltersMenu />

      <Container size="lg" mt="lg">
        {!hasFactories && <FactoriesEmptyState />}
        {viewMode === 'spreadsheet' && (
          <Stack gap="md">
            {orderedEntries.map(({ factoryId, depth }, index) => (
              <div
                key={`${factoryId}:${remoteSyncEpoch}`}
                style={{
                  // Indent subfactories so the parent / child relation is
                  // visible at a glance without restructuring the row.
                  paddingLeft:
                    depth > 0
                      ? `calc(var(--mantine-spacing-md) * ${depth})`
                      : undefined,
                }}
              >
                <FactoryRow id={factoryId} index={index} />
              </div>
            ))}
          </Stack>
        )}
        {viewMode === 'grid' && (
          <SimpleGrid spacing="lg" cols={3}>
            {orderedEntries.map(({ factoryId, depth }) => (
              <div
                key={factoryId}
                style={{
                  marginLeft:
                    depth > 0
                      ? `calc(var(--mantine-spacing-sm) * ${depth})`
                      : undefined,
                }}
              >
                <FactoryGridCard id={factoryId} />
              </div>
            ))}
          </SimpleGrid>
        )}
        {!hasFactories && <Divider mb="lg" />}
      </Container>

      {viewMode === 'kanban' && <FactoriesKanban />}
      <Space h={100} />
    </div>
  );
}
