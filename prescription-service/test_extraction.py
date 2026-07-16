#!/usr/bin/env python3
"""Diagnostic test for prescription extraction pipeline."""

import sys
from pathlib import Path

# Add app to path
sys.path.insert(0, str(Path(__file__).parent))

def test_ocr():
    """Test OCR extraction."""
    print("\n=== TESTING OCR ===")
    from app.ocr.paddle_ocr import get_ocr_service
    from app.preprocess.image import preprocess_prescription_image
    
    test_image_path = Path(__file__).parent.parent / "backend" / "uploads" / "1782188585998.jfif"
    if not test_image_path.exists():
        print(f"Test image not found: {test_image_path}")
        return None
    
    with open(test_image_path, "rb") as f:
        image_bytes = f.read()
    
    processed, binary = preprocess_prescription_image(image_bytes)
    print(f"Image preprocessed: {processed.shape}")
    
    ocr = get_ocr_service()
    full_text, lines, confidence = ocr.extract(processed)
    
    print(f"OCR Text:\n{full_text[:200]}...")
    print(f"OCR Confidence: {confidence:.3f}")
    print(f"Lines extracted: {len(lines)}")
    
    return full_text, confidence


def test_ner(text):
    """Test NER extraction."""
    print("\n=== TESTING NER (SCISPACY) ===")
    from app.ner.scispacy_ner import get_scispacy_ner
    
    ner = get_scispacy_ner()
    entities = ner.extract_medicines(text)
    
    print(f"Entities found: {len(entities)}")
    for ent in entities[:5]:
        print(f"  - {ent.text} (confidence: {ent.confidence:.3f})")
    
    return entities


def test_medicine_extraction(text, entities, ocr_confidence):
    """Test full medicine extraction pipeline."""
    print("\n=== TESTING MEDICINE EXTRACTION ===")
    from app.extract.medicines import extract_medicines_from_text
    
    raw_medicines = extract_medicines_from_text(text, entities, ocr_confidence)
    
    print(f"Raw medicines extracted: {len(raw_medicines)}")
    for med in raw_medicines[:5]:
        print(f"  - {med.name} (dosage: {med.dosage}, frequency: {med.frequency})")
    
    return raw_medicines


def test_enrichment(raw_medicines):
    """Test medicine enrichment."""
    print("\n=== TESTING ENRICHMENT ===")
    from app.pipeline import _enrich_medicine
    
    enriched = []
    for raw in raw_medicines[:3]:
        result = _enrich_medicine(raw)
        enriched.append(result)
        print(f"  - {result.medicine}")
        print(f"    Generic: {result.genericName}")
        print(f"    Purpose: {result.purpose}")
        print(f"    Dosage: {result.dosage}")
        print(f"    Frequency: {result.frequency}")
        print(f"    Confidence: {result.confidence}")
    
    return enriched


def test_full_pipeline():
    """Test the complete pipeline."""
    print("\n=== FULL PIPELINE TEST ===")
    from app.pipeline import run_prescription_pipeline
    
    test_image_path = Path(__file__).parent.parent / "backend" / "uploads" / "1782188585998.jfif"
    if not test_image_path.exists():
        print(f"Test image not found: {test_image_path}")
        return
    
    with open(test_image_path, "rb") as f:
        image_bytes = f.read()
    
    result = run_prescription_pipeline(image_bytes)
    
    print(f"Success: {result.success}")
    print(f"Confidence: {result.confidence}%")
    print(f"Medicines found: {len(result.medicines)}")
    print(f"Error: {result.error}")
    
    if result.medicines:
        print("\nMedicines:")
        for med in result.medicines[:5]:
            print(f"  - {med.medicine} ({med.genericName})")
    
    return result


if __name__ == "__main__":
    try:
        # Test individual components
        ocr_text, ocr_conf = test_ocr()
        
        if ocr_text:
            entities = test_ner(ocr_text)
            
            if entities:
                raw_meds = test_medicine_extraction(ocr_text, entities, ocr_conf)
                
                if raw_meds:
                    enriched = test_enrichment(raw_meds)
        
        # Test full pipeline
        result = test_full_pipeline()
        
        print("\n=== TEST COMPLETED ===")
        
    except Exception as e:
        print(f"\nERROR: {e}")
        import traceback
        traceback.print_exc()
