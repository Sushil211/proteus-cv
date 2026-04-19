from proteus_cv.config import get_settings
from proteus_cv.providers.llm import (
    GeminiTailoringProvider,
    HeuristicTailoringProvider,
    OpenAITailoringProvider,
    get_tailoring_provider,
)


def test_openai_provider_selected_from_env(monkeypatch) -> None:
    monkeypatch.setenv("PROTEUS_LLM_PROVIDER", "openai")
    get_settings.cache_clear()

    provider = get_tailoring_provider()

    assert isinstance(provider, OpenAITailoringProvider)
    get_settings.cache_clear()


def test_gemini_provider_selected_from_env(monkeypatch) -> None:
    monkeypatch.setenv("PROTEUS_LLM_PROVIDER", "gemini")
    get_settings.cache_clear()

    provider = get_tailoring_provider()

    assert isinstance(provider, GeminiTailoringProvider)
    get_settings.cache_clear()


def test_heuristic_provider_can_be_selected_from_env(monkeypatch) -> None:
    monkeypatch.setenv("PROTEUS_LLM_PROVIDER", "heuristic")
    get_settings.cache_clear()

    provider = get_tailoring_provider()

    assert isinstance(provider, HeuristicTailoringProvider)
    get_settings.cache_clear()


def test_api_keys_can_be_read_without_proteus_prefix(monkeypatch) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "openai-test-key")
    monkeypatch.setenv("GEMINI_API_KEY", "gemini-test-key")
    get_settings.cache_clear()

    settings = get_settings()

    assert settings.openai_api_key == "openai-test-key"
    assert settings.gemini_api_key == "gemini-test-key"
    get_settings.cache_clear()
