import { useState } from "react";
import { resolveAssetUrl } from "../../services/assetUrl";
import "./userAvatar.css";

// Shows the user's saved photo, or their first initial when there is no photo
// or the image cannot be loaded. The photo URL already changes whenever a new
// photo is uploaded, so it needs no extra cache-busting value.
function UserAvatar({ user, className = "", ...rest }) {
  const src = resolveAssetUrl(user?.profileImage);
  const [failedSrc, setFailedSrc] = useState("");
  const initial = user?.name?.trim().charAt(0).toUpperCase() || "?";

  return (
    <span className={className} {...rest}>
      {src && failedSrc !== src ? (
        <img
          className="user-avatar-image"
          src={src}
          alt=""
          onError={() => setFailedSrc(src)}
        />
      ) : (
        initial
      )}
    </span>
  );
}

export default UserAvatar;
