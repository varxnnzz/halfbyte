import { useEffect } from "react";

/**
 * Locks background page scrolling when a modal or drawer is open without disrupting
 * sticky positioning on Navbar (avoids setting overflow:hidden on <body>).
 * Allows internal scrolling ONLY inside [data-modal-scroll="true"] elements whose
 * content actually overflows vertically, preventing all background wheel/touch bleed.
 */
export function useBodyScrollLock(locked) {
  useEffect(() => {
    if (!locked || typeof document === "undefined") return undefined;

    const html = document.documentElement;
    const body = document.body;
    const savedScrollY = window.scrollY;
    const scrollbarWidth = window.innerWidth - html.clientWidth;

    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyPaddingRight = body.style.paddingRight;

    // Lock the root scroller (<html>) while leaving <body> overflow:visible so sticky headers stay pinned
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }
    if (window.scrollY !== savedScrollY) {
      window.scrollTo(0, savedScrollY);
    }

    let lastTouchY = 0;

    const canModalElementScroll = (target, deltaY) => {
      let node = target instanceof Element ? target : null;
      while (node) {
        if (node.getAttribute?.("data-modal-scroll") === "true") {
          const { scrollTop, scrollHeight, clientHeight } = node;
          if (scrollHeight > clientHeight + 1) {
            const atTop = scrollTop <= 0;
            const atBottom = scrollTop + clientHeight >= scrollHeight - 1;
            if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom) || deltaY === 0) {
              return true;
            }
          }
          return false;
        }
        node = node.parentElement;
      }
      return false;
    };

    const handleWheel = (e) => {
      if (!canModalElementScroll(e.target, e.deltaY)) {
        e.preventDefault();
      }
    };

    const handleTouchStart = (e) => {
      if (e.touches?.[0]) {
        lastTouchY = e.touches[0].clientY;
      }
    };

    const handleTouchMove = (e) => {
      const currentY = e.touches?.[0]?.clientY ?? lastTouchY;
      const deltaY = lastTouchY - currentY;
      if (!canModalElementScroll(e.target, deltaY)) {
        e.preventDefault();
      }
      lastTouchY = currentY;
    };

    const handleKeyDown = (e) => {
      const scrollKeys = ["Space", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"];
      if (!scrollKeys.includes(e.code)) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!canModalElementScroll(e.target, 0)) {
        e.preventDefault();
      }
    };

    window.addEventListener("wheel", handleWheel, { passive: false, capture: true });
    window.addEventListener("touchstart", handleTouchStart, { passive: true, capture: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: false, capture: true });
    window.addEventListener("keydown", handleKeyDown, { capture: true });

    return () => {
      window.removeEventListener("wheel", handleWheel, { capture: true });
      window.removeEventListener("touchstart", handleTouchStart, { capture: true });
      window.removeEventListener("touchmove", handleTouchMove, { capture: true });
      window.removeEventListener("keydown", handleKeyDown, { capture: true });

      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.paddingRight = prevBodyPaddingRight;
    };
  }, [locked]);
}
