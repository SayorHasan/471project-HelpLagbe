import { MailtrapClient } from "mailtrap";

export const isValidEmail = (email) =>
  typeof email === "string" &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export const deduplicateRecipients = (recipients) => {
  const uniqueRecipients = new Map();

  for (const recipient of recipients || []) {
    const email = typeof recipient === "string"
      ? recipient.trim()
      : recipient?.email?.trim();

    if (
      isValidEmail(email) &&
      !uniqueRecipients.has(email.toLowerCase())
    ) {
      uniqueRecipients.set(email.toLowerCase(), email);
    }
  }

  return [...uniqueRecipients.values()];
};

export const createMailtrapEmailService = ({
  env = process.env,
  client,
  clientFactory = (token) => new MailtrapClient({ token }),
} = {}) => {
  const sendEmail = async ({
    to,
    subject,
    text,
    html,
  }) => {
    const apiToken = env.MAILTRAP_API_TOKEN?.trim();
    const fromEmail = env.MAILTRAP_FROM_EMAIL?.trim();
    const fromName = env.MAILTRAP_FROM_NAME?.trim() || "HelpLagbe";

    if (!apiToken) {
      throw new Error("Mailtrap API token is not configured.");
    }
    if (!fromEmail || !isValidEmail(fromEmail)) {
      throw new Error("A valid Mailtrap sender email is required.");
    }
    if (typeof subject !== "string" || !subject.trim()) {
      throw new Error("Email subject is required.");
    }
    if (
      (typeof text !== "string" || !text.trim()) &&
      (typeof html !== "string" || !html.trim())
    ) {
      throw new Error("Email text or HTML content is required.");
    }

    const recipients = deduplicateRecipients(
      Array.isArray(to) ? to : [to]
    );
    if (recipients.length === 0) {
      throw new Error("A valid recipient email is required.");
    }

    const mailtrapClient = client || clientFactory(apiToken);
    const payload = {
      from: { name: fromName, email: fromEmail },
      to: recipients.map((email) => ({ email })),
      subject: subject.trim(),
      ...(text?.trim() ? { text: text.trim() } : {}),
      ...(html?.trim() ? { html: html.trim() } : {}),
    };

    try {
      const response = await mailtrapClient.send(payload);
      return {
        messageIds: response?.message_ids || response?.messageIds || [],
        success: response?.success,
      };
    } catch (error) {
      throw new Error(
        `Mailtrap email delivery failed: ${error?.message || "Unknown error"}`
      );
    }
  };

  return { sendEmail };
};

const defaultEmailService = createMailtrapEmailService();

export const sendEmail = (options) =>
  defaultEmailService.sendEmail(options);

export const sendEmailSafely = async ({
  to,
  subject,
  text,
  html,
  event,
  referenceIds = {},
  logger = console,
  send = sendEmail,
}) => {
  const recipients = deduplicateRecipients(
    Array.isArray(to) ? to : [to]
  );

  if (recipients.length === 0) {
    logger.warn("Email skipped because no valid recipient email exists.", {
      event,
      ...referenceIds,
    });
    return false;
  }

  try {
    await send({ to: recipients, subject, text, html });
    return true;
  } catch (error) {
    logger.error("Email delivery failed.", {
      event,
      ...referenceIds,
      error: error?.message || "Unknown error",
    });
    return false;
  }
};
