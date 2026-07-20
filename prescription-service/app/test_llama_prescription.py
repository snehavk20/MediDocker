import base64
from ollama import chat


image_path = r"C:\My local FIles\Documents\Projects\MediDocker\backend\uploads\1784197565629.jpeg"


with open(image_path, "rb") as f:
    image_bytes = f.read()


image_b64 = base64.b64encode(
    image_bytes
).decode()


response = chat(
    model="qwen2.5vl",
    messages=[
        {
            "role": "user",
            "content": """
Read this prescription image.

Extract medicines.

Give:

- medicine name
- dosage
- frequency
- duration

Return only JSON.

Example:

{
 "medicines":[
  {
   "name":"",
   "dosage":"",
   "frequency":"",
   "duration":""
  }
 ]
}

""",
            "images":[image_b64]
        }
    ]
)


print(response["message"]["content"])