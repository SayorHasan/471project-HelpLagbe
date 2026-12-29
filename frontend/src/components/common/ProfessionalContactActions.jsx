import { T } from "../../Language";
import { Link } from "react-router-dom";
import { ClipboardList, MessageCircle } from "lucide-react";
import { directRequestPath } from "../../utils/professionalContact";
import "./professionalContactActions.css";

export default function ProfessionalContactActions({ provider, activeBookings, category, area, visit }) {
  const bookingId = activeBookings.get(String(provider._id));
  const hasServices = provider.serviceCategories?.length > 0 && provider.serviceAreas?.length > 0;
  return (
    <div className="professional-contact-actions">
      {hasServices ? (
        <Link className="professional-contact-request" to={directRequestPath(provider._id, category, area, visit)}>
          <ClipboardList size={15} /> <T>Request service</T>
        </Link>
      ) : (
        <button type="button" className="professional-contact-request" disabled title="This professional has not listed their services or areas.">
          <ClipboardList size={15} /> <T>Request service</T>
        </button>
      )}
      {bookingId ? (
        <Link className="professional-contact-chat" to={`/workspace/${bookingId}`}>
          <MessageCircle size={15} /> <T>Chat</T>
        </Link>
      ) : (
        <button type="button" className="professional-contact-chat" disabled title="Chat opens after a booking is confirmed.">
          <MessageCircle size={15} /> <T>Chat</T>
        </button>
      )}
      {!bookingId && <small className="professional-contact-note">Chat available after booking confirmation.</small>}
    </div>
  );
}
