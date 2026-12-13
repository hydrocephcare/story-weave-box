"use client";

import { useState } from "react";

type CopyButtonProps = {
  text: string;
  label?: string;
  className?: string;
};

export function CopyButton({ text, label = "Copy", className = "" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleCopy() {
    setFailed(false);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error("Clipboard API unavailable");
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const successful = document.execCommand("copy");
        document.body.removeChild(area);
        if (!successful) throw new Error("Copy command failed");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        setFailed(true);
      }
    }
  }

  return (
    <span className="flex flex-col gap-1 sm:inline-flex sm:items-start">
      <button type="button" onClick={handleCopy} className={className || "button-secondary"}>
        {copied ? "Copied" : label}
      </button>
      {failed && <span className="text-xs text-red-700" role="status">Copy failed. Select and copy the text manually.</span>}
    </span>
  );
}
