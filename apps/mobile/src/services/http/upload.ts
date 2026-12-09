/** Sending a photo takes far longer than an ordinary request on a weak connection. */
export const UPLOAD_OPTIONS = { headers: { 'Content-Type': undefined }, timeout: 60000 };
