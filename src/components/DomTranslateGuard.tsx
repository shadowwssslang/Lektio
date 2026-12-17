"use client";

import { useEffect } from "react";

/**
 * Prevents browser auto-translate extensions (Chrome Google Translate, Immersive Translate, etc.)
 * from crashing React 19 hydration/reconciliation with `NotFoundError: removeChild / insertBefore`.
 */
export function DomTranslateGuard() {
  useEffect(() => {
    if (typeof Node === "undefined") return;
    const proto = Node.prototype as unknown as {
      __lektioDomPatched?: boolean;
      removeChild: typeof Node.prototype.removeChild;
      insertBefore: typeof Node.prototype.insertBefore;
    };
    if (proto.__lektioDomPatched) return;
    proto.__lektioDomPatched = true;

    const origRemoveChild = proto.removeChild;
    proto.removeChild = function <T extends Node>(child: T): T {
      if (child && child.parentNode !== this) {
        return child;
      }
      return origRemoveChild.call(this, child) as T;
    };

    const origInsertBefore = proto.insertBefore;
    proto.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
      if (referenceNode && referenceNode.parentNode !== this) {
        return newNode;
      }
      return origInsertBefore.call(this, newNode, referenceNode) as T;
    };
  }, []);

  return null;
}
