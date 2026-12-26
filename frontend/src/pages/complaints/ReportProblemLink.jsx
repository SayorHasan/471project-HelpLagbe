import { Link } from "react-router-dom";
import { MessageSquareWarning } from "lucide-react";
import { useAuth } from "../../context/useAuth";

export default function ReportProblemLink({ bookingId }) {
  const { user } = useAuth();
  return (
    <Link className="booking-report-link" to={`/${user.role}/complaints?bookingId=${encodeURIComponent(bookingId)}`}>
      <MessageSquareWarning size={14} aria-hidden="true" /> Report Problem
    </Link>
  );
}
