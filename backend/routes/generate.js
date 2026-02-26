const express = require("express");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const Generation = require("../models/Generation");

const router = express.Router();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const SYSTEM_PROMPT = `You are a senior developer. User gives a project idea. Respond with ONLY valid JSON, nothing else.

JSON structure:
{
  "projectName": "kebab-case-name",
  "folders": ["backend", "backend/models", "backend/routes", "frontend", "frontend/src", "frontend/src/components"],
  "files": [{"path": "backend/package.json", "content": "..."}],
  "dependencies": {
    "backend": "cd backend && npm install express mongoose cors dotenv",
    "backendDev": "cd backend && npm install -D nodemon",
    "frontend": "cd frontend && npm install react react-dom axios",
    "frontendDev": "cd frontend && npm install -D vite @vitejs/plugin-react"
  },
  "instructions": [
    {"title": "Create project folder", "command": "mkdir project-name && cd project-name", "description": "Create root directory"},
    {"title": "Install backend deps", "command": "cd backend && npm install", "description": "Install Express, Mongoose, etc"},
    {"title": "Setup .env", "command": "", "description": "Create backend/.env with PORT=5001 and MONGODB_URI=your_connection_string"},
    {"title": "Run backend", "command": "cd backend && npm run dev", "description": "Starts on http://localhost:5001"},
    {"title": "Install frontend deps", "command": "cd frontend && npm install", "description": "Install React, Axios"},
    {"title": "Run frontend", "command": "cd frontend && npm run dev", "description": "Starts on http://localhost:5173"},
    {"title": "Open browser", "command": "", "description": "Go to http://localhost:5173"}
  ]
}

CRITICAL RULES - THE PROJECT MUST RUN ON FIRST TRY:

1. DEPENDENCY SYNC: Every require() and import in code MUST exist in that folder's package.json. If a file does "const cors = require('cors')", then package.json MUST have "cors" in dependencies. NO missing packages.

2. PACKAGE.JSON: Every backend and frontend folder needs its own package.json with:
   - All dependencies with version like "^4.18.2" (not "latest")
   - Scripts: "start" and "dev" for backend (use nodemon), "dev" and "build" for frontend (use vite)
   - For frontend: add "type": "module" if using ESM

3. VITE CONFIG: Frontend must have vite.config.js with react plugin and server proxy or correct API URL.

4. COMPLETE FILES: Every file must have full working code. Never write "// TODO", "// add logic", "...", or placeholders. Every function must be fully implemented.

5. IMPORTS MATCH: If Component A imports Component B, then Component B must exist as a file. If a route uses a controller, that controller file must exist.

6. API URLs: Frontend must call backend at correct URL (http://localhost:5001). Backend must use CORS. Backend port must match frontend API calls.

7. FOLDER PATHS: Every file "path" must match the "folders" array. If file is at "backend/routes/products.js", then "backend/routes" must be in folders.

8. ENV VARIABLES: If code uses process.env.SOMETHING, list it in instructions. Never hardcode secrets in code files.

CODE STYLE:
- Write like a real developer, not over-engineered
- Simple CSS with classes, responsive
- React functional components with hooks
- Express routes with proper error handling and status codes
- Mongoose models with schema validation
- Forms with client-side validation (required, minlength, type checks) showing inline errors
- Lists with pagination (prev/next, page numbers, items per page)
- Short useful comments only

RESPOND WITH ONLY THE JSON. NO TEXT BEFORE OR AFTER.`;

function extractJSON(raw) {
  let cleaned = raw.trim();

  // Remove markdown fences
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*\n?/, "")
      .replace(/\n?```\s*$/, "");
  }

  // Try direct parse
  try {
    return JSON.parse(cleaned);
  } catch {
    // ignore
  }

  // Try to find JSON object in text
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(cleaned.substring(firstBrace, lastBrace + 1));
    } catch {
      // ignore
    }
  }

  return null;
}

function repairTruncatedJSON(raw) {
  let text = raw.trim();

  // If we're inside a string value (file content), close it
  // Count unescaped quotes to determine if we're inside a string
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\" && inString) {
      i++; // skip escaped char
      continue;
    }
    if (text[i] === '"') {
      inString = !inString;
    }
  }

  if (inString) {
    text += '"';
  }

  // Try to find the last complete file object and truncate there
  // Look for the last complete "content": "..." } pattern
  const lastCompleteFile = text.lastIndexOf('"content"');
  if (lastCompleteFile !== -1) {
    // Find if there's a closing } after the last content field
    const afterContent = text.indexOf("}", lastCompleteFile);
    if (afterContent !== -1) {
      // Keep up to the last complete file, close the arrays and object
      const truncated = text.substring(0, afterContent + 1);
      text = truncated + '], "instructions": [] }';
    }
  }

  // Count open/close brackets and try to close them
  let openBrackets = 0;
  let openBraces = 0;
  inString = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\" && inString) {
      i++;
      continue;
    }
    if (text[i] === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (text[i] === "[") openBrackets++;
    if (text[i] === "]") openBrackets--;
    if (text[i] === "{") openBraces++;
    if (text[i] === "}") openBraces--;
  }

  while (openBrackets > 0) {
    text += "]";
    openBrackets--;
  }
  while (openBraces > 0) {
    text += "}";
    openBraces--;
  }

  return text;
}

function fixProject(parsed) {
  const fileMap = {};
  parsed.files.forEach((f) => {
    fileMap[f.path] = f;
  });

  // Detect if project has backend/frontend split or is single folder
  const hasBackend = parsed.files.some((f) => f.path.startsWith("backend/"));
  const hasFrontend = parsed.files.some((f) => f.path.startsWith("frontend/"));

  // --- FIX 1: Ensure frontend/index.html exists ---
  if (hasFrontend && !fileMap["frontend/index.html"]) {
    const entryFile = parsed.files.find(
      (f) =>
        f.path === "frontend/src/main.jsx" ||
        f.path === "frontend/src/main.js" ||
        f.path === "frontend/src/index.jsx" ||
        f.path === "frontend/src/index.js"
    );
    const entryPath = entryFile ? "/" + entryFile.path.replace("frontend/", "") : "/src/main.jsx";
    parsed.files.push({
      path: "frontend/index.html",
      content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${parsed.projectName}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="${entryPath}"></script>
  </body>
</html>`,
    });
  }

  // --- FIX 2: Scan all imports/requires and add missing deps to package.json ---
  const NODE_BUILTINS = new Set([
    "path","fs","http","https","crypto","url","os","stream","util",
    "events","net","child_process","cluster","buffer","querystring",
    "zlib","assert","tls","dns","readline","vm","worker_threads",
  ]);

  function scanDeps(content, isESM) {
    const deps = new Set();
    // CommonJS: require("pkg")
    const cjsMatches = content.matchAll(/require\(\s*["']([^./][^"']*?)["']\s*\)/g);
    for (const m of cjsMatches) {
      const pkg = m[1].startsWith("@") ? m[1].split("/").slice(0, 2).join("/") : m[1].split("/")[0];
      if (!NODE_BUILTINS.has(pkg)) deps.add(pkg);
    }
    // ESM: import ... from "pkg" or import "pkg"
    const esmMatches = content.matchAll(/(?:from|import)\s+["']([^./][^"']*?)["']/g);
    for (const m of esmMatches) {
      const pkg = m[1].startsWith("@") ? m[1].split("/").slice(0, 2).join("/") : m[1].split("/")[0];
      if (!NODE_BUILTINS.has(pkg)) deps.add(pkg);
    }
    return deps;
  }

  function fixPackageJson(pkgPath, codeFiles) {
    const pkgFile = fileMap[pkgPath];
    if (!pkgFile) return;

    let pkg;
    try {
      pkg = JSON.parse(pkgFile.content);
    } catch {
      return;
    }

    if (!pkg.dependencies) pkg.dependencies = {};
    if (!pkg.devDependencies) pkg.devDependencies = {};

    const allExisting = new Set([
      ...Object.keys(pkg.dependencies),
      ...Object.keys(pkg.devDependencies),
    ]);

    const allNeeded = new Set();
    codeFiles.forEach((f) => {
      const isESM = f.path.endsWith(".jsx") || f.path.endsWith(".tsx") || f.path.endsWith(".mjs");
      scanDeps(f.content, isESM).forEach((d) => allNeeded.add(d));
    });

    // Known version map for common packages
    const VERSIONS = {
      express: "^4.21.2", mongoose: "^8.9.5", cors: "^2.8.5", dotenv: "^16.4.7",
      nodemon: "^3.1.9", bcryptjs: "^2.4.3", bcrypt: "^5.1.1", jsonwebtoken: "^9.0.2",
      "express-validator": "^7.2.1", multer: "^1.4.5-lts.1", morgan: "^1.10.0",
      helmet: "^8.0.0", "cookie-parser": "^1.4.7",
      react: "^18.3.1", "react-dom": "^18.3.1", axios: "^1.7.9",
      "react-router-dom": "^7.1.1", "react-icons": "^5.4.0",
      "@vitejs/plugin-react": "^4.3.4", vite: "^6.0.7",
      "react-toastify": "^11.0.3", "react-hot-toast": "^2.5.2",
      tailwindcss: "^3.4.17", "framer-motion": "^12.0.0",
    };

    let changed = false;
    for (const dep of allNeeded) {
      if (!allExisting.has(dep)) {
        const isDevDep = ["nodemon", "vite", "@vitejs/plugin-react", "eslint", "tailwindcss"].includes(dep);
        const version = VERSIONS[dep] || "*";
        if (isDevDep) {
          pkg.devDependencies[dep] = version;
        } else {
          pkg.dependencies[dep] = version;
        }
        changed = true;
      }
    }

    if (changed) {
      pkgFile.content = JSON.stringify(pkg, null, 2);
    }
  }

  if (hasBackend) {
    const backendCode = parsed.files.filter(
      (f) => f.path.startsWith("backend/") && !f.path.endsWith("package.json")
    );
    fixPackageJson("backend/package.json", backendCode);
  }

  if (hasFrontend) {
    const frontendCode = parsed.files.filter(
      (f) => f.path.startsWith("frontend/") && !f.path.endsWith("package.json")
    );
    fixPackageJson("frontend/package.json", frontendCode);
  }

  // Single-folder project (no backend/frontend split)
  if (!hasBackend && !hasFrontend && fileMap["package.json"]) {
    const allCode = parsed.files.filter((f) => !f.path.endsWith("package.json"));
    fixPackageJson("package.json", allCode);
  }

  // --- FIX 3: Ensure vite.config exists for frontend ---
  if (hasFrontend && !fileMap["frontend/vite.config.js"] && !fileMap["frontend/vite.config.ts"]) {
    parsed.files.push({
      path: "frontend/vite.config.js",
      content: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:5001",
        changeOrigin: true,
      },
    },
  },
});`,
    });
  }

  // --- FIX 4: Ensure frontend entry file exists ---
  if (hasFrontend) {
    const hasEntry = parsed.files.some(
      (f) =>
        f.path === "frontend/src/main.jsx" ||
        f.path === "frontend/src/main.js" ||
        f.path === "frontend/src/index.jsx" ||
        f.path === "frontend/src/index.js"
    );
    if (!hasEntry && fileMap["frontend/src/App.jsx"]) {
      parsed.files.push({
        path: "frontend/src/main.jsx",
        content: `import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`,
      });
    }
  }

  // --- FIX 5: Rebuild folders array from actual file paths ---
  const folderSet = new Set();
  parsed.files.forEach((f) => {
    const parts = f.path.split("/");
    let current = "";
    for (let i = 0; i < parts.length - 1; i++) {
      current += (current ? "/" : "") + parts[i];
      folderSet.add(current);
    }
  });
  parsed.folders = Array.from(folderSet).sort();

  // --- FIX 6: Ensure backend scripts exist ---
  if (hasBackend && fileMap["backend/package.json"]) {
    try {
      const pkg = JSON.parse(fileMap["backend/package.json"].content);
      if (!pkg.scripts) pkg.scripts = {};
      if (!pkg.scripts.start) {
        const mainFile = pkg.main || "server.js";
        pkg.scripts.start = `node ${mainFile}`;
      }
      if (!pkg.scripts.dev) {
        const mainFile = pkg.main || "server.js";
        pkg.scripts.dev = `nodemon ${mainFile}`;
      }
      fileMap["backend/package.json"].content = JSON.stringify(pkg, null, 2);
    } catch {}
  }
}

router.post("/", async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!prompt || prompt.trim().length === 0) {
      return res.status(400).json({ error: "Prompt is required." });
    }

    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 30000,
        responseMimeType: "application/json",
      },
    });

    let result;
    try {
      result = await model.generateContent([
        { text: SYSTEM_PROMPT },
        { text: prompt },
      ]);
    } catch (aiErr) {
      console.error("Gemini API error:", aiErr.message);

      if (aiErr.message && aiErr.message.includes("API_KEY")) {
        return res
          .status(401)
          .json({ error: "Invalid Gemini API key. Check your .env file." });
      }
      if (
        aiErr.status === 429 ||
        (aiErr.message && aiErr.message.includes("quota"))
      ) {
        return res
          .status(429)
          .json({
            error: "API rate limit hit. Wait 1 minute and try again.",
          });
      }

      return res
        .status(500)
        .json({ error: "AI service error: " + aiErr.message });
    }

    // Safety check for empty response
    if (!result || !result.response) {
      return res
        .status(500)
        .json({ error: "AI returned empty response. Try again." });
    }

    let raw;
    try {
      raw = result.response.text();
    } catch (textErr) {
      console.error("Response text error:", textErr.message);

      // Check if response was blocked by safety filters
      if (result.response.promptFeedback) {
        console.error("Prompt feedback:", JSON.stringify(result.response.promptFeedback));
      }
      if (result.response.candidates && result.response.candidates[0]) {
        const candidate = result.response.candidates[0];
        if (candidate.finishReason && candidate.finishReason !== "STOP") {
          console.error("Finish reason:", candidate.finishReason);
        }
      }

      return res
        .status(500)
        .json({ error: "AI response was empty or blocked. Try rephrasing your prompt." });
    }

    if (!raw || raw.trim().length === 0) {
      return res
        .status(500)
        .json({ error: "AI returned empty content. Try again." });
    }

    // Check if response was truncated (incomplete JSON)
    const candidate = result.response.candidates && result.response.candidates[0];
    const finishReason = candidate ? candidate.finishReason : null;

    if (finishReason === "MAX_TOKENS") {
      // Response was cut off - try to salvage by closing open brackets
      console.warn("Response truncated (MAX_TOKENS). Attempting to repair...");
      raw = repairTruncatedJSON(raw);
    }

    let parsed = extractJSON(raw);

    if (!parsed) {
      // Log exact parse error for debugging
      try {
        JSON.parse(raw);
      } catch (parseErr) {
        console.error("JSON parse error:", parseErr.message);
        const pos = parseInt(parseErr.message.match(/position (\d+)/)?.[1] || "0");
        if (pos > 0) {
          console.error("Context around error:", JSON.stringify(raw.substring(Math.max(0, pos - 50), pos + 50)));
        }
      }

      // Try cleaning control characters and retry
      const cleanedRaw = raw.replace(/[\x00-\x09\x0B\x0C\x0E-\x1F]/g, " ");
      parsed = extractJSON(cleanedRaw);

      if (!parsed) {
        return res
          .status(500)
          .json({ error: "AI response had formatting issues. Please try again." });
      }
    }

    // Validate required fields
    if (!parsed.projectName || !Array.isArray(parsed.files)) {
      return res.status(500).json({
        error: "AI response missing required fields. Please try again.",
      });
    }

    // Ensure optional fields exist
    if (!Array.isArray(parsed.folders)) {
      parsed.folders = [];
    }
    if (!Array.isArray(parsed.instructions)) {
      parsed.instructions = [];
    }
    if (!parsed.dependencies || typeof parsed.dependencies !== "object") {
      parsed.dependencies = {};
    }

    // Filter out files with missing path or content
    parsed.files = parsed.files.filter(
      (f) => f && typeof f.path === "string" && f.path.trim() !== "" && typeof f.content === "string"
    );

    // Auto-fix the project to make it runnable
    fixProject(parsed);

    // Save to MongoDB (non-blocking, don't fail if DB is down)
    if (process.env.MONGODB_URI) {
      try {
        await Generation.create({
          prompt: prompt.trim(),
          projectName: parsed.projectName,
        });
      } catch (dbErr) {
        console.error("MongoDB save error (non-blocking):", dbErr.message);
      }
    }

    return res.json(parsed);
  } catch (err) {
    console.error("Unexpected error:", err);
    return res
      .status(500)
      .json({ error: "Unexpected server error. Please try again." });
  }
});

module.exports = router;
