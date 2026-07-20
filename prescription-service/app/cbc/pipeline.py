import base64
import json

from ollama import chat

from app.cbc.schemas import (
    CBCPipelineResult,
    CBCParameter,
)


def run_cbc_pipeline(
    image_bytes: bytes
) -> CBCPipelineResult:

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
You are a medical CBC report extractor.

Read the CBC report image.

Extract ALL visible parameters.

Return ONLY valid JSON.

Example:

{
  "parameters": [
    {
      "name": "Hemoglobin",
      "value": 15.2,
      "unit": "g/dL"
    }
  ]
}
""",
                    "images": [image_b64],
                }
            ],
        )

        text = (
            response["message"]["content"]
            .replace("```json", "")
            .replace("```", "")
            .strip()
        )

        print("\n========== EXTRACTED TEXT ==========")
        print(text)
        print("====================================\n")     

        data = json.loads(text)

        parameters = []

        for item in data.get(
            "parameters",
            []
        ):

            parameters.append(
                CBCParameter(
                    name=item["name"],
                    value=float(
                        item["value"]
                    ),
                    unit=item.get(
                        "unit",
                        ""
                    ),
                )
            )

        return CBCPipelineResult(
            success=True,
            parameters=parameters,
            ocrText=text,
            error=None,
        )

    except Exception as exc:

        return CBCPipelineResult(
            success=False,
            parameters=[],
            ocrText="",
            error=str(exc),
        )