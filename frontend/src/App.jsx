import React, { useState } from "react";
import LandingPage from "./components/LandingPage";
import FileExplorer from "./components/FileExplorer";
import CodeViewer from "./components/CodeViewer";
import Instructions from "./components/Instructions";
import Spinner from "./components/Spinner";
import { generateProject } from "./api/generate";

export default function App() {
  const [project, setProject] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("code");

  const handleGenerate = async (prompt) => {
    setLoading(true);
    setError("");
    setProject(null);
    setSelectedIndex(null);
    setActiveTab("code");

    try {
      const data = await generateProject(prompt);
      setProject(data);
      if (data.files && data.files.length > 0) {
        setSelectedIndex(0);
      }
    } catch (err) {
      let msg;
      if (err.response?.data?.error) {
        msg = err.response.data.error;
      } else if (err.code === "ECONNABORTED") {
        msg = "Request timed out. The AI is taking too long. Try a simpler prompt.";
      } else if (err.code === "ERR_NETWORK") {
        msg = "Cannot connect to server. Make sure backend is running on port 5001.";
      } else {
        msg = "Something went wrong: " + (err.message || "Unknown error");
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    setProject(null);
    setSelectedIndex(null);
    setError("");
    setActiveTab("code");
  };

  if (loading) {
    return <Spinner />;
  }

  if (!project) {
    return (
      <div>
        <LandingPage onGenerate={handleGenerate} loading={loading} />
        {error && <div className="error-banner">{error}</div>}
      </div>
    );
  }

  return (
    <div className="workspace">
      <header className="workspace-header">
        <button className="back-btn" onClick={handleBack}>
          &larr; New Project
        </button>
        <h2 className="workspace-title">{project.projectName}</h2>
        <div className="workspace-tabs">
          <button
            className={`tab-btn ${activeTab === "code" ? "tab-btn-active" : ""}`}
            onClick={() => setActiveTab("code")}
          >
            Code ({project.files.length} files)
          </button>
          <button
            className={`tab-btn ${activeTab === "instructions" ? "tab-btn-active" : ""}`}
            onClick={() => setActiveTab("instructions")}
          >
            How to Run
          </button>
        </div>
      </header>
      <div className="workspace-body">
        {activeTab === "code" && (
          <>
            <FileExplorer
              files={project.files}
              selectedIndex={selectedIndex}
              onSelect={setSelectedIndex}
              projectName={project.projectName}
            />
            <div className="workspace-main">
              <CodeViewer
                file={
                  selectedIndex !== null ? project.files[selectedIndex] : null
                }
              />
            </div>
          </>
        )}
        {activeTab === "instructions" && (
          <div className="workspace-main workspace-instructions-view">
            <Instructions
              instructions={project.instructions}
              dependencies={project.dependencies}
              folders={project.folders}
              files={project.files}
              projectName={project.projectName}
            />
          </div>
        )}
      </div>
    </div>
  );
}
