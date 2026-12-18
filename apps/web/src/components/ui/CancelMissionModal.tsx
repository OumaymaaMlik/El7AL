import React, { useState } from 'react';
import { api, apiErrorMessage } from '../../services/api';
import { useLanguageStore } from '../../store/useLanguageStore';
import { useNotificationStore } from '../../store/useNotificationStore';
import { Button } from './Button';
import { Modal } from './Modal';

const copy = {
  fr: {
    title: "Annuler l'intervention ?",
    searchTitle: 'Annuler la demande ?',
    searchText: 'Aucun artisan ne l’a encore acceptée. Cette action est définitive.',
    label: 'Pourquoi annulez-vous ?',
    placeholder: 'Expliquez en quelques mots',
    note: 'Votre explication est envoyée à El 7al, qui la vérifiera.',
    short: 'Écrivez la raison (5 caractères au minimum).',
    keep: 'Garder',
    confirm: 'Annuler',
    done: 'Annulation enregistrée',
    failed: "L'annulation n'a pas pu être enregistrée.",
  },
  en: {
    title: 'Cancel this job?',
    searchTitle: 'Cancel this request?',
    searchText: 'No artisan has accepted it yet. This cannot be undone.',
    label: 'Why are you cancelling?',
    placeholder: 'Explain in a few words',
    note: 'Your explanation is sent to El 7al, who will check it.',
    short: 'Write the reason (at least 5 characters).',
    keep: 'Keep it',
    confirm: 'Cancel it',
    done: 'Cancellation recorded',
    failed: 'The cancellation could not be recorded.',
  },
  ar: {
    title: 'إلغاء التدخل؟',
    searchTitle: 'إلغاء الطلب؟',
    searchText: 'لم يقبله أي حرفي بعد. لا يمكن التراجع عن هذا.',
    label: 'لماذا تلغي؟',
    placeholder: 'اشرح في بضع كلمات',
    note: 'يُرسل شرحك إلى الحل للتحقق منه.',
    short: 'اكتب السبب (5 أحرف على الأقل).',
    keep: 'إبقاء',
    confirm: 'إلغاء',
    done: 'تم تسجيل الإلغاء',
    failed: 'تعذّر تسجيل الإلغاء.',
  },
};

interface Props {
  /** The mission to cancel; null keeps the window closed. */
  missionId: string | null;
  /** An artisan is on the job: a reason is required and goes to the admins. */
  needsReason: boolean;
  onClose: () => void;
  onCancelled: () => void;
}

/** Cancelling, for the client and the artisan alike: free while searching, explained once someone is on the job. */
export const CancelMissionModal: React.FC<Props> = ({ missionId, needsReason, onClose, onCancelled }) => {
  const language = useLanguageStore((s) => s.language);
  const c = copy[language] ?? copy.fr;
  const addNotification = useNotificationStore((s) => s.addNotification);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const close = () => {
    setReason('');
    setError(null);
    onClose();
  };

  const submit = async () => {
    const why = needsReason ? reason.trim() : 'Recherche annulée par le client';
    if (why.length < 5) {
      setError(c.short);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await api.post(`/missions/${missionId}/cancel`, { reason: why });
      addNotification({ title: c.done, message: needsReason ? c.note : '', type: 'info' });
      close();
      onCancelled();
    } catch (err) {
      setError(apiErrorMessage(err, c.failed));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal isOpen={missionId !== null} onClose={close} title={needsReason ? c.title : c.searchTitle} maxWidth="sm">
      <div className="space-y-4">
        {needsReason ? (
          <label className="block space-y-2">
            <span className="block text-sm font-semibold">{c.label}</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={800}
              rows={3}
              placeholder={c.placeholder}
              className="w-full rounded-2xl border border-light-border dark:border-dark-border bg-white dark:bg-dark-surface p-3 text-sm outline-none focus:border-brand-500 dark:focus:border-brand-accent"
            />
            <span className="block text-xs text-slate-600 dark:text-slate-300">{c.note}</span>
          </label>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-300">{c.searchText}</p>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button type="button" variant="outline" onClick={close} disabled={sending}>
            {c.keep}
          </Button>
          <Button type="button" variant="danger" onClick={() => void submit()} isLoading={sending}>
            {c.confirm}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
