from app.extract.frequency import extract_frequency


def test_extract_frequency_from_space_separated_schedule_with_duration():
    text = "Paracetamol 1 0 1 for 5 days"
    assert extract_frequency(text) == "Twice daily for 5 days"


def test_extract_frequency_from_hyphenated_schedule_with_duration():
    text = "Amoxil 1-0-1 for 5 days"
    assert extract_frequency(text) == "Twice daily for 5 days"
