import twilio from "twilio";

const INVALID_PHONE_MESSAGE =
  "A valid destination phone number is required.";

export const normalizePhoneNumber = (
  phone,
  defaultCountryCode = process.env.SMS_DEFAULT_COUNTRY_CODE || "+880"
) => {
  if (typeof phone !== "string" || !phone.trim()) {
    throw new Error(INVALID_PHONE_MESSAGE);
  }

  const hasPlusPrefix = phone.trim().startsWith("+");
  const digits = phone.replace(/\D/g, "");
  const countryCodeDigits = defaultCountryCode.replace(/\D/g, "");

  if (!digits || !countryCodeDigits) {
    throw new Error(INVALID_PHONE_MESSAGE);
  }

  let normalizedDigits;
  if (hasPlusPrefix) {
    normalizedDigits = digits;
  } else if (digits.startsWith(countryCodeDigits)) {
    normalizedDigits = digits;
  } else {
    normalizedDigits = `${countryCodeDigits}${digits.replace(/^0+/, "")}`;
  }

  if (
    normalizedDigits.length < 7 ||
    normalizedDigits.length > 15 ||
    !/^\d+$/.test(normalizedDigits)
  ) {
    throw new Error(INVALID_PHONE_MESSAGE);
  }

  return `+${normalizedDigits}`;
};

export const createTwilioSmsService = ({
  env = process.env,
  client,
  clientFactory = twilio,
} = {}) => {
  const sendSms = async ({ to, body }) => {
    const accountSid = env.TWILIO_ACCOUNT_SID?.trim();
    const authToken = env.TWILIO_AUTH_TOKEN?.trim();
    const fromNumber = env.TWILIO_PHONE_NUMBER?.trim();
    const messagingServiceSid =
      env.TWILIO_MESSAGING_SERVICE_SID?.trim();

    if (!accountSid || !authToken) {
      throw new Error(
        "Twilio SMS configuration is missing account SID or auth token."
      );
    }

    if (!fromNumber && !messagingServiceSid) {
      throw new Error(
        "Twilio SMS configuration requires a phone number or messaging service SID."
      );
    }

    if (typeof body !== "string" || !body.trim()) {
      throw new Error("SMS message body is required.");
    }

    const destination = normalizePhoneNumber(
      to,
      env.SMS_DEFAULT_COUNTRY_CODE || "+880"
    );
    const twilioClient =
      client || clientFactory(accountSid, authToken);
    const payload = {
      to: destination,
      body: body.trim(),
      ...(fromNumber
        ? { from: fromNumber }
        : { messagingServiceSid }),
    };

    try {
      const message = await twilioClient.messages.create(payload);
      return {
        sid: message.sid,
        status: message.status,
      };
    } catch (error) {
      throw new Error(
        `Twilio SMS delivery failed: ${error?.message || "Unknown error"}`
      );
    }
  };

  return { sendSms };
};

const defaultSmsService = createTwilioSmsService();

export const sendSms = (options) => defaultSmsService.sendSms(options);

export const sendSmsSafely = async ({
  to,
  body,
  event,
  referenceIds = {},
  logger = console,
  send = sendSms,
}) => {
  if (typeof to !== "string" || !to.trim()) {
    logger.warn("SMS skipped because the recipient phone number is missing.", {
      event,
      ...referenceIds,
    });
    return false;
  }

  try {
    await send({ to, body });
    return true;
  } catch (error) {
    logger.error("SMS delivery failed.", {
      event,
      ...referenceIds,
      error: error?.message || "Unknown error",
    });
    return false;
  }
};
