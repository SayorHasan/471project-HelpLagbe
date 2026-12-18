import { useEffect, useState } from "react";
import { ExternalLink, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import "./imageViewer.css";

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;

function ImageViewer({ imageUrl, caption, onClose }) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const zoomIn = () => setZoom((current) => Math.min(current + ZOOM_STEP, MAX_ZOOM));
  const zoomOut = () => setZoom((current) => Math.max(current - ZOOM_STEP, MIN_ZOOM));
  const resetZoom = () => setZoom(1);
  const toggleZoom = () => setZoom((current) => (current === 1 ? 2 : 1));

  return (
    <div className="image-viewer-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="image-viewer-toolbar" onClick={(event) => event.stopPropagation()}>
        <button type="button" onClick={zoomOut} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out">
          <ZoomOut size={18} />
        </button>
        <span className="image-viewer-zoom-label">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={zoomIn} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">
          <ZoomIn size={18} />
        </button>
        <button type="button" onClick={resetZoom} aria-label="Reset zoom">
          <RotateCcw size={18} />
        </button>
        <a href={imageUrl} target="_blank" rel="noreferrer" aria-label="Open original image">
          <ExternalLink size={18} />
        </a>
        <button type="button" onClick={onClose} aria-label="Close image">
          <X size={18} />
        </button>
      </div>

      <div className="image-viewer-stage" onClick={(event) => event.stopPropagation()}>
        <img
          src={imageUrl}
          alt={caption || "Work sample"}
          style={{ width: `${zoom * 100}%` }}
          className={zoom > 1 ? "is-zoomed" : ""}
          onClick={toggleZoom}
        />
      </div>

      {caption && (
        <p className="image-viewer-caption" onClick={(event) => event.stopPropagation()}>
          {caption}
        </p>
      )}
    </div>
  );
}

export default ImageViewer;
