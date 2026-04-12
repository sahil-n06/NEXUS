const { spawn } = require("child_process");

const mcp = spawn(
  "C:\\Users\\AshutoshMaurya\\DEV-SPC\\NexusAI_Personal\\mcp-env\\Scripts\\duckduckgo-mcp-server.exe",
  [],
  { stdio: ["pipe", "pipe", "pipe"] }
);

mcp.stdout.on("data", (data) => {
  console.log("STDOUT:", data.toString());
});

mcp.stderr.on("data", (data) => {
  console.error("STDERR:", data.toString());
});

function send(payload) {
  mcp.stdin.write(JSON.stringify(payload) + "\n");
}

/* 1️⃣ INITIALIZE */
send({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: {
      name: "nexus-ai-test-client",
      version: "1.0.0"
    }
  }
});

/* 2️⃣ SEND initialized NOTIFICATION */
setTimeout(() => {
  send({
    jsonrpc: "2.0",
    method: "initialized",
    params: {}
  });
}, 300);

/* 3️⃣ LIST TOOLS */
setTimeout(() => {
  send({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list"
  });
}, 800);

/* 4️⃣ CALL DUCKDUCKGO SEARCH */
setTimeout(() => {
  send({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "search",
      arguments: {
        query: "What is the current india PM name ?",
        max_results: 3
      }
    }
  });
}, 1400);
