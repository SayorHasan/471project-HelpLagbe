const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

export const buildEmailHtml = ({ heading, message, details = [], actionUrl = "" }) => {
  const detailRows = details
    .map(
      ({ label, value }) =>
        `<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`
    )
    .join("");

  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#1f2937;">
      <h1 style="font-size:22px;color:#0f766e;">HelpLagbe</h1>
      <h2 style="font-size:18px;">${escapeHtml(heading)}</h2>
      <p>${escapeHtml(message)}</p>
      ${detailRows}
      <p>${
        actionUrl
          ? `<a href="${escapeHtml(actionUrl)}">Open this update in HelpLagbe</a>`
          : "Open HelpLagbe to view or respond to this update."
      }</p>
    </div>
  `.trim();
};
