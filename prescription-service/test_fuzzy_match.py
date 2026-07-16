#!/usr/bin/env python
import sys
sys.path.insert(0, 'app')

from normalize.fuzzy_match import get_medicine_dictionary

dictionary = get_medicine_dictionary()

# Test cases
test_names = [
    "Auqmentn",      # OCR typo for Augmentin
    "Enzoflam",      # Should match
    "Hexigel",       # Should match
    "Augmentin",     # Correct spelling
]

for name in test_names:
    normalized = dictionary.normalize(name, threshold=70)
    if normalized:
        print(f"'{name}' -> '{normalized.brand}' (score: {normalized.match_score})")
    else:
        print(f"'{name}' -> NO MATCH")
