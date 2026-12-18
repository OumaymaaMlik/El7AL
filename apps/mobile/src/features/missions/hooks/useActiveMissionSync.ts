import { useCallback, useState } from 'react';
import { logger } from '../../../shared/utils/logger';
import { joinMissionRoom } from '../../../services/socket/socket.client';
import { useOnReturn } from '../../../services/socket/useOnReturn';
import { fetchMissionHistoryPage } from '../api/mission.api';
import type { Mission } from '../schemas/mission.schema';
import { useMissionStore } from '../store/useMissionStore';

/** Puts the job the server says is under way back on screen. */
function restore(active: Mission, isProviderRole: boolean) {
  const store = useMissionStore.getState();
  joinMissionRoom(active.id);
  const ongoing = active.status !== 'BROADCASTED';
  const other = isProviderRole ? active.client?.user : active.provider?.user;
  store.updateMissionState({
    activeMission: active,
    searchingMissionId: active.id,
    missionStatus: active.status as never,
    isSearching: !ongoing,
    declaredAmount: active.declaredAmount == null ? null : Number(active.declaredAmount),
    ...(active.startedAt ? { startedAt: active.startedAt } : {}),
    activePairingProvider: other || { fullName: isProviderRole ? 'Client' : 'Artisan' },
  });
  if (ongoing) store.stopSearching();
}

/**
 * Restores the in-progress mission (if any) from the server into the mission store.
 * Also keeps the fetched history, which feeds the artisan's statistics.
 */
export function useActiveMissionSync(isProviderRole: boolean) {
  const [history, setHistory] = useState<Mission[] | null>(null);
  const [completedCount, setCompletedCount] = useState<number | null>(null);

  const sync = useCallback(async () => {
    try {
      const page = await fetchMissionHistoryPage();
      const missions = page?.missions ?? null;
      const store = useMissionStore.getState();
      if (!missions) {
        store.clearActiveMission();
        return;
      }
      setHistory(missions);
      setCompletedCount(page?.completedCount ?? null);

      const active = missions.find((m) => m.status !== 'COMPLETED' && m.status !== 'CANCELLED');
      if (!active) {
        // A client's running search timer and a pending rating still need the mission they belong to.
        const waiting = store.missionStatus === 'BROADCASTED' || store.missionStatus === 'COMPLETED';
        if (isProviderRole || !waiting) store.clearActiveMission();
        return;
      }

      restore(active, isProviderRole);
    } catch (e) {
      logger.warn('Failed to check active mission on mount:', e);
    }
  }, [isProviderRole]);

  useOnReturn(() => void sync());

  return { history, completedCount, sync };
}
