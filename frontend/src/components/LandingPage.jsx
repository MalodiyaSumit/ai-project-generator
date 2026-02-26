import React, { useState } from "react";

const EXAMPLES = [
  "Create a product adding system with validation form and product list with pagination",
  "Create a MERN stack authentication system with JWT, login, register, and protected routes",
  "Create a simple todo app with React frontend and Express backend with MongoDB",
  "Create a blog platform with CRUD operations, categories, and search functionality",
];

export default function LandingPage({ onGenerate, loading }) {
  const [prompt, setPrompt] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (prompt.trim()) {
      onGenerate(prompt.trim());
    }
  };

  return (
    <div className="landing">
      <div className="landing-content">
        <h1 className="landing-title">AI Project Generator</h1>
        <p className="landing-subtitle">
          Describe your project idea and get a complete, runnable codebase with
          all files, dependencies, and step-by-step run instructions.
        </p>
        <form className="landing-form" onSubmit={handleSubmit}>
          <textarea
            className="landing-textarea"
            rows={4}
            placeholder="Describe your project... e.g. Create a product adding system with validation form and product list with pagination"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={loading}
          />
          <button
            className="landing-btn"
            type="submit"
            disabled={loading || !prompt.trim()}
          >
            {loading ? "Generating..." : "Generate Project"}
          </button>
        </form>
        <div className="landing-examples">
          <p className="examples-label">Try an example:</p>
          <div className="examples-grid">
            {EXAMPLES.map((ex, i) => (
              <button
                key={i}
                className="example-btn"
                onClick={() => setPrompt(ex)}
                disabled={loading}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
