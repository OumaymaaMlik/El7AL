import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { StatusBadge } from '../../../shared/ui/StatusBadge';
import { Hairline, Surface } from '../../../shared/ui/Surface';
import { Txt } from '../../../shared/ui/Txt';
import { useThemeStore } from '../../../shared/store/useThemeStore';
import { useTranslation } from '../../../shared/store/useLanguageStore';
import { formatAmount, formatDate, toNumber } from '../../../shared/utils/format';
import { logger } from '../../../shared/utils/logger';
import { fetchTransferHistory } from '../api/admin.api';
import type { Transfer } from '../schemas/admin.schema';

const BADGE = {
  PENDING: { key: 'transferPending', tone: 'neutral' },
  APPROVED: { key: 'transferApproved', tone: 'success' },
  REJECTED: { key: 'transferRefused', tone: 'danger' },
} as const;

function Row({ transfer }: { transfer: Transfer }) {
  const colors = useThemeStore((s) => s.colors);
  const { t, language } = useTranslation();
  const money = (n: unknown) => `${formatAmount(toNumber(n) ?? 0)} ${t('currency')}`;
  const badge = BADGE[transfer.status];
  return (
    <View style={styles.row}>
      <View style={styles.line}>
        <Txt variant="bodyStrong" style={styles.flex} numberOfLines={2}>
          {transfer.provider?.user?.fullName ?? t('artisanLabel')}
        </Txt>
        <StatusBadge label={t(badge.key)} tone={badge.tone} />
      </View>
      <Txt variant="small">
        {money(transfer.amount)}
        {transfer.status === 'APPROVED' && transfer.receivedAmount != null
          ? ` · ${t('adminReceived')} : ${money(transfer.receivedAmount)}`
          : ''}
      </Txt>
      <Txt variant="caption" color={colors.textMuted}>
        {[formatDate(transfer.createdAt, language), transfer.decidedBy].filter(Boolean).join(' · ')}
      </Txt>
      {Boolean(transfer.receiptPhotoUrl) && (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(transfer.receiptPhotoUrl!)} hitSlop={8}>
          <Txt variant="smallStrong" color={colors.accentText}>
            {t('openReceipt')}
          </Txt>
        </Pressable>
      )}
    </View>
  );
}

/** The record of every transfer, accepted or refused. Read again whenever the waiting list changes. */
export function TransferHistory({ waiting }: { waiting: number }) {
  const { t } = useTranslation();
  const colors = useThemeStore((s) => s.colors);
  const [transfers, setTransfers] = useState<Transfer[]>([]);

  useEffect(() => {
    fetchTransferHistory()
      .then((list) => setTransfers(list ?? []))
      .catch((e) => logger.warn('Transfer history load failed:', e));
  }, [waiting]);

  if (transfers.length === 0) return null;
  return (
    <>
      <Txt variant="overline" color={colors.textMuted}>
        {t('transferHistory')}
      </Txt>
      <Surface>
        {transfers.map((transfer, index) => (
          <React.Fragment key={transfer.id}>
            {index > 0 && <Hairline />}
            <Row transfer={transfer} />
          </React.Fragment>
        ))}
      </Surface>
    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: 4, padding: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, minWidth: 0 },
});
