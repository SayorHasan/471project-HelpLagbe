const LABELS = {
  positive: "positive",
  neutral: "neutral",
  negative: "negative",
  label_0: "negative",
  label_1: "neutral",
  label_2: "positive",
};

const labelFromRating = (rating) => {
  if (rating >= 4) return "positive";
  if (rating === 3) return "neutral";
  return "negative";
};

const API_NAME = "analyze";
const REQUEST_TIMEOUT_MS = 5000;

const getHeaders = () => {
  const headers = { "Content-Type": "application/json" };

  if (process.env.HF_TOKEN) {
    headers.Authorization = `Bearer ${process.env.HF_TOKEN}`;
  }

  return headers;
};

const callSpace = async (baseUrl, text, signal) => {
  const startResponse = await fetch(`${baseUrl}/call/${API_NAME}`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ data: [text] }),
    signal,
  });

  if (!startResponse.ok) {
    return { status: startResponse.status };
  }

  const { event_id: eventId } = await startResponse.json();

  const resultResponse = await fetch(`${baseUrl}/call/${API_NAME}/${eventId}`, {
    headers: getHeaders(),
    signal,
  });
  if (!resultResponse.ok) {
    return { status: resultResponse.status };
  }

  const resultText = await resultResponse.text();

  if (resultText.includes("event: error")) {
    throw new Error("The Hugging Face Space returned an error.");
  }

  const dataLine = resultText
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .pop();

  if (!dataLine) {
    throw new Error("No result from the Hugging Face Space.");
  }

  const output = JSON.parse(dataLine.replace("data:", "").trim());
  return { status: 200, result: output[0] };
};

const analyzeSentiment = async (text, rating) => {
  if (!text || !text.trim()) {
    return { label: labelFromRating(rating), score: null, source: "rating" };
  }

  const fallback = () => ({
    label: labelFromRating(rating),
    score: null,
    source: "rating",
  });
  const spaceUrl = process.env.HF_SPACE_URL?.replace(/\/+$/, "");
  if (!spaceUrl) return fallback();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    let response = await callSpace(
      `${spaceUrl}/gradio_api`,
      text.trim(),
      controller.signal
    );

    if (response.status === 404) {
      response = await callSpace(spaceUrl, text.trim(), controller.signal);
    }

    if (response.status !== 200) return fallback();

    const rawLabel = response.result?.label;
    const label = LABELS[String(rawLabel).toLowerCase()];
    const score = response.result?.score;

    if (
      !label ||
      typeof score !== "number" ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 1
    ) {
      return fallback();
    }

    return { label, score, source: "huggingface" };
  } catch {
    return fallback();
  } finally {
    clearTimeout(timeout);
  }
};

export default analyzeSentiment;
