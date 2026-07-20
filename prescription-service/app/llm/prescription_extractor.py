import base64
import json

from ollama import chat


def extract_medicines_from_image(
    image_bytes: bytes
):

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

Extract all medicines.

Return only JSON.

Format:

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
                "images":[image_b64],
            }
        ],
    )


    text = (
        response["message"]["content"]
        .replace("```json", "")
        .replace("```", "")
        .strip()
    )


    return json.loads(text)