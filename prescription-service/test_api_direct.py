#!/usr/bin/env python
"""Test extraction via actual API endpoint."""
import sys
import json
sys.path.insert(0, 'app')

from pathlib import Path
from main import app
from fastapi.testclient import TestClient

client = TestClient(app)

# Upload the test image with service key header (set to test or bypass the dependency)
image_path = Path("../backend/uploads/1782499224024.jpg")
if not image_path.exists():
    print(f"Image not found: {image_path}")
    sys.exit(1)

with open(image_path, "rb") as f:
    headers = {"X-Service-Key": "dev-key"}  # Use a test key
    response = client.post("/extract", files={"file": f}, headers=headers)

print(f"Status: {response.status_code}")
result = response.json()

if "medicines" in result:
    print(f"\nExtracted {len(result['medicines'])} medicines:")
    for med in result["medicines"]:
        print(f"  - {med['name']} (confidence: {med['confidence']:.2f})")
else:
    print("Error:", result.get("error", "Unknown error"))
    print("Full response:", json.dumps(result, indent=2))
