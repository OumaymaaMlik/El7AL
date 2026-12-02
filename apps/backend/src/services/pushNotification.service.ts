import axios from 'axios';
import { db } from '../config/db.js';
import { logger } from '../utils/logger.js';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const isExpoToken = (token: string) => /^Expo(nent)?PushToken\[.+\]$/.test(token);

const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
const HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

export interface PushResult {
  outcome: 'sent' | 'no-token' | 'refused' | 'unreachable';
  /** Expo's own word for a refusal, for example DeviceNotRegistered or InvalidCredentials. */
  reason?: string;
  ticketId?: string;
}

/** Records a refusal, and forgets the address of a phone that no longer has the app. */
async function refused(
  userId: string,
  ticket: { message?: string; details?: { error?: string } },
): Promise<PushResult> {
  const reason = ticket.details?.error ?? ticket.message ?? 'unknown';
  logger.warn({ userId, reason, detail: ticket.message }, 'Push notification refused');
  if (reason === 'DeviceNotRegistered') await db.user.update({ where: { id: userId }, data: { pushToken: null } });
  return { outcome: 'refused', reason };
}

/** Sends a push to one user's phone (if the app registered one). Never throws: a missed push must not break a mission step. */
export async function pushToUser(
  userId: string | undefined | null,
  title: string,
  body: string,
  data: Record<string, unknown> = {},
): Promise<PushResult> {
  if (!userId) return { outcome: 'no-token' };
  try {
    const user = await db.user.findUnique({ where: { id: userId }, select: { pushToken: true } });
    if (!user?.pushToken || !isExpoToken(user.pushToken)) return { outcome: 'no-token' };
    const res = await axios.post(
      EXPO_PUSH_URL,
      { to: user.pushToken, sound: 'default', priority: 'high', channelId: 'default', title, body, data },
      { headers: HEADERS, timeout: 8000 },
    );
    // Expo answers 200 even when it refuses a message: the refusal is in the ticket.
    const ticket = Array.isArray(res.data?.data) ? res.data.data[0] : res.data?.data;
    if (ticket?.status === 'error') return await refused(userId, ticket);
    return { outcome: 'sent', ticketId: ticket?.id };
  } catch (err) {
    const detail = axios.isAxiosError(err) ? (err.response?.data ?? err.message) : err;
    logger.warn({ err: detail }, 'Push notification failed');
    return { outcome: 'unreachable' };
  }
}

/** A push to oneself that also asks Expo, a few seconds later, whether Google or Apple accepted it. */
export async function testPush(userId: string, waitMs = 6000): Promise<PushResult> {
  const result = await pushToUser(userId, 'El 7al', 'Les notifications fonctionnent sur ce téléphone.');
  if (result.outcome !== 'sent' || !result.ticketId) return result;
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  try {
    const res = await axios.post(EXPO_RECEIPTS_URL, { ids: [result.ticketId] }, { headers: HEADERS, timeout: 8000 });
    const receipt = res.data?.data?.[result.ticketId];
    if (receipt?.status === 'error') return await refused(userId, receipt);
  } catch (err) {
    logger.warn({ err }, 'Could not read the push receipt');
  }
  return result;
}
