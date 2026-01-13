/**
 * server.js
 *
 * This Node.js server acts as the bridge between an Arduino sending serial data
 * and a web browser displaying it in real-time.
 *
 * It features a SIMULATION_MODE for frontend development and testing without
 * needing the physical Arduino hardware connected.
 */

// --- CONFIGURATION ---
// Set this to true to run the server without an Arduino connected.
// It will generate fake data to simulate the hardware.
// Set this to false when you are ready to use your real Arduino.
const SIMULATION_MODE = false;

// Set the serial port your Arduino will be on. (Not used in simulation mode)
const ARDUINO_SERIAL_PORT = 'COM7';

// --- DEPENDENCIES ---
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { SerialPort, ReadlineParser } = require('serialport');
const path = require('path');

// --- INITIALIZATION ---
const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 3000;

// Serve the static HTML file from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// --- SOCKET.IO CONNECTION HANDLING ---
io.on('connection', (socket) => {
  console.log('✅ A user connected to the web interface.');
  socket.on('disconnect', () => {
    console.log('❌ A user disconnected.');
  });
});

// --- SERVER LOGIC ---
if (SIMULATION_MODE) {
  // --- SIMULATION MODE ---
  console.log('================================');
  console.log('🚀 RUNNING IN SIMULATION MODE 🚀');
  console.log('No Arduino is required.');
  console.log('================================');

  let temp = 30.0;
  let sensorStatus = "ok";

  // Every 2 seconds, generate new fake data and send it to the browser
  setInterval(() => {
    // Make the temperature fluctuate realistically
    const tempChange = (Math.random() - 0.45) * 2;
    temp += tempChange;
    if (temp < 25) temp = 25;
    if (temp > 45) temp = 45;

    // Occasionally simulate a sensor error
    sensorStatus = Math.random() > 0.95 ? "error" : "ok";

    let coolingStatus = "OFF";
    let alarmMessage = "none";

    if (temp > 35) {
      coolingStatus = "ON";
      alarmMessage = "High Temperature! Slow down car speed.";
    } else {
      coolingStatus = "OFF";
      alarmMessage = "none";
    }

    const fakeData = {
      temperature: parseFloat(temp.toFixed(1)),
      cooling: coolingStatus,
      alarm: alarmMessage,
      sensorStatus: sensorStatus
    };

    // Broadcast the fake data to all connected clients
    io.emit('data', fakeData);
    console.log('Sent simulated data:', fakeData);

  }, 2000); // Send data every 2 seconds

} else {
  // --- REAL HARDWARE MODE ---
  console.log('================================');
  console.log('🔌 RUNNING IN HARDWARE MODE 🔌');
  console.log(`Attempting to connect to Arduino on port: ${ARDUINO_SERIAL_PORT}`);
  console.log('================================');

  try {
    const port = new SerialPort({ path: ARDUINO_SERIAL_PORT, baudRate: 9600 });
    const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

    port.on('open', () => {
      console.log(`✅ Serial port ${ARDUINO_SERIAL_PORT} opened successfully.`);
    });

    parser.on('data', (data) => {
      try {
        const jsonData = JSON.parse(data);
        console.log('Received from Arduino:', jsonData);
        // Broadcast the real data to all connected clients
        io.emit('data', jsonData);
      } catch (e) {
        // Improved error logging to show the corrupted data
        console.error(`Error parsing JSON from Arduino. The bad data was: -->${data}<--`);
      }
    });

    port.on('error', (err) => {
      console.error('SerialPort Error:', err.message);
      console.error('\n--- TROUBLESHOOTING ---');
      console.error('1. Is the Arduino plugged in?');
      console.error(`2. Is the correct COM port set in server.js? (Currently: ${ARDUINO_SERIAL_PORT})`);
      console.error('3. Is the Arduino IDE Serial Monitor closed?');
      process.exit(1);
    });
  } catch (e) {
    console.error(`Failed to open serial port ${ARDUINO_SERIAL_PORT}.`, e);
  }
}

// --- START THE WEB SERVER ---
server.listen(PORT, () => {
  console.log(`\n🌍 Web server is live! Open your browser to http://localhost:${PORT}`);
});

