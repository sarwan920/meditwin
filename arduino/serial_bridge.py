"""
MediTwin — Python USB Serial Bridge (Arduino UNO <-> Web Dashboard)
-------------------------------------------------------------------
Connects your classic Arduino UNO (USB cable) to the MediTwin Nuxt
dashboard API so ANY browser or device can see live ONLINE / OFFLINE
status, heartbeats, IR sensor events, and send commands back!

Requirements:
    pip install pyserial

Usage (auto-detects Arduino COM port):
    python serial_bridge.py

Or specify a COM port explicitly:
    python serial_bridge.py --port COM3
"""

import argparse
import json
import sys
import time
import urllib.error
import urllib.request

try:
    import serial
    import serial.tools.list_ports
except ImportError:
    print("Missing 'pyserial'. Install it first with:\n  pip install pyserial")
    sys.exit(1)


def find_arduino_port():
    ports = list(serial.tools.list_ports.comports())
    keywords = ("arduino", "ch340", "usb serial", "usb-serial", "cp210", "ftdi", "uno")
    for p in ports:
        desc = f"{p.description} {p.manufacturer or ''}".lower()
        if any(k in desc for k in keywords):
            return p.device
    if len(ports) == 1:
        return ports[0].device
    return None


def parse_heartbeat(line: str, port_name: str):
    # Example: HB:uptime=14,amIr=742,pmIr=768,amPill=1,pmPill=1,led=IDLE,board=Arduino UNO,fw=2.0.0
    body = line[3:].strip()
    data = {
        "deviceId": "meditwin-uno-01",
        "board": "Arduino UNO",
        "mode": "PYTHON_BRIDGE",
        "port": port_name,
        "fwVersion": "2.0.0",
    }
    for part in body.split(","):
        if "=" not in part:
            continue
        k, v = part.split("=", 1)
        k, v = k.strip(), v.strip()
        if k == "uptime":
            data["uptimeSec"] = int(v)
        elif k == "amIr":
            data["amIr"] = int(v)
        elif k == "pmIr":
            data["pmIr"] = int(v)
        elif k == "amPill":
            data["amPill"] = v == "1"
        elif k == "pmPill":
            data["pmPill"] = v == "1"
        elif k == "led":
            data["ledState"] = v
        elif k == "board":
            data["board"] = v
        elif k == "fw":
            data["fwVersion"] = v
    return data


def post_to_dashboard(url: str, payload: dict):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw)
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"[BRIDGE] Dashboard unreachable ({exc})")
        return None


def main():
    parser = argparse.ArgumentParser(description="MediTwin Arduino Serial Bridge")
    parser.add_argument("--port", default="", help="Serial port (e.g. COM3). Auto-detected if omitted.")
    parser.add_argument("--baud", type=int, default=115200, help="Baud rate (default: 115200)")
    parser.add_argument(
        "--server",
        default="http://localhost:3000/api/arduino/heartbeat",
        help="MediTwin dashboard heartbeat endpoint",
    )
    args = parser.parse_args()

    print("=== MediTwin Arduino Serial Bridge ===")
    print(f"Target dashboard API: {args.server}\n")

    while True:
        port_name = args.port or find_arduino_port()
        if not port_name:
            print("[BRIDGE] Waiting for Arduino USB device... (plug in Arduino or pass --port COMx)")
            time.sleep(2)
            continue

        try:
            print(f"[BRIDGE] Opening {port_name} @ {args.baud} baud...")
            with serial.Serial(port_name, args.baud, timeout=1) as ser:
                time.sleep(2)  # Wait for Arduino UNO auto-reset on serial open
                print(f"[BRIDGE] Connected to {port_name}! Listening for heartbeats...\n")

                while True:
                    raw_line = ser.readline().decode("utf-8", errors="ignore").strip()
                    if not raw_line:
                        continue

                    print(f"[UNO -> BRIDGE] {raw_line}")
                    payload = None

                    if raw_line.startswith("HB:"):
                        payload = parse_heartbeat(raw_line, port_name)
                    elif raw_line.startswith(("EVT:", "ACK:", "PONG:", "BOOT:")):
                        payload = {
                            "deviceId": "meditwin-uno-01",
                            "board": "Arduino UNO",
                            "mode": "PYTHON_BRIDGE",
                            "port": port_name,
                            "event": raw_line,
                        }

                    if payload:
                        reply = post_to_dashboard(args.server, payload)
                        if reply and reply.get("commands"):
                            for cmd in reply["commands"]:
                                print(f"[BRIDGE -> UNO] {cmd}")
                                ser.write((cmd + "\n").encode("utf-8"))

        except serial.SerialException as exc:
            print(f"[BRIDGE] Serial disconnected ({exc}). Dashboard will show OFFLINE in ~10s.")
            time.sleep(2)
        except KeyboardInterrupt:
            print("\n[BRIDGE] Stopped by user.")
            break


if __name__ == "__main__":
    main()
