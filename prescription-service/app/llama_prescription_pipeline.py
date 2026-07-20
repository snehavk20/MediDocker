import base64
import json

from ollama import chat


def run_llama_prescription_pipeline(
    image_bytes: bytes
):

    try:

        image_b64 = base64.b64encode(
            image_bytes
        ).decode()


        response = chat(
            model="qwen2.5vl",
            messages=[
                {
                    "role": "user",

                    "content": """
You are a medical prescription analyzer.

Read this prescription image.

Extract ONLY medicines.

For each medicine extract:

1. Medicine name exactly as written.
2. Dosage exactly as written (examples: 50 mg, 5 ml, 10 mg).
3. Purpose of medicine.

Rules:
- Do not extract frequency.
- Do not extract duration.
- Do not extract timing instructions.
- Do not calculate anything.
- Do not modify dosage.
- Purpose can be inferred only if the medicine identity is clear.
- If purpose is unknown, return empty string.

Return ONLY JSON.

Format:

{
 "medicines":[
   {
    "name":"",
    "dosage":"",
    "purpose":""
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
            .replace("```json","")
            .replace("```","")
            .strip()
        )


        data = json.loads(text)


        return {
            "success": True,
            "medicines": data.get(
                "medicines",
                []
            ),
            "raw": text
        }


    except Exception as e:

        return {
            "success": False,
            "medicines": [],
            "raw": str(e)
        }