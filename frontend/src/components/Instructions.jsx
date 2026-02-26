import React, { useState } from "react";

function CopyBtn({ text }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      className={`instruction-copy-btn ${copied ? "instruction-copy-btn-copied" : ""}`}
      onClick={handleCopy}
    >
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

function CommandBlock({ command }) {
  if (!command) return null;
  return (
    <div className="instruction-command">
      <code>{command}</code>
      <CopyBtn text={command} />
    </div>
  );
}

function FolderStructure({ folders, files, projectName }) {
  const allPaths = [
    ...(folders || []).map((f) => f + "/"),
    ...(files || []).map((f) => f.path),
  ];

  const lines = [];
  const seen = new Set();

  allPaths.sort().forEach((p) => {
    const parts = p.split("/").filter(Boolean);
    let accumulated = "";
    parts.forEach((part, i) => {
      accumulated += (accumulated ? "/" : "") + part;
      if (!seen.has(accumulated)) {
        seen.add(accumulated);
        const isFile = i === parts.length - 1 && !p.endsWith("/");
        const indent = "  ".repeat(i + 1);
        const prefix = isFile ? "|- " : "|-- ";
        lines.push(indent + prefix + part);
      }
    });
  });

  const text = (projectName || "project") + "/\n" + lines.join("\n");

  return (
    <div className="folder-structure">
      <div className="folder-structure-header">
        <h4 className="instructions-subtitle">Folder Structure</h4>
        <CopyBtn text={text} />
      </div>
      <pre className="folder-structure-code">{text}</pre>
    </div>
  );
}

export default function Instructions({
  instructions,
  dependencies,
  folders,
  files,
  projectName,
}) {
  const hasInstructions = instructions && instructions.length > 0;
  const hasDeps = dependencies && Object.keys(dependencies).length > 0;

  if (!hasInstructions && !hasDeps) return null;

  const isOldFormat =
    hasInstructions && typeof instructions[0] === "string";

  return (
    <div className="instructions">
      <h3 className="instructions-title">Setup & Run Instructions</h3>

      <FolderStructure
        folders={folders}
        files={files}
        projectName={projectName}
      />

      {hasDeps && (
        <div className="instructions-section">
          <h4 className="instructions-subtitle">Dependencies to Install</h4>
          <div className="instructions-deps">
            {Object.entries(dependencies).map(([key, cmd]) => (
              <div key={key} className="dep-row">
                <span className="dep-label">{key.replace(/([A-Z])/g, " $1").trim()}:</span>
                <CommandBlock command={cmd} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="instructions-section">
        <h4 className="instructions-subtitle">Step by Step</h4>
        <div className="instructions-steps">
          {isOldFormat
            ? instructions.map((step, i) => (
                <div key={i} className="instruction-step">
                  <div className="instruction-number">{i + 1}</div>
                  <div className="instruction-body">
                    <p className="instruction-desc">{step}</p>
                  </div>
                </div>
              ))
            : instructions.map((step, i) => (
                <div key={i} className="instruction-step">
                  <div className="instruction-number">{i + 1}</div>
                  <div className="instruction-body">
                    <p className="instruction-title-text">
                      {step.title || `Step ${i + 1}`}
                    </p>
                    {step.description && (
                      <p className="instruction-desc">{step.description}</p>
                    )}
                    {step.command && <CommandBlock command={step.command} />}
                  </div>
                </div>
              ))}
        </div>
      </div>
    </div>
  );
}
