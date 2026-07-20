from app.llama_prescription_pipeline import run_llama_prescription_pipeline
from app.llama_validation import validate_medicines


image_path = r"C:\My local FIles\Documents\Projects\MediDocker\backend\uploads\1784197565629.jpeg"


with open(image_path,"rb") as f:
    image_bytes=f.read()


result = run_llama_prescription_pipeline(
    image_bytes
)


validated = validate_medicines(
    result["medicines"]
)


print(validated)