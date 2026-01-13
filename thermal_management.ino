/*
 * thermal_management.ino
 * This Arduino sketch reads temperature from a DHT11 sensor.
 * Based on the temperature, it controls a relay (for a cooling fan) and a buzzer.
 * It sends the status data as a JSON string over the serial port to be read by
 * a Node.js server or other application.
 *
 * This version includes a retry mechanism for DHT11 readings to improve reliability
 * and a new "sensorStatus" field in the JSON to handle read failures gracefully.
 *
 * Connections:
 * - DHT11 Data Pin -> Digital Pin 4
 * - Relay IN Pin   -> Digital Pin 2
 * - Buzzer Pin     -> Digital Pin 8
 */

// Include the DHT sensor library
#include "DHT.h"

// --- Pin Definitions ---
#define DHTPIN 4      // Pin where the DHT11 data pin is connected
#define DHTTYPE DHT11 // We are using the DHT11 sensor
#define RELAYPIN 2    // Pin connected to the relay module
#define BUZZERPIN 8   // Pin connected to the buzzer

// --- Temperature Thresholds ---
const float HIGH_TEMP_THRESHOLD = 33.0;
const float NORMAL_TEMP_THRESHOLD = 30.0;

// Initialize the DHT sensor object
DHT dht(DHTPIN, DHTTYPE);

// --- State variables for logic ---
static bool isCoolingActive = false;
float lastGoodTemperature = 25.0; // Store the last valid reading, assume a safe start

void setup()
{
    Serial.begin(9600);
    dht.begin();
    pinMode(RELAYPIN, OUTPUT);
    pinMode(BUZZERPIN, OUTPUT);
    digitalWrite(RELAYPIN, HIGH); // Relay OFF
    digitalWrite(BUZZERPIN, LOW); // Buzzer OFF
}

void loop()
{
    delay(2000); // Wait between main measurement cycles

    float temperature = NAN; // Start with Not-a-Number to indicate an invalid reading
    String sensorStatus = "ok";

    // --- Resilient DHT11 Reading with Retries ---
    // If the first read fails (e.g., due to relay noise), we'll try again.
    for (int i = 0; i < 3; i++)
    { // Try up to 3 times
        temperature = dht.readTemperature();
        if (!isnan(temperature))
        {
            lastGoodTemperature = temperature; // Reading is good, store it
            break;                             // Exit the loop since we have a good reading
        }
        delay(100); // Wait a brief moment before retrying
    }

    // If temperature is still invalid after all retries, use the last good value
    // and set an error status. This prevents the UI from crashing.
    if (isnan(temperature))
    {
        temperature = lastGoodTemperature;
        sensorStatus = "error"; // Set the error status for the UI to see
    }

    // --- Cooling System Logic (Hysteresis) ---
    if (temperature > HIGH_TEMP_THRESHOLD && !isCoolingActive)
    {
        digitalWrite(RELAYPIN, LOW);
        isCoolingActive = true;
        delay(500); // Increased delay to let electrical noise from the relay fully settle
    }
    else if (temperature < NORMAL_TEMP_THRESHOLD && isCoolingActive)
    {
        digitalWrite(RELAYPIN, HIGH);
        isCoolingActive = false;
        delay(500); // Increased delay to let electrical noise from the relay fully settle
    }

    // --- Alarm (Buzzer) Logic ---
    if (temperature > HIGH_TEMP_THRESHOLD)
    {
        digitalWrite(BUZZERPIN, HIGH);
    }
    else
    {
        digitalWrite(BUZZERPIN, LOW);
    }

    // --- Construct and Send JSON Data ---
    String coolingStatus = isCoolingActive ? "ON" : "OFF";
    String alarmMessage = (temperature > HIGH_TEMP_THRESHOLD) ? "High Temperature! Slow down car speed." : "none";

    String jsonString = "{";
    jsonString += "\"temperature\":" + String(temperature, 1);
    jsonString += ",";
    jsonString += "\"cooling\":\"" + coolingStatus + "\"";
    jsonString += ",";
    jsonString += "\"alarm\":\"" + alarmMessage + "\"";
    jsonString += ",";
    jsonString += "\"sensorStatus\":\"" + sensorStatus + "\""; // Add our new status field
    jsonString += "}";

    Serial.println(jsonString);
}
