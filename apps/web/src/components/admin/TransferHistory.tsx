import React from 'react';
import { AdminCard, EmptyState } from './AdminUi';
import type { AdminTransfer } from './adminTypes';
import { useAdminData } from './useAdminData';

const STATUS = {
  PENDING: { label: 'En vérification', tone: 'text-amber-700 dark:text-amber-400' },
  APPROVED: { label: 'Validé', tone: 'text-emerald-700 dark:text-emerald-400' },
  REJECTED: { label: 'Refusé', tone: 'text-rose-700 dark:text-rose-400' },
};

const when = (date: string) => new Date(date).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

const Row: React.FC<{ transfer: AdminTransfer }> = ({ transfer: t }) => (
  <li className="p-4 flex flex-wrap items-center justify-between gap-3">
    <div className="min-w-0">
      <span className="block font-bold">{t.provider?.user?.fullName ?? 'Artisan'}</span>
      <span className="block text-sm text-slate-600 dark:text-slate-400">
        Envoyé le {when(t.createdAt)} · {t.uniqueRef}
      </span>
      {t.decidedAt && (
        <span className="block text-sm text-slate-600 dark:text-slate-400">
          Décision le {when(t.decidedAt)}
          {t.decidedBy ? ` par ${t.decidedBy}` : ''}
        </span>
      )}
    </div>
    <div className="text-end">
      <span className="block font-extrabold">{Number(t.amount)} TND</span>
      {t.status === 'APPROVED' && t.receivedAmount != null && (
        <span className="block text-sm">reçu : {Number(t.receivedAmount)} TND</span>
      )}
      <span className={`block text-sm font-bold ${STATUS[t.status].tone}`}>{STATUS[t.status].label}</span>
      {t.receiptPhotoUrl && (
        <a href={t.receiptPhotoUrl} target="_blank" rel="noreferrer" className="text-sm underline">
          Voir le reçu
        </a>
      )}
    </div>
  </li>
);

/** The record of every transfer, accepted or refused. `version` changes after a decision, to read it again. */
export const TransferHistory: React.FC<{ version: number }> = ({ version }) => {
  const { data, reload } = useAdminData<AdminTransfer[]>('/admin/topups/history', []);
  React.useEffect(() => {
    if (version > 0) void reload();
  }, [version, reload]);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
        Historique des virements ({data.length})
      </h3>
      {data.length === 0 ? (
        <EmptyState>Aucun virement pour le moment.</EmptyState>
      ) : (
        <AdminCard>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {data.map((t) => (
              <Row key={t.id} transfer={t} />
            ))}
          </ul>
        </AdminCard>
      )}
    </section>
  );
};
