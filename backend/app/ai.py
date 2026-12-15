import os
from functools import cache

from openai import OpenAI

MODEL = "openai/gpt-oss-120b"
# Route only to OpenRouter providers that support every parameter sent (structured output)
EXTRA_BODY = {"provider": {"require_parameters": True}}


@cache
def client() -> OpenAI:
    return OpenAI(base_url="https://openrouter.ai/api/v1", api_key=os.environ["OPENROUTER_API_KEY"])


def complete(messages: list[dict]) -> str:
    completion = client().chat.completions.create(
        model=MODEL, messages=messages, reasoning_effort="low", extra_body=EXTRA_BODY
    )
    return completion.choices[0].message.content
