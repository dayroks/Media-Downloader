# -*- coding: utf-8 -*-
"""Перевірка зібраного хоста: надсилає ping за протоколом Native Messaging і чекає pong."""
import json
import struct
import subprocess
import sys

# Консоль Windows може бути в cp1252 — примусово виводимо в UTF-8
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

exe = sys.argv[1]
proc = subprocess.Popen([exe], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
msg = json.dumps({"action": "ping"}).encode("utf-8")
proc.stdin.write(struct.pack("<I", len(msg)) + msg)
proc.stdin.flush()
header = proc.stdout.read(4)
if len(header) < 4:
    print("ПОМИЛКА: хост не відповів")
    sys.exit(1)
reply = json.loads(proc.stdout.read(struct.unpack("<I", header)[0]))
print("Відповідь хоста:", reply)
sys.exit(0 if reply.get("status") == "pong" else 1)
