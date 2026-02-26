import React from "react";

export default function Spinner() {
  return (
    <div className="spinner-overlay">
      <div className="spinner"></div>
      <p className="spinner-text">Generating your project with AI...</p>
    </div>
  );
}
