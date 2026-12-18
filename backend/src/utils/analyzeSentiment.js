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

const getHeaders = () => {
  const headers = { "Content-Type": "application/json" };

  if (process.env.HF_TOKEN) {
    headers.Authorization = `Bearer ${process.env.HF_TOKEN}`;
  }

  return headers;
};

const callSpace = async (baseUrl, text) => {
  const startResponse = await fetch(`${baseUrl}/call/${API_NAME}`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ data: [text] }),
  });

  if (!startResponse.ok) {
    return { status: startResponse.status };
  }

  const { event_id: eventId } = await startResponse.json();

  const resultResponse = await fetch(`${baseUrl}/call/${API_NAME}/${eventId}`, {
    headers: getHeaders(),
  });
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

  const spaceUrl = process.env.HF_SPACE_URL?.replace(/\/+$/, "");

  if (!spaceUrl) {
    throw new Error("HF_SPACE_URL is missing in backend/.env");
  }

  let response = await callSpace(`${spaceUrl}/gradio_api`, text.trim());

  if (response.status === 404) {
    response = await callSpace(spaceUrl, text.trim());
  }

  if (response.status !== 200) {
    throw new Error(`Hugging Face Space error ${response.status}`);
  }

  const label = LABELS[String(response.result.label).toLowerCase()];

  if (!label) {
    throw new Error(`Unknown sentiment label: ${response.result.label}`);
  }

  return { label, score: response.result.score, source: "huggingface" };
};

export default analyzeSentiment;
