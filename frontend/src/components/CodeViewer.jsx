import React, { useState, useEffect } from "react";

export default function CodeViewer({ file }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [file]);

  if (!file) {
    return (
      <div className="code-viewer code-viewer-empty">
        <div className="empty-state">
          <div className="empty-icon">{"</>"}</div>
          <p>Select a file from the explorer to view its code</p>
        </div>
      </div>
    );
  }

  const content = file.content || "";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = content;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const lineCount = content.split("\n").length;

  return (
    <div className="code-viewer">
      <div className="code-viewer-header">
        <span className="code-viewer-path">{file.path}</span>
        <span className="code-viewer-meta">{lineCount} lines</span>
        <button
          className={`copy-btn ${copied ? "copy-btn-copied" : ""}`}
          onClick={handleCopy}
        >
          {copied ? "Copied!" : "Copy Code"}
        </button>
      </div>
      <div className="code-viewer-body">
        <div className="line-numbers">
          {Array.from({ length: lineCount }, (_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        <pre className="code-viewer-content">
          <code>{content}</code>
        </pre>
      </div>
    </div>
  );
}
