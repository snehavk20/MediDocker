#!/usr/bin/env python
import sys
sys.path.insert(0, 'app')

from extract.medicines import _line_candidate_name

# Test the function directly
test_lines = [
    "Tab.Auqmentn 62sm",
    "Enzoflam",
    "Adv: Hexigel gum pant",
]

for line in test_lines:
    name = _line_candidate_name(line)
    print(f"Line: '{line}' -> Name: '{name}'")
