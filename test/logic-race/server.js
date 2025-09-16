const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const path = require("path");
const readline = require("readline");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Admin token from environment variable for security
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "default-admin-token";

let leaderboards = [[], [], []]; // one per level
let raceActive = false;

// Serve static files from public/
app.use(express.static(path.join(__dirname, "public")));

// WebSocket connections
wss.on("connection", ws => {
  console.log("New client connected");
  ws.on("message", msg => {
    let data;
    try { data = JSON.parse(msg); } catch(e) { console.error("Invalid JSON:", msg); return; }

    if (data.event === "join") {
      ws.player = data.player;
      ws.send(JSON.stringify({ event: "status", raceActive, leaderboards }));
    }

    // Admin-authenticated startRace handler
    if (data.event === "startRace" && data.adminToken === ADMIN_TOKEN) {
      leaderboards = [[], [], []];
      raceActive = true;
      broadcast({ event: "raceStarted" });
      console.log("🏁 Race started via authenticated client!");
    } else if (data.event === "startRace") {
      ws.send(JSON.stringify({ event: "error", message: "Invalid admin token" }));
      console.log("⚠️ Unauthorized race start attempt");
    }

    if (data.event === "levelComplete" && raceActive) {
      const { player, level, time } = data;
      if (!leaderboards[level].some(e => e.player === player)) {
        leaderboards[level].push({ player, time });
        leaderboards[level].sort((a, b) => a.time - b.time);
        broadcast({ event: "leaderboards", leaderboards });
      }
    }
  });

  // Add error handling for WebSocket connections
  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });

  ws.on('close', () => {
    console.log('Client disconnected');
  });
});

// Enhanced broadcast function with error handling
function broadcast(data) {
  const msg = JSON.stringify(data);
  wss.clients.forEach(client => {
    try {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    } catch (error) {
      console.error('Error broadcasting to client:', error);
    }
  });
}

// Terminal interface for admin commands
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log("Type 'start' to begin the race");

rl.on("line", line => {
  if (line.trim().toLowerCase() === "start") {
    leaderboards = [[], [], []];
    raceActive = true;
    broadcast({ event: "raceStarted" });
    console.log("🏁 Race started!");
  } else {
    console.log(`Unknown command: ${line}`);
  }
});

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Server running on port ${PORT}`);
  console.log(`🌐 Access via: ${process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : `http://localhost:${PORT}`}`);
});