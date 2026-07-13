"""Provider-agnostic LLM seam.

Month 1 ships no AI features — this defines the interface and thin adapters so the
Month 2 documentation/RAG/incident agents plug in without a refactor. The concrete
SDK calls are deliberately left as stubs; wire them up when the first agent lands.
"""
from __future__ import annotations

from typing import AsyncIterator, Protocol, runtime_checkable

from app.config import settings


@runtime_checkable
class LLMProvider(Protocol):
    name: str

    async def complete(self, prompt: str, *, system: str | None = None) -> str:
        """Return a single completion for the prompt."""
        ...

    def stream(self, prompt: str, *, system: str | None = None) -> AsyncIterator[str]:
        """Yield completion chunks."""
        ...


class AnthropicProvider:
    name = "anthropic"

    def __init__(self, api_key: str, model: str) -> None:
        self.api_key = api_key
        self.model = model

    async def complete(self, prompt: str, *, system: str | None = None) -> str:
        raise NotImplementedError("Anthropic provider is a Month 1 stub; wire up in Month 2.")

    async def stream(self, prompt: str, *, system: str | None = None) -> AsyncIterator[str]:
        raise NotImplementedError("Anthropic provider is a Month 1 stub; wire up in Month 2.")
        yield ""  # pragma: no cover — marks this as an async generator


class OpenAIProvider:
    name = "openai"

    def __init__(self, api_key: str, model: str) -> None:
        self.api_key = api_key
        self.model = model

    async def complete(self, prompt: str, *, system: str | None = None) -> str:
        raise NotImplementedError("OpenAI provider is a Month 1 stub; wire up in Month 2.")

    async def stream(self, prompt: str, *, system: str | None = None) -> AsyncIterator[str]:
        raise NotImplementedError("OpenAI provider is a Month 1 stub; wire up in Month 2.")
        yield ""  # pragma: no cover


def get_provider() -> LLMProvider:
    """Select a provider from configuration. Extend this map with new providers."""
    if settings.ai_provider == "openai":
        return OpenAIProvider(settings.openai_api_key, settings.openai_model)
    return AnthropicProvider(settings.anthropic_api_key, settings.anthropic_model)
