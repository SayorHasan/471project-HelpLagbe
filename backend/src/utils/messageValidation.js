// Must match the `maxlength` on Message.text; checking here returns a clear
// 400 instead of a database validation error surfacing as a 500.
export const MAX_MESSAGE_LENGTH = 2000;

export const getMessageLengthError = (text) =>
  typeof text === "string" && text.trim().length > MAX_MESSAGE_LENGTH
    ? `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`
    : null;
