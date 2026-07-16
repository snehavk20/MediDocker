#!/usr/bin/env python3
"""Diagnostic test to see what's being extracted from prescription."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from app.ocr.paddle_ocr import get_ocr_service
from app.preprocess.image import preprocess_prescription_image
from app.ner.scispacy_ner import get_scispacy_ner
from app.extract.medicines import extract_medicines_from_text

def test_with_image(image_path):
    """Test extraction pipeline with detailed output."""
    print(f"\n=== TESTING IMAGE: {image_path.name} ===\n")
    
    with open(image_path, "rb") as f:
        image_bytes = f.read()
    
    # Step 1: Preprocess
    processed, _ = preprocess_prescription_image(image_bytes)
    print(f"Image preprocessed: {processed.shape}")
    
    # Step 2: OCR
    ocr = get_ocr_service()
    full_text, lines, ocr_confidence = ocr.extract(processed)
    
    print(f"\n--- OCR RESULTS ---")
    print(f"Confidence: {ocr_confidence:.3f}")
    print(f"Lines extracted: {len(lines)}")
    print(f"\nFull OCR Text:\n{full_text}\n")
    
    print("Lines by line:")
    for i, line in enumerate(lines):
        print(f"  {i+1}. '{line.text}' (conf: {line.confidence:.3f})")
    
    # Step 3: NER
    print(f"\n--- NER RESULTS ---")
    try:
        scispacy = get_scispacy_ner()
        entities = scispacy.extract_medicines(full_text)
        print(f"Entities found: {len(entities)}")
        for ent in entities:
            print(f"  - '{ent.text}' (confidence: {ent.confidence:.3f})")
    except Exception as e:
        print(f"NER Error: {e}")
        entities = []
    
    # Step 4: Medicine Extraction
    print(f"\n--- MEDICINE EXTRACTION ---")
    raw_medicines = extract_medicines_from_text(full_text, entities, ocr_confidence)
    print(f"Raw medicines extracted: {len(raw_medicines)}")
    for med in raw_medicines:
        print(f"  - Name: '{med.name}'")
        print(f"    Dosage: {med.dosage}")
        print(f"    Frequency: {med.frequency}")
        print(f"    Source Line: '{med.source_line}'")
        print(f"    Confidence: {med.confidence:.3f}")
        print(f"    NER Sources: {med.ner_sources}")
        print()

if __name__ == "__main__":
    # Find the latest uploaded image
    uploads_dir = Path("../backend/uploads")
    images = list(uploads_dir.glob("*.jpg")) + list(uploads_dir.glob("*.jfif")) + list(uploads_dir.glob("*.png"))
    
    if not images:
        print("No images found in uploads directory")
        sys.exit(1)
    
    # Test with the most recent image
    latest_image = max(images, key=lambda p: p.stat().st_mtime)
    print(f"Testing with: {latest_image}")
    
    test_with_image(latest_image)
