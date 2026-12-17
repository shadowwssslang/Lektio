"use client";

import { useEffect } from "react";
import { toTraditionalZh } from "@/lib/zhTwConverter";

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE"]);

function shouldSkipElement(el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.getAttribute("data-no-zhtw") === "true") return true;
    cur = cur.parentElement;
  }
  return false;
}

function convertTextNode(node: Text) {
  const val = node.nodeValue;
  if (!val || !/[\u4e00-\u9fff]/.test(val)) return;
  if (shouldSkipElement(node.parentElement)) return;
  const converted = toTraditionalZh(val);
  if (converted !== val) {
    node.nodeValue = converted;
  }
}

function walkAndConvert(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    convertTextNode(root as Text);
    return;
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    const el = root as Element;
    if (shouldSkipElement(el)) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n = walker.nextNode();
    while (n) {
      convertTextNode(n as Text);
      n = walker.nextNode();
    }
  }
}

/**
 * Automatically converts inline Simplified Chinese UI strings to Traditional Chinese
 * whenever the user's effective UI locale is `zh-TW`, while strictly skipping lesson text
 * (`data-no-zhtw="true"`) and user input fields.
 */
export function ZhTwAutoConvert({ active }: { active: boolean }) {
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    walkAndConvert(document.body);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "characterData" && m.target.nodeType === Node.TEXT_NODE) {
          convertTextNode(m.target as Text);
        } else if (m.type === "childList") {
          m.addedNodes.forEach((node) => walkAndConvert(node));
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => observer.disconnect();
  }, [active]);

  return null;
}
