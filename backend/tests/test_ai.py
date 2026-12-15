import os

import pytest

from app import ai

live = pytest.mark.skipif(not os.environ.get("OPENROUTER_API_KEY"), reason="OPENROUTER_API_KEY not set")


@live
def test_model_answers():
    assert "4" in ai.complete([{"role": "user", "content": "What is 2+2?"}])
