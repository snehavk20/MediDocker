#!/usr/bin/env python3
"""Test the FastAPI /extract endpoint."""

import requests
from pathlib import Path

SERVICE_URL = "http://localhost:8000"
IMAGE_PATH = Path("c:/Users/Sneha/Documents/MediDocker/backend/uploads/1782499224024.jpg")

def test_api():
    with open(IMAGE_PATH, "rb") as f:
        # Properly format the file with filename
        files = {"file": ("test.jfif", f, "image/jpeg")}
        response = requests.post(f"{SERVICE_URL}/extract", files=files)
    
    print("Status Code:", response.status_code)
    
    if response.status_code != 200:
        print("Response:", response.text)
        return
    
    result = response.json()
    
    print("\n=== API RESPONSE ===")
    print(f"Success: {result['success']}")
    print(f"Confidence: {result['confidence']}%")
    print(f"Error: {result['error']}")
    print(f"OCR Confidence: {result['ocrConfidence']:.3f}")
    
    medicines = result.get('medicines', [])
    print(f"\nMedicines found: {len(medicines)}")
    
    if medicines:
        print("\n=== MEDICINES TABLE ===")
        print(f"{'Medicine':<20} {'Generic':<25} {'Dosage':<15} {'Frequency':<20} {'Purpose':<25}")
        print("-" * 115)
        
        for med in medicines:
            print(
                f"{med['medicine']:<20} "
                f"{med['genericName']:<25} "
                f"{med['dosage']:<15} "
                f"{med['frequency']:<20} "
                f"{med['purpose']:<25}"
            )

if __name__ == "__main__":
    test_api()
