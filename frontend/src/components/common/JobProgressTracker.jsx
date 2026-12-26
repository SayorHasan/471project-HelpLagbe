import { T } from "../../Language";
import "./jobProgressTracker.css";

const stages = [
  { status: "requested", label: "Requested" },
  { status: "quotation-received", label: "Quotation Received" },
  { status: "booked", label: "Booked" },
  { status: "in-progress", label: "In Progress" },
  { status: "completed", label: "Completed" },
  { status: "cancelled", label: "Cancelled" },
];

const legacyProgress = {
  confirmed: "booked",
  "in-progress": "in-progress",
  completed: "completed",
  cancelled: "cancelled",
  active: "requested",
  hired: "booked",
};

const formatTimestamp = (date) => {
  if (!date) return "";
  return new Date(date).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function JobProgressTracker({ status, history = [] }) {
  const currentStatus = status || "requested";
  const normalizedStatus = legacyProgress[currentStatus] || currentStatus;
  const currentIndex = stages.findIndex(
    (stage) => stage.status === normalizedStatus
  );
  const historyByStatus = new Map(
    history.map((entry) => [entry.status, entry.changedAt])
  );

  return (
    <section className="job-progress" aria-label="Job progress">
      <h2><T>Job progress</T></h2>
      <ol className="job-progress-stages">
        {stages.map((stage, index) => {
          const isCancelledStage = stage.status === "cancelled";
          const isCurrent = stage.status === normalizedStatus;
          const isComplete =
            stage.status !== "cancelled" &&
            (historyByStatus.has(stage.status) ||
              (normalizedStatus !== "cancelled" && index < currentIndex));

          return (
            <li
              className={[
                "job-progress-stage",
                isComplete ? "is-complete" : "",
                isCurrent ? "is-current" : "",
                isCancelledStage ? "is-cancel-stage" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              key={stage.status}
              aria-current={isCurrent ? "step" : undefined}
            >
              <span className="job-progress-marker" aria-hidden="true">
                {isComplete ? "✓" : index + 1}
              </span>
              <span className="job-progress-label">{stage.label}</span>
              {historyByStatus.has(stage.status) && (
                <time dateTime={new Date(historyByStatus.get(stage.status)).toISOString()}>
                  {formatTimestamp(historyByStatus.get(stage.status))}
                </time>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default JobProgressTracker;
