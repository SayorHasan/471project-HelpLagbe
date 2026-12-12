import { useEffect, useRef, useState } from "react";

function Reveal({ children, className = "", delay = 0 }) {
  const elementRef = useRef(null);
  const supportsIntersectionObserver =
    typeof IntersectionObserver !== "undefined";
  const [visible, setVisible] = useState(!supportsIntersectionObserver);

  useEffect(() => {
    const element = elementRef.current;
    if (!element || !supportsIntersectionObserver) return undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(element);
        }
      },
      { rootMargin: "0px 0px -36px 0px", threshold: 0.12 }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [supportsIntersectionObserver]);

  return (
    <div
      ref={elementRef}
      className={`home-reveal ${visible ? "is-visible" : ""} ${className}`}
      style={{ "--reveal-delay": `${delay}ms` }}
    >
      {children}
    </div>
  );
}

export default Reveal;
